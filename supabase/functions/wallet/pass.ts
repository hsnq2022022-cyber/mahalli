// Pure builders for the Google Wallet LoyaltyObject (no I/O, no environment: unit-tested in pass_test.ts).
// Only fields that exist on LoyaltyObject in the Wallet Objects API are used (checked against the API's
// discovery document): loyaltyPoints, secondaryLoyaltyPoints, textModulesData (+ localizedHeader/Body),
// barcode, merchantLocations, notifyPreference, heroImage.
// Wallet cannot render the website's HTML/CSS; progress is drawn with plain Unicode characters in a text
// module, which every Android font renders and which needs no hosted image. Cards with the 'stamps' shape also get
// the stamp grid as a picture (heroImage, drawn by the wallet-stamps function, see stamp_image.ts).
import { stampImage } from './stamp_image.ts';

export const NOTIFY_COOLDOWN_MS = 10 * 60 * 1000;   // at most one field-update notification request per card per 10 minutes

const tr = (ar: string, en: string) => ({
  defaultValue: { language: 'ar', value: ar },
  translatedValues: [{ language: 'en', value: en }],
});

// "●●●○○○○○": earned vs. still to earn. Up to 12 slots it is exact (one glyph per stamp); above that it is a
// 10-slot scale in which the last slot only fills when the card is complete.
export function progressBar(balance: number, required: number): string {
  const req = Math.max(1, Math.floor(required) || 1);
  const bal = Math.min(Math.max(0, Math.floor(balance) || 0), req);
  let slots = req, filled = bal;
  if (req > 12) { slots = 10; filled = bal >= req ? 10 : Math.min(9, Math.floor((bal / req) * 10)); }
  return '●'.repeat(filled) + '○'.repeat(slots - filled);
}

// Whether a pass update may ask Google for a field-update notification. Google decides whether one is shown;
// this only avoids asking for several in a row for the same card.
export function shouldNotify(syncedAt: string | null | undefined, now: number = Date.now()): boolean {
  if (!syncedAt) return true;
  const t = Date.parse(syncedAt);
  return !Number.isFinite(t) || now - t >= NOTIFY_COOLDOWN_MS;
}

// The branch locations a pass may carry: active, nearby enabled, finite in-range coordinates, not the (0,0) "no
// location" placeholder, no duplicates, at most 10 (Google rejects more). Mirrors _branch_wallet_point in SQL.
// Google alone decides whether, when and at what distance a nearby notification is shown.
export function validLocations(branches: any[]): { latitude: number; longitude: number }[] {
  const seen = new Set<string>(), out: { latitude: number; longitude: number }[] = [];
  for (const b of branches ?? []) {
    if (!b || b.active === false || b.nearby === false) continue;
    const lat = typeof b.lat === 'number' ? b.lat : NaN, lng = typeof b.lng === 'number' ? b.lng : NaN;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) continue;
    const key = `${lat},${lng}`;
    if (seen.has(key)) continue;
    seen.add(key); out.push({ latitude: lat, longitude: lng });
    if (out.length === 10) break;
  }
  return out;
}

// stampImageBase: public URL of the wallet-stamps function; without it no heroImage is added (pass unchanged)
export type PassOptions = { issuer: string; expiry?: string | null; notify?: boolean; stampImageBase?: string };

export function classIdOf(issuer: string, bizId: string): string { return `${issuer}.mahalli_${String(bizId).replace(/-/g, '')}`; }
export function objectIdOf(issuer: string, code: string): string { return `${issuer}.${code}`; }

