// deno test supabase/functions/join/
import { decide, verifyTurnstile } from './captcha.ts';
import { clientIp, validJoin } from './validate.ts';

const eq = (a: unknown, b: unknown, msg = '') => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
};
// a fake siteverify: single-use tokens, like Cloudflare's
function fakeCloudflare(opts: { valid?: string[]; hostname?: string; action?: string; status?: number; secret?: string } = {}) {
  const used = new Set<string>();
  const seen: URLSearchParams[] = [];
  const fn = ((_url: string | URL | Request, init?: RequestInit) => Promise.resolve((() => {
    const form = init!.body as URLSearchParams;
    seen.push(form);
    if (opts.status) return new Response('oops', { status: opts.status });
    if (form.get('secret') !== (opts.secret ?? 'sk')) return Response.json({ success: false, 'error-codes': ['invalid-input-secret'] });
    const tok = form.get('response')!;
    if (!(opts.valid ?? ['good']).includes(tok)) return Response.json({ success: false, 'error-codes': ['invalid-input-response'] });
    if (used.has(tok) || tok === 'old') return Response.json({ success: false, 'error-codes': ['timeout-or-duplicate'] });
    used.add(tok);
    return Response.json({ success: true, hostname: opts.hostname ?? 'shop.example', action: opts.action ?? 'join' });
  })())) as typeof fetch;
  return { fn, seen };
}
const base = { secret: 'sk', expectedHostname: 'shop.example', expectedAction: 'join' };

Deno.test('valid token -> ok, normal limits', async () => {
  const cf = fakeCloudflare();
  const r = await verifyTurnstile({ ...base, token: 'good', remoteIp: '1.2.3.4', fetchFn: cf.fn });
  eq(r, { ok: true }); eq(decide(r), { allow: true, strict: false });
  eq(cf.seen[0].get('remoteip'), '1.2.3.4');
});
Deno.test('invalid token -> refused', async () => {
  const r = await verifyTurnstile({ ...base, token: 'forged', fetchFn: fakeCloudflare().fn });
  eq(r, { ok: false, reason: 'invalid' }); eq(decide(r), { allow: false, strict: false, code: 'captcha_invalid', status: 403 });
});
Deno.test('expired token -> refused', async () => {
  const r = await verifyTurnstile({ ...base, token: 'old', fetchFn: fakeCloudflare({ valid: ['good', 'old'] }).fn });
  eq(r, { ok: false, reason: 'expired_or_replayed' }); eq(decide(r).allow, false);
});
Deno.test('replayed token -> second use refused', async () => {
  const cf = fakeCloudflare();
  eq((await verifyTurnstile({ ...base, token: 'good', fetchFn: cf.fn })).ok, true);
  eq(await verifyTurnstile({ ...base, token: 'good', fetchFn: cf.fn }), { ok: false, reason: 'expired_or_replayed' });
});
Deno.test('missing / empty / non-string / oversized token -> refused without calling Cloudflare', async () => {
  const cf = fakeCloudflare();
  for (const token of [undefined, '', '   ', 42, { x: 1 }]) eq(await verifyTurnstile({ ...base, token, fetchFn: cf.fn }), { ok: false, reason: 'missing' });
  eq(await verifyTurnstile({ ...base, token: 'x'.repeat(3000), fetchFn: cf.fn }), { ok: false, reason: 'invalid' });
  eq(cf.seen.length, 0);
});
Deno.test('token for another site or another action -> refused', async () => {
  eq(await verifyTurnstile({ ...base, token: 'good', fetchFn: fakeCloudflare({ hostname: 'evil.example' }).fn }), { ok: false, reason: 'wrong_hostname' });
  eq(await verifyTurnstile({ ...base, token: 'good', fetchFn: fakeCloudflare({ action: 'login' }).fn }), { ok: false, reason: 'wrong_action' });
});
Deno.test('provider outage / timeout / network error -> allowed, but only under the STRICT per-IP limit', async () => {
  const cases = [
    await verifyTurnstile({ ...base, token: 'good', fetchFn: fakeCloudflare({ status: 503 }).fn }),
    await verifyTurnstile({ ...base, token: 'good', fetchFn: (() => Promise.reject(new DOMException('t', 'TimeoutError'))) as typeof fetch }),
    await verifyTurnstile({ ...base, token: 'good', fetchFn: (() => Promise.reject(new TypeError('dns'))) as typeof fetch }),
  ];
  eq(cases.map((c) => !c.ok && c.reason === 'unavailable' ? c.detail : 'x'), ['provider_error', 'timeout', 'network']);
  for (const c of cases) eq(decide(c), { allow: true, strict: true });
});
Deno.test('OUR misconfiguration (no secret / rejected secret) -> refused with 503, never silently open', async () => {
  const cases = [
    await verifyTurnstile({ ...base, secret: undefined, token: 'good', fetchFn: fakeCloudflare().fn }),
    await verifyTurnstile({ ...base, secret: 'wrong', token: 'good', fetchFn: fakeCloudflare().fn }),
  ];
  eq(cases.map((c) => !c.ok && c.reason === 'unavailable' ? c.detail : 'x'), ['no_secret', 'misconfigured']);
  for (const c of cases) eq(decide(c), { allow: false, strict: false, code: 'captcha_unavailable', status: 503 });
});
Deno.test('results never contain the token or the secret (safe to log)', async () => {
  const outs = [await verifyTurnstile({ ...base, token: 'good', fetchFn: fakeCloudflare().fn }),
    await verifyTurnstile({ ...base, token: 'forged-token-123', fetchFn: fakeCloudflare().fn })];
  for (const o of outs) { const s = JSON.stringify(o); if (s.includes('forged-token-123') || s.includes('sk')) throw new Error('leak: ' + s); }
});

Deno.test('request validation mirrors the database rules', () => {
  const ok = { slug: 'milano', first: 'Ali', last: '', phone: '0770 123 4567', cc: 'IQ', password: 'secret123' };
  eq(validJoin(ok)?.slug, 'milano');
  eq(validJoin({ ...ok, birthday: '1990-05-01' })?.birthday, '1990-05-01');
  for (const bad of [null, [], 'x', { ...ok, slug: 'a b' }, { ...ok, first: '  ' }, { ...ok, cc: 'iq' }, { ...ok, password: 'short' },
    { ...ok, first: 'x'.repeat(31) }, { ...ok, birthday: 'yesterday' }, { ...ok, phone: 5 }]) eq(validJoin(bad), null, JSON.stringify(bad));
});
Deno.test('client ip comes from the edge headers and is sanity-checked', () => {
  eq(clientIp(new Headers({ 'cf-connecting-ip': '5.6.7.8', 'x-real-ip': '9.9.9.9' })), '5.6.7.8');
  eq(clientIp(new Headers({ 'cf-connecting-ip': '2001:db8::1' })), '2001:db8::1');
  // headers a client could set itself are never used
  eq(clientIp(new Headers({ 'x-real-ip': '9.9.9.9' })), null);
  eq(clientIp(new Headers({ 'x-forwarded-for': '9.9.9.9, 8.8.8.8' })), null);
  eq(clientIp(new Headers({ 'cf-connecting-ip': '<script>' })), null);
  eq(clientIp(new Headers()), null);
});
