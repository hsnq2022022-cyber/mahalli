// deno test supabase/functions/wallet/pass_test.ts
import { buildObject, classIdOf, messageRequest, NOTIFY_COOLDOWN_MS, objectIdOf, progressBar, shouldNotify, validLocations } from './pass.ts';

const eq = (a: unknown, b: unknown, msg = '') => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
};
const ISSUER = '3388000000012345678';
const bundle = (over: Record<string, unknown> = {}) => ({
  biz: { id: '11111111-2222-3333-4444-555555555555', name: 'قهوة ميلانو' },
  program: { type: 'stamps', required: 8, reward_name: 'قهوة مجانية', ...over },
  branches: [{ lat: 33.31, lng: 44.36 }],
});
const cust = (over: Record<string, unknown> = {}) =>
  ({ code: 'M-ABCDEFGH', first_name: 'علي', last_name: 'حسن', balance: 3, rewards: 0, ...over });
const build = (c = cust(), b = bundle(), o: Record<string, unknown> = {}) => buildObject(c, b, { issuer: ISSUER, ...o });
const mod = (obj: any, id: string) => obj.textModulesData.find((m: any) => m.id === id);

Deno.test('1. identity unchanged: object id, class id, account, barcode', () => {
  const o = build();
  eq(o.id, `${ISSUER}.M-ABCDEFGH`); eq(o.id, objectIdOf(ISSUER, 'M-ABCDEFGH'));
  eq(o.classId, `${ISSUER}.mahalli_11111111222233334444555555555555`); eq(o.classId, classIdOf(ISSUER, '11111111-2222-3333-4444-555555555555'));
  eq([o.accountId, o.accountName, o.state], ['M-ABCDEFGH', 'علي حسن', 'ACTIVE']);
  eq(o.barcode, { type: 'QR_CODE', value: 'M-ABCDEFGH', alternateText: 'M-ABCDEFGH' });
});

Deno.test('2. balances: stamps keep the "n/N" string, points keep the integer', () => {
  eq(build().loyaltyPoints.balance, { string: '3/8' });
  eq(build(cust({ balance: 40 }), bundle({ type: 'points', required: 100 })).loyaltyPoints.balance, { int: 40 });
  eq(build().loyaltyPoints.label, 'الأختام');
});

Deno.test('3. progress bar: earned vs total, exact up to 12 slots', () => {
  eq(progressBar(0, 8), '○○○○○○○○'); eq(progressBar(3, 8), '●●●○○○○○'); eq(progressBar(8, 8), '●●●●●●●●');
  eq(progressBar(12, 12), '●'.repeat(12)); eq(progressBar(1, 1), '●');
  eq(progressBar(99, 8), '●●●●●●●●', 'never more filled than required');
  eq(progressBar(-4, 8), '○○○○○○○○');
});

Deno.test('4. progress bar: large programs scale to 10 slots, full only when complete', () => {
  eq(progressBar(0, 100), '○'.repeat(10)); eq(progressBar(50, 100), '●'.repeat(5) + '○'.repeat(5));
  eq(progressBar(99, 100), '●'.repeat(9) + '○'); eq(progressBar(100, 100), '●'.repeat(10));
  eq(progressBar(5, 10000).length, 10);
});

Deno.test('5. pass shows progress, reward count and brand (Arabic default + English)', () => {
  const o = build();
  eq(mod(o, 'progress').body, '●●●○○○○○  3/8');
  eq(mod(o, 'progress').localizedBody.translatedValues[0], { language: 'en', value: '●●●○○○○○  3/8' });
  eq(mod(o, 'next').body, '5 متبقية'); eq(mod(o, 'next').localizedBody.translatedValues[0].value, '5 to go');
  eq(mod(o, 'reward').body, 'قهوة مجانية'); eq(mod(o, 'brand').header, 'محلي · MAHLI');
  eq(o.secondaryLoyaltyPoints.balance, { int: 0 });
  eq(o.loyaltyPoints.localizedLabel.translatedValues[0].value, 'Stamps');
  eq(o.textModulesData.map((m: any) => m.id), ['customer', 'balance', 'progress', 'next', 'reward', 'brand'], 'well under the 10-module limit');
});

