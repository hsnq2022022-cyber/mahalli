// deno test supabase/functions/wallet/campaigns_test.ts
// A simulated delivery provider and an in-memory copy of the SQL state machine (claim / next batch / record /
// finish). The real SQL functions are tested against Postgres in supabase/tests/ops_reliability.sh.
import { runCampaigns, runStatus, type CampaignDeps, type DeliveryResult } from './campaigns.ts';
import { AuthError, syncPendingCards } from './wallet_sync.ts';

const eq = (a: unknown, b: unknown, msg = '') => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
};

type D = { status: string; attempts: number };
function fakeDb(recipients: string[], campaigns = ['c1']) {
  const camps = new Map(campaigns.map((id) => [id, { status: 'scheduled', leased: false, attempts: 0 }]));
  const del = new Map(campaigns.map((id) => [id, new Map<string, D>(recipients.map((r) => [r, { status: 'pending', attempts: 0 }]))]));
  const delivered: string[] = [];   // every message the provider accepted: duplicates show up here
  const db = {
    camps, del, delivered,
    claim: async () => [...camps].filter(([, c]) => c.status === 'scheduled' || (c.status === 'sending' && !c.leased))
      .map(([id, c]) => {
        c.attempts++; c.leased = true;
        for (const d of del.get(id)!.values()) if (d.status === 'sending') d.status = 'unknown';   // resumed: in flight -> unknown
        const resumed = c.status === 'sending'; c.status = 'sending';
        return { id, business_id: 'b', text: 'hi', resumed };
      }),
    header: async () => 'Shop',
    nextBatch: async (cid: string, n: number) => [...del.get(cid)!].filter(([, d]) => d.status === 'pending').slice(0, n)
      .map(([r, d]) => { d.status = 'sending'; d.attempts++; return { customer_id: r, code: 'M-' + r }; }),
    record: async (cid: string, rs: DeliveryResult[]) => {
      for (const r of rs) {
        const d = del.get(cid)!.get(r.c)!;
        if (['sent', 'not_in_wallet', 'failed', 'unknown'].includes(r.o)) d.status = r.o;
        else if (r.o === 'retry') d.status = d.attempts >= 3 ? 'failed' : 'pending';
        else if (r.o === 'release') { d.status = 'pending'; d.attempts--; }
      }
    },
    finish: async (cid: string, release: boolean) => {
      const c = camps.get(cid)!; const ds = [...del.get(cid)!.values()];
      if (ds.some((d) => d.status === 'pending' || d.status === 'sending')) {   // never close with unsent recipients
        for (const d of ds) if (d.status === 'sending') d.status = 'unknown';
        c.leased = false; if (release) c.attempts--; return 'sending';
      }
      const bad = ds.some((d) => d.status === 'failed' || d.status === 'unknown');
      c.leased = false; c.status = !bad || ds.some((d) => d.status === 'sent') ? 'sent' : 'failed';
      return bad ? 'partial' : 'complete';
    },
  };
  return db;
}
const deps = (db: ReturnType<typeof fakeDb>, send: CampaignDeps['send'], deadline = () => false): CampaignDeps =>
  ({ ...db, send, deadline, batchSize: 2 });
const statuses = (db: ReturnType<typeof fakeDb>, cid = 'c1') => Object.fromEntries([...db.del.get(cid)!].map(([r, d]) => [r, d.status]));
const okSender = (db: ReturnType<typeof fakeDb>) => async (r: { customer_id: string }) => { db.delivered.push(r.customer_id); return { status: 200 }; };

Deno.test('all delivered -> campaign sent, every recipient once', async () => {
  const db = fakeDb(['a', 'b', 'c']);
  const r = await runCampaigns(deps(db, okSender(db)));
  eq([r.sent, r.finished, db.camps.get('c1')!.status, db.delivered.sort()], [3, 1, 'sent', ['a', 'b', 'c']]);
});

Deno.test('404 (card never saved) is settled, not retried', async () => {
  const db = fakeDb(['a', 'b']);
  await runCampaigns(deps(db, async (r) => ({ status: r.customer_id === 'a' ? 404 : 200 })));
  eq(statuses(db), { a: 'not_in_wallet', b: 'sent' });
});

