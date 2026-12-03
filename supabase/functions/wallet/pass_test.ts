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
  eq(o.textModulesData.length, 4, 'well under the 10-module limit');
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