Deno.test('6. reward ready: count, expiry date, full bar', () => {
  const o = build(cust({ balance: 0, rewards: 2 }), bundle(), { expiry: '2027-01-15T10:00:00Z' });
  eq(mod(o, 'next').body, '2 مكافأة جاهزة 🎉 · صالحة حتى 2027-01-15');
  eq(mod(o, 'next').localizedBody.translatedValues[0].value, '2 rewards ready 🎉 · valid until 2027-01-15');
  eq(o.secondaryLoyaltyPoints.balance, { int: 2 });
  eq(build(cust({ balance: 0, rewards: 1 })).textModulesData.find((m: any) => m.id === 'next').localizedBody.translatedValues[0].value, '1 reward ready 🎉');
});

Deno.test('7. merchant locations unchanged; an empty list is sent when no branch qualifies (clears stale ones)', () => {
  eq(build().merchantLocations, [{ latitude: 33.31, longitude: 44.36 }]);
  eq(build(cust(), { ...bundle(), branches: [] }).merchantLocations, []);
});

Deno.test('8. notifyPreference only when requested (ephemeral per Google), never on a plain update', () => {
  eq('notifyPreference' in build(), false);
  eq(build(cust(), bundle(), { notify: false }).notifyPreference, undefined);
  eq(build(cust(), bundle(), { notify: true }).notifyPreference, 'NOTIFY_ON_UPDATE');
});

Deno.test('9. building is pure: same input -> same output, input not mutated', () => {
  const c = cust(), b = bundle(), before = JSON.stringify([c, b]);
  eq(build(c, b), build(c, b)); eq(JSON.stringify([c, b]), before);
});

Deno.test('10. notify cooldown: first sync and old syncs notify, a sync within 10 minutes does not', () => {
  const now = Date.parse('2026-12-03T12:00:00Z');
  eq(shouldNotify(null, now), true); eq(shouldNotify(undefined, now), true); eq(shouldNotify('garbage', now), true);
  eq(shouldNotify(new Date(now - 60_000).toISOString(), now), false);
  eq(shouldNotify(new Date(now - NOTIFY_COOLDOWN_MS + 1).toISOString(), now), false);
  eq(shouldNotify(new Date(now - NOTIFY_COOLDOWN_MS).toISOString(), now), true);
});

Deno.test('11. campaign message request: TEXT_AND_NOTIFY, body capped at 180, header untouched', () => {
  const m = messageRequest('قهوة ميلانو', 'x'.repeat(300));
  eq(m.message.messageType, 'TEXT_AND_NOTIFY'); eq(m.message.body.length, 180); eq(m.message.header, 'قهوة ميلانو');
  eq(Object.keys(m), ['message']);
});

const br = (over: Record<string, unknown> = {}) => ({ lat: 33.3, lng: 44.4, active: true, nearby: true, ...over });
const P = (lat: number, lng: number) => ({ latitude: lat, longitude: lng });

Deno.test('12. coordinates are validated before a branch goes on the pass', () => {
  eq(validLocations([br()]), [P(33.3, 44.4)]);
  eq(validLocations([br({ lat: null }), br({ lng: null }), br({ lat: undefined })]), [], 'missing');
  eq(validLocations([br({ lat: 91 }), br({ lat: -90.5 }), br({ lng: 181 }), br({ lng: -180.1 })]), [], 'out of range');
  eq(validLocations([br({ lat: NaN }), br({ lng: Infinity }), br({ lat: '33.3' }), br({ lng: '44' })]), [], 'not finite numbers');
  eq(validLocations([br({ lat: 0, lng: 0 })]), [], '(0,0) placeholder');
  eq(validLocations([br({ lat: 0, lng: 44.4 }), br({ lat: 33.3, lng: 0 })]), [P(0, 44.4), P(33.3, 0)], 'one zero is a real place');
  eq(validLocations([br({ lat: 90, lng: 180 }), br({ lat: -90, lng: -180 })]), [P(90, 180), P(-90, -180)], 'bounds inclusive');
});

