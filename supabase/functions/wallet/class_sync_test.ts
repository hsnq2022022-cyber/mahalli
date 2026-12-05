// deno test supabase/functions/wallet/class_sync_test.ts
import { buildClass, CARD_ROWS, ClassSyncError, ensureClass, type Fetcher, googleReason, REVIEW_STATUS } from './class_sync.ts';
import { buildObject, classIdOf } from './pass.ts';

const eq = (a: unknown, b: unknown, msg = '') => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
};
const ISSUER = '3388000000012345678';
const SITE = 'https://example.test/mahalli';
const biz = { id: '11111111-2222-3333-4444-555555555555', name: 'قهوة ميلانو', country: 'IQ' };
const design = { bg: '#6b4a2e', logo_url: 'https://cdn.example.test/logos/milano.png' };
const ID = classIdOf(ISSUER, biz.id);
const APPROVED_ERR = JSON.stringify({ error: { code: 400, message: 'Invalid review status "APPROVED". Use "UNDER_REVIEW" instead.' } });

// a fake Google: records every call and answers from a script (one status per call)
function google(script: { status: number; body?: string }[]) {
  const calls: { method: string; path: string; body: any }[] = [];
  const fetcher: Fetcher = (method, path, body) => {
    calls.push({ method, path, body: JSON.parse(JSON.stringify(body)) });
    const r = script.shift() ?? { status: 500 };
    return Promise.resolve({ status: r.status, text: () => Promise.resolve(r.body ?? '') });
  };
  return { calls, fetcher };
}
const rejects = async (p: Promise<unknown>) => { try { await p; } catch (e) { return e; } throw new Error('expected a rejection'); };

Deno.test('1. class carries design, names and UNDER_REVIEW', () => {
  const c = buildClass(ID, biz, design, SITE);
  eq(c.id, ID);
  eq([c.issuerName, c.programName, c.hexBackgroundColor, c.countryCode], ['قهوة ميلانو', 'قهوة ميلانو', '#6b4a2e', 'IQ']);
  eq(c.programLogo.sourceUri.uri, design.logo_url);
  eq(c.reviewStatus, 'UNDER_REVIEW'); eq(REVIEW_STATUS, 'UNDER_REVIEW');
});

Deno.test('2. no logo: falls back to the site icon', () => {
  eq(buildClass(ID, biz, { bg: '#000000', logo_url: null }, SITE).programLogo.sourceUri.uri, `${SITE}/icon-512.png`);
});

Deno.test('3. new business: one POST, class created with UNDER_REVIEW', async () => {
  const g = google([{ status: 200 }]);
  eq(await ensureClass(g.fetcher, buildClass(ID, biz, design, SITE), true), { result: 'created', template: 'applied' });
  eq(g.calls.map((c) => [c.method, c.path]), [['POST', 'loyaltyClass']]);
  eq(g.calls[0].body.reviewStatus, 'UNDER_REVIEW');
});

Deno.test('4. regression: an existing (approved) class is PATCHed WITH reviewStatus UNDER_REVIEW', async () => {
  // Google refuses a PATCH without the field once the class is APPROVED; the fake enforces exactly that rule
  const calls: any[] = [];
  const fetcher: Fetcher = (method, path, body: any) => {
    calls.push({ method, path, body });
    if (method === 'POST') return Promise.resolve({ status: 409, text: () => Promise.resolve('') });
    const ok = body?.reviewStatus === 'UNDER_REVIEW';
    return Promise.resolve({ status: ok ? 200 : 400, text: () => Promise.resolve(ok ? '' : APPROVED_ERR) });
  };
  const newDesign = { bg: '#123456', logo_url: 'https://cdn.example.test/logos/new.png' };
  eq(await ensureClass(fetcher, buildClass(ID, biz, newDesign, SITE), true), { result: 'updated', template: 'applied' });
  eq(calls.map((c) => [c.method, c.path]), [['POST', 'loyaltyClass'], ['PATCH', `loyaltyClass/${ID}`]]);
  eq([calls[1].body.hexBackgroundColor, calls[1].body.programLogo.sourceUri.uri], ['#123456', newDesign.logo_url]);
});

Deno.test('5. the old request shape (no reviewStatus) is what Google refused', async () => {
  const { reviewStatus: _drop, classTemplateInfo: _t, ...old } = buildClass(ID, biz, design, SITE);
  const g = google([{ status: 409 }, { status: 400, body: APPROVED_ERR }]);
  const e = await rejects(ensureClass(g.fetcher, { ...old }, true)) as ClassSyncError;
  if (!(e instanceof ClassSyncError)) throw new Error('expected ClassSyncError');
  eq([e.step, e.status], ['update', 400]);
  eq(e.reason, 'Invalid review status "APPROVED". Use "UNDER_REVIEW" instead.');
});

Deno.test('6. public save-link never rewrites an existing class', async () => {
  const g = google([{ status: 409 }]);
  eq(await ensureClass(g.fetcher, buildClass(ID, biz, design, SITE), false), { result: 'exists', template: 'none' });
  eq(g.calls.length, 1);
});

