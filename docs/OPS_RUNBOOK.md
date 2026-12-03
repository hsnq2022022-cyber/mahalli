# Operations runbook (pre-launch remediation F-02 … F-07)

Everything below that changes production needs the owner's explicit approval first.

## Deployment order (when approved)
1. Migrations, in order. They are tested locally only: `supabase/tests/ops_reliability.sh` and
   `supabase/tests/loyalty_reliability.sh`.
   1. `20261203100000_ops_worker_runs_cron_ticks.sql`: run records and cron ticks. **Repoints the existing cron
      job** to `run_due_tick()`.
   2. `20261203110000_campaign_delivery_recovery.sql`: per-recipient campaign state and leases, and a guard so that
      merchants (the API roles) cannot write the worker-owned campaign columns.
   3. `20261203120000_ops_monitoring_alerts.sql`: alerts, backup log, `ops_settings`. **Adds cron job**
      `mahalli-ops-check`.
   4. `20261203130000_join_captcha_gate.sql`: `join_program` refactor plus the verified path. The behaviour is
      unchanged while `captcha_required = false`.
2. Deploy Edge Function `wallet` (files `index.ts`, `wallet_sync.ts`, `campaigns.ts`; `verify_jwt=false`).
   - The new worker needs migrations 1 and 2.
   - Between steps 1 and 2, the old worker (v11) still runs and its ticks are classified correctly. Campaigns it
     leaves in `sending` are closed as `interrupted`, not resent.
3. Optional, only with the CAPTCHA plan below: deploy Edge Function `join` (`index.ts`, `captcha.ts`,
   `validate.ts`; `verify_jwt=false`).
4. Smoke tests:
   - `select public.run_due_tick();` and, after about 10 seconds, `select public.ops_classify_ticks();`. The latest
     row in `ops_cron_ticks` must be `ok` or `empty`, with a matching `ops_worker_runs` row.
   - `select public.ops_check();` must return `{"open": n, ...}`. Expected open alerts: `backup.stale` until
     backups run.

Rollback: re-deploy `wallet` v11 (it only uses the old RPCs, which still exist), then
`select cron.schedule('mahalli-run-due-campaigns','*/5 * * * *', $$<previous command>$$);`. The new tables can stay.

## Stamp rules (one stamp per scan)
- `earn()` for a **stamps** program accepts exactly one stamp per call and refuses a second stamp for the same customer
  within `ops_settings.stamp_min_interval_seconds` (default 10) with `duplicate_scan`. A retry with the same
  `request_id` is answered first and is never affected. Points programs and redemptions are unchanged.
- Change the interval: `update ops_settings set value='5'::jsonb where key='stamp_min_interval_seconds';` (`0` turns the
  duplicate guard off; the one-stamp rule stays). The setting is read inside `earn`, so it applies immediately.
- Deploy order: apply migration `20261203140000` first, then publish the page. A page that was already open keeps the
  quantity picker until it is reloaded; its requests for 2 or more stamps are answered with an error, never applied.
- Customer-visible effect: a cashier who presses stamp twice within 10 seconds sees "This customer was just stamped".

## F-05: cron and worker status
- Layers:
  - pg_cron only queues the request; "succeeded" in `cron.job_run_details` means queued.
  - pg_net waits up to 155 s (before: 5 s default).
  - The worker stops starting new work after 90 s (`RUN_DUE_BUDGET_MS`, max 100 s). Campaigns may use 60 % of it, so
    Wallet card updates are never starved by a long campaign. Work already started can take up to ~40 s more (a batch
    of 10 messages, 5 at a time, each with a 10 s token and a 10 s request timeout), which keeps the worst case under
    the 150 s wall-clock limit of the Free plan. Remaining cards and campaigns are handed back untouched, without
    counting an attempt.
  - Stopping at the time budget is **progress, not failure**: it does not make the run `partial`. A campaign that is
    not progressing is caught by `campaign.stuck`.
- Truth sources:
  - `ops_cron_ticks.outcome`: `ok | empty | partial | skipped | failed | non_2xx | timeout | http_error |
    no_response | enqueue_failed`.
  - `ops_worker_runs`: `running | ok | partial | failed | abandoned`.
