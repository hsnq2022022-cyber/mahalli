-- Loyalty reliability, phase 1: a permanent, auditable event history and request idempotency.
--
-- * events becomes the audit trail. It is extended in place (no parallel ledger):
--     request_id         client-generated id of one logical earn/redeem/reversal request (unique)
--     delta              signed change of the stamp/points balance caused by the event
--     reason, ref        free-text reason and an external reference (e.g. invoice number)
--     reverses_event_id  the event a reversal cancels (at most one reversal per event)
--     reward_grant_id    the reward issued / redeemed / expired by the event
--     parent_event_id    the earn event that caused a derived event (reward_issued)
--   New kinds: reward_issued, stamps_expired, reward_expired, adjustment, reversal.
--   Existing kinds and columns are unchanged; legacy rows keep delta = NULL.
-- * Retention: deleting a customer no longer deletes its history. events.customer_id and
--   reward_grants.customer_id become ON DELETE SET NULL (the history keeps no personal data:
--   names/phones live only in customers). Active rewards of a deleted customer are voided.
-- * earn / redeem accept an optional p_request_id (a tombstoned id is refused: see resolve_request). The customer row lock (unchanged) serialises
--   duplicates; a request that was already applied returns the current card without applying again,
--   and a unique index enforces "one event per request" at the database level.
-- Additive and backward compatible: callers that do not send p_request_id behave exactly as before.
-- Rollback: the new columns/kinds can stay unused; reverting the FK to CASCADE would again delete
-- history on customer deletion (not recommended).

-- ---------- events: new columns, kinds, indexes ----------
alter table public.events
  add column if not exists request_id uuid,
  add column if not exists delta int,
  add column if not exists reason text,
  add column if not exists ref text,
  add column if not exists reverses_event_id uuid,
  add column if not exists reward_grant_id uuid,
  add column if not exists parent_event_id uuid;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'events_reason_len') then
    alter table public.events add constraint events_reason_len check (reason is null or char_length(reason) <= 300);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'events_ref_len') then
    alter table public.events add constraint events_ref_len check (ref is null or char_length(ref) <= 100);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'events_reverses_fkey') then
    alter table public.events add constraint events_reverses_fkey foreign key (reverses_event_id) references public.events(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'events_parent_fkey') then
    alter table public.events add constraint events_parent_fkey foreign key (parent_event_id) references public.events(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'events_reward_grant_fkey') then
    alter table public.events add constraint events_reward_grant_fkey foreign key (reward_grant_id) references public.reward_grants(id) on delete set null;
  end if;
end $$;

alter table public.events
  drop constraint if exists events_kind_check,
  add constraint events_kind_check
    check (kind in ('join', 'earn', 'redeem', 'reward_issued', 'stamps_expired', 'reward_expired', 'adjustment', 'reversal')) not valid;
alter table public.events validate constraint events_kind_check;

create unique index if not exists events_request_id_uniq on public.events(request_id) where request_id is not null;
create unique index if not exists events_reverses_uniq on public.events(reverses_event_id) where reverses_event_id is not null;
create index if not exists events_reward_grant_idx on public.events(reward_grant_id) where reward_grant_id is not null;

-- ---------- retention: history survives customer deletion ----------
alter table public.events
  alter column customer_id drop not null,
  drop constraint if exists events_customer_id_fkey,
  add constraint events_customer_id_fkey foreign key (customer_id) references public.customers(id) on delete set null not valid;
alter table public.events validate constraint events_customer_id_fkey;

alter table public.reward_grants
  alter column customer_id drop not null,
  drop constraint if exists reward_grants_customer_id_fkey,
  add constraint reward_grants_customer_id_fkey foreign key (customer_id) references public.customers(id) on delete set null not valid,
  drop constraint if exists reward_grants_status_check,
  add constraint reward_grants_status_check check (status in ('active', 'redeemed', 'expired', 'void')) not valid;
alter table public.reward_grants validate constraint reward_grants_customer_id_fkey;
alter table public.reward_grants validate constraint reward_grants_status_check;

-- a deleted customer's unredeemed rewards are voided (kept for the audit trail, never redeemable)
create or replace function public._void_rewards_on_customer_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.reward_grants set status = 'void' where customer_id = old.id and status = 'active';
  return old;
end $$;
revoke all on function public._void_rewards_on_customer_delete() from public, anon, authenticated;
drop trigger if exists customers_void_rewards on public.customers;
create trigger customers_void_rewards before delete on public.customers
  for each row execute function public._void_rewards_on_customer_delete();

-- the API never needs these on the history tables
revoke truncate, trigger, references on public.events, public.reward_grants from anon, authenticated;

-- ---------- request tombstones ----------
-- resolve_request() runs under the same customer row lock as earn/redeem. If the request was not applied,
-- it records a tombstone so a late copy of that request (still travelling on the network) is refused.
create table if not exists public.request_tombstones (
  request_id uuid primary key,
  customer_id uuid,
  business_id uuid,
  created_at timestamptz not null default now()
);
alter table public.request_tombstones enable row level security;
revoke all on public.request_tombstones from anon, authenticated;

