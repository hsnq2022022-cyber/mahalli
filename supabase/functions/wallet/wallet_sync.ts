// Reliable Google Wallet synchronisation (pure logic, dependencies injected so it can be tested without Google).
// The database is the source of truth: a card stays pending (wallet_dirty) until Google confirms the update.
//   2xx      -> done(id, version)           cleared only if no newer change arrived during the call (checked in SQL)
//   404      -> done(id, version, note)     the customer never saved the card: nothing to update, settled
//   401/403  -> failed(...) and stop         credentials/permissions problem: no point hammering Google; the other
//                                           claimed cards keep their lease, which expires, so they are retried later
//   other / timeout / network error -> failed(id, reason)  kept pending, retried with backoff
//   AuthError (Google token refused or unreachable BEFORE any card request) -> global failure: nothing is
//            claimed (preflight) or the claimed cards are released, and NO attempt is counted for any card
//   deadline() true before a card -> stop: that card and the rest are released (no attempt counted), deadline: true
// Error texts are generic on purpose (no Google response bodies, no credentials).

export class AuthError extends Error { constructor(msg = 'google_auth') { super(msg); this.name = 'AuthError'; } }
export type Claim = { id: string; version: number };
export type SyncDeps = {
  claim(limit: number): Promise<Claim[]>;
  loadCustomer(id: string): Promise<Record<string, unknown> | null>;
  patch(customer: Record<string, unknown>): Promise<{ status: number }>;
  done(id: string, version: number, note: string | null): Promise<void>;
  failed(id: string, reason: string): Promise<void>;
  release?(id: string): Promise<void>;
  preflight?(): Promise<void>;
  deadline?(): boolean;
};
export type SyncResult = {
  claimed: number; synced: number; not_in_wallet: number; failed: number; aborted: boolean; auth_error?: boolean; deadline?: boolean;
};

export const reasonOf = (e: unknown): string =>
  e instanceof DOMException && (e.name === 'TimeoutError' || e.name === 'AbortError') ? 'timeout' : 'network_error';

export async function syncPendingCards(d: SyncDeps, limit = 100): Promise<SyncResult> {
  const res: SyncResult = { claimed: 0, synced: 0, not_in_wallet: 0, failed: 0, aborted: false };
  if (d.preflight) {
    try { await d.preflight(); } catch { return { ...res, aborted: true, auth_error: true }; }   // nothing claimed, nothing counted
  }
  if (d.deadline && d.deadline()) return { ...res, deadline: true };   // no time left: do not even take leases
  const claims = await d.claim(limit);
  res.claimed = claims.length;
  for (let i = 0; i < claims.length; i++) {
    const cl = claims[i];
    if (d.deadline && d.deadline()) {   // out of time: give the rest back untouched
      for (const rest of claims.slice(i)) if (d.release) await d.release(rest.id);
      return { ...res, deadline: true };
    }
    let status: number;
    try {
      const c = await d.loadCustomer(cl.id);
      if (!c) { await d.done(cl.id, cl.version, 'customer_missing'); continue; }
      status = (await d.patch(c)).status;
    } catch (e) {
      if (e instanceof AuthError) {   // global: give back this and every remaining lease, count nothing
        for (const rest of claims.slice(i)) if (d.release) await d.release(rest.id);
        return { ...res, aborted: true, auth_error: true };
      }
      await d.failed(cl.id, reasonOf(e));
      res.failed++;
      continue;
    }
    if (status >= 200 && status < 300) { await d.done(cl.id, cl.version, null); res.synced++; }
    else if (status === 404) { await d.done(cl.id, cl.version, 'not_in_wallet'); res.not_in_wallet++; }
    else {
      await d.failed(cl.id, `HTTP ${status}`);
      res.failed++;
      if (status === 401 || status === 403) { res.aborted = true; break; }
    }
  }
  return res;
}