Deno.test('13. inactive or nearby-disabled branches are never sent', () => {
  eq(validLocations([br({ nearby: false })]), []);
  eq(validLocations([br({ active: false })]), []);
  eq(validLocations([br({ nearby: false }), br({ lat: 33.4 }), br({ active: false, lat: 33.5 })]), [P(33.4, 44.4)]);
  eq(build(cust(), { ...bundle(), branches: [br({ nearby: false })] }).merchantLocations, []);
});

Deno.test('14. at most 10 distinct locations, in the given order; bad rows do not use up slots', () => {
  const many = [br({ lat: 0, lng: 0 }), br({ lat: 99 }), br(), br(), ...Array.from({ length: 14 }, (_, i) => br({ lat: 30 + i }))];
  const out = validLocations(many);
  eq(out.length, 10); eq(out[0], P(33.3, 44.4), 'duplicate collapsed'); eq(out[1], P(30, 44.4)); eq(out[9], P(38, 44.4));
  eq(validLocations([]), []); eq(validLocations(undefined as any), []);
});

Deno.test('15. a changed branch changes the object (what the sync PATCHes), identity stays the same', () => {
  const before = build(cust(), { ...bundle(), branches: [br()] });
  const moved = build(cust(), { ...bundle(), branches: [br({ lat: 33.5, lng: 44.5 })] });
  const off = build(cust(), { ...bundle(), branches: [br({ nearby: false })] });
  eq(moved.merchantLocations, [P(33.5, 44.5)]); eq(off.merchantLocations, []);
  eq([moved.id, moved.classId, moved.barcode, moved.loyaltyPoints.balance], [before.id, before.classId, before.barcode, before.loyaltyPoints.balance]);
  eq('notifyPreference' in moved, false, 'a location sync never asks Google for a notification');
});

/* ---------- stamp-grid picture (heroImage) ---------- */
const BASE = 'https://kaenadpxynaovsibnjfg.supabase.co/functions/v1/wallet-stamps';
const design = (over: Record<string, unknown> = {}) =>
  ({ shape: 'stamps', bg: '#0f52ba', fg: '#EEF5FB', accent: '#A6C5D7', emoji: '☕', logo_url: null, ...over });
const withDesign = (d = design(), p: Record<string, unknown> = {}) => ({ ...bundle(p), design: d });
const strip = (o: any) => { const { heroImage: _h, ...rest } = o; return rest; };

Deno.test('16. stamp card: heroImage = canonical wallet-stamps URL of the design and the stamp count', () => {
  const o = build(cust({ balance: 3 }), withDesign(), { stampImageBase: BASE });
  eq(o.heroImage.sourceUri.uri, `${BASE}?v=2&i=2615&r=8&n=3&bg=0F52BA&fg=EEF5FB&ac=A6C5D7&d=l`);
  eq(o.heroImage.contentDescription.defaultValue, { language: 'ar', value: 'بطاقة الأختام: 3 من 8' });
  eq(o.heroImage.contentDescription.translatedValues, [{ language: 'en', value: 'Stamp card: 3 of 8' }]);
  eq(o.loyaltyPoints.balance, { string: '3/8' }, 'numeric progress kept');
});

Deno.test('17. the picture adds heroImage and nothing else: every other field is byte-identical', () => {
  for (const c of [cust(), cust({ balance: 0 }), cust({ balance: 7, rewards: 2 })]) {
    const before = build(c, withDesign(), { notify: true, expiry: '2027-01-02T00:00:00Z' });
    const after = build(c, withDesign(), { notify: true, expiry: '2027-01-02T00:00:00Z', stampImageBase: BASE });
    eq('heroImage' in before, false, 'no base URL -> no picture');
    eq(JSON.stringify(strip(after)), JSON.stringify(before));
    eq([after.id, after.classId, after.barcode, after.secondaryLoyaltyPoints, after.notifyPreference],
      [before.id, before.classId, before.barcode, before.secondaryLoyaltyPoints, 'NOTIFY_ON_UPDATE']);
  }
  eq(JSON.stringify(build(cust(), bundle(), { stampImageBase: BASE })), JSON.stringify(build()), 'bundle without design: unchanged');
});

