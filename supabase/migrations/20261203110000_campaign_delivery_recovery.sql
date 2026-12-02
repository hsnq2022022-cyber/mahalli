-- F-06: an interrupted campaign can no longer stay in 'sending' forever, and recovery never sends a message twice.
--
-- Before: claim_due_campaigns moved a campaign to 'sending' and the worker sent to every recipient in one go.
-- If the worker died mid-way the campaign stayed 'sending' for ever and nobody knew who had been reached.
--
-- Now every recipient has a row in campaign_deliveries:
--   pending -> sending (claimed by a worker batch) -> sent | not_in_wallet | failed | unknown
--   * 'unknown' = the request may have reached Google but no answer came back (timeout, worker killed).
--     It is NEVER sent again automatically: a duplicate push notification is worse than a missed one.
--   * 'retry' outcomes (Google 5xx/429) go back to pending, at most 3 attempts per recipient.
-- A campaign is owned by one worker run (lease_owner + lease_until, refreshed by every batch). An expired
-- lease makes it resumable by the next run: in-flight rows of the dead run become 'unknown', pending rows
-- continue. After 5 claims the campaign is finalised with what was delivered.
-- Campaigns left in 'sending' by the previous worker version (no lease_owner, no per-recipient state) are
-- never resent: after 30 minutes they are closed as failed with outcome 'interrupted' for a human to review.
--
-- The UI keeps its existing statuses: final status is 'sent' (something was delivered, or nobody had the card)
-- or 'failed'; the new column outcome says complete / partial / interrupted / plan_inactive.

alter table public.campaigns
  add column if not exists lease_owner uuid,
  add column if not exists lease_until timestamptz,
  add column if not exists attempts int not null default 0,
  add column if not exists started_at timestamptz,
  add column if not exists finished_at timestamptz,
  add column if not exists outcome text check (outcome is null or outcome in ('complete', 'partial', 'interrupted', 'plan_inactive')),
  add column if not exists last_error text check (last_error is null or char_length(last_error) <= 200);
create index if not exists campaigns_sending_idx on public.campaigns(lease_until) where status = 'sending';

create table if not exists public.campaign_deliveries (
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'sending', 'sent', 'not_in_wallet', 'failed', 'unknown')),
  attempts int not null default 0,
  last_error text check (last_error is null or char_length(last_error) <= 100),
  updated_at timestamptz not null default now(),
  primary key (campaign_id, customer_id)
);
create index if not exists campaign_deliveries_status_idx on public.campaign_deliveries(campaign_id, status);
create index if not exists campaign_deliveries_customer_idx on public.campaign_deliveries(customer_id);
create index if not exists campaign_deliveries_business_idx on public.campaign_deliveries(business_id);
alter table public.campaign_deliveries enable row level security;
revoke all on public.campaign_deliveries from anon, authenticated;

