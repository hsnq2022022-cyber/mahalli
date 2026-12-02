// deno test supabase/functions/wallet/wallet_sync_test.ts
import { AuthError, syncPendingCards, type SyncDeps } from './wallet_sync.ts';

const assertEquals = (a: unknown, b: unknown, msg = '') => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
};

// an in-memory stand-in for the three SQL functions (same rules: lease, version check, backoff kept as "pending")
function fakeDb(ids: string[]) {
  const rows = new Map(ids.map((id) => [id, { dirty: true, version: 1, attempts: 0, error: null as string | null, leased: false }]));
  const log: string[] = [];
  return {
    rows, log,
    release: async (id: string) => { rows.get(id)!.leased = false; log.push(`release ${id}`); },
    claim: async (n: number) => [...rows].filter(([, r]) => r.dirty && !r.leased).slice(0, n).map(([id, r]) => { r.leased = true; return { id, version: r.version }; }),
    done: async (id: string, v: number, note: string | null) => { const r = rows.get(id)!; if (r.version === v) r.dirty = false; r.attempts = 0; r.error = note; r.leased = false; log.push(`done ${id}`); },
    failed: async (id: string, why: string) => { const r = rows.get(id)!; r.attempts++; r.error = why; r.leased = false; log.push(`failed ${id} ${why}`); },
    loadCustomer: async (id: string) => ({ id }),
  };
}
const deps = (db: ReturnType<typeof fakeDb>, patch: SyncDeps['patch']): SyncDeps => ({ ...db, patch });

Deno.test('1. Google accepts the update -> pending cleared', async () => {
  const db = fakeDb(['a', 'b']);
  const r = await syncPendingCards(deps(db, async () => ({ status: 200 })));
  assertEquals([r.synced, db.rows.get('a')!.dirty, db.rows.get('b')!.dirty], [2, false, false]);
});

Deno.test('2. Google returns an error -> stays pending, attempt counted', async () => {
  const db = fakeDb(['a']);
  const r = await syncPendingCards(deps(db, async () => ({ status: 500 })));
  assertEquals([r.failed, db.rows.get('a')!.dirty, db.rows.get('a')!.attempts, db.rows.get('a')!.error], [1, true, 1, 'HTTP 500']);
});

Deno.test('3. network timeout -> stays pending as "timeout"', async () => {
  const db = fakeDb(['a']);
  await syncPendingCards(deps(db, () => Promise.reject(new DOMException('t', 'TimeoutError'))));
  assertEquals([db.rows.get('a')!.dirty, db.rows.get('a')!.error], [true, 'timeout']);
});

Deno.test('5. the same card is retried and eventually succeeds', async () => {
  const db = fakeDb(['a']);
  let calls = 0;
  const patch = async () => ({ status: ++calls < 3 ? 503 : 200 });
  for (let i = 0; i < 3; i++) await syncPendingCards(deps(db, patch));
  assertEquals([calls, db.rows.get('a')!.dirty, db.rows.get('a')!.attempts], [3, false, 0]);
});

Deno.test('7/8. a change during the Google call keeps the card pending (version check)', async () => {
  const db = fakeDb(['a']);
  await syncPendingCards(deps(db, async () => { db.rows.get('a')!.version++; return { status: 200 }; }));
  assertEquals(db.rows.get('a')!.dirty, true);
  await syncPendingCards(deps(db, async () => ({ status: 200 })));
  assertEquals(db.rows.get('a')!.dirty, false);
});

Deno.test('repeating a successful update is harmless (PATCH is idempotent, no new object)', async () => {
  const db = fakeDb(['a']);
  const calls: string[] = [];
  const patch = async (c: Record<string, unknown>) => { calls.push(`PATCH ${c.id}`); return { status: 200 }; };
  await syncPendingCards(deps(db, patch)); db.rows.get('a')!.dirty = true; await syncPendingCards(deps(db, patch));
  assertEquals(calls, ['PATCH a', 'PATCH a']);
});

Deno.test('9. customer never saved the card (404) -> settled with a note, not retried forever', async () => {
  const db = fakeDb(['a']);
  const r = await syncPendingCards(deps(db, async () => ({ status: 404 })));
  assertEquals([r.not_in_wallet, db.rows.get('a')!.dirty, db.rows.get('a')!.error], [1, false, 'not_in_wallet']);
});

Deno.test('10. credentials/permissions refused (403) -> stop, nothing lost', async () => {
  const db = fakeDb(['a', 'b', 'c']);
  const r = await syncPendingCards(deps(db, async () => ({ status: 403 })));
  assertEquals([r.aborted, r.failed], [true, 1]);
  assertEquals([...db.rows.values()].map((x) => x.dirty), [true, true, true]);
});

Deno.test('a failure on one card does not stop the others', async () => {
  const db = fakeDb(['a', 'b']);
  await syncPendingCards(deps(db, async (c) => ({ status: c.id === 'a' ? 500 : 200 })));
  assertEquals([db.rows.get('a')!.dirty, db.rows.get('b')!.dirty], [true, false]);
});

Deno.test('token refused before any card request (preflight) -> nothing claimed, no attempt counted', async () => {
  const db = fakeDb(['a', 'b']);
  let claimed = false; const claim = db.claim;
  const r = await syncPendingCards({ ...deps(db, async () => ({ status: 200 })), claim: async (n) => { claimed = true; return claim(n); },
    preflight: () => Promise.reject(new AuthError('google_token_refused')) });
  assertEquals([r.aborted, r.auth_error, r.claimed, claimed], [true, true, 0, false]);
  assertEquals([...db.rows.values()].map((x) => [x.dirty, x.attempts, x.leased]), [[true, 0, false], [true, 0, false]]);
});

Deno.test('token lost mid-run -> remaining cards released, no attempt counted for any of them', async () => {
  const db = fakeDb(['a', 'b', 'c']);
  let n = 0;
  const r = await syncPendingCards(deps(db, () => (++n === 1 ? Promise.resolve({ status: 200 }) : Promise.reject(new AuthError()))));
  assertEquals([r.synced, r.aborted, r.auth_error], [1, true, true]);
  assertEquals([db.rows.get('a')!.dirty, db.rows.get('b')!.attempts, db.rows.get('c')!.attempts], [false, 0, 0]);
  assertEquals([db.rows.get('b')!.leased, db.rows.get('c')!.leased], [false, false]);
});

Deno.test('a customer-specific transient failure still counts an attempt (normal retry kept)', async () => {
  const db = fakeDb(['a']);
  await syncPendingCards({ ...deps(db, () => Promise.reject(new TypeError('connection reset'))), preflight: async () => {} });
  assertEquals([db.rows.get('a')!.dirty, db.rows.get('a')!.attempts, db.rows.get('a')!.error], [true, 1, 'network_error']);
});