Deno.test('Google 503 / 429 (nothing delivered) -> retried, at most 3 attempts per recipient, then failed', async () => {
  for (const code of [503, 429]) {
    const db = fakeDb(['a']); let calls = 0;
    const r = await runCampaigns(deps(db, async () => { calls++; return { status: code }; }));
    eq([calls, statuses(db), db.camps.get('c1')!.status, runStatus(r, { failed: 0 })], [3, { a: 'failed' }, 'failed', 'partial']);
  }
});

Deno.test('Google 500 / 502 / 504 (it may have been processed) -> unknown at once, NEVER resent', async () => {
  for (const code of [500, 502, 504]) {
    const db = fakeDb(['a', 'b']); let calls = 0;
    await runCampaigns(deps(db, async (r) => { calls++; db.delivered.push(r.customer_id); return { status: code }; }));
    eq([calls, statuses(db)], [2, { a: 'unknown', b: 'unknown' }], 'HTTP ' + code);
    // a second run, or a manual resume of the campaign, still sends nothing
    Object.assign(db.camps.get('c1')!, { status: 'sending', leased: false });
    await runCampaigns(deps(db, okSender(db)));
    eq(db.delivered.length, 2, 'HTTP ' + code + ' resent');
  }
});

Deno.test('a worker that lost its lease finishes: untouched recipients stay pending, nobody is marked failed', async () => {
  const db = fakeDb(['a', 'b', 'c']);
  // nextBatch returns nothing (lease lost) although two recipients were never attempted
  const r = await runCampaigns({ ...deps(db, okSender(db)), nextBatch: async (cid, n) => (db.delivered.length ? [] : await db.nextBatch(cid, 1)) });
  eq(statuses(db), { a: 'sent', b: 'pending', c: 'pending' });
  eq([db.camps.get('c1')!.status, r.released, r.finished], ['sending', 1, 0]);
  // the next run continues with exactly the two remaining
  await runCampaigns(deps(db, okSender(db)));
  eq([statuses(db), db.delivered.sort()], [{ a: 'sent', b: 'sent', c: 'sent' }, ['a', 'b', 'c']]);
});

Deno.test('timeout -> unknown, never sent again (no duplicate notification)', async () => {
  const db = fakeDb(['a', 'b']);
  await runCampaigns(deps(db, async (r) => {
    if (r.customer_id === 'a') { db.delivered.push('a'); throw new DOMException('t', 'TimeoutError'); }   // Google got it, answer lost
    db.delivered.push(r.customer_id); return { status: 200 };
  }));
  eq(statuses(db), { a: 'unknown', b: 'sent' });
  db.camps.get('c1')!.status = 'sending'; db.camps.get('c1')!.leased = false;   // even if someone resumes it
  await runCampaigns(deps(db, okSender(db)));
  eq(db.delivered.filter((x) => x === 'a').length, 1);
});

Deno.test('worker killed mid-batch -> next run resumes: in-flight become unknown, pending continue, nobody twice', async () => {
  const db = fakeDb(['a', 'b', 'c', 'd']);
  // state a killed worker leaves behind: batch a,b handed to Google (both reached the customer), no result recorded,
  // c,d still pending, lease expired
  const ds = db.del.get('c1')!;
  ds.get('a')!.status = 'sending'; ds.get('b')!.status = 'sending'; ds.get('a')!.attempts = 1; ds.get('b')!.attempts = 1;
  Object.assign(db.camps.get('c1')!, { status: 'sending', leased: false, attempts: 1 });
  db.delivered.push('a', 'b');
  const r = await runCampaigns(deps(db, okSender(db)));
  eq(statuses(db), { a: 'unknown', b: 'unknown', c: 'sent', d: 'sent' });
  eq(db.delivered.sort(), ['a', 'b', 'c', 'd']);   // nobody received it twice
  eq([r.finished, db.camps.get('c1')!.status], [1, 'sent']);
});

