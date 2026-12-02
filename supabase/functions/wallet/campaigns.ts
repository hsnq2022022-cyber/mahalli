// Scheduled campaign delivery with per-recipient state (pure logic; database and Google are injected).
// The SQL side (claim_campaigns, campaign_next_batch, campaign_record, campaign_finish) owns the state machine;
// this loop only decides what each Google answer means:
//   2xx            -> sent
//   404            -> not_in_wallet   (the customer never saved the card)
//   429 / 503     -> retry           (Google says "throttled / unavailable": nothing was delivered; pending again,
//                                      at most 3 attempts)
//   other 5xx      -> unknown         (500/502/504: the request may have been processed before the error, and
//                                      addMessage is not idempotent, so it is never resent automatically)
//   401 / 403      -> release + stop  (credentials/permissions: nothing was delivered; the campaign resumes later)
//   other 4xx      -> failed
//   AuthError      -> release + stop  (token refused before the request was made)
//   timeout / network error -> unknown (it may have been delivered: never resent automatically)
// deadline() true -> stop between batches; the campaign is released (resumable at once, no attempt spent).
import { AuthError } from './wallet_sync.ts';

export type CampaignClaim = { id: string; business_id: string; text: string; resumed: boolean };
export type Recipient = { customer_id: string; code: string };
export type Outcome = 'sent' | 'not_in_wallet' | 'failed' | 'retry' | 'unknown' | 'release';
export type DeliveryResult = { c: string; o: Outcome; e?: string };
export type CampaignDeps = {
  claim(limit: number): Promise<CampaignClaim[]>;
  header(businessId: string): Promise<string>;
  nextBatch(campaignId: string, limit: number): Promise<Recipient[]>;
  send(r: Recipient, header: string, text: string): Promise<{ status: number }>;
  record(campaignId: string, results: DeliveryResult[]): Promise<void>;
  finish(campaignId: string, release: boolean, reason: string | null): Promise<string>;
  deadline(): boolean;
  concurrency?: number;
  batchSize?: number;
};
export type CampaignResult = {
  claimed: number; finished: number; incomplete: number; released: number; errors: number;
  sent: number; not_in_wallet: number; failed: number; retried: number; unknown: number;
  auth_error?: boolean; deadline?: boolean;
};

export function outcomeOfStatus(status: number): { o: Outcome; e?: string; auth?: boolean } {
  if (status >= 200 && status < 300) return { o: 'sent' };
  if (status === 404) return { o: 'not_in_wallet' };
  if (status === 401 || status === 403) return { o: 'release', e: `HTTP ${status}`, auth: true };
  if (status === 429 || status === 503) return { o: 'retry', e: `HTTP ${status}` };
  if (status >= 500) return { o: 'unknown', e: `HTTP ${status}` };
  return { o: 'failed', e: `HTTP ${status}` };
}

export function outcomeOfError(e: unknown): { o: Outcome; e: string; auth?: boolean } {
  if (e instanceof AuthError) return { o: 'release', e: 'google_auth', auth: true };
  if (e instanceof DOMException && (e.name === 'TimeoutError' || e.name === 'AbortError')) return { o: 'unknown', e: 'timeout' };
  return { o: 'unknown', e: 'network_error' };
}

async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => { for (let i = next++; i < items.length; i = next++) out[i] = await fn(items[i]); };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(n, items.length)) }, worker));
  return out;
}

export async function runCampaigns(d: CampaignDeps, limit = 5): Promise<CampaignResult> {
  const res: CampaignResult = { claimed: 0, finished: 0, incomplete: 0, released: 0, errors: 0, sent: 0, not_in_wallet: 0, failed: 0, retried: 0, unknown: 0 };
  const claims = await d.claim(limit);
  res.claimed = claims.length;
  let stopAll: 'google_auth' | 'time_budget' | null = null;

  for (const cl of claims) {
    if (!stopAll && d.deadline()) stopAll = 'time_budget';
    if (stopAll) {   // not started: give it back without spending an attempt
      try { await d.finish(cl.id, true, stopAll); res.released++; } catch { res.errors++; }
      continue;
    }
    let stop: 'google_auth' | 'time_budget' | null = null;
    try {
      const header = await d.header(cl.business_id);
      while (!stop) {
        if (d.deadline()) { stop = 'time_budget'; break; }
        const batch = await d.nextBatch(cl.id, d.batchSize ?? 25);
        if (!batch.length) break;
        const results = await pool(batch, d.concurrency ?? 5, async (r): Promise<DeliveryResult & { auth?: boolean }> => {
          try {
            const { status } = await d.send(r, header, cl.text);
            return { c: r.customer_id, ...outcomeOfStatus(status) };
          } catch (e) {
            return { c: r.customer_id, ...outcomeOfError(e) };
          }
        });
        await d.record(cl.id, results.map(({ c, o, e }) => (e ? { c, o, e } : { c, o })));
        for (const r of results) {
          if (r.o === 'sent') res.sent++;
          else if (r.o === 'not_in_wallet') res.not_in_wallet++;
          else if (r.o === 'failed') res.failed++;
          else if (r.o === 'retry') res.retried++;
          else if (r.o === 'unknown') res.unknown++;
        }
        if (results.some((r) => r.auth)) stop = 'google_auth';
      }
      const st = await d.finish(cl.id, stop !== null, stop);
      if (st === 'sending') res.released++;
      else { res.finished++; if (st !== 'complete') res.incomplete++; }   // 'partial': someone did not get it
    } catch {
      // database or unexpected error: hand the campaign back; anything in flight becomes 'unknown' (never resent)
      res.errors++;
      try { await d.finish(cl.id, true, 'worker_error'); } catch { /* lease expires on its own */ }
    }
    if (stop === 'google_auth') { res.auth_error = true; stopAll = 'google_auth'; }
    if (stop === 'time_budget') { res.deadline = true; stopAll = 'time_budget'; }
  }
  return res;
}

// ok      = nothing failed. Stopping at the time budget is NOT a failure: the rest is handed back untouched and
//           continues on the next tick (summary.*.deadline / released show it; 'campaign.stuck' catches no progress).
// partial = something failed or is uncertain: errors, recipients with an unknown or failed outcome, a campaign
//           closed with failures, Google credentials refused, a Wallet batch aborted or with failed cards.
// failed  = neither part could run.
// deno-lint-ignore no-explicit-any
export function runStatus(campaigns: any, wallet: any): 'ok' | 'partial' | 'failed' {
  const cErr = !!campaigns?.error, wErr = !!wallet?.error;
  if (cErr && wErr) return 'failed';
  if (cErr || wErr) return 'partial';
  if (campaigns.errors || campaigns.incomplete || campaigns.failed || campaigns.unknown || campaigns.auth_error) return 'partial';
  if (wallet.failed || wallet.aborted) return 'partial';
  return 'ok';
}
