-- Server-side expiry.
--  * Stamps/points: if the program says "expire N days after the last visit" and the customer has not earned for N days,
--    the partial balance is cleared (customers.expired keeps the total cleared, for transparency).
--  * Rewards: every reward becomes a row in reward_grants with its own expires_at (reward_validity='limited' => granted_at + reward_days).
--    Expired grants stop counting; customers.rewards always equals the number of active grants. Redeem uses the grant expiring first.
-- Expiry is applied (a) lazily inside earn / redeem / member_card / expire_business and (b) hourly by pg_cron when that extension is enabled.

alter table public.customers add column if not exists expired int not null default 0;

create table if not exists public.reward_grants (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  granted_at timestamptz not null default now(),
  expires_at timestamptz,
  status text not null default 'active' check (status in ('active','redeemed','expired'))
);
create index if not exists reward_grants_customer_idx on public.reward_grants(customer_id, status);
create index if not exists reward_grants_business_idx on public.reward_grants(business_id);
create index if not exists reward_grants_expiry_idx on public.reward_grants(expires_at) where status = 'active';
alter table public.reward_grants enable row level security;
revoke all on public.reward_grants from anon, authenticated;

-- existing rewards get a fresh window starting now (nobody loses a reward they already hold)
insert into public.reward_grants(customer_id, business_id, granted_at, expires_at)
  select c.id, c.business_id, now(),
         case when p.reward_validity = 'limited' then now() + make_interval(days => greatest(p.reward_days, 1)) end
  from public.customers c
  join public.programs p on p.business_id = c.business_id
  cross join lateral generate_series(1, c.rewards)
  where c.rewards > 0
    and not exists (select 1 from public.reward_grants g where g.customer_id = c.id);

-- internal: apply expiry to one business, one customer, or (both null) everything
create or replace function public._expire(p_business uuid default null, p_customer uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.customers c set expired = c.expired + c.balance, balance = 0
    from public.programs p
    where p.business_id = c.business_id
      and (p_business is null or c.business_id = p_business)
      and (p_customer is null or c.id = p_customer)
      and p.stamps_expire = 'days' and c.balance > 0 and c.last_visit is not null
      and c.last_visit < now() - make_interval(days => greatest(p.stamps_expire_days, 1));

  update public.reward_grants g set status = 'expired'
    where g.status = 'active' and g.expires_at is not null and g.expires_at <= now()
      and (p_business is null or g.business_id = p_business)
      and (p_customer is null or g.customer_id = p_customer);
  -- separate statement: it must see the grants just expired above
  update public.customers c
    set rewards = (select count(*) from public.reward_grants x where x.customer_id = c.id and x.status = 'active')
    where c.rewards > 0
      and (p_business is null or c.business_id = p_business)
      and (p_customer is null or c.id = p_customer)
      and c.rewards <> (select count(*) from public.reward_grants x where x.customer_id = c.id and x.status = 'active');
end $$;
revoke all on function public._expire(uuid, uuid) from public, anon, authenticated;

create or replace function public.expire_business(p_business uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member(p_business) then raise exception 'not allowed'; end if;
  perform public._expire(p_business, null);
end $$;
revoke execute on function public.expire_business(uuid) from public, anon;
grant execute on function public.expire_business(uuid) to authenticated;

create or replace function public.earn(p_customer uuid, p_amount int default 1)
returns public.customers
language plpgsql security definer set search_path = '' as $$
declare c public.customers; p public.programs; got int;
begin
  if p_amount < 1 or p_amount > 100000 then raise exception 'invalid amount'; end if;
  select * into c from public.customers where id = p_customer for update;
  if not found or not public.is_member(c.business_id) then raise exception 'not allowed'; end if;
  select * into p from public.programs where business_id = c.business_id;
  if not found or p.status <> 'active' then raise exception 'program is not active'; end if;
  if p.type = 'stamps' and p_amount > 10 then raise exception 'invalid amount'; end if;
  perform public._expire(null, c.id);
  select * into c from public.customers where id = p_customer;
  c.balance := c.balance + p_amount; c.earned := c.earned + p_amount;
  got := c.balance / p.required;
  c.balance := c.balance % p.required;
  if got > 0 then
    insert into public.reward_grants(customer_id, business_id, expires_at)
      select c.id, c.business_id,
             case when p.reward_validity = 'limited' then now() + make_interval(days => greatest(p.reward_days, 1)) end
      from generate_series(1, got);
  end if;
  update public.customers set balance = c.balance, earned = c.earned, rewards = rewards + got, last_visit = now()
    where id = c.id returning * into c;
  insert into public.events(business_id, customer_id, kind, amount, actor)
    values (c.business_id, c.id, 'earn', p_amount, (select auth.uid()));
  return c;
end $$;

create or replace function public.redeem(p_customer uuid)
returns public.customers
language plpgsql security definer set search_path = '' as $$
declare c public.customers; g uuid;
begin
  select * into c from public.customers where id = p_customer for update;
  if not found or not public.is_member(c.business_id) then raise exception 'not allowed'; end if;
  perform public._expire(null, c.id);
  select id into g from public.reward_grants
    where customer_id = c.id and status = 'active'
    order by expires_at nulls last, granted_at limit 1 for update;
  if g is null then raise exception 'no reward available'; end if;
  update public.reward_grants set status = 'redeemed' where id = g;
  update public.customers set rewards = rewards - 1, redeemed = redeemed + 1 where id = c.id returning * into c;
  insert into public.events(business_id, customer_id, kind, actor)
    values (c.business_id, c.id, 'redeem', (select auth.uid()));
  return c;
end $$;

create or replace function public.member_card(p_code text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare cid uuid; r jsonb;
begin
  select id into cid from public.customers where code = upper(p_code);
  if cid is null then return null; end if;
  perform public._expire(null, cid);
  select jsonb_build_object('first', c.first_name, 'last', left(c.last_name, 1), 'code', c.code,
    'balance', c.balance, 'rewards', c.rewards, 'business', public.public_program(b.slug)) into r
  from public.customers c join public.businesses b on b.id = c.business_id where c.id = cid;
  return r;
end $$;

-- hourly sweep when pg_cron is available (otherwise expiry is applied lazily by the functions above)
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('mahalli-expire') where exists (select 1 from cron.job where jobname = 'mahalli-expire');
    perform cron.schedule('mahalli-expire', '7 * * * *', 'select public._expire()');
  end if;
end $$;