Deno.test('credentials refused (403 / AuthError) -> nothing marked failed, campaign handed back, run stops', async () => {
  for (const send of [async () => ({ status: 403 }), () => Promise.reject(new AuthError('google_token_refused'))]) {
    const db = fakeDb(['a', 'b'], ['c1', 'c2']);
    const r = await runCampaigns(deps(db, send as CampaignDeps['send']));
    eq([r.auth_error, statuses(db, 'c1'), statuses(db, 'c2')], [true, { a: 'pending', b: 'pending' }, { a: 'pending', b: 'pending' }]);
    eq([db.camps.get('c1')!.status, db.camps.get('c1')!.leased, db.camps.get('c1')!.attempts], ['sending', false, 0]);
    // credentials fixed: the next run delivers everything exactly once
    const r2 = await runCampaigns(deps(db, okSender(db)));
    eq([r2.sent, db.delivered.sort()], [4, ['a', 'a', 'b', 'b']]);
  }
});

Deno.test('time budget -> stops between batches, campaign resumable at once, no attempt spent', async () => {
  const db = fakeDb(['a', 'b', 'c', 'd', 'e']);
  let batches = 0;
  const r = await runCampaigns({ ...deps(db, okSender(db)), deadline: () => batches >= 1,
    nextBatch: async (cid, n) => { batches++; return await db.nextBatch(cid, n); } });
  eq([r.deadline, r.released, db.camps.get('c1')!.attempts, statuses(db)], [true, 1, 0, { a: 'sent', b: 'sent', c: 'pending', d: 'pending', e: 'pending' }]);
  await runCampaigns(deps(db, okSender(db)));
  eq([db.camps.get('c1')!.status, db.delivered.sort()], ['sent', ['a', 'b', 'c', 'd', 'e']]);
});

Deno.test('database error mid-campaign -> handed back, counted as error, other campaigns continue', async () => {
  const db = fakeDb(['a'], ['c1', 'c2']);
  const r = await runCampaigns({ ...deps(db, okSender(db)),
    record: async (cid, rs) => { if (cid === 'c1') throw new Error('db down'); await db.record(cid, rs); } });
  eq([r.errors, statuses(db, 'c1'), db.camps.get('c2')!.status], [1, { a: 'unknown' }, 'sent']);
});

Deno.test('wallet sync with no time left does not even take leases', async () => {
  let claimed = false;
  const r = await syncPendingCards({ claim: async () => { claimed = true; return []; }, loadCustomer: async () => ({}), patch: async () => ({ status: 200 }),
    done: async () => {}, failed: async () => {}, deadline: () => true });
  eq([claimed, r.deadline, r.claimed], [false, true, 0]);
});

Deno.test('wallet sync stops at the time budget and gives the rest back', async () => {
  const done: string[] = [], released: string[] = [];
  let i = 0;
  const r = await syncPendingCards({
    claim: async () => [{ id: 'a', version: 1 }, { id: 'b', version: 1 }, { id: 'c', version: 1 }],
    loadCustomer: async (id) => ({ id }), patch: async () => ({ status: 200 }),
    done: async (id) => { done.push(id); }, failed: async () => {}, release: async (id) => { released.push(id); },
    deadline: () => i++ >= 2,   // call 1 = before claiming, call 2 = before card a, call 3 = before card b
  });
  eq([r.synced, r.deadline, done, released], [1, true, ['a'], ['b', 'c']]);
});

Deno.test('run status: ok / partial / failed are reported truthfully', () => {
  const c0 = { claimed: 0, finished: 0, incomplete: 0, released: 0, errors: 0, sent: 0, not_in_wallet: 0, failed: 0, retried: 0, unknown: 0 };
  const w0 = { claimed: 0, synced: 0, not_in_wallet: 0, failed: 0, aborted: false };
  eq(runStatus(c0, w0), 'ok');
  eq(runStatus({ ...c0, unknown: 1 }, w0), 'partial');
  eq(runStatus({ ...c0, deadline: true, released: 1 }, { ...w0, deadline: true }), 'ok');   // stopping at the time budget is progress, not a failure
  eq(runStatus({ ...c0, finished: 1, incomplete: 1 }, w0), 'partial');
  eq(runStatus({ ...c0, auth_error: true }, w0), 'partial');
  eq(runStatus(c0, { ...w0, aborted: true }), 'partial');
  eq(runStatus({ error: 'campaigns_unavailable' }, w0), 'partial');
  eq(runStatus({ error: 'x' }, { error: 'y' }), 'failed');
});
