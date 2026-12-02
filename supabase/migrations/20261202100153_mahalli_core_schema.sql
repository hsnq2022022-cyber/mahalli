-- ============ Core tables ============
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  slug text not null unique check (slug ~ '^[^[:space:]/#?%]{2,40}$' and slug = lower(slug)),
  type text,
  country text not null default 'IQ',
  currency text not null default 'IQD',
  timezone text not null default 'Asia/Baghdad',
  default_lang text not null default 'ar' check (default_lang in ('ar','en')),
  langs text[] not null default '{ar,en}',
  onboarded boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.businesses(owner_id);

create table public.programs (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  type text not null default 'stamps' check (type in ('stamps','points')),
  required int not null default 8 check (required between 1 and 10000),
  reward_type text not null default 'free_item' check (reward_type in ('free_item','percent','fixed')),
  reward_value text not null default '',
  reward_name text not null default '' check (char_length(reward_name) <= 32),
  points_per_unit int not null default 1 check (points_per_unit >= 1),
  stamps_expire text not null default 'never' check (stamps_expire in ('never','days')),
  stamps_expire_days int not null default 180,
  reward_validity text not null default 'limited' check (reward_validity in ('always','limited')),
  reward_days int not null default 30,
  status text not null default 'draft' check (status in ('draft','active')),
  updated_at timestamptz not null default now()
);

create table public.card_designs (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  shape text not null default 'stamps' check (shape in ('stamps','balance','progress','number')),
  bg text not null default '#0F52BA' check (bg ~ '^#[0-9A-Fa-f]{6}$'),
  fg text not null default '#EEF5FB' check (fg ~ '^#[0-9A-Fa-f]{6}$'),
  accent text not null default '#A6C5D7' check (accent ~ '^#[0-9A-Fa-f]{6}$'),
  emoji text not null default '☕' check (char_length(emoji) <= 8),
  logo_url text,
  published boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  msg text not null default '' check (char_length(msg) <= 60),
  address text not null default '',
  maps_url text not null default '',
  phone text not null default '',
  phone_cc text not null default 'IQ',
  active boolean not null default true,
  nearby boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.branches(business_id);

create table public.team_members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  name text not null,
  phone text not null default '',
  phone_cc text not null default 'IQ',
  role text not null default 'cashier' check (role in ('cashier','manager')),
  branch_id uuid references public.branches(id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.team_members(business_id);
create index on public.team_members(user_id);
create index on public.team_members(branch_id);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  code text not null unique,
  first_name text not null check (char_length(first_name) between 1 and 30),
  last_name text not null default '' check (char_length(last_name) <= 30),
  phone text not null check (phone ~ '^[0-9]{6,15}$'),
  phone_cc text not null default 'IQ',
  email text not null default '',
  birthday date,
  gender text check (gender in ('m','f')),
  balance int not null default 0 check (balance >= 0),
  earned int not null default 0,
  rewards int not null default 0 check (rewards >= 0),
  redeemed int not null default 0,
  source text not null default 'manual' check (source in ('manual','qr')),
  joined_at timestamptz not null default now(),
  last_visit timestamptz,
  unique (business_id, phone_cc, phone)
);
create index on public.customers(business_id);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  kind text not null check (kind in ('join','earn','redeem')),
  amount int not null default 1,
  actor uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.events(business_id, created_at desc);
create index on public.events(customer_id);
create index on public.events(actor);

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null default '',
  text text not null check (char_length(text) between 1 and 180),
  audience text not null default 'all',
  recipients int not null default 0,
  scheduled_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.campaigns(business_id);

create table public.segments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  base text not null,
  title text not null,
  created_at timestamptz not null default now(),
  unique (business_id, base)
);

-- ============ Access helpers ============
create or replace function public.is_owner(b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.businesses where id = b and owner_id = (select auth.uid()));
$$;

create or replace function public.is_member(b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_owner(b) or exists (
    select 1 from public.team_members
    where business_id = b and user_id = (select auth.uid()) and active);
$$;

revoke all on function public.is_owner(uuid), public.is_member(uuid) from public, anon;
grant execute on function public.is_owner(uuid), public.is_member(uuid) to authenticated;

-- every business gets its program + card design rows
create or replace function public.on_business_created() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.programs(business_id) values (new.id);
  insert into public.card_designs(business_id) values (new.id);
  return new;
end $$;
revoke all on function public.on_business_created() from public, anon, authenticated;
create trigger business_created after insert on public.businesses
  for each row execute function public.on_business_created();

-- ============ RLS ============
alter table public.businesses   enable row level security;
alter table public.programs     enable row level security;
alter table public.card_designs enable row level security;
alter table public.branches     enable row level security;
alter table public.team_members enable row level security;
alter table public.customers    enable row level security;
alter table public.events       enable row level security;
alter table public.campaigns    enable row level security;
alter table public.segments     enable row level security;

-- owner_id check is direct so INSERT ... RETURNING works
create policy biz_select on public.businesses for select to authenticated
  using (owner_id = (select auth.uid()) or public.is_member(id));
create policy biz_insert on public.businesses for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy biz_update on public.businesses for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy biz_delete on public.businesses for delete to authenticated
  using (owner_id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['programs','card_designs','branches','team_members','campaigns','segments'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_member(business_id))', t||'_sel', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_owner(business_id))', t||'_ins', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_owner(business_id)) with check (public.is_owner(business_id))', t||'_upd', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_owner(business_id))', t||'_del', t);
  end loop;
end $$;

