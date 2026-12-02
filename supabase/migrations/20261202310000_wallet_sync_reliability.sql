-- Loyalty reliability, phase 2: Google Wallet updates can no longer be lost.
--
-- The database stays the source of truth. Any change of what a Wallet card shows (balance, rewards,
-- redeemed, expired, name) bumps customers.wallet_version and, for customers who received a Wallet
-- save link, marks the row wallet_dirty. A worker (Edge Function action run-due, called every 5 min
-- by pg_cron) claims dirty rows under a short lease, PATCHes Google, and only then reports back:
--   wallet_sync_done(id, version)  clears wallet_dirty only if no newer change arrived meanwhile;
--   wallet_sync_failed(id, error)  keeps the row dirty, counts the attempt, backs off exponentially.
-- A worker that stops mid-way leaves its lease to expire; the row is picked up again later.
-- FOR UPDATE SKIP LOCKED + the lease keep concurrent workers off the same row.
-- After 20 consecutive failures a row waits for the next change (the counter resets then).
--
-- claim_wallet_dirty (cleared the flag BEFORE the Google call) is kept unchanged for the deployed
-- function version; the new worker uses claim_wallet_sync. Apply this migration together with the
-- matching Edge Function deploy. Additive: new columns have constant defaults (no table rewrite).

alter table public.customers
  add column if not exists wallet_version bigint not null default 0,
  add column if not exists wallet_sync_attempts int not null default 0,
  add column if not exists wallet_sync_error text,
  add column if not exists wallet_last_attempt_at timestamptz,
  add column if not exists wallet_next_attempt_at timestamptz,
  add column if not exists wallet_lease_until timestamptz,
  add column if not exists wallet_synced_at timestamptz;

create index if not exists customers_wallet_pending_idx on public.customers(wallet_next_attempt_at) where wallet_dirty;

-- every path that changes what the card shows goes through UPDATE of these columns
create or replace function public._wallet_mark() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.balance, new.rewards, new.redeemed, new.expired, new.first_name, new.last_name)
     is distinct from (old.balance, old.rewards, old.redeemed, old.expired, old.first_name, old.last_name) then
    new.wallet_version := old.wallet_version + 1;
    if new.wallet_issued_at is not null then
      new.wallet_dirty := true;
      new.wallet_sync_attempts := 0;
      new.wallet_next_attempt_at := null;
    end if;
  end if;
  return new;
end $$;
revoke all on function public._wallet_mark() from public, anon, authenticated;
drop trigger if exists customers_wallet_mark on public.customers;
create trigger customers_wallet_mark before update of balance, rewards, redeemed, expired, first_name, last_name
  on public.customers for each row execute function public._wallet_mark();

create or replace function public.claim_wallet_sync(p_limit int default 100, p_lease_seconds int default 120)
returns table(id uuid, version bigint)
language plpgsql security definer set search_path = '' as $$
begin
  return query
  update public.customers c
    set wallet_lease_until = now() + make_interval(secs => greatest(p_lease_seconds, 10)),
        wallet_last_attempt_at = now()
  where c.id in (
    select x.id from public.customers x
    where x.wallet_dirty and x.wallet_issued_at is not null
      and (x.wallet_lease_until is null or x.wallet_lease_until < now())
      and (x.wallet_next_attempt_at is null or x.wallet_next_attempt_at <= now())
      and x.wallet_sync_attempts < 20
    order by x.wallet_next_attempt_at nulls first, x.id
    limit greatest(p_limit, 1)
    for update skip locked)
  returning c.id, c.wallet_version;
end $$;

-- success: clear only if the card did not change again while the worker was talking to Google
create or replace function public.wallet_sync_done(p_customer uuid, p_version bigint, p_note text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare cleared boolean;
begin
  update public.customers set
      wallet_dirty = case when wallet_version = p_version then false else wallet_dirty end,
      wallet_synced_at = now(), wallet_sync_attempts = 0, wallet_next_attempt_at = null,
      wallet_lease_until = null, wallet_sync_error = left(p_note, 300)
    where id = p_customer
    returning not wallet_dirty into cleared;
  return coalesce(cleared, false);
end $$;

-- failure: stays dirty, exponential backoff 2, 4, 8 ... minutes, at most 6 hours
create or replace function public.wallet_sync_failed(p_customer uuid, p_error text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.customers set
      wallet_sync_attempts = wallet_sync_attempts + 1,
      wallet_sync_error = left(coalesce(p_error, 'error'), 300),
      wallet_lease_until = null,
      wallet_next_attempt_at = now() + least(interval '6 hours', make_interval(mins => power(2, least(wallet_sync_attempts + 1, 9))::int))
    where id = p_customer;
end $$;

-- global failure (e.g. Google token refused before any card request): give the lease back, count no attempt
create or replace function public.wallet_sync_release(p_customer uuid)
returns void language sql security definer set search_path = '' as $$
  update public.customers set wallet_lease_until = null where id = p_customer;
$$;

revoke all on function public.claim_wallet_sync(int, int), public.wallet_sync_done(uuid, bigint, text), public.wallet_sync_failed(uuid, text),
  public.wallet_sync_release(uuid) from public, anon, authenticated;
grant execute on function public.claim_wallet_sync(int, int), public.wallet_sync_done(uuid, bigint, text), public.wallet_sync_failed(uuid, text),
  public.wallet_sync_release(uuid) to service_role;