Deno.test('7. failures are typed and carry only Google\'s short message', async () => {
  const g = google([{ status: 403, body: JSON.stringify({ error: { code: 403, message: 'The caller does not have permission' } }) }]);
  const e = await rejects(ensureClass(g.fetcher, buildClass(ID, biz, design, SITE), true)) as ClassSyncError;
  eq([e.step, e.status, e.reason], ['create', 403, 'The caller does not have permission']);
  eq(e.message, 'class create: HTTP 403 The caller does not have permission');
  const g2 = google([{ status: 409 }, { status: 503, body: '<html>down</html>' }]);
  const e2 = await rejects(ensureClass(g2.fetcher, buildClass(ID, biz, design, SITE), true)) as ClassSyncError;
  eq([e2.step, e2.status, e2.reason, e2.message], ['update', 503, '', 'class update: HTTP 503']);
});

Deno.test('8. googleReason: bounded, single line, empty for non-JSON', () => {
  eq(googleReason('not json'), '');
  eq(googleReason(JSON.stringify({ error: { message: 'a\n  b' } })), 'a b');
  eq(googleReason(JSON.stringify({ error: { message: 'x'.repeat(500) } })).length, 200);
});

Deno.test('9. design fields live on the class only, so a class update reaches every saved card', () => {
  const obj = buildObject({ code: 'M-ABCDEFGH', first_name: 'a', last_name: 'b', balance: 1, rewards: 0 },
    { biz, program: { type: 'stamps', required: 8 }, branches: [], design }, { issuer: ISSUER });
  for (const k of ['hexBackgroundColor', 'programLogo', 'programName', 'issuerName', 'reviewStatus']) {
    if (k in obj) throw new Error(`object must not override class field ${k}`);
  }
  eq(obj.classId, ID);
});

Deno.test('10. card template: two rows (customer | balance, then next reward), every path names a text module of the pass', () => {
  const c = buildClass(ID, biz, design, SITE);
  eq(c.classTemplateInfo.cardTemplateOverride.cardRowTemplateInfos.length, 2);
  const paths = JSON.stringify(CARD_ROWS).match(/object\.textModulesData\['[a-z]+'\]/g);
  eq(paths, ["object.textModulesData['customer']", "object.textModulesData['balance']", "object.textModulesData['next']"]);
  const obj = buildObject({ code: 'M-ABCDEFGH', first_name: 'علي', last_name: 'حسن', balance: 3, rewards: 0 },
    { biz, program: { type: 'stamps', required: 8 }, branches: [], design }, { issuer: ISSUER });
  const mods = new Map(obj.textModulesData.map((m: any) => [m.id, m.body]));
  eq([mods.get('customer'), mods.get('balance'), mods.get('next')], ['علي حسن', '3/8', '5 متبقية']);
  for (const r of CARD_ROWS) eq(Object.keys(r).length, 1, 'exactly one of oneItem / twoItems / threeItems');
});

Deno.test('11. Google refuses the template (400): the class is saved once more without it, on create and on update', async () => {
  const seen: any[] = [];
  const strict: Fetcher = (method, path, body: any) => {
    seen.push({ method, hasTemplate: 'classTemplateInfo' in body });
    if (body.classTemplateInfo) return Promise.resolve({ status: 400, text: () => Promise.resolve('{"error":{"message":"bad template"}}') });
    return Promise.resolve({ status: method === 'POST' ? 200 : 200, text: () => Promise.resolve('') });
  };
  eq(await ensureClass(strict, buildClass(ID, biz, design, SITE), true), { result: 'created', template: 'rejected' });
  eq(seen, [{ method: 'POST', hasTemplate: true }, { method: 'POST', hasTemplate: false }]);
  seen.length = 0;
  const existing: Fetcher = (method, path, body: any) => {
    seen.push({ method, hasTemplate: 'classTemplateInfo' in body });
    if (method === 'POST') return Promise.resolve({ status: 409, text: () => Promise.resolve('') });
    return Promise.resolve({ status: body.classTemplateInfo ? 400 : 200, text: () => Promise.resolve('') });
  };
  eq(await ensureClass(existing, buildClass(ID, biz, design, SITE), true), { result: 'updated', template: 'rejected' });
  eq(seen.map((x) => `${x.method}:${x.hasTemplate}`), ['POST:true', 'PATCH:true', 'PATCH:false']);
});

Deno.test('12. a 400 that is not about the template (no template sent) is still an error, never retried', async () => {
  const { classTemplateInfo: _t, ...plain } = buildClass(ID, biz, design, SITE);
  const g = google([{ status: 400, body: '{"error":{"message":"bad colour"}}' }]);
  const e = await rejects(ensureClass(g.fetcher, plain, true)) as ClassSyncError;
  eq([e.step, e.status, e.reason, g.calls.length], ['create', 400, 'bad colour', 1]);
});
