// Google Wallet LoyaltyClass: build and create/update (pure; the HTTP call is injected, tested in class_sync_test.ts).
//
// Why reviewStatus is sent on every write: Google keeps the class's review state (DRAFT, UNDER_REVIEW, APPROVED,
// REJECTED) on its side. A PATCH that omits the field resubmits the stored value, and once Google has APPROVED the
// class it refuses that with 400 "Invalid review status APPROVED. Use UNDER_REVIEW instead." Until 4 Dec 2026 every
// design change (logo, colour, name) failed this way (production logs, 3 Dec 2026) and never reached cards already
// saved in Wallet. Google's own error names the fix, so every create and update now sends UNDER_REVIEW.
//
// Class-level fields (logo, colour, program and issuer name) are shared by every saved card of the business, so a
// successful class update changes all of them at once; LoyaltyObject (pass.ts) never sets these fields.

export const REVIEW_STATUS = 'UNDER_REVIEW';

export type ClassResult = 'created' | 'exists' | 'updated';
export type Fetcher = (method: 'POST' | 'PATCH', path: string, body: unknown) => Promise<{ status: number; text(): Promise<string> }>;

// A failed Google call: `status` is Google's HTTP status, `reason` its short error message (never a request body,
// token or credential), so it can be logged without leaking anything.
export class ClassSyncError extends Error {
  constructor(public step: 'create' | 'update', public status: number, public reason: string) {
    super(`class ${step}: HTTP ${status}${reason ? ` ${reason}` : ''}`);
    this.name = 'ClassSyncError';
  }
}

// Google error bodies look like {"error":{"code":400,"message":"..."}}; keep only the message, bounded.
export function googleReason(body: string): string {
  try {
    const m = JSON.parse(body)?.error?.message;
    if (typeof m === 'string') return m.replace(/\s+/g, ' ').slice(0, 200);
  } catch { /* not JSON */ }
  return '';
}

// Card view layout (LoyaltyClass.classTemplateInfo.cardTemplateOverride, field names checked against the Wallet API
// discovery document on 5 Dec 2026: at most three rows, each oneItem / twoItems / threeItems, every item a
// FieldSelector of FieldReference.fieldPath). Every row points at a text module that pass.ts puts on every card, by id:
//   row 1: customer name | stamps "3/8" (or points)
//   row 2: next reward ("5 to go" / "1 reward ready")
// If Google refuses the template, ensureClass() saves the class without it (the card then keeps Google's default layout).
const ref = (id: string) => ({ fields: [{ fieldPath: `object.textModulesData['${id}']` }] });
export const CARD_ROWS = [
  { twoItems: { startItem: { firstValue: ref('customer') }, endItem: { firstValue: ref('balance') } } },
  { oneItem: { item: { firstValue: ref('next') } } },
];
export const classTemplate = () => ({ cardTemplateOverride: { cardRowTemplateInfos: CARD_ROWS } });

export function buildClass(id: string, biz: any, design: any, site: string) {
  const logo = design?.logo_url || `${site}/icon-512.png`;
  return {
    id, issuerName: biz.name, programName: biz.name,
    programLogo: { sourceUri: { uri: logo }, contentDescription: { defaultValue: { language: 'ar', value: biz.name } } },
    hexBackgroundColor: design?.bg, countryCode: biz.country,
    reviewStatus: REVIEW_STATUS,
    classTemplateInfo: classTemplate(),
  };
}

export type ClassSync = { result: ClassResult; template: 'applied' | 'rejected' | 'none' };
const ok2xx = (n: number) => n >= 200 && n < 300;

// Creates the class if it is missing. If it exists (409) it is rewritten only when `patch` is true, i.e. only for an
// authenticated owner action ('sync-class'); the public 'save-link' never changes an existing class.
// A 400 on a class that carries the card template is retried once without the template, so a layout Google does not
// accept can never stop a card from being issued or a logo/colour change from reaching saved cards.
export async function ensureClass(fetcher: Fetcher, cls: { id: string; classTemplateInfo?: unknown }, patch: boolean): Promise<ClassSync> {
  const plain = (() => { const { classTemplateInfo: _t, ...rest } = cls; return rest; })();
  let template: ClassSync['template'] = cls.classTemplateInfo ? 'applied' : 'none';
  const send = async (method: 'POST' | 'PATCH', path: string) => {
    let r = await fetcher(method, path, cls);
    if (r.status === 400 && template === 'applied') {
      template = 'rejected';
      r = await fetcher(method, path, plain);
    }
    return r;
  };
  const r = await send('POST', 'loyaltyClass');
  if (ok2xx(r.status)) return { result: 'created', template };
  if (r.status !== 409) throw new ClassSyncError('create', r.status, googleReason(await r.text()));
  if (!patch) return { result: 'exists', template: 'none' };
  template = cls.classTemplateInfo ? 'applied' : 'none';
  const u = await send('PATCH', `loyaltyClass/${encodeURIComponent(cls.id)}`);
  if (ok2xx(u.status)) return { result: 'updated', template };
  throw new ClassSyncError('update', u.status, googleReason(await u.text()));
}
