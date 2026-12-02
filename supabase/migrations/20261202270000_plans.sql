-- Accounts are activated by the platform owner after payment outside the app (no payment gateway, no automatic trial).
--  * businesses.plan_status: pending (new, not activated yet) | trial | active | suspended; plan_until: end date (null = no end)
--  * while not active (+3 days grace): no new stamps, no new customers (manual or QR), no campaigns.
--    Customers keep their cards, rewards can still be redeemed, the owner can still see and export data.
--  * only platform admins (table platform_admins) can change plan fields; owners cannot set them via the API.
alter table public.businesses
  add column if not exists plan_status text not null default 'pending' check (plan_status in ('pending','trial','active','suspended')),
  add column if not exists plan_until timestamptz,
  add column if not exists plan_note text not null default '' check (char_length(plan_note) <= 300);

create or replace function public._guard_plan() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.plan_status := 'pending'; new.plan_until := null; new.plan_note := '';
    elsif (new.plan_status, new.plan_until, new.plan_note) is distinct from (old.plan_status, old.plan_until, old.plan_note) then
      raise exception 'not allowed';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists businesses_guard_plan on public.businesses;
create trigger businesses_guard_plan before insert or update on public.businesses
  for each row execute function public._guard_plan();

create or replace function public._plan_ok(b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.businesses
    where id = b and plan_status in ('trial', 'active')
      and (plan_until is null or plan_until + interval '3 days' > now()));
$$;
revoke all on function public._plan_ok(uuid) from public, anon, authenticated;
grant execute on function public._plan_ok(uuid) to service_role;

-- ---------- platform admins ----------
create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from anon, authenticated;

create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins where user_id = (select auth.uid()));
$$;
revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

create or replace function public.admin_businesses() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'not allowed'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', b.id, 'name', b.name, 'slug', b.slug, 'owner_email', u.email, 'created_at', b.created_at,
      'plan_status', b.plan_status, 'plan_until', b.plan_until, 'plan_note', b.plan_note,
      'customers', (select count(*) from public.customers c where c.business_id = b.id)) order by b.created_at desc)
    from public.businesses b left join auth.users u on u.id = b.owner_id), '[]'::jsonb);
end $$;
revoke all on function public.admin_businesses() from public, anon;
grant execute on function public.admin_businesses() to authenticated;

