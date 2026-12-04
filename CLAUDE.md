# MAHALLI (محلي) — project context and rules for coding agents

**Start here:** read `docs/STATUS.md` (current state, what is pending, next steps) before doing anything. Keep it updated when you finish a task. Do not read `site/app.js` or `site/i18n-*.js` whole; search for what you need.

Digital loyalty cards (stamps or points) for local shops. The customer needs **no app**: they scan the shop's QR code, sign up on a web page, and the card is added to **Google Wallet**. Shop owners use a mobile-style web dashboard.

## What is deployed
- **`site/`** — the product. Static single-page app (vanilla JS, no build step), published by GitHub Pages from **`main` only**, by the `deploy` job of `.github/workflows/ci.yml`, which runs only after the browser, PostgreSQL and Deno jobs all pass. The artifact excludes `tests/`, `tools/`, `eslint.config.mjs` and READMEs (`.github/scripts/prepare-pages.sh`). CI runs on every branch push; it never retries a failing test.
- **Production vs repository:** as of 4 Dec 2026 all migrations in `supabase/migrations/` are applied to production (plus a corrective `fix_campaigns_guard_invoker` that exists only in production history; the repo file is already correct), Edge Function `wallet` v16 (4 Dec 2026, commit `91ebf24`) is deployed from the repo (`join` is v2 and `wallet-stamps` v2 in production; not re-compared on 4 Dec), and `main` is the production branch. Backups remain deferred and inactive; the `join` CAPTCHA is not enabled (no `TURNSTILE_SECRET_KEY`, page does not call `join`). Details: "الإنتاج مقابل المستودع" in `docs/STATUS.md`.
- **Supabase** (project `kaenadpxynaovsibnjfg`): Postgres with RLS, Auth (merchants, email + password), Storage bucket `logos`, Edge Function `wallet` (`supabase/functions/wallet/index.ts`). Schema lives in `supabase/migrations/` (apply in filename order).
- `lib/`, `android/`, `ios/`, `web/`, `test/` — an **older Flutter customer app, not used** by the product. Do not extend it unless asked.

## Layout of `site/`
`index.html` → `security.js`, `i18n-ar.js`, `i18n-en.js`, `lang.js`, `demo-data.js`, vendored libs, `config.js` (public keys only), `app.js` (router + all screens). `privacy.html`/`terms.html` are generated: `node site/tools/build-legal.js`.

## Commands
- Tests (need `playwright` + Chromium): `node site/tests/i18n-e2e.js` (VIEWPORT=320x640|390x844|1100x900), `lang-detect.js`, `security.js`, `onboarding.js`, `visual-identity.js`, `support.js`, `e2e-cloud-mock.js` — see `site/tests/README.md`. CI runs all of them; run them before pushing site changes.
- Backend tests (local Postgres on 127.0.0.1:55432, see `loadtest/README.md`): `supabase/tests/loyalty_reliability.sh`, `ops_reliability.sh`, `stamp_integrity.sh`, `permissions.sh`, `wallet_nearby.sh`, `wallet_design_sync.sh` (all six run in CI); `ops/backup/test_backup.sh` (backups deferred, not in CI); Deno: `deno test supabase/functions/`. Operations and backups: `docs/OPS_RUNBOOK.md`, `docs/BACKUP.md`.
- Lint: `eslint -c site/eslint.config.mjs site` (needs `eslint`, `@eslint/js`, `globals`).
- Load tests: `loadtest/` (local targets only). Results and limits: `loadtest/RESULTS.md`.

## Rules for UI text (i18n)
- Exactly two languages: `ar` (Iraqi wording) and `en`. **Never hardcode user-facing text in `app.js`**: add the key to BOTH `i18n-ar.js` and `i18n-en.js` and use `t('key', {p0: value})` (`tl('key')` for module-level constants). Keep `{pN}` placeholders identical in both files.
- Arabic vocabulary is fixed: زبون/زبائن (not عميل), ماكو, هسه, تكدر, شلون. Brand: محلي / MAHLI. Demo shop: قهوة ميلانو / Milano Coffee.
- Do not name a local variable `t` (it shadows the translate function). Layout must work in RTL and LTR: use logical CSS properties.
- `i18n-*.js` are edited by hand now (the header comment mentions the old generator; ignore it).

## Security rules
- No secrets in the repo. `config.js` may hold only the Supabase **publishable** key. Service-account keys and the Wallet issuer ID live in Supabase Edge Function secrets, never in files, commits, logs or chat.
- Every user-supplied value rendered into HTML goes through `esc()`; URLs through `safeHttps`/`safeLogo`; no inline `<script>` (the CSP meta forbids it); keep CSP `connect-src` as narrow as it is.
- Balances change only through the RPCs `earn`, `redeem`, `add_customer` (server side). Do not add table policies that let clients write balances.
- Schema changes go in a new migration file in `supabase/migrations/` plus RLS; test it on a local Postgres first (`loadtest/db/`). **Do not change the production Supabase project, deploy the Edge Function, or run load tests against production without the owner's explicit approval.**
- Verify before claiming: say "verified", "implemented but not verified", or "blocked". Never claim a vulnerability is fixed or a capacity is reached without a test.

## Git
- Work on a feature branch and open a PR; merge or push to `main` / the default branch only when the owner asks. Never force-push. Check `git status` and `git diff --check` before committing; don't commit build output or generated reports.
- The Google Wallet integration is in demo mode until Google approves the issuer's publishing access.
