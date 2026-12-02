// Google Wallet bridge for MAHALLI.
//   save-link  (public)        { code }                             -> { url }   "Add to Google Wallet" link for one member
//   update     (merchant JWT)  { customer_id }                      -> pushes the new balance to the member's pass
//   message    (OWNER JWT)     { customer_ids[], body }             -> text + notification (title = business name from the DB)
//   sync-class (OWNER JWT)     { business_id }                      -> push design/program changes to the Wallet class
//
// Required secrets (Supabase Dashboard -> Edge Functions -> Secrets):
//   GOOGLE_WALLET_ISSUER_ID       e.g. 3388000000012345678
//   GOOGLE_SERVICE_ACCOUNT_JSON   the full service-account key JSON (must be a Developer in Google Pay & Wallet Console)
import { createClient } from 'npm:@supabase/supabase-js@2';
import { AuthError, syncPendingCards } from './wallet_sync.ts';
import { runCampaigns, runStatus } from './campaigns.ts';

const CORS = {
  'Access-Control-Allow-Origin': new URL((Deno.env.get('SITE_ORIGIN') || 'https://hsnq2022022-cyber.github.io/walla-qr')).origin,
  'Vary': 'Origin',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const SB_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const ISSUER = Deno.env.get('GOOGLE_WALLET_ISSUER_ID');
const admin = createClient(SB_URL, SERVICE, { auth: { persistSession: false } });
// run-due must finish inside the platform's wall-clock limit (150 s on the free plan) and the cron's HTTP
// timeout (155 s, see run_due_tick). No new work starts after this budget; what is already running can still take
// up to ~40 s (a batch of 10 messages, 5 at a time, each with a 10 s token + 10 s request timeout), hence 90 s.
// Campaigns may use 60 % of it, so Wallet card updates are never starved by a long campaign.
const RUN_BUDGET_MS = Math.min(Math.max(Number(Deno.env.get('RUN_DUE_BUDGET_MS')) || 90_000, 10_000), 100_000);
// The public origin is fixed on the server: a caller can never choose logo URLs or JWT origins.
const SITE = (Deno.env.get('SITE_ORIGIN') || 'https://hsnq2022022-cyber.github.io/walla-qr').replace(/\/+$/, '');

/* ---------- Google auth ---------- */
const enc = new TextEncoder();
const b64u = (d: Uint8Array | string) => {
  const bytes = typeof d === 'string' ? enc.encode(d) : d;
  let s = ''; for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
async function signJwt(claims: Record<string, unknown>, sa: any): Promise<string> {
  const pem = String(sa.private_key).replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = b64u(JSON.stringify(claims));
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(`${head}.${body}`)));
  return `${head}.${body}.${b64u(sig)}`;
}
let tokenCache: { token: string; exp: number } | null = null;
async function accessToken(sa: any): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (tokenCache && tokenCache.exp - 60 > now) return tokenCache.token;
  const assertion = await signJwt({
    iss: sa.client_email, scope: 'https://www.googleapis.com/auth/wallet_object.issuer',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  }, sa);
  let r: Response;
  try {
    r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    signal: AbortSignal.timeout(10_000),
    });
  } catch { throw new AuthError('google_token_unreachable'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new AuthError('google_token_refused');   // never log or return Google's body
  tokenCache = { token: j.access_token, exp: now + (j.expires_in ?? 3600) };
  return tokenCache.token;
}
async function gfetch(sa: any, method: string, path: string, body?: unknown) {
  const token = await accessToken(sa);
  return fetch(`https://walletobjects.googleapis.com/walletobjects/v1/${path}`, {
    method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
}

/* ---------- pass builders ---------- */
const classId = (biz: any) => `${ISSUER}.mahalli_${String(biz.id).replace(/-/g, '')}`;
const objectId = (code: string) => `${ISSUER}.${code}`;

async function loadBusinessBundle(businessId: string) {
  const [b, p, d, br] = await Promise.all([
    admin.from('businesses').select('*').eq('id', businessId).single(),
    admin.from('programs').select('*').eq('business_id', businessId).single(),
    admin.from('card_designs').select('*').eq('business_id', businessId).single(),
    admin.from('branches').select('lat,lng').eq('business_id', businessId).eq('active', true).eq('nearby', true)
      .not('lat', 'is', null).not('lng', 'is', null).limit(10),
  ]);
  for (const r of [b, p, d, br]) if (r.error) throw r.error;
  return { biz: b.data, program: p.data, design: d.data, branches: br.data ?? [] };
}

async function ensureClass(sa: any, bundle: any, patch: boolean) {
  const { biz, design } = bundle;
  const logo = design.logo_url || `${SITE}/icon-512.png`;
  const cls: any = {
    id: classId(biz), issuerName: biz.name, programName: biz.name,
    programLogo: { sourceUri: { uri: logo }, contentDescription: { defaultValue: { language: 'ar', value: biz.name } } },
    hexBackgroundColor: design.bg, countryCode: biz.country,
  };
  const r = await gfetch(sa, 'POST', 'loyaltyClass', { ...cls, reviewStatus: 'UNDER_REVIEW' });
  if (r.status === 409) {
    if (patch) {   // only an authenticated owner action may rewrite an existing class
      const u = await gfetch(sa, 'PATCH', `loyaltyClass/${cls.id}`, cls);
      if (!u.ok) throw new Error('class update: ' + (await u.text()));
    }
  } else if (!r.ok) throw new Error('class create: ' + (await r.text()));
}

// soonest expiry of the customer's active rewards (null when none expire)
async function rewardExpiry(customerId: string): Promise<string | null> {
  const { data } = await admin.from('reward_grants').select('expires_at').eq('customer_id', customerId).eq('status', 'active')
    .not('expires_at', 'is', null).order('expires_at').limit(1);
  return data?.[0]?.expires_at ?? null;
}

function buildObject(c: any, bundle: any, expiry: string | null = null) {
  const { biz, program, branches } = bundle;
  const left = Math.max(0, program.required - c.balance);
  const isPoints = program.type === 'points';
  const obj: any = {
    id: objectId(c.code), classId: classId(biz), state: 'ACTIVE',
    accountId: c.code, accountName: `${c.first_name} ${c.last_name}`.trim(),
    loyaltyPoints: {
      label: isPoints ? 'النقاط' : 'الأختام',
      balance: isPoints ? { int: c.balance } : { string: `${c.balance}/${program.required}` },
    },
    barcode: { type: 'QR_CODE', value: c.code, alternateText: c.code },
    textModulesData: [
      { id: 'next', header: 'المكافأة القادمة', body: c.rewards > 0 ? `${c.rewards} مكافأة جاهزة 🎉${expiry ? ` · صالحة حتى ${String(expiry).slice(0, 10)}` : ''}` : `${left} متبقية` },
      { id: 'reward', header: 'المكافأة', body: program.reward_name || 'صنف مجاني' },
    ],
  };
  if (branches.length) obj.merchantLocations = branches.map((b: any) => ({ latitude: b.lat, longitude: b.lng }));
  return obj;
}

async function requireUser(req: Request) {
  const auth = req.headers.get('Authorization') || '';
  const client = createClient(SB_URL, ANON, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data } = await client.auth.getUser();
  return data?.user ? client : null;
}

/* ---------- campaign messages (shared by 'message' and 'run-due') ---------- */
async function sendMessages(sa: any, rows: any[], header: string, text: string) {
  const result = { sent: 0, not_in_wallet: 0, failed: 0 };
  const queue = [...rows];
  const worker = async () => {
    for (let c = queue.pop(); c; c = queue.pop()) {
      try {
        const r = await gfetch(sa, 'POST', `loyaltyObject/${objectId(c.code)}/addMessage`,
          { message: { header, body: text, messageType: 'TEXT_AND_NOTIFY' } });
        if (r.ok) result.sent++; else if (r.status === 404) result.not_in_wallet++; else result.failed++;
      } catch { result.failed++; }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker(), worker()]);
  return result;
}
/* ---------- handler ---------- */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  try {
    const raw = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_JSON');
    let sa: any = null;
    try { sa = raw ? JSON.parse(raw) : null; } catch { sa = null; }
    if (!ISSUER || !sa?.private_key || !sa?.client_email) return json({ error: 'wallet_not_configured' }, 503);

    const body = await req.json().catch(() => ({}));

    if (body.action === 'save-link') {
      const code = String(body.code || '').toUpperCase();
      if (!/^M-[A-Z0-9]{8,32}$/.test(code)) return json({ error: 'bad_request' }, 400);
      const { data: c } = await admin.from('customers').select('*').eq('code', code).maybeSingle();
      if (!c) return json({ error: 'not_found' }, 404);
      const bundle = await loadBusinessBundle(c.business_id);
      if (bundle.program.status !== 'active') return json({ error: 'not_found' }, 404);
      await ensureClass(sa, bundle, false);
      const now = Math.floor(Date.now() / 1000);
      const jwt = await signJwt({
        iss: sa.client_email, aud: 'google', typ: 'savetowallet', iat: now,
        origins: [new URL(SITE).origin], payload: { loyaltyObjects: [buildObject(c, bundle, await rewardExpiry(c.id))] },
      }, sa);
      await admin.from('customers').update({ wallet_issued_at: new Date().toISOString() }).eq('id', c.id);
      return json({ url: `https://pay.google.com/gp/v/save/${jwt}` });
    }

    if (body.action === 'run-due') {   // called by pg_cron/pg_net with the shared secret; never by browsers
      const { data: okSecret } = await admin.rpc('verify_cron_secret', { p: req.headers.get('x-cron-secret') || '' });
      if (okSecret !== true) return json({ error: 'unauthorized' }, 401);
      // one run at a time; every run is recorded with its real outcome (ops_worker_runs)
      const { data: runId, error: beginErr } = await admin.rpc('worker_run_begin', { p_worker: 'run-due', p_stale_seconds: 420 });
      if (beginErr) { console.error('run-due begin', beginErr.message); return json({ status: 'failed', error: 'run_begin' }, 500); }
      if (!runId) return json({ status: 'busy' });
      const t0 = Date.now();
      const deadline = () => Date.now() - t0 > RUN_BUDGET_MS;
      const campaignDeadline = () => Date.now() - t0 > RUN_BUDGET_MS * 0.6;
      const rpc = async (fn: string, args: Record<string, unknown>) => {
        const { data, error } = await admin.rpc(fn, args);
        if (error) throw new Error(`${fn}: ${error.message}`);
        return data;
      };

      // scheduled campaigns: per-recipient state, resumable, never resent after an unknown outcome (campaigns.ts)
      const headers = new Map<string, string>();
      let campaigns: any;
      try {
        campaigns = await runCampaigns({
          deadline: campaignDeadline,
          batchSize: 10,
          claim: async (n) => (await rpc('claim_campaigns', { p_owner: runId, p_limit: n, p_lease_seconds: 180 })) ?? [],
          header: async (bid) => {
            if (!headers.has(bid)) {
              const { data: biz } = await admin.from('businesses').select('name').eq('id', bid).single();
              headers.set(bid, String(biz?.name || '').slice(0, 60));
            }
            return headers.get(bid)!;
          },
          nextBatch: async (cid, n) => (await rpc('campaign_next_batch', { p_campaign: cid, p_owner: runId, p_limit: n, p_lease_seconds: 180 })) ?? [],
          send: (r, header, text) => gfetch(sa, 'POST', `loyaltyObject/${objectId(r.code)}/addMessage`,
            { message: { header, body: String(text).slice(0, 180), messageType: 'TEXT_AND_NOTIFY' } }),
          record: async (cid, results) => { await rpc('campaign_record', { p_campaign: cid, p_owner: runId, p_results: results }); },
          finish: async (cid, release, reason) => String(await rpc('campaign_finish', { p_campaign: cid, p_owner: runId, p_release: release, p_reason: reason })),
        });
      } catch (e) { console.error('campaigns', e instanceof Error ? e.message : 'error'); campaigns = { error: 'campaigns_unavailable' }; }

      // cards whose balance changed (stamps, rewards, expiry): pending until Google confirms (see wallet_sync.ts)
      const bundles = new Map<string, any>();
      let wallet: any;
      try {
        wallet = await syncPendingCards({
          deadline,
          preflight: async () => { await accessToken(sa); },
          release: async (id) => { await admin.rpc('wallet_sync_release', { p_customer: id }); },
          claim: async (n) => (await rpc('claim_wallet_sync', { p_limit: n, p_lease_seconds: 120 })) ?? [],
          loadCustomer: async (id) => (await admin.from('customers').select('*').eq('id', id).maybeSingle()).data,
          patch: async (c: any) => {
            if (!bundles.has(c.business_id)) bundles.set(c.business_id, await loadBusinessBundle(c.business_id));
            const obj = buildObject(c, bundles.get(c.business_id), await rewardExpiry(c.id));
            return await gfetch(sa, 'PATCH', `loyaltyObject/${obj.id}`, obj);
          },
          done: async (id, v, note) => { await rpc('wallet_sync_done', { p_customer: id, p_version: v, p_note: note }); },
          failed: async (id, why) => { await rpc('wallet_sync_failed', { p_customer: id, p_error: why }); },
        }, 100);
      } catch (e) { console.error('wallet sync', e instanceof Error ? e.message : 'error'); wallet = { error: 'sync_unavailable' }; }

      const status = runStatus(campaigns, wallet);
      const summary = { campaigns, wallet, ms: Date.now() - t0 };
      try {
        await admin.rpc('worker_run_end', { p_id: runId, p_status: status, p_summary: summary,
          p_error: status === 'ok' ? null : [campaigns?.error, wallet?.error].filter(Boolean).join(',') || null });
      } catch (e) { console.error('run-due end', e instanceof Error ? e.message : 'error'); }
      return json({ status, run_id: runId, processed: campaigns?.finished ?? 0, campaigns, wallet }, status === 'failed' ? 500 : 200);
    }

    const user = await requireUser(req);
    if (!user) return json({ error: 'unauthorized' }, 401);

    if (body.action === 'update') {
      const { data: c } = await user.from('customers').select('*').eq('id', body.customer_id).maybeSingle();   // RLS: members only
      if (!c) return json({ error: 'not_found' }, 404);
      const bundle = await loadBusinessBundle(c.business_id);
      const obj = buildObject(c, bundle, await rewardExpiry(c.id));
      const r = await gfetch(sa, 'PATCH', `loyaltyObject/${obj.id}`, obj);
      const settle = (note: string | null) => c.wallet_version === undefined ? null
        : admin.rpc('wallet_sync_done', { p_customer: c.id, p_version: c.wallet_version, p_note: note });
      if (r.status === 404) { await settle('not_in_wallet'); return json({ status: 'not_in_wallet' }); }
      if (!r.ok) return json({ error: 'google' }, 502);   // stays pending: the worker retries
      await settle(null);
      return json({ status: 'updated' });
    }

    if (body.action === 'sync-class') {
      const bid = String(body.business_id || '');
      const { data: own } = await user.rpc('is_owner', { b: bid });
      if (!own) return json({ error: 'forbidden' }, 403);
      await ensureClass(sa, await loadBusinessBundle(bid), true);
      return json({ status: 'synced' });
    }

    if (body.action === 'message') {
      const ids: string[] = Array.isArray(body.customer_ids) ? body.customer_ids.slice(0, 1000) : [];
      const text = String(body.body || '').slice(0, 180);
      if (!ids.length || !text) return json({ error: 'bad_request' }, 400);
      const { data: rows } = await user.from('customers').select('id,code,business_id').in('id', ids);   // RLS-filtered
      const businesses = [...new Set((rows ?? []).map((r: any) => r.business_id))];
      if (businesses.length !== 1) return json({ error: 'bad_request' }, 400);
      const { data: own } = await user.rpc('is_owner', { b: businesses[0] });   // cashiers may stamp, but only owners may message
      if (!own) return json({ error: 'forbidden' }, 403);
      const { data: planOk } = await admin.rpc('_plan_ok', { b: businesses[0] });   // account activated by the platform owner
      if (planOk !== true) return json({ error: 'plan_inactive' }, 402);
      const { data: biz } = await admin.from('businesses').select('name').eq('id', businesses[0]).single();
      const header = String(biz?.name || '').slice(0, 60);   // the title is always the business name, never caller-chosen
      const result = await sendMessages(sa, rows ?? [], header, text);
      return json(result);
    }

    return json({ error: 'unknown_action' }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: 'internal' }, 500);
  }
});