- Overlap: `worker_run_begin` admits one run at a time. A second call answers `{"status":"busy"}`, recorded as
  `skipped`. A run killed by the platform becomes `abandoned` after 7 minutes.
- Useful queries:
  - `select outcome, count(*) from ops_cron_ticks where created_at > now() - interval '1 day' group by 1;`
  - `select * from ops_worker_runs order by started_at desc limit 20;`

## F-06: campaign recovery
- States per recipient (`campaign_deliveries`): `pending → sending → sent | not_in_wallet | failed | unknown`.
- `unknown`: Google may have delivered it (timeout, network error, worker killed, or an HTTP 500/502/504 answer: the
  request may have been processed before the error). It is **never resent automatically**. Only HTTP 429 and 503
  ("throttled / unavailable": nothing was delivered) are retried, at most 3 times per recipient.
- A campaign is closed only when every recipient has a final state. A worker that stops early for any reason (time
  budget, credentials refused, an error, a lease it lost) hands the campaign back: untouched recipients stay
  `pending` for the next run, in-flight ones become `unknown`.
- A campaign whose lease expires is resumed by the next run. Only `pending` recipients are sent. After 5 claims it
  is closed with what was delivered.
- Campaigns left in `sending` by the old worker (no lease owner) are closed after 30 minutes as `failed`, with
  `outcome='interrupted'`. They raise the `campaign.interrupted` alert for a person to decide.
- Manual review: `select id, business_id, status, outcome, recipients, failed, last_error from campaigns where outcome in ('partial','interrupted') order by finished_at desc;`.
  Resending a campaign to `unknown` recipients is a human decision. Create a new campaign for exactly those
  customers if wanted.
- The merchant UI is unchanged. Final status stays `sent` or `failed`, and `recipients`/`delivered`/`failed` keep
  their old meaning.

## F-07: alerts
- `ops_check()` runs every 10 minutes and keeps one row per alert key in `ops_alerts`
  (open → resolved, with occurrences and timestamps).

| key | severity | condition |
|---|---|---|
| `cron.run_due.failing` | critical | 2 of the last 3 ticks failed (timeout, non-2xx, http error, no response, enqueue failure, failed) |
| `cron.run_due.partial` | warning | the last 3 ticks were all partial |
| `cron.run_due.missing` | critical | no tick for 20 minutes (job stopped) |
| `worker.run_due.failed` | warning | at least 2 runs failed or were killed within an hour |
| `wallet.google_auth` | critical | Google refused the credentials in the last 3 runs |
| `wallet.sync_failing` | warning | cards with at least 5 failed updates (detail: error categories) |
| `wallet.sync_given_up` | warning | cards at the 20-attempt cap |
| `campaign.stuck` | warning | sending without progress for 15 minutes (campaign ids) |
| `campaign.interrupted` | warning | closed as interrupted in the last 7 days |
| `campaign.unknown_delivery` | warning | recipients with an unknown outcome in campaigns closed in the last 7 days (campaign ids and a count) |
| `registration.spike:<business>` | warning | at least 40 QR sign-ups for one shop in an hour (cap 60) |
| `registration.global_spike` | warning | at least 300 QR sign-ups in an hour across all shops |
| `backup.stale` | warning | no verified backup in 26 h |
| `backup.failed` | critical | the latest backup run failed |
| `backup.integrity` | warning | the latest backup was taken from data that breaks an invariant (the backup is kept) |

- Not monitored (no data source in the database), to be covered by the Supabase dashboard (Logs → Edge Functions, or a
  log drain) once the project is on a plan that offers it:
  - repeated failures of the user-facing Edge Function actions (`save-link`, `update`, `message`, `sync-class`, `join`);
    only the scheduled `run-due` worker is monitored here;
  - a growing backlog of Wallet cards that are waiting for an update but not failing.
