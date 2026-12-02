# Backup and recovery (F-01)

## Current state (verified 2026-12-02)
- Supabase organisation plan: **Free** (`get_organization` → `plan: free`).
- Free projects have **no downloadable daily backups and no Point-in-Time Recovery (PITR)**. They can also be
  paused after a period of inactivity. Until this changes, **there is no reliable way to restore production**.
- The repository is **public**, so backups must never be stored as GitHub artifacts, release assets or commits.

## Recommendation
1. **Upgrade the organisation to Pro** (~25 USD/month). Daily backups are kept 7 days and restorable from the
   dashboard, and the project is never paused. Add **PITR** (paid add-on) if losing up to 24 hours of stamps is
   unacceptable.
2. **Run an independent encrypted logical backup daily** (this repository's tooling), even on Pro. It protects
   against account-level problems and accidental deletes discovered after 7 days. It is also the only option
   while the plan is Free.

## What the tooling does
`ops/backup/backup.sh`:
- Opens one read-only snapshot and runs two dumps inside it:
  - `public` (schema + data): shops, programs, branches, team, customers with balances, the full ledger
    (`events`), reward grants, redemptions, campaigns and delivery state, plus the ops tables.
  - `auth.users` + `auth.identities`: merchant and staff logins, including password hashes.
- Computes row counts and order-independent fingerprints of balances, the ledger, reward grants, shops, programs,
  branches and team in the same snapshot (`ops/backup/checksums.sql`).
- It refuses to back up data that breaks invariants (reward counter ≠ active grants, negative balances).
- **Restores the dump into a throwaway Postgres and compares counts and fingerprints** (`restore_check.sh`). A
  backup that does not restore identically is never kept.
- Encrypts both archives with **age** to a public key. The private key never touches CI.
- Writes a manifest with counts, digests and the sha256 of each encrypted file. It contains no personal data.
- Prints nothing personal, so it is safe for public CI logs.

Not included, and to be restored from their source instead:
- Vault secrets (cron secret, alert webhook) and Edge Function secrets (Google service account, Turnstile):
  re-create them from the owner's password manager.
- Storage objects (shop logos): owners can re-upload them; optional `rclone` copy of the `logos` bucket.
- pg_cron jobs: re-created by the migrations (`20261203100000`, `20261203120000`) and
  `supabase/scheduled-campaigns-setup.sql`.

## Frequency and retention
- Daily at 01:41 UTC (`.github/workflows/backup.yml`). Set the retention with the bucket's lifecycle rule:
  keep **30 daily** copies. Optionally keep one copy per month for 12 months in a second prefix.
- Expected worst-case data loss without PITR: about 24 hours.

## One-time setup (owner, manual; nothing here has been configured)
1. Create an age key pair **on your own computer**: `age-keygen -o mahalli-backup-key.txt`. Keep the file
   offline, with a second copy (for example a USB key in a safe). The line `# public key: age1...` is the recipient.
2. Create a private bucket (Cloudflare R2 or Backblaze B2 are cheapest). Create an API key limited to that bucket,
   **write-only if the provider allows it**. Add a lifecycle rule deleting objects older than 30 days.
3. In Supabase → Project Settings → Database → Connection string → **Session pooler** (IPv4). Use the
   `postgres` user, or a dedicated read-only role plus `EXECUTE` on `public.ops_record_backup`.
4. GitHub → repository → Settings → Secrets and variables → Actions:
   - secrets: `BACKUP_DB_URL`, `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY`
   - variables: `BACKUP_AGE_RECIPIENT` (age1...), `BACKUP_S3_ENDPOINT` (https://...), `BACKUP_S3_BUCKET`
5. After the workflow is on the default branch: Actions → "Database backup" → Run workflow. Expect a green run,
   three files in the bucket and a row `status='ok'` in `public.ops_backup_runs` (the `backup.stale` alert then
   resolves).
6. Monthly restore drill (below), with the date written down.

## Restore drill (monthly, and before trusting the setup)
On a computer with Docker, age and PostgreSQL 17 client tools:
```
docker run -d --name scratch -e POSTGRES_PASSWORD=scratch -p 55499:5432 postgres:17
aws s3 cp s3://<bucket>/mahalli/<stamp>-public.dump.age . --endpoint-url <endpoint>   # and -auth, -manifest.json
AGE_IDENTITY=mahalli-backup-key.txt ops/backup/restore_drill.sh . <stamp> postgresql://postgres:scratch@localhost:55499/postgres
```
`{"ok":true,...}` means: the files were not altered (sha256), they decrypt, they restore, and every count and
fingerprint equals the snapshot. Afterwards, delete the container and the decrypted copies.

## Disaster recovery into a Supabase project (procedure, not yet rehearsed)
1. Create a new Supabase project (same region) or use the repaired one. Apply `supabase/migrations/` in filename
   order **only if restoring into an empty project without data**. Otherwise restore the schema from the dump.
2. Decrypt both archives (`age -d -i key -o public.dump <stamp>-public.dump.age`).
3. Auth users first, data only (Supabase owns the auth schema):
   `pg_restore --data-only --no-owner -d "$NEW_DB_URL" auth.dump`
4. Application data: into an empty project without migrations,
   `pg_restore --no-owner -d "$NEW_DB_URL" public.dump`. Into a project where the migrations already created the
   tables, use `pg_restore --data-only --no-owner --disable-triggers -d "$NEW_DB_URL" public.dump`. The second
   form keeps the triggers from rewriting history; it needs the `postgres` role.
5. Run `ops/backup/checksums.sql` on the new database and compare it with the manifest's `data` (must be equal).
6. Re-create Vault secrets and Edge Function secrets, deploy the functions, re-create cron jobs
   (`supabase/scheduled-campaigns-setup.sql` + migrations), re-upload logos, then point `site/config.js` at the new
   project if its URL changed.
7. Wallet cards keep working: object ids depend on the issuer id and the customer code, which are restored.

## Verification status
- LOCAL VERIFIED (`ops/backup/test_backup.sh`, 16/16): backup, restore check, drill with the private key, wrong key,
  corrupted archive, altered manifest, integrity refusal, recording into `ops_backup_runs`, no personal data in logs
  or manifest.
- NOT TESTED: the GitHub workflow itself, S3 upload, a dump of the real production database (needs the owner's
  authorisation and credentials), and the restore into a real Supabase project.