-- customers & events: read-only from the client; all writes go through RPCs below
create policy cust_sel on public.customers for select to authenticated using (public.is_member(business_id));
create policy cust_del on public.customers for delete to authenticated using (public.is_owner(business_id));
create policy evt_sel  on public.events    for select to authenticated using (public.is_member(business_id));

-- ============ Atomic operations ============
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
  c.balance := c.balance + p_amount; c.earned := c.earned + p_amount;
  got := c.balance / p.required;
  c.balance := c.balance % p.required; c.rewards := c.rewards + got;
  update public.customers set balance=c.balance, earned=c.earned, rewards=c.rewards, last_visit=now()
    where id=c.id returning * into c;
  insert into public.events(business_id, customer_id, kind, amount, actor)
    values (c.business_id, c.id, 'earn', p_amount, (select auth.uid()));
  return c;
end $$;

create or replace function public.redeem(p_customer uuid)
returns public.customers
language plpgsql security definer set search_path = '' as $$
declare c public.customers;
begin
  select * into c from public.customers where id = p_customer for update;
  if not found or not public.is_member(c.business_id) then raise exception 'not allowed'; end if;
  if c.rewards < 1 then raise exception 'no reward available'; end if;
  update public.customers set rewards = rewards - 1, redeemed = redeemed + 1 where id = c.id returning * into c;
  insert into public.events(business_id, customer_id, kind, actor)
    values (c.business_id, c.id, 'redeem', (select auth.uid()));
  return c;
end $$;

-- internal: no direct caller may execute this (membership is NOT checked here)
create or replace function public._insert_customer(p_business uuid, p_first text, p_last text, p_phone text, p_cc text, p_email text, p_birthday date, p_gender text, p_source text)
returns public.customers
language plpgsql security definer set search_path = '' as $$
declare c public.customers;
begin
  insert into public.customers(business_id, code, first_name, last_name, phone, phone_cc, email, birthday, gender, source)
  values (p_business, 'M-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)), trim(p_first), trim(coalesce(p_last,'')),
          p_phone, coalesce(p_cc,'IQ'), coalesce(p_email,''), p_birthday, nullif(p_gender,''), p_source)
  on conflict (business_id, phone_cc, phone) do update set first_name = public.customers.first_name
  returning * into c;
  insert into public.events(business_id, customer_id, kind)
    select c.business_id, c.id, 'join'
    where not exists (select 1 from public.events where customer_id = c.id and kind = 'join');
  return c;
end $$;

create or replace function public.add_customer(p_business uuid, p_first text, p_last text, p_phone text, p_cc text, p_email text, p_birthday date, p_gender text)
returns public.customers
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member(p_business) then raise exception 'not allowed'; end if;
  return public._insert_customer(p_business, p_first, p_last, p_phone, p_cc, p_email, p_birthday, p_gender, 'manual');
end $$;

-- ============ Public (anonymous) customer-facing RPCs ============
create or replace function public.public_program(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'name', b.name, 'slug', b.slug, 'country', b.country, 'currency', b.currency,
    'program', jsonb_build_object('type', p.type, 'required', p.required, 'reward_type', p.reward_type,
        'reward_value', p.reward_value, 'reward_name', p.reward_name),
    'design', jsonb_build_object('shape', d.shape, 'bg', d.bg, 'fg', d.fg, 'accent', d.accent,
        'emoji', d.emoji, 'logo_url', d.logo_url))
  from public.businesses b
  join public.programs p on p.business_id = b.id and p.status = 'active'
  join public.card_designs d on d.business_id = b.id
  where b.slug = p_slug;
$$;

create or replace function public.join_program(p_slug text, p_first text, p_last text, p_phone text, p_cc text, p_birthday date)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b public.businesses; c public.customers;
begin
  select bz.* into b from public.businesses bz
    join public.programs p on p.business_id = bz.id and p.status = 'active'
    where bz.slug = p_slug;
  if not found then raise exception 'program not found'; end if;
  if char_length(trim(coalesce(p_first,''))) = 0 then raise exception 'name required'; end if;
  c := public._insert_customer(b.id, p_first, p_last, p_phone, p_cc, '', p_birthday, null, 'qr');
  return jsonb_build_object('code', c.code);
end $$;

create or replace function public.member_card(p_code text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('first', c.first_name, 'last', c.last_name, 'code', c.code,
    'balance', c.balance, 'rewards', c.rewards, 'business', public.public_program(b.slug))
  from public.customers c join public.businesses b on b.id = c.business_id
  where c.code = upper(p_code);
$$;

revoke all on function public.earn(uuid,int), public.redeem(uuid),
  public.add_customer(uuid,text,text,text,text,text,date,text) from public, anon;
grant execute on function public.earn(uuid,int), public.redeem(uuid),
  public.add_customer(uuid,text,text,text,text,text,date,text) to authenticated;
revoke all on function public._insert_customer(uuid,text,text,text,text,text,date,text,text) from public, anon, authenticated;
revoke all on function public.public_program(text), public.join_program(text,text,text,text,text,date), public.member_card(text) from public;
grant execute on function public.public_program(text), public.join_program(text,text,text,text,text,date), public.member_card(text) to anon, authenticated;

-- ============ Logo storage ============
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', true, 1048576, array['image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;
create policy logos_write on storage.objects for insert to authenticated
  with check (bucket_id = 'logos' and (storage.foldername(name))[1] in
    (select id::text from public.businesses where owner_id = (select auth.uid())));
create policy logos_update on storage.objects for update to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] in
    (select id::text from public.businesses where owner_id = (select auth.uid())));
create policy logos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] in
    (select id::text from public.businesses where owner_id = (select auth.uid())));