-- ---------- earn: idempotent, records reward issuance ----------
-- drop + create + permissions in ONE statement, so no runner can leave the database without earn()
do $swap$
begin
  drop function if exists public.earn(uuid, integer);
  execute $fn$
create or replace function public.earn(p_customer uuid, p_amount int default 1, p_request_id uuid default null)
returns public.customers
language plpgsql security definer set search_path = '' as $$
declare c public.customers; p public.programs; got int; br uuid; prev public.events; ev uuid; g uuid; i int;
begin
  if p_amount < 1 or p_amount > 100000 then raise exception 'invalid amount'; end if;
  select * into c from public.customers where id = p_customer for update;
  if not found or not public.is_member(c.business_id) then raise exception 'not allowed'; end if;
  -- the row lock above serialises duplicates of the same request; one that was applied returns the card as it is now
  if p_request_id is not null then
    select * into prev from public.events where request_id = p_request_id;
    if found then
      if prev.customer_id is distinct from c.id or prev.kind <> 'earn' or prev.amount <> p_amount then
        raise exception 'request_id reused';
      end if;
      return c;
    end if;
    if exists (select 1 from public.request_tombstones where request_id = p_request_id) then raise exception 'request_cancelled'; end if;
  end if;
  select * into p from public.programs where business_id = c.business_id;
  if not found or p.status <> 'active' then raise exception 'program is not active'; end if;
  if not public._plan_ok(c.business_id) then raise exception 'plan_inactive'; end if;
  if p.type = 'stamps' and p_amount > 10 then raise exception 'invalid amount'; end if;
  perform public._expire(null, c.id);
  select * into c from public.customers where id = p_customer;
  select branch_id into br from public.team_members where business_id = c.business_id and user_id = (select auth.uid()) and active;
  c.balance := c.balance + p_amount; c.earned := c.earned + p_amount;
  got := c.balance / p.required;
  c.balance := c.balance % p.required;
  insert into public.events(business_id, customer_id, kind, amount, delta, actor, branch_id, request_id)
    values (c.business_id, c.id, 'earn', p_amount, p_amount, (select auth.uid()), br, p_request_id)
    returning id into ev;
  for i in 1..got loop
    insert into public.reward_grants(customer_id, business_id, expires_at)
      values (c.id, c.business_id,
              case when p.reward_validity = 'limited' then now() + make_interval(days => greatest(p.reward_days, 1)) end)
      returning id into g;
    insert into public.events(business_id, customer_id, kind, amount, delta, actor, branch_id, reward_grant_id, parent_event_id)
      values (c.business_id, c.id, 'reward_issued', 1, -p.required, (select auth.uid()), br, g, ev);
  end loop;
  update public.customers set balance = c.balance, earned = c.earned, rewards = rewards + got, last_visit = now()
    where id = c.id returning * into c;
  return c;
end $$;
  $fn$;
  revoke all on function public.earn(uuid, int, uuid) from public, anon;
  grant execute on function public.earn(uuid, int, uuid) to authenticated;
end $swap$;

-- ---------- redeem: idempotent, the event names the reward ----------
-- drop + create + permissions in ONE statement, so no runner can leave the database without redeem()
do $swap$
begin
  drop function if exists public.redeem(uuid);
  execute $fn$
create or replace function public.redeem(p_customer uuid, p_request_id uuid default null)
returns public.customers
language plpgsql security definer set search_path = '' as $$
declare c public.customers; g uuid; br uuid; prev public.events;
begin
  select * into c from public.customers where id = p_customer for update;
  if not found or not public.is_member(c.business_id) then raise exception 'not allowed'; end if;
  if p_request_id is not null then
    select * into prev from public.events where request_id = p_request_id;
    if found then
      if prev.customer_id is distinct from c.id or prev.kind <> 'redeem' then raise exception 'request_id reused'; end if;
      return c;
    end if;
    if exists (select 1 from public.request_tombstones where request_id = p_request_id) then raise exception 'request_cancelled'; end if;
  end if;
  perform public._expire(null, c.id);
  select branch_id into br from public.team_members where business_id = c.business_id and user_id = (select auth.uid()) and active;
  select id into g from public.reward_grants
    where customer_id = c.id and status = 'active'
    order by expires_at nulls last, granted_at limit 1 for update;
  if g is null then raise exception 'no reward available'; end if;
  update public.reward_grants set status = 'redeemed' where id = g;
  update public.customers set rewards = rewards - 1, redeemed = redeemed + 1 where id = c.id returning * into c;
  insert into public.events(business_id, customer_id, kind, amount, delta, actor, branch_id, reward_grant_id, request_id)
    values (c.business_id, c.id, 'redeem', 1, 0, (select auth.uid()), br, g, p_request_id);
  return c;
end $$;
  $fn$;
  revoke all on function public.redeem(uuid, uuid) from public, anon;
  grant execute on function public.redeem(uuid, uuid) to authenticated;
end $swap$;

