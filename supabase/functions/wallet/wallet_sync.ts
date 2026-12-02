// Reliable Google Wallet synchronisation (pure logic, dependencies injected so it can be tested without Google).
// The database is the source of truth: a card stays pending (wallet_dirty) until Google confirms the update.
//   2xx      -> done(id, version)           cleared only if no newer change arrived during the call (checked in SQL)
//   404      -> done(id, version, note)     the customer never saved the card: nothing to update, settled
//   401/403  -> failed(...) and stop         credentials/permissions problem: no point hammering Google; the other
//                                           claimed cards keep their lease, which expires, so they are retried later
//   other / timeout / network error -> failed(id, reason)  kept pending, retried with backoff
// Error texts are generic on purpose (no Google response bodies, no credentials).

export type Claim = { id: string; version: number };
export type SyncDeps = {
  claim(limit: number): Promise<Claim[]>;
  loadCustomer(id: string): Promise<Record<string, unknown> | null>;
  patch(customer: Record<string, unknown>): Promise<{ status: number }>;
  done(id: string, version: number, note: string | null): Promise<void>;
  failed(id: string, reason: string): Promise<void>;
};
export type SyncResult = { claimed: number; synced: number; not_in_wallet: number; failed: number; aborted: boolean };

export const reasonOf = (e: unknown): string =>
  e instanceof DOMException && (e.name === 'TimeoutError' || e.name === 'AbortError') ? 'timeout' : 'network_error';

export async function syncPendingCards(d: SyncDeps, limit = 100): Promise<SyncResult> {
  const res: SyncResult = { claimed: 0, synced: 0, not_in_wallet: 0, failed: 0, aborted: false };
  const claims = await d.claim(limit);
  res.claimed = claims.length;
  for (const cl of claims) {
    let status: number;
    try {
      const c = await d.loadCustomer(cl.id);
      if (!c) { await d.done(cl.id, cl.version, 'customer_missing'); continue; }
      status = (await d.patch(c)).status;
    } catch (e) {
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