-- p_days null = no end date; otherwise the period is added to the current end date when it is still in the future
create or replace function public.admin_set_plan(p_business uuid, p_status text, p_days int default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.businesses;
begin
  if not public.is_platform_admin() then raise exception 'not allowed'; end if;
  if p_status not in ('pending', 'trial', 'active', 'suspended') then raise exception 'bad status'; end if;
  if p_days is not null and (p_days < 1 or p_days > 3660) then raise exception 'bad days'; end if;
  update public.businesses b set
      plan_status = p_status,
      plan_until = case when p_status in ('pending', 'suspended') then b.plan_until
                        when p_days is null then null
                        else greatest(coalesce(b.plan_until, now()), now()) + make_interval(days => p_days) end,
      plan_note = coalesce(left(p_note, 300), b.plan_note)
    where b.id = p_business returning * into r;
  if not found then raise exception 'not found'; end if;
  return jsonb_build_object('plan_status', r.plan_status, 'plan_until', r.plan_until);
end $$;
revoke all on function public.admin_set_plan(uuid, text, int, text) from public, anon;
grant execute on function public.admin_set_plan(uuid, text, int, text) to authenticated;

-- ---------- enforcement ----------
create or replace function public.add_customer(p_business uuid, p_first text, p_last text, p_phone text, p_cc text, p_email text, p_birthday date, p_gender text)
returns public.customers
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member(p_business) then raise exception 'not allowed'; end if;
  if not public._plan_ok(p_business) then raise exception 'plan_inactive'; end if;
  return public._insert_customer(p_business, p_first, p_last, p_phone, p_cc, p_email, p_birthday, p_gender, 'manual');
end $$;

create or replace function public.earn(p_customer uuid, p_amount int default 1)
returns public.customers
language plpgsql security definer set search_path = '' as $$
declare c public.customers; p public.programs; got int; br uuid;
begin
  if p_amount < 1 or p_amount > 100000 then raise exception 'invalid amount'; end if;
  select * into c from public.customers where id = p_customer for update;
  if not found or not public.is_member(c.business_id) then raise exception 'not allowed'; end if;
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
  if got > 0 then
    insert into public.reward_grants(customer_id, business_id, expires_at)
      select c.id, c.business_id,
             case when p.reward_validity = 'limited' then now() + make_interval(days => greatest(p.reward_days, 1)) end
      from generate_series(1, got);
  end if;
  update public.customers set balance = c.balance, earned = c.earned, rewards = rewards + got, last_visit = now()
    where id = c.id returning * into c;
  insert into public.events(business_id, customer_id, kind, amount, actor, branch_id)
    values (c.business_id, c.id, 'earn', p_amount, (select auth.uid()), br);
  return c;
end $$;

create or replace function public.join_program(p_slug text, p_first text, p_last text, p_phone text, p_cc text, p_birthday date, p_password text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b public.businesses; c public.customers; st text;
begin
  if not public._rate_ok('join', 30, 3600) then return jsonb_build_object('error', 'rate_limited'); end if;
  select bz.* into b from public.businesses bz
    join public.programs p on p.business_id = bz.id and p.status = 'active'
    where bz.slug = p_slug;
  if not found then raise exception 'program not found'; end if;
  if char_length(trim(coalesce(p_first,''))) = 0 then raise exception 'name required'; end if;
  if char_length(coalesce(p_password,'')) < 8 then raise exception 'weak password'; end if;

  select * into c from public.customers
    where business_id = b.id and phone_cc = coalesce(p_cc,'IQ') and phone = public.norm_phone(p_phone);
  if found then
    st := public._check_password(c.id, p_password);
    if st = 'ok' then return jsonb_build_object('code', c.code); end if;
    if st = 'locked' then return jsonb_build_object('error', 'locked'); end if;
    if st = 'wrong' then return jsonb_build_object('error', 'wrong_password'); end if;
    -- 'none': added by the merchant. Never let an anonymous caller claim it.
    return jsonb_build_object('error', 'added_by_merchant');
  end if;

  -- new sign-ups only while the shop's account is active (existing members can still open their card)
  if not public._plan_ok(b.id) then return jsonb_build_object('error', 'shop_inactive'); end if;

  if (select count(*) from public.events e join public.customers c2 on c2.id = e.customer_id
        where e.business_id = b.id and e.kind = 'join' and c2.source = 'qr' and e.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'too many joins';
  end if;

  c := public._insert_customer(b.id, p_first, p_last, p_phone, p_cc, '', p_birthday, null, 'qr');
  insert into public.customer_secrets(customer_id, pass_hash)
    values (c.id, extensions.crypt(p_password, extensions.gen_salt('bf', 10)));
  return jsonb_build_object('code', c.code);
end $$;

-- scheduled campaigns of inactive shops are not sent (marked failed)
create or replace function public.claim_due_campaigns(p_limit int default 20)
returns table(id uuid, business_id uuid, text text, customer_ids uuid[])
language plpgsql security definer set search_path = '' as $$
begin
  update public.campaigns x set status = 'failed'
    where x.status = 'scheduled' and x.scheduled_at <= now() and not public._plan_ok(x.business_id);
  return query
  update public.campaigns c set status = 'sending'
  where c.id in (select y.id from public.campaigns y
                 where y.status = 'scheduled' and y.scheduled_at <= now()
                 order by y.scheduled_at limit p_limit for update skip locked)
  returning c.id, c.business_id, c.text, c.customer_ids;
end $$;
revoke all on function public.claim_due_campaigns(int) from public, anon, authenticated;
grant execute on function public.claim_due_campaigns(int) to service_role;
