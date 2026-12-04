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

export function buildClass(id: string, biz: any, design: any, site: string) {
  const logo = design?.logo_url || `${site}/icon-512.png`;
  return {
    id, issuerName: biz.name, programName: biz.name,
    programLogo: { sourceUri: { uri: logo }, contentDescription: { defaultValue: { language: 'ar', value: biz.name } } },
    hexBackgroundColor: design?.bg, countryCode: biz.country,
    reviewStatus: REVIEW_STATUS,
  };
}

// Creates the class if it is missing. If it exists (409) it is rewritten only when `patch` is true, i.e. only for an
// authenticated owner action ('sync-class'); the public 'save-link' never changes an existing class.
export async function ensureClass(fetcher: Fetcher, cls: { id: string }, patch: boolean): Promise<ClassResult> {
  const r = await fetcher('POST', 'loyaltyClass', cls);
  if (r.status >= 200 && r.status < 300) return 'created';
  if (r.status !== 409) throw new ClassSyncError('create', r.status, googleReason(await r.text()));
  if (!patch) return 'exists';
  const u = await fetcher('PATCH', `loyaltyClass/${encodeURIComponent(cls.id)}`, cls);
  if (u.status >= 200 && u.status < 300) return 'updated';
  throw new ClassSyncError('update', u.status, googleReason(await u.text()));
}
