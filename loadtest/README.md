# Load tests

Everything here targets **local, isolated** systems only (the scripts refuse non-local hosts). Nothing touches github.io or the production Supabase project.

## A. Public site (static files)
```bash
node loadtest/serve.js 8080 &                       # local stand-in for the static host (gzip, ETag, max-age)
node loadtest/static-load.js --stages 100,250,500,750,1000 --stage-seconds 20 --hold-seconds 60 --server-pid $!
node loadtest/browser-render.js http://127.0.0.1:8080/index.html 15 ar    # real Chromium, cold cache
```

## B. Database logic (the customer operations) on a local Postgres
Uses the repository's real migrations on a plain Postgres 16 with small stand-ins for Supabase's `auth`/`storage` (`db/00-supabase-stubs.sql`), synthetic data (`db/10-seed.sql`) and `pgbench`:
```bash
python3 loadtest/db/run-pgbench.py 100 10 login          # one operation: join | login | card | program | earn
python3 loadtest/db/run-pgbench.py 1000 40 mix 100       # realistic mix, 1000 connected clients, 100 operations/s
python3 loadtest/db/run-pgbench.py 1000 60 mix           # closed loop (no think time): saturation
```
Requires `postgresql-16` server binaries (initdb/pg_ctl) and `pgbench`.