- Delivery (migration `20261203190000_ops_alert_delivery.sql`, **not yet applied to production**):
  - **Receiver, from Vault only.** `mahalli_alert_webhook` = the https URL. If it is `https://api.telegram.org/bot<token>/sendMessage`
    and Vault also has `mahalli_telegram_chat_id` (a number such as `-100123…`, or `@channelname`), the alert goes to Telegram as
    `{chat_id, text}` (short text: severity, message, key, count, first seen, truncated detail). Any other https URL gets
    the JSON payload exactly as before. Telegram URL without a valid chat id = "not configured": nothing is sent.
  - **Confirmed delivery.** The pg_net request id is stored on the alert; each `ops_check` reads the real response
    (`net._http_response`). Only a 2xx marks the alert notified. `ops_alerts.delivery_state`:
    `none` (never sent / not configured), `pending` (waiting for the response), `ok`, `failed` (will retry), `gave_up`.
    `notify_attempts` and `last_delivery_error` (`http_<status>`, `timeout`, `http_error`, `no_response`, `enqueue_failed`; never
    the response text or URL) show why. A response that never appears counts as `no_response` after 1 hour.
  - **Bounded retries.** Back-off 10 min x attempt, at most `alert_retry_max` (default 5) attempts, then `gave_up` until the
    normal re-notify window (`alert_renotify_hours`, 6 h) passes, then one new cycle. A resolved notice that cannot be
    delivered after 5 attempts is dropped (the table keeps the history). At most `alert_max_per_run` (default 10)
    requests per check, critical alerts first. One request in flight per alert, so a slow receiver cannot be flooded.
  - Lifecycle is unchanged: a message when an alert opens, again every 6 h while it stays open, once when it resolves.
    A resolved notice waits until the open message was confirmed.
  - Look at failures: `select key, delivery_state, notify_attempts, last_delivery_error, notify_sent_at from ops_alerts where state='open';`
  - A failing delivery cannot be alerted through the same failing channel: it is visible in the table only, and the external
    heartbeat below is what notices a dead monitor.
- **Heartbeat (optional, B3).** Vault `mahalli_heartbeat_url` (https). `ops_check` GETs it as its last step, every 10 minutes,
  with nothing attached. It is separately guarded: a failing heartbeat never affects alerts, and if `ops_check` itself crashes
  or pg_cron / the database stops, **no heartbeat is sent**, which is exactly what the external monitor should alert on.
  Without the secret nothing is sent. The result is in `ops_check()->>'heartbeat'`.
