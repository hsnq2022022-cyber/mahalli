// Customer sign-up with server-side CAPTCHA verification (F-04). NOT used by the page yet: the page still calls
// join_program directly until a Turnstile widget is approved and added. Enforcement is switched on separately
// (ops_settings.captcha_required = true), after this function is deployed and the page sends tokens.
//
//   POST { slug, first, last, phone, cc, birthday, password, captcha }  ->  join_program's answer ({code} or {error})
//
// Secrets (Edge Function secrets, never in the repository):
//   TURNSTILE_SECRET_KEY   Cloudflare Turnstile secret key
//   TURNSTILE_HOSTNAME     optional, expected hostname (default: host of SITE_ORIGIN)
import { createClient } from 'npm:@supabase/supabase-js@2';
import { decide, verifyTurnstile } from './captcha.ts';
import { clientIp, validJoin } from './validate.ts';

const SITE = (Deno.env.get('SITE_ORIGIN') || 'https://hsnq2022022-cyber.github.io/walla-qr').replace(/\/+$/, '');
const CORS = {
  'Access-Control-Allow-Origin': new URL(SITE).origin,
  'Vary': 'Origin',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  if (Number(req.headers.get('content-length') || 0) > 4096) return json({ error: 'bad_request' }, 413);
  try {
    const raw = await req.text();   // the size is checked on the bytes actually received, not only on the header
    if (raw.length > 4096) return json({ error: 'bad_request' }, 413);
    let body: unknown = null;
    try { body = JSON.parse(raw); } catch { body = null; }
    const input = validJoin(body);
    if (!input) return json({ error: 'bad_request' }, 400);
    const ip = clientIp(req.headers);
    if (!ip) return json({ error: 'bad_request' }, 400);   // without a trusted address the per-IP limits cannot work: refuse

    const result = await verifyTurnstile({
      token: (body as Record<string, unknown>).captcha,   // validJoin guarantees an object
      secret: Deno.env.get('TURNSTILE_SECRET_KEY'),
      remoteIp: ip,
      expectedHostname: Deno.env.get('TURNSTILE_HOSTNAME') || new URL(SITE).hostname,
      expectedAction: 'join',
    });
    const d = decide(result);
    if (!result.ok) console.warn('join captcha', result.reason, 'detail' in result ? result.detail : '');   // never the token
    if (!d.allow) return json({ error: d.code }, d.status ?? 403);

    const { data, error } = await admin.rpc('join_program_verified', {
      p_ip: ip, p_strict: d.strict, p_slug: input.slug, p_first: input.first, p_last: input.last,
      p_phone: input.phone, p_cc: input.cc, p_birthday: input.birthday, p_password: input.password,
    });
    if (error) {
      // the database's own messages (program not found, weak password, too many joins ...) are safe to return
      const known = /program not found|name required|weak password|too many joins|phone_check|first_name_check|last_name_check/i;
      return json({ error: known.test(error.message) ? error.message : 'internal' }, 400);
    }
    return json(data);
  } catch (e) {
    console.error('join', e instanceof Error ? e.message : 'error');
    return json({ error: 'internal' }, 500);
  }
});
