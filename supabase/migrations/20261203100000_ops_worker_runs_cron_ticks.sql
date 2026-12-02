-- F-05: the run-due worker reports what really happened.
--
-- Before: cron called net.http_post with pg_net's default 5 s timeout; the worker needs ~3 s when idle, so
-- any real batch timed out on the pg_net side, and cron.job_run_details said "succeeded" either way
-- (it only records that the HTTP request was queued).
--
-- Now:
--   * the cron job calls run_due_tick(): one HTTP request with a 155 s timeout (above the worker's own
--     100 s time budget, below the next 5-minute tick) and one row in ops_cron_ticks with pg_net's request id;
--   * ops_classify_ticks() reads pg_net's stored response and records the real outcome:
--       ok | empty | partial | skipped | failed | non_2xx | timeout | http_error | no_response | enqueue_failed;
--   * the worker itself records each run in ops_worker_runs (worker_run_begin / worker_run_end). begin
--     refuses a second concurrent run of the same worker, so a slow run is never overlapped.
-- No secrets are stored: ticks keep the HTTP status and at most 200 characters of the worker's own JSON.

create table if not exists public.ops_worker_runs (
  id uuid primary key default gen_random_uuid(),
  worker text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'ok', 'partial', 'failed', 'abandoned')),
  summary jsonb,
  error text check (error is null or char_length(error) <= 300)
);
create index if not exists ops_worker_runs_worker_idx on public.ops_worker_runs(worker, started_at desc);
alter table public.ops_worker_runs enable row level security;
revoke all on public.ops_worker_runs from anon, authenticated;

-- returns NULL when another run of the same worker is still active (the caller must stop: no overlap)
create or replace function public.worker_run_begin(p_worker text, p_stale_seconds int default 420)
returns uuid language plpgsql security definer set search_path = '' as $$
declare rid uuid;
begin
  perform pg_advisory_xact_lock(hashtext('mahalli_worker:' || p_worker));
  -- a run that never reported back (killed by the platform time limit) no longer blocks the next one
  update public.ops_worker_runs set status = 'abandoned', finished_at = now(), error = 'no finish reported'
    where worker = p_worker and status = 'running'
      and started_at < now() - make_interval(secs => greatest(p_stale_seconds, 60));
  if exists (select 1 from public.ops_worker_runs where worker = p_worker and status = 'running') then
    return null;
  end if;
  insert into public.ops_worker_runs(worker) values (p_worker) returning id into rid;
  return rid;
end $$;

create or replace function public.worker_run_end(p_id uuid, p_status text, p_summary jsonb, p_error text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_status not in ('ok', 'partial', 'failed') then raise exception 'bad status'; end if;
  update public.ops_worker_runs
    set status = p_status, finished_at = now(), summary = p_summary, error = left(p_error, 300)
    where id = p_id and status = 'running';
  return found;
end $$;

create table if not exists public.ops_cron_ticks (
  id bigserial primary key,
  job text not null,
  request_id bigint,
  created_at timestamptz not null default now(),
  outcome text check (outcome in ('ok', 'empty', 'partial', 'skipped', 'failed', 'non_2xx', 'timeout',
                                  'http_error', 'no_response', 'enqueue_failed')),
  http_status int,
  detail text check (detail is null or char_length(detail) <= 200),
  classified_at timestamptz
);
create index if not exists ops_cron_ticks_job_idx on public.ops_cron_ticks(job, created_at desc);
create index if not exists ops_cron_ticks_open_idx on public.ops_cron_ticks(created_at) where classified_at is null;
alter table public.ops_cron_ticks enable row level security;
revoke all on public.ops_cron_ticks from anon, authenticated;

-- what a 2xx answer of the worker means (works for the current and the previous worker version)
create or replace function public._tick_outcome(p_content text)
returns text language plpgsql immutable set search_path = '' as $$
declare j jsonb; st text;
begin
  begin j := p_content::jsonb; exception when others then return 'failed'; end;
  if jsonb_typeof(j) <> 'object' then return 'failed'; end if;
  st := j ->> 'status';
  if st = 'busy' then return 'skipped'; end if;
  if st = 'failed' then return 'failed'; end if;
  if st = 'partial' then return 'partial'; end if;
  if st is distinct from 'ok' then return 'failed'; end if;
  -- previous worker version: {status:'ok', processed, wallet:{claimed, failed, aborted}}
  if coalesce((j -> 'wallet' ->> 'aborted')::boolean, false) or coalesce((j -> 'wallet' ->> 'failed')::int, 0) > 0
     or (j -> 'wallet' ? 'error') then
    return 'partial';
  end if;
  if coalesce((j -> 'wallet' ->> 'claimed')::int, 0) = 0
     and coalesce((j -> 'campaigns' ->> 'claimed')::int, (j ->> 'processed')::int, 0) = 0 then
    return 'empty';
  end if;
  return 'ok';
end $$;

-- called by pg_cron every 5 minutes instead of a bare net.http_post
create or replace function public.run_due_tick()
returns bigint language plpgsql security definer set search_path = '' as $$
declare rid bigint; s text;
begin
  begin
    select decrypted_secret into s from vault.decrypted_secrets where name = 'mahalli_cron_secret';
    rid := net.http_post(
      url := 'https://kaenadpxynaovsibnjfg.supabase.co/functions/v1/wallet',
      body := '{"action":"run-due"}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', coalesce(s, '')),
      timeout_milliseconds := 155000);
    insert into public.ops_cron_ticks(job, request_id) values ('run-due', rid);
  exception when others then
    insert into public.ops_cron_ticks(job, outcome, detail, classified_at)
      values ('run-due', 'enqueue_failed', left(sqlerrm, 200), now());
  end;
  return rid;
end $$;

-- reads pg_net's responses (kept about 6 hours) and stores the real outcome of every tick
create or replace function public.ops_classify_ticks()
returns int language plpgsql security definer set search_path = '' as $$
declare n int := 0; m int := 0;
begin
  update public.ops_cron_ticks t set
      http_status = r.status_code,
      outcome = case
        when r.timed_out then 'timeout'
        when r.error_msg is not null or r.status_code is null then 'http_error'
        when r.status_code not between 200 and 299 then 'non_2xx'
        else public._tick_outcome(r.content) end,
      detail = case
        when r.timed_out then 'timed out'
        when r.error_msg is not null then left(r.error_msg, 200)
        else left(regexp_replace(coalesce(r.content, ''), '\s+', ' ', 'g'), 200) end,
      classified_at = now()
    from net._http_response r
    where r.id = t.request_id and t.classified_at is null;
  get diagnostics n = row_count;
  -- no answer stored at all after 15 minutes: pg_net lost it (or it was purged before we looked)
  update public.ops_cron_ticks set outcome = 'no_response', classified_at = now()
    where classified_at is null and created_at < now() - interval '15 minutes';
  get diagnostics m = row_count;
  return n + m;
end $$;

revoke all on function public.worker_run_begin(text, int), public.worker_run_end(uuid, text, jsonb, text),
  public._tick_outcome(text), public.run_due_tick(), public.ops_classify_ticks()
  from public, anon, authenticated;
grant execute on function public.worker_run_begin(text, int), public.worker_run_end(uuid, text, jsonb, text)
  to service_role;

-- point the existing job at run_due_tick() (cron.schedule with an existing name replaces its command)
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('mahalli-run-due-campaigns', '*/5 * * * *', 'select public.run_due_tick()');
  end if;
end $$;