-- close a campaign from its delivery rows (recipients/delivered = sent, failed = failed + unknown, like before).
-- Returns the outcome: 'complete' (nothing failed) or 'partial'.
create or replace function public._campaign_finalize(p_campaign uuid, p_reason text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare n_sent int; n_none int; n_bad int; n_all int; st text; oc text;
begin
  -- nothing may stay in flight or waiting once the campaign is closed
  update public.campaign_deliveries set status = 'unknown', updated_at = now()
    where campaign_id = p_campaign and status = 'sending';
  update public.campaign_deliveries set status = 'failed', last_error = coalesce(left(p_reason, 100), 'not_sent'), updated_at = now()
    where campaign_id = p_campaign and status = 'pending';
  select count(*) filter (where status = 'sent'), count(*) filter (where status = 'not_in_wallet'),
         count(*) filter (where status in ('failed', 'unknown')), count(*)
    into n_sent, n_none, n_bad, n_all
    from public.campaign_deliveries where campaign_id = p_campaign;
  oc := case when n_bad = 0 then 'complete' else 'partial' end;
  st := case when n_bad = 0 or n_sent > 0 then 'sent' else 'failed' end;
  update public.campaigns set status = st, outcome = oc, recipients = n_sent, delivered = n_sent, failed = n_bad,
      lease_owner = null, lease_until = null, finished_at = now(), last_error = left(p_reason, 200)
    where id = p_campaign;
  return oc;
end $$;

-- claim due and resumable campaigns for one worker run
create or replace function public.claim_campaigns(p_owner uuid, p_limit int default 5, p_lease_seconds int default 180)
returns table(id uuid, business_id uuid, text text, resumed boolean)
language plpgsql security definer set search_path = '' as $$
declare ids uuid[]; x record;
begin
  if p_owner is null then raise exception 'owner required'; end if;
  -- shop not active any more: due campaigns are not sent (as before)
  update public.campaigns c set status = 'failed', outcome = 'plan_inactive', last_error = 'plan_inactive', finished_at = now()
    where c.status = 'scheduled' and c.scheduled_at <= now() and not public._plan_ok(c.business_id);
  -- left in 'sending' by the previous worker version: who was reached is unknown, so never resend
  update public.campaigns c set status = 'failed', outcome = 'interrupted', last_error = 'legacy_worker_interrupted', finished_at = now()
    where c.status = 'sending' and c.lease_owner is null
      and coalesce(c.scheduled_at, c.created_at) < now() - interval '30 minutes';
  -- resumed too often (a recipient batch keeps killing the worker): close with what was delivered
  for x in select c.id from public.campaigns c
      where c.status = 'sending' and c.lease_owner is not null and c.lease_until < now() and c.attempts >= 5
      for update skip locked loop
    perform public._campaign_finalize(x.id, 'attempts_exhausted');
  end loop;

  with pick as (
    select y.id from public.campaigns y
    where (y.status = 'scheduled' and y.scheduled_at <= now())
       or (y.status = 'sending' and y.lease_owner is not null and y.lease_until < now() and y.attempts < 5)
    order by y.scheduled_at nulls first, y.id
    limit greatest(p_limit, 1)
    for update skip locked),
  upd as (
    update public.campaigns z set status = 'sending', lease_owner = p_owner,
        lease_until = now() + make_interval(secs => greatest(p_lease_seconds, 30)),
        attempts = z.attempts + 1, started_at = coalesce(z.started_at, now())
      from pick where z.id = pick.id
      returning z.id)
  select coalesce(array_agg(upd.id), '{}') into ids from upd;

  if cardinality(ids) > 0 then
    -- first claim: fix the audience (same rule as before: own customers only, at most 1000)
    insert into public.campaign_deliveries(campaign_id, customer_id, business_id)
      select c.id, cu.id, c.business_id
      from public.campaigns c
      cross join lateral unnest(c.customer_ids[1:1000]) as r(cid)
      join public.customers cu on cu.id = r.cid and cu.business_id = c.business_id
      where c.id = any(ids) and c.attempts = 1
    on conflict do nothing;
    -- resumed: whatever the previous run had in flight may have been delivered -> unknown, never resent
    update public.campaign_deliveries d set status = 'unknown', last_error = 'interrupted', updated_at = now()
      where d.campaign_id = any(ids) and d.status = 'sending';
  end if;

  return query select c.id, c.business_id, c.text, c.attempts > 1
    from public.campaigns c where c.id = any(ids) order by c.scheduled_at nulls first, c.id;
end $$;

-- next recipients for the owner of the lease; refreshes the lease. Empty when the lease was lost.
create or replace function public.campaign_next_batch(p_campaign uuid, p_owner uuid, p_limit int default 50, p_lease_seconds int default 180)
returns table(customer_id uuid, code text)
language plpgsql security definer set search_path = '' as $$
begin
  update public.campaigns set lease_until = now() + make_interval(secs => greatest(p_lease_seconds, 30))
    where id = p_campaign and lease_owner = p_owner and status = 'sending' and lease_until > now();
  if not found then return; end if;
  return query
  with b as (
    select d.customer_id from public.campaign_deliveries d
    where d.campaign_id = p_campaign and d.status = 'pending'
    order by d.customer_id
    limit least(greatest(p_limit, 1), 200)
    for update skip locked),
  u as (
    update public.campaign_deliveries d set status = 'sending', attempts = d.attempts + 1, updated_at = now()
      from b where d.campaign_id = p_campaign and d.customer_id = b.customer_id
      returning d.customer_id)
  select u.customer_id, cu.code from u join public.customers cu on cu.id = u.customer_id;
end $$;

-- p_results: [{"c": customer_id, "o": outcome, "e": short_error}]
--   o = sent | not_in_wallet | failed      definitive (accepted even if the lease moved on: it is what happened)
--       retry                              Google refused temporarily: pending again, at most 3 attempts
--       unknown                            no answer: never resent
--       release                            not sent at all (e.g. credentials failed before the request): pending again
create or replace function public.campaign_record(p_campaign uuid, p_owner uuid, p_results jsonb)
returns int language plpgsql security definer set search_path = '' as $$
declare r jsonb; n int := 0; owns boolean; o text;
begin
  select (lease_owner = p_owner) into owns from public.campaigns where id = p_campaign;
  if owns is null then return 0; end if;   -- campaign deleted
  for r in select * from jsonb_array_elements(coalesce(p_results, '[]'::jsonb)) loop
    o := r ->> 'o';
    if o in ('sent', 'not_in_wallet', 'failed') then
      update public.campaign_deliveries set status = o, last_error = left(r ->> 'e', 100), updated_at = now()
        where campaign_id = p_campaign and customer_id = (r ->> 'c')::uuid and status in ('sending', 'unknown');
    elsif o = 'unknown' then
      update public.campaign_deliveries set status = 'unknown', last_error = left(r ->> 'e', 100), updated_at = now()
        where campaign_id = p_campaign and customer_id = (r ->> 'c')::uuid and status = 'sending';
    elsif o = 'retry' and owns then
      update public.campaign_deliveries
        set status = case when attempts >= 3 then 'failed' else 'pending' end, last_error = left(r ->> 'e', 100), updated_at = now()
        where campaign_id = p_campaign and customer_id = (r ->> 'c')::uuid and status = 'sending';
    elsif o = 'release' and owns then
      update public.campaign_deliveries set status = 'pending', attempts = greatest(attempts - 1, 0), updated_at = now()
        where campaign_id = p_campaign and customer_id = (r ->> 'c')::uuid and status = 'sending';
    else
      continue;
    end if;
    if found then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- end of a worker's turn on a campaign. Returns 'complete' | 'partial' (closed), 'sending' (handed back) or 'not_owner'.
-- A campaign is closed ONLY when every recipient has a final state. If anyone is still pending or in flight (time
-- budget, credentials refused, a worker that lost its lease or hit an error) it is handed back instead: untouched
-- recipients stay pending for the next run and in-flight ones become 'unknown'. p_release = deliberate stop: the
-- attempt is not counted; any other early return counts it, so a campaign that keeps failing ends after 5 claims.
create or replace function public.campaign_finish(p_campaign uuid, p_owner uuid, p_release boolean default false, p_reason text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare left_over int;
begin
  perform 1 from public.campaigns where id = p_campaign and lease_owner = p_owner and status = 'sending' for update;
  if not found then return 'not_owner'; end if;
  select count(*) into left_over from public.campaign_deliveries
    where campaign_id = p_campaign and status in ('pending', 'sending');
  if left_over > 0 then
    -- the worker records every result before finishing; anything still in flight here is unaccounted for
    update public.campaign_deliveries set status = 'unknown', last_error = 'unrecorded', updated_at = now()
      where campaign_id = p_campaign and status = 'sending';
    update public.campaigns set lease_until = now() - interval '1 second',
        attempts = case when p_release then greatest(attempts - 1, 0) else attempts end,
        last_error = left(coalesce(p_reason, 'handed_back'), 200)
      where id = p_campaign;
    return 'sending';
  end if;
  return public._campaign_finalize(p_campaign, p_reason);
end $$;

-- Tenants (the API roles) must not write worker-owned state: it drives recovery and the operational alerts.
-- INSERT: the worker columns start empty and a client cannot create a 'sending' campaign.
-- UPDATE: the worker columns keep their old values. The browser app never writes them (it sends audience, text,
-- schedule, status 'sent'/'scheduled' and counters only), so its behaviour is unchanged.
create or replace function public._campaigns_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.status = 'sending' and (tg_op = 'INSERT' or old.status is distinct from 'sending') then
      raise exception 'not allowed';
    end if;
    if tg_op = 'INSERT' then
      new.lease_owner := null; new.lease_until := null; new.attempts := 0; new.started_at := null;
      new.finished_at := null; new.outcome := null; new.last_error := null;
    else
      new.lease_owner := old.lease_owner; new.lease_until := old.lease_until; new.attempts := old.attempts;
      new.started_at := old.started_at; new.finished_at := old.finished_at; new.outcome := old.outcome;
      new.last_error := old.last_error;
    end if;
  end if;
  return new;
end $$;
revoke all on function public._campaigns_guard() from public, anon, authenticated;
drop trigger if exists campaigns_guard on public.campaigns;
create trigger campaigns_guard before insert or update on public.campaigns
  for each row execute function public._campaigns_guard();

revoke all on function public._campaign_finalize(uuid, text), public.claim_campaigns(uuid, int, int),
  public.campaign_next_batch(uuid, uuid, int, int), public.campaign_record(uuid, uuid, jsonb),
  public.campaign_finish(uuid, uuid, boolean, text)
  from public, anon, authenticated;
grant execute on function public.claim_campaigns(uuid, int, int), public.campaign_next_batch(uuid, uuid, int, int),
  public.campaign_record(uuid, uuid, jsonb), public.campaign_finish(uuid, uuid, boolean, text)
  to service_role;
