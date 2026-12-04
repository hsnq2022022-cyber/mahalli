# Site tests

No test framework is installed in this repository; the scripts below only need Node 18+ and the `playwright` package with Chromium.

| Script | What it checks |
|---|---|
| `node site/tests/i18n-e2e.js` | Every screen and sheet of the demo account in Arabic and English: `lang`/`dir`, no Arabic on English screens, no stray Latin words on Arabic screens, missing translation keys, horizontal overflow. `VIEWPORT=320x640 / 390x844 / 1100x900`, `SHOTS=dir` for screenshots |
| `node site/tests/lang-detect.js` | Automatic language choice (country → browser → English), provider failures/timeouts, explicit choice always wins and persists, no IP stored, no reload on switch |
| `node site/tests/e2e-cloud-mock.js` | (served over a local http server) Sign-up, sync, team accounts, password recovery, customer edit/delete/export, sync, RPC calls, join page, stale tab, XSS and card-fixation checks against an in-memory fake of Supabase (client logic only) |
| `node site/tests/onboarding.js` | (local http server, fake Supabase) Onboarding and business type: blank-name sign-up refused, type saved on the owner's own business, back/forward keeps choices, interrupted onboarding resumes, legacy merchants unaffected, no duplicate business, finished owners and staff cannot re-enter setup |
| `node site/tests/visual-identity.js` | Self-hosted IBM Plex Sans Arabic (Arabic + Latin faces load from our own origin, no request to any other host on the app and legal pages), no Google Fonts host in HTML/CSP, token contrast ≥ 4.5:1, bilingual manifest and link-preview text |
| `node site/tests/join-flow.js` | (local http server, fake Supabase and Google, about 1 minute) Customer join/login page and card page in Arabic and English: new registration, existing login, invalid phone, duplicate phone, backend failure, dropped connection, locked account, double submit, RPC timeout; card page on Android (Google Wallet button) and iPhone (home-screen hint, no Wallet button), returning visitor, card link from the shop, balance refresh, remove from this device, Wallet timeout. Every request must end in a terminal UI state. |
| `node site/tests/support.js` | `support.html` without a session, in Arabic and English (`lang`/`dir`, text, WhatsApp/email links from `config.js`), served under two different Pages sub-paths; the More menu has exactly one Support item that opens it |
| `node site/tests/security.js` | CSP, secrets scan, XSS with hostile data and URLs, Wallet redirect allow-list, framing, prototype pollution |
| `node site/tools/build-legal.js` | Regenerates `privacy.html` / `terms.html` from the app's own messages |

Lint: `npx eslint -c site/eslint.config.mjs site` (needs `eslint`, `@eslint/js` and `globals`).


Database / Edge Function tests (local only):
- `supabase/tests/loyalty_reliability.sh` - idempotency (incl. concurrent sessions), ledger, retention, Wallet sync leases/backoff, on a disposable local Postgres (see `loadtest/README.md`).
- `deno test supabase/functions/wallet/wallet_sync_test.ts` - Wallet worker outcomes (success, HTTP error, timeout, 404, 403, version race).
