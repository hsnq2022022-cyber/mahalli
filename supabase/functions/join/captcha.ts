// Server-side Cloudflare Turnstile verification (pure; fetch injected for tests).
// Never trust the browser: the token is checked with Cloudflare's siteverify API using the secret key, which
// lives only in the Edge Function secret TURNSTILE_SECRET_KEY. Tokens are single-use and expire after 300 s;
// siteverify answers 'timeout-or-duplicate' for an expired or replayed token.
// Results never contain the token or the secret, so they are safe to log.

export type CaptchaResult =
  | { ok: true }
  | { ok: false; reason: 'missing' | 'invalid' | 'expired_or_replayed' | 'wrong_hostname' | 'wrong_action' }
  | { ok: false; reason: 'unavailable'; detail: 'no_secret' | 'misconfigured' | 'provider_error' | 'timeout' | 'network' };

export type VerifyOptions = {
  token: unknown;
  secret: string | undefined;
  remoteIp?: string | null;
  expectedHostname?: string;   // e.g. hsnq2022022-cyber.github.io
  expectedAction?: string;     // e.g. join
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  idempotencyKey?: string;     // lets a retry of the same verification succeed once (siteverify feature)
};

const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export async function verifyTurnstile(o: VerifyOptions): Promise<CaptchaResult> {
  const token = typeof o.token === 'string' ? o.token.trim() : '';
  if (!token) return { ok: false, reason: 'missing' };
  if (token.length > 2048) return { ok: false, reason: 'invalid' };
  if (!o.secret) return { ok: false, reason: 'unavailable', detail: 'no_secret' };
  const form = new URLSearchParams({ secret: o.secret, response: token });
  if (o.remoteIp) form.set('remoteip', o.remoteIp);
  if (o.idempotencyKey) form.set('idempotency_key', o.idempotencyKey);
  let body: Record<string, unknown>;
  try {
    const r = await (o.fetchFn ?? fetch)(SITEVERIFY, { method: 'POST', body: form, signal: AbortSignal.timeout(o.timeoutMs ?? 5000) });
    if (!r.ok) return { ok: false, reason: 'unavailable', detail: 'provider_error' };
    body = await r.json();
  } catch (e) {
    const timeout = e instanceof DOMException && (e.name === 'TimeoutError' || e.name === 'AbortError');
    return { ok: false, reason: 'unavailable', detail: timeout ? 'timeout' : 'network' };
  }
  const codes = Array.isArray(body['error-codes']) ? (body['error-codes'] as string[]) : [];
  if (body.success !== true) {
    if (codes.includes('missing-input-secret') || codes.includes('invalid-input-secret')) {
      return { ok: false, reason: 'unavailable', detail: 'misconfigured' };
    }
    if (codes.includes('internal-error')) return { ok: false, reason: 'unavailable', detail: 'provider_error' };
    if (codes.includes('timeout-or-duplicate')) return { ok: false, reason: 'expired_or_replayed' };
    if (codes.includes('missing-input-response')) return { ok: false, reason: 'missing' };
    return { ok: false, reason: 'invalid' };
  }
  if (o.expectedHostname && body.hostname !== o.expectedHostname) return { ok: false, reason: 'wrong_hostname' };
  if (o.expectedAction && body.action !== o.expectedAction) return { ok: false, reason: 'wrong_action' };
  return { ok: true };
}

// What to do with a verification result:
//   verified                          -> sign-up with the normal limits
//   provider down (outage / timeout)  -> sign-up allowed with the STRICT per-IP limit (5/h): an outage at Cloudflare
//                                        must not stop real customers, and a visitor cannot cause one
//   missing / rejected secret         -> refused (503): that is OUR misconfiguration, and failing open would silently
//                                        switch the protection off for everyone until somebody noticed
//   anything else                     -> refused
export function decide(r: CaptchaResult): { allow: boolean; strict: boolean; code?: string; status?: number } {
  if (r.ok) return { allow: true, strict: false };
  if (r.reason === 'unavailable') {
    if (r.detail === 'no_secret' || r.detail === 'misconfigured') return { allow: false, strict: false, code: 'captcha_unavailable', status: 503 };
    return { allow: true, strict: true };
  }
  return { allow: false, strict: false, code: 'captcha_' + r.reason, status: 403 };
}