- Setup (owner, manual; nothing below has been done):
  1. Telegram: create a bot with @BotFather (keep the token secret), start a chat with it (or add it to a private group/channel),
     and note the chat id.
  2. `select vault.create_secret('https://api.telegram.org/bot<TOKEN>/sendMessage', 'mahalli_alert_webhook');`
     `select vault.create_secret('<chat id>', 'mahalli_telegram_chat_id');`
     (If `mahalli_alert_webhook` already exists, update it instead of creating a second one.)
  3. Wait for the next check or run `select public.ops_check();`, then confirm `delivery_state='ok'` on the open alerts.
  4. External monitor (any uptime service with a heartbeat/"cron monitor" URL and email or Telegram notification; free tiers are
     typical but check the provider's current terms): create one **heartbeat monitor** with an expected interval of 10 minutes and
     a grace period of about 25 minutes, put its ping URL in Vault as `mahalli_heartbeat_url`; create one **HTTP monitor** for the
     site URL (https://hsnq2022022-cyber.github.io/mahalli/ , expect 200) with a 5-minute interval. Route both to a channel
     other than the alert bot (e.g. email) so one outage cannot silence both. The heartbeat URL is a secret.
  5. Rollback: `delete` the three Vault secrets (alerts then stay in the table only) or set `alerts_enabled` to false.
- Silence everything temporarily: `update ops_settings set value='false' where key='alerts_enabled';`.

## F-02: merchant e-mail (manual checks; this session cannot read Auth settings: Management API 401)
The code side was reviewed:
- Sign-up and team sign-up use `emailRedirectTo = <site>/`.
- Password reset uses `resetPasswordForEmail(..., {redirectTo: <site>/})`, PKCE flow.
- "Email not confirmed" and e-mail rate-limit errors have messages.

Nothing in the code can make e-mail delivery work; it is configuration. In the Supabase dashboard:
1. Authentication → Emails → **SMTP Settings: enable custom SMTP.** Without it, Supabase's built-in sender only
   delivers to the project team's own addresses and at a few messages per hour, so real merchants never receive
   the confirmation e-mail. Use Resend, Brevo, Amazon SES or Postmark, with a verified sender domain (SPF/DKIM).
2. Authentication → URL Configuration:
   - Site URL = `https://hsnq2022022-cyber.github.io/mahalli/`.
   - Redirect URLs include exactly that URL (and the custom domain if one is added later).
3. Authentication → Sign In / Providers → Email: "Confirm email" **ON** (do not disable it). Keep "Secure email
   change" ON. Set a minimum password length of 8 or more.
4. Authentication → Rate Limits: raise "emails sent per hour" to match the SMTP provider's quota.
5. Authentication → Attack Protection: enable leaked-password protection (also audit F-18).
6. Tests, with an address outside the project team:
   - (a) sign up and receive the e-mail, open the link on the same browser and land signed in;
   - (b) open the link on another device: the account is confirmed, but there is no session there because of
     PKCE, so sign in manually;
   - (c) open the same link twice: the second time Supabase reports it as invalid;
   - (d) open the link after it expires (default 24 h);
   - (e) "Forgot password": open the e-mail in the same browser within an hour, then set a new password;
   - (f) request more e-mails than the rate limit allows and see the rate-limit message.

Known code gap (not changed, needs UI approval): when Supabase redirects back with
`?error=access_denied&error_code=otp_expired` (an expired or reused link), or a PKCE code from another browser
cannot be exchanged, the page shows the landing page without explaining why. Proposed fix: on boot, read
`error_code` from the query or hash, show one toast (two new i18n keys: link expired or invalid / link opened on
another device, sign in), and clean the URL. That adds visible text, so it waits for approval.

## F-03: Google Wallet production readiness (external; nothing to fix in code)
Verified in code and production:
- Class id `<issuer>.mahalli_<business uuid without dashes>`.
- Object id `<issuer>.<customer code>`.
- Save link signed with the service account (RS256), `origins` = the site origin.
- Class created with `reviewStatus: UNDER_REVIEW`.
- Updates are PATCHed by the reliable worker.
- In production the service account obtains an access token (run-due preflight `aborted:false`).

Owner actions in the Google Pay & Wallet Console (issuer `3388000000023248724`):
1. Complete the business profile (name, address, website, logo) and accept the terms.
2. Request **publishing access** for the Generic/Loyalty API ("Request publishing access"). Approval moves the
   issuer from demo to live. Until then, only test accounts listed in the console can save cards.
3. Confirm the service account is listed under Users with the Developer role.
4. After approval, run the real-card test on Android (Google Wallet installed), with a real customer created in a
   test shop:
   - join via the QR code → "Add to Google Wallet" → the card appears with the shop name, logo and colour;
   - stamp it, and the card updates within 5 minutes (worker) or at once (`update` action);
   - reach a reward: the "reward ready" text appears and the expiry date is shown;
   - redeem it, and the card updates;
   - send a campaign: a notification arrives exactly once;
   - delete the customer: further updates stop and no error loop appears in `ops_alerts`.
5. Only after step 4 passes may Wallet be called production-ready.

## F-04: CAPTCHA (prepared, not active)
Server side is ready and tested:
- Edge Function `join` verifies a Cloudflare Turnstile token with siteverify. The hostname and action are checked;
  expired and replayed tokens are refused by Cloudflare.
- If the provider is down (outage, timeout), sign-up is still allowed but with a strict 5/h per-IP limit.
- If **our** configuration is wrong (secret missing or rejected), sign-up through this function is refused with 503
  instead of silently running without protection.
- The client address is `cf-connecting-ip` only (set by Cloudflare, which overwrites a client-supplied value);
  `x-real-ip` and `x-forwarded-for` are not trusted. A request without it is refused.
- The per-IP (30/h) and per-shop (60/h) limits are unchanged.
- `ops_settings.captcha_required` closes the direct anon path when turned on.

Needs approval before it can be switched on (UI change):
- A Turnstile widget on the sign-up form (Turnstile's "invisible" or "managed" mode can still show a challenge). The
  widget must be rendered with `data-action="join"` (or `action: 'join'`): the function rejects tokens whose action
  differs.
- CSP additions: `script-src https://challenges.cloudflare.com` and `frame-src https://challenges.cloudflare.com`.
- The page then calls the `join` function instead of `join_program`.

Then:
1. Cloudflare dashboard → Turnstile → add the site (hostname `hsnq2022022-cyber.github.io`) to get a site key
   (public) and a secret key.
2. `supabase secrets set TURNSTILE_SECRET_KEY=...`. Optional: `TURNSTILE_HOSTNAME`.
3. Deploy `join`, ship the page change, verify sign-ups work.
4. Only then: `update ops_settings set value='true' where key='captcha_required';`.

Abnormal sign-up activity already raises `registration.*` alerts (F-07), with or without CAPTCHA.

Boundaries of this protection (reviewed, not changed):
- It covers **customer** sign-up (`join_program`) only. Registration of **merchants and staff** goes through Supabase
  Auth; its own CAPTCHA is Authentication → Attack Protection (also needs a widget on the merchant form) and is not
  configured here. Auth e-mail rate limits are the current guard (see F-02).
- While `captcha_required` is on, the page's direct `join_program` call answers `captcha_required` for everyone,
  including an existing member who "joins" again to get their card back. Members should then use the login path
  (`member_login`, unchanged, limited to 20 attempts per 15 minutes per IP plus a 5-failure lockout).
- The per-IP limits rely on `cf-connecting-ip`/`_client_ip()` being set by Cloudflare. Not verified by an experiment
  against production (that would need real requests with forged headers); the reasoning is in `validate.ts`.

## Production readiness checklist: Task A (customer lockout) and Task B (alert delivery)
Nothing below has been done or verified in production. Every check is **read-only** and is run by the owner or an authorized
operator in the Supabase SQL editor / CLI; never select a secret's value. Canonical site URL:
`https://hsnq2022022-cyber.github.io/mahalli/` (the repository was renamed from `walla-qr`; the old path is not expected to work).

### 1. Migrations: dependencies and order
| Migration | Needs (must already be applied) | Touches |
|---|---|---|
| `20261203180000_customer_login_lockout.sql` (A) | `20261202110000` (customer_secrets), `20261202230000` (rate_limits), `20261202270000` (`_plan_ok`), `20261203130000` (`join_program_verified`, `captcha_required`) | `customer_secrets` (+`window_start`), `rate_limits` rows, `_check_password`, `_join_core` (7 -> 8 args), `join_program`, `join_program_verified`, `member_login`, `reset_member_password` |
| `20261203190000_ops_alert_delivery.sql` (B) | `20261203100000` (cron ticks, `ops_classify_ticks`), `20261203120000` (`ops_alerts`, `ops_settings`, `ops_check`) | `ops_alerts` (+6 columns), `ops_settings` (+2 rows), `_ops_notify`, `ops_check`, new `_ops_send`, `ops_classify_alert_deliveries`, `_ops_heartbeat` |
- A and B do not depend on each other: applying them in either order, and rolling back either one alone or both in reverse order,
  was tested locally (`supabase/tests/migration_rollback.sh`). Each file is safe to apply statement by statement (no gap without a
  working `_join_core` / `ops_check`); apply each in a single transaction anyway.
- **Rollback scripts** (not in the migration path, never auto-applied, tested locally only): `supabase/rollback/20261203180000_customer_login_lockout.down.sql`
  and `supabase/rollback/20261203190000_ops_alert_delivery.down.sql`. They restore the previous function definitions and ACLs
  exactly, keep all business data (password hashes, `failed_attempts`, `locked_until`, alert rows), drop only what the migration added
  (A: `window_start`, the `login_fail` counters; B: the six delivery columns, the two settings rows, the new functions) and do not
  touch Vault secrets. After B is rolled back, delete or replace a Telegram URL left in `mahalli_alert_webhook` (the old code would
  send it the legacy JSON body and Telegram would reject it).
- Recommended order and checks: section 7 below.

### 2. Read-only checks of what production has (run before applying anything)
1. Applied migrations vs the repository:
   `select version, name from supabase_migrations.schema_migrations order by version;` and compare with `ls supabase/migrations`.
   (A corrective `fix_campaigns_guard_invoker` exists only in production history. `20261203160000` is documented as not applied.)
2. Is A or B already there?
   `select proname, pronargs from pg_proc where pronamespace = 'public'::regnamespace and proname in ('_join_core','_login_fail_blocked','_ops_send','_ops_heartbeat') order by 1, 2;`
   Before A: `_join_core` with 7 args only; after A: 8 args, plus both `_login_fail_*`. Before B: no `_ops_send`.
3. Prerequisites: `select count(*) from pg_proc where pronamespace='public'::regnamespace and proname in ('_rate_ok_ip','_plan_ok','join_program_verified','ops_classify_ticks','ops_check');` must be 5.
4. Definition drift (optional, strongest): `select md5(pg_get_functiondef('public.member_login(text,text,text,text)'::regprocedure));` and the same for `join_program` / `_check_password`, compared with the same query on a local database built from the repository.
5. Cron jobs: `select jobname, schedule, active from cron.job where jobname like 'mahalli-%';` expect `mahalli-ops-check` (*/10) and the run-due job (*/5) active.
6. Current alerts: `select key, severity, state, notified_at from ops_alerts order by state, key;`

### 3. Vault secrets (names only: `select name, created_at from vault.secrets where name like 'mahalli_%' order by name;`)
| Name | Needed for | Required? |
|---|---|---|
| `mahalli_cron_secret` | `run_due_tick()` and the `wallet` function's `verify_cron_secret` | already required by the existing worker |
| `mahalli_alert_webhook` | alert delivery (a Telegram `sendMessage` URL or any https receiver) | only to receive alerts |
| `mahalli_telegram_chat_id` | Telegram mode (a number such as `-100…`, or `@channelname`) | only with a Telegram webhook URL |
| `mahalli_heartbeat_url` | external dead-man's switch (https) | optional |
Check what exists before creating: update an existing secret instead of creating a second one with the same name.

### 4. Edge Function secrets (names only: `supabase secrets list --project-ref kaenadpxynaovsibnjfg`)
- `wallet`: `GOOGLE_WALLET_ISSUER_ID`, `GOOGLE_SERVICE_ACCOUNT_JSON`, `SITE_ORIGIN`; optional `RUN_DUE_BUDGET_MS`.
  Set `SITE_ORIGIN` to **`https://hsnq2022022-cyber.github.io/mahalli`** (no trailing slash needed). If it is unset the code now
  defaults to that value; before this change the default pointed at the old `/walla-qr` path, which only affected the pass-logo
  fallback (`<SITE_ORIGIN>/icon-512.png`); CORS and the Wallet `origins` use only the host.
- `join` (not used by the page, CAPTCHA not enabled): `TURNSTILE_SECRET_KEY`, optional `TURNSTILE_HOSTNAME`, `SITE_ORIGIN`. Not needed for A or B.
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` are provided by the platform.
- Neither migration needs a new Edge Function secret and neither requires deploying a function (the `SITE_ORIGIN` default change in
  `wallet`/`join` only takes effect when those functions are redeployed; setting the secret takes effect without that).

### 5. Supabase Auth URL configuration (dashboard: Authentication, URL Configuration; owner action, not verified)
- Site URL = `https://hsnq2022022-cyber.github.io/mahalli/`
- Redirect URLs must include exactly that URL. The page builds its e-mail confirmation and password-reset redirects from
  `location.origin + location.pathname`, so a Redirect URL list that only has the old `/walla-qr/` path breaks merchant
  confirmation and reset e-mails. Remove the old entry only after confirming nobody uses it.
- Ask whether any QR code, flyer or link was distributed with `/walla-qr/`: GitHub does not redirect old Pages paths after a rename.

### 6. Telegram and the external heartbeat
- Setup steps are in "F-07: alerts" above. No bot, secret or monitor exists yet.
- **Warning: `backup.stale` was reported open by the earlier audit** (backups are deliberately deferred, so no verified backup is recorded; current state unverified).
  The moment a webhook is configured, this alert is delivered and then repeated every 6 hours, and `backup.failed` / `backup.integrity`
  rules behave the same. Decide before enabling Telegram: accept the repeating message, or silence delivery with
  `update ops_settings set value='false' where key='alerts_enabled';` (that silences **every** alert, not only the backup one).
  There is no per-alert mute in the current code.
- First delivery test: after setting the secrets, run `select public.ops_check();` and read
  `select key, delivery_state, notify_attempts, last_delivery_error from ops_alerts;` (`ok` = a 2xx was seen; the first real message is sent then).
- External monitor: one heartbeat monitor (expected every 10 minutes, grace about 25) fed by `mahalli_heartbeat_url`, and one HTTP monitor for the site URL;
  route them to a channel other than the alert bot.

### 7. Known risks of Task A (read before applying)
- **Lockout abuse:** anyone who knows a customer's phone number can lock that customer's login for 15 minutes with 10 wrong
  attempts (and re-lock it). Counting is per customer, so this is possible from many IPs; one IP can lock about 3 customers per 15
  minutes. Remedy for a customer: the shop's "reset password" button (clears the lock) or waiting.
- **Shared-IP allowance:** the `login_fail` allowance is 30 failures per IP per 15 minutes. Customers behind a shared mobile-carrier
  address share it; once it is exhausted every login/join from that IP gets `rate_limited` for the rest of the 15-minute window,
  including correct passwords and new sign-ups. The signup limiter (30/hour per IP) is unchanged.
- **Old `login` limiter removed:** successful logins and attempts answered `locked` have no total per-IP cap; the cost is bounded by
  the failure limit and by the per-IP row lock (about 10-15 logins/second per IP). A separate loose total-attempt limit was
  considered and deliberately **not** added; decide separately.
- The IP is read from `cf-connecting-ip` (falling back to the last `X-Forwarded-For` entry, unchanged from before). Without a trusted
  address the IP limits do not apply; the per-customer lock still does.
- Behaviour change: the old policy locked after 5 failures with no window; the new one locks after 10 within 15 minutes.
  The tenth wrong attempt still answers `wrong_password`; the lock shows from the next attempt.

### 8. Recommended safe order (each step needs the owner's explicit approval)
1. Section 2 read-only checks; fix `SITE_ORIGIN` and the Auth URLs (sections 4 and 5).
2. Run the rollback test once more on the exact commit (`bash supabase/tests/migration_rollback.sh`) and keep the two `.down.sql` files at hand.
3. Decide the `backup.stale` question (section 6), then apply **B**, set the Vault secrets, run `ops_check()` once and confirm `delivery_state='ok'`.
4. Create the external monitors and confirm the heartbeat and site checks go green.
5. Apply **A** in a quiet period; test with a throw-away customer: a wrong password, ten wrong passwords (lock), a correct login; watch `ops_alerts` and the lock counts for a few days.
6. Update `docs/STATUS.md` with what was applied and when.

### 9. Task C execution record (3 Dec 2026, owner-approved, verified on production)
Applied in this order, with the file contents unchanged: B `ops_alert_delivery` (production version `20261203184353`), then A `customer_login_lockout`
(`20261203184455`). Production now lists 34 migrations. Public function definitions (68) match a repository-built database after
comments and whitespace are removed; ACLs of the changed functions are as in section 1 (internal functions `service_role` only).
- Section 8 steps 3 and 5 are done **except** the Vault secrets, the external monitors and the throw-away customer test, which were deliberately skipped:
  no `mahalli_alert_webhook`, `mahalli_telegram_chat_id` or `mahalli_heartbeat_url` exists, so `ops_check()` returns `notified: 0` and queues no request;
  `backup.stale` stays open (never delivered). The lockout was **not** exercised against production (no test rows were created); evidence is the local suite
  (`customer_lockout.sh`, 75 checks) plus matching definitions and ACLs.
- Auth (section 5 done): Site URL `https://hsnq2022022-cyber.github.io/mahalli` (as set by the owner, no trailing slash); Redirect URLs
  `https://hsnq2022022-cyber.github.io/mahalli/` and, temporarily, `https://hsnq2022022-cyber.github.io/walla-qr/`. Remove the old entry once nobody uses it.
  Not verified: that the Pages site is live at `/mahalli/` and that confirmation/reset e-mails land there.
- `SITE_ORIGIN` (section 4 done): set to `https://hsnq2022022-cyber.github.io/mahalli`; presence verified by name only. No function was redeployed, so the
  deployed code's fallback is still the old path until a new instance starts or the functions are redeployed.
- Leaked-password protection: **not enabled.** The organization is on the Free plan; the feature needs a paid plan as far as I know. Auth minimum password length is still 6 (unchanged).
- When you later enable alerts: first decide the `backup.stale` question (section 6). Creating `mahalli_alert_webhook` (and the chat id) makes the open
  `backup.stale` alert deliver at the next `ops_check()` and repeat every `alert_renotify_hours` (6) until a verified backup is recorded.
  Then run `select public.ops_check();` and read `delivery_state` / `last_delivery_error` in `ops_alerts`.