-- ---------- _expire: same rules as before, now recorded as events ----------
create or replace function public._expire(p_business uuid default null, p_customer uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  with tgt as (
    select c.id, c.business_id, c.balance as old_balance
    from public.customers c join public.programs p on p.business_id = c.business_id
    where (p_business is null or c.business_id = p_business)
      and (p_customer is null or c.id = p_customer)
      and p.stamps_expire = 'days' and c.balance > 0 and c.last_visit is not null
      and c.last_visit < now() - make_interval(days => greatest(p.stamps_expire_days, 1))
    for update of c),
  upd as (
    update public.customers c set expired = c.expired + t.old_balance, balance = 0, wallet_dirty = (c.wallet_issued_at is not null)
    from tgt t where c.id = t.id
    returning c.id, c.business_id, t.old_balance)
  insert into public.events(business_id, customer_id, kind, amount, delta, reason)
    select business_id, id, 'stamps_expired', old_balance, -old_balance, 'inactivity' from upd;

  with ex as (
    update public.reward_grants g set status = 'expired'
      where g.status = 'active' and g.expires_at is not null and g.expires_at <= now()
        and (p_business is null or g.business_id = p_business)
        and (p_customer is null or g.customer_id = p_customer)
      returning g.id, g.customer_id, g.business_id)
  insert into public.events(business_id, customer_id, kind, amount, delta, reward_grant_id, reason)
    select business_id, customer_id, 'reward_expired', 1, 0, id, 'validity' from ex;

  -- separate statement: it must see the grants just expired above
  update public.customers c
    set rewards = (select count(*) from public.reward_grants x where x.customer_id = c.id and x.status = 'active'),
        wallet_dirty = (c.wallet_issued_at is not null)
    where c.rewards > 0
      and (p_business is null or c.business_id = p_business)
      and (p_customer is null or c.id = p_customer)
      and c.rewards <> (select count(*) from public.reward_grants x where x.customer_id = c.id and x.status = 'active');
end $$;
revoke all on function public._expire(uuid, uuid) from public, anon, authenticated;

-- ---------- reversal of an earn event (owner only, never deletes history) ----------
-- Only stamps that are still on the card can be reversed. If they were already converted into a reward,
-- the call is refused ('reversal_needs_adjustment'): how to treat an issued or redeemed reward is a
-- business decision that this phase deliberately does not make.
create or replace function public.reverse_earn(p_event uuid, p_reason text, p_request_id uuid default null)
returns public.customers
language plpgsql security definer set search_path = '' as $$
declare e public.events; c public.customers; prev public.events;
begin
  select * into e from public.events where id = p_event;
  if not found or e.kind <> 'earn' or e.customer_id is null or not public.is_owner(e.business_id) then raise exception 'not allowed'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) = 0 then raise exception 'reason required'; end if;
  select * into c from public.customers where id = e.customer_id for update;
  if p_request_id is not null then
    select * into prev from public.events where request_id = p_request_id;
    if found then
      if prev.kind <> 'reversal' or prev.reverses_event_id is distinct from e.id then raise exception 'request_id reused'; end if;
      return c;
    end if;
  end if;
  if exists (select 1 from public.events where reverses_event_id = e.id) then raise exception 'already reversed'; end if;
  if c.balance < e.amount then raise exception 'reversal_needs_adjustment'; end if;
  update public.customers set balance = balance - e.amount, earned = greatest(0, earned - e.amount)
    where id = c.id returning * into c;
  insert into public.events(business_id, customer_id, kind, amount, delta, actor, reason, reverses_event_id, request_id)
    values (c.business_id, c.id, 'reversal', e.amount, -e.amount, (select auth.uid()), left(btrim(p_reason), 300), e.id, p_request_id);
  return c;
end $$;
revoke all on function public.reverse_earn(uuid, text, uuid) from public, anon;
grant execute on function public.reverse_earn(uuid, text, uuid) to authenticated;

-- ---------- resolve an operation whose answer was lost (network failure) ----------
-- 'applied'   : the request was recorded (the event exists)  -> the client must not send a new one for it
-- 'cancelled' : it was not recorded; a tombstone now guarantees it never will be -> the client may start a new operation
create or replace function public.resolve_request(p_customer uuid, p_request_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.customers; e public.events;
begin
  select * into c from public.customers where id = p_customer for update;   -- same lock as earn / redeem
  if not found or not public.is_member(c.business_id) then raise exception 'not allowed'; end if;
  select * into e from public.events where request_id = p_request_id;
  if found then
    if e.customer_id is distinct from c.id then raise exception 'request_id reused'; end if;
    return jsonb_build_object('status', 'applied', 'kind', e.kind, 'customer', to_jsonb(c));
  end if;
  insert into public.request_tombstones(request_id, customer_id, business_id) values (p_request_id, c.id, c.business_id)
    on conflict (request_id) do nothing;
  return jsonb_build_object('status', 'cancelled', 'customer', to_jsonb(c));
end $$;
revoke all on function public.resolve_request(uuid, uuid) from public, anon;
grant execute on function public.resolve_request(uuid, uuid) to authenticated;