export function buildObject(c: any, bundle: any, o: PassOptions) {
  const { biz, program, branches, design } = bundle;
  const expiry = o.expiry ?? null;
  const required = program.required;
  const left = Math.max(0, required - c.balance);
  const isPoints = program.type === 'points';
  const ready = c.rewards > 0;
  const until = expiry ? String(expiry).slice(0, 10) : '';
  const obj: any = {
    id: objectIdOf(o.issuer, c.code), classId: classIdOf(o.issuer, biz.id), state: 'ACTIVE',
    accountId: c.code, accountName: `${c.first_name} ${c.last_name}`.trim(),
    loyaltyPoints: {
      label: isPoints ? 'النقاط' : 'الأختام',
      localizedLabel: tr(isPoints ? 'النقاط' : 'الأختام', isPoints ? 'Points' : 'Stamps'),
      balance: isPoints ? { int: c.balance } : { string: `${c.balance}/${required}` },
    },
    secondaryLoyaltyPoints: {
      label: 'المكافآت', localizedLabel: tr('المكافآت', 'Rewards'),
      balance: { int: c.rewards },
    },
    barcode: { type: 'QR_CODE', value: c.code, alternateText: c.code },
    textModulesData: [
      // 'customer', 'balance' and 'next' are the card rows of the class template (class_sync.ts CARD_ROWS)
      {
        id: 'customer', header: 'الزبون', localizedHeader: tr('الزبون', 'Customer'),
        body: `${c.first_name} ${c.last_name}`.trim() || c.code,
        localizedBody: tr(`${c.first_name} ${c.last_name}`.trim() || c.code, `${c.first_name} ${c.last_name}`.trim() || c.code),
      },
      {
        id: 'balance',
        header: isPoints ? 'النقاط' : 'الأختام', localizedHeader: tr(isPoints ? 'النقاط' : 'الأختام', isPoints ? 'Points' : 'Stamps'),
        body: isPoints ? `${c.balance}` : `${c.balance}/${required}`,
        localizedBody: tr(isPoints ? `${c.balance}` : `${c.balance}/${required}`, isPoints ? `${c.balance}` : `${c.balance}/${required}`),
      },
      {
        id: 'progress',
        header: isPoints ? 'تقدّم النقاط' : 'تقدّم الأختام', localizedHeader: tr(isPoints ? 'تقدّم النقاط' : 'تقدّم الأختام', isPoints ? 'Points progress' : 'Stamp progress'),
        body: `${progressBar(c.balance, required)}  ${c.balance}/${required}`,
        localizedBody: tr(`${progressBar(c.balance, required)}  ${c.balance}/${required}`, `${progressBar(c.balance, required)}  ${c.balance}/${required}`),
      },
      {
        id: 'next', header: 'المكافأة القادمة', localizedHeader: tr('المكافأة القادمة', 'Next reward'),
        body: ready ? `${c.rewards} مكافأة جاهزة 🎉${until ? ` · صالحة حتى ${until}` : ''}` : `${left} متبقية`,
        localizedBody: tr(
          ready ? `${c.rewards} مكافأة جاهزة 🎉${until ? ` · صالحة حتى ${until}` : ''}` : `${left} متبقية`,
          ready ? `${c.rewards} reward${c.rewards > 1 ? 's' : ''} ready 🎉${until ? ` · valid until ${until}` : ''}` : `${left} to go`),
      },
      {
        id: 'reward', header: 'المكافأة', localizedHeader: tr('المكافأة', 'Reward'),
        body: program.reward_name || 'صنف مجاني',
        localizedBody: tr(program.reward_name || 'صنف مجاني', program.reward_name || 'Free item'),
      },
      {
        id: 'brand', header: 'محلي · MAHLI', localizedHeader: tr('محلي · MAHLI', 'MAHLI · محلي'),
        body: 'بطاقة ولاء رقمية', localizedBody: tr('بطاقة ولاء رقمية', 'Digital loyalty card'),
      },
    ],
  };
  // always sent, also when empty: a PATCH that omits the field would leave stale locations on the saved pass
  obj.merchantLocations = validLocations(branches);
  // Google: ephemeral (must be sent with each PATCH that should notify) and only honoured for allow-listed fields.
  if (o.notify) obj.notifyPreference = 'NOTIFY_ON_UPDATE';
  // the stamp grid as a picture, only where the website shows it (stamp program, 'stamps' card shape); the numbers
  // stay in loyaltyPoints / secondaryLoyaltyPoints / textModulesData above
  const img = stampImage(o.stampImageBase, program, design, c.balance, biz.default_lang);
  if (img) {
    obj.heroImage = {
      sourceUri: { uri: img.uri },
      contentDescription: tr(`بطاقة الأختام: ${img.balance} من ${img.required}`, `Stamp card: ${img.balance} of ${img.required}`),
    };
  }
  return obj;
}

// the campaign message request: the only request in this function that explicitly asks for an Android notification
export function messageRequest(header: string, text: string) {
  return { message: { header, body: String(text).slice(0, 180), messageType: 'TEXT_AND_NOTIFY' } };
}