Deno.test('18. no picture for points programs, other card shapes, unknown icons, bad colours or > 20 stamps', () => {
  const none = (b: any, c = cust()) => eq('heroImage' in build(c, b, { stampImageBase: BASE }), false, JSON.stringify(b.program) + JSON.stringify(b.design));
  none(withDesign(design(), { type: 'points', required: 100 }), cust({ balance: 40 }));
  for (const shape of ['balance', 'progress', 'number']) none(withDesign(design({ shape })));
  for (const emoji of ['😀', '', null, '<b>', 'dumbbell2']) none(withDesign(design({ emoji })));
  for (const bg of ['#FFF', 'red', '', null, '#GGGGGG']) none(withDesign(design({ bg })));
  none(withDesign(design({ accent: '0F52BA' })));
  for (const required of [0, 21, 100, 8.5, '8', null]) none(withDesign(design(), { required }));
  none({ ...bundle(), design: null });
});

Deno.test('19. icons: dumbbell and the weight-lifter alias, every website icon; balance clamped, no customer data in the URL', () => {
  const uri = (d: any, c = cust()) => build(c, withDesign(d), { stampImageBase: BASE }).heroImage.sourceUri.uri as string;
  for (const e of ['dumbbell', '🏋️', '🏋']) eq(new URL(uri(design({ emoji: e }))).searchParams.get('i'), 'dumbbell', e);
  eq(new URL(uri(design({ emoji: '✂️' }))).searchParams.get('i'), '2702');
  eq(new URL(uri(design({ emoji: '❤️' }))).searchParams.get('i'), '2764');
  eq(new URL(uri(design(), cust({ balance: 99 }))).searchParams.get('n'), '8', 'clamped to required');
  eq(new URL(uri(design(), cust({ balance: -2 }))).searchParams.get('n'), '0');
  const u = uri(design(), cust({ code: 'M-SECRET123', first_name: 'Zainab', last_name: 'Ali', id: 'c0ffee00-0000-4000-8000-000000000001' }));
  for (const s of ['M-SECRET123', 'Zainab', 'Ali', 'c0ffee00']) eq(u.includes(s), false, `URL leaks ${s}`);
  eq([...new URL(u).searchParams.keys()].join(), 'v,i,r,n,bg,fg,ac,d');
  eq(uri(design(), cust({ balance: 3 })) === uri(design(), cust({ balance: 4 })), false, 'a new stamp -> a new URL');
  eq(uri(design(), cust({ balance: 3, code: 'M-AAAAAAAA' })), uri(design(), cust({ balance: 3, code: 'M-BBBBBBBB' })), 'same picture for every customer');
});

Deno.test('20. direction from businesses.default_lang: ar -> d=r (right-to-left), en / missing / other -> d=l', () => {
  const dir = (lang: unknown) => {
    const b: any = withDesign(); b.biz = { ...b.biz, default_lang: lang };
    return new URL(build(cust(), b, { stampImageBase: BASE }).heroImage.sourceUri.uri).searchParams.get('d');
  };
  eq(dir('ar'), 'r'); eq(dir('en'), 'l'); eq(dir(undefined), 'l'); eq(dir(null), 'l'); eq(dir('AR'), 'l'); eq(dir('fr'), 'l');
  const ar: any = withDesign(); ar.biz = { ...ar.biz, default_lang: 'ar' };
  const en: any = withDesign(); en.biz = { ...en.biz, default_lang: 'en' };
  const oa = build(cust(), ar, { stampImageBase: BASE }), oe = build(cust(), en, { stampImageBase: BASE });
  eq(oa.heroImage.sourceUri.uri.replace('&d=r', '&d=l'), oe.heroImage.sourceUri.uri, 'only d differs');
  eq(JSON.stringify(strip(oa)), JSON.stringify(strip(oe)), 'the language changes nothing else on the pass');
  eq(oa.heroImage.contentDescription, oe.heroImage.contentDescription, 'description already carries ar + en');
});
