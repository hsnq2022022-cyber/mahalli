-- Mirrors migration "member_password_wallet_geo" applied to the project (version assigned by Supabase at apply time).
create extension if not exists pgcrypto with schema extensions;

alter table public.customers add column wallet_issued_at timestamptz;
alter table public.branches
  add column lat double precision check (lat between -90 and 90),
  add column lng double precision check (lng between -180 and 180);
alter table public.campaigns
  add column delivered int not null default 0,
  add column failed int not null default 0;

-- password hashes live in their own table: RLS on, no policies, no grants => only SECURITY DEFINER functions can touch it
create table public.customer_secrets (
  customer_id uuid primary key references public.customers(id) on delete cascade,
  pass_hash text not null,
  failed_attempts int not null default 0,
  locked_until timestamptz
);
alter table public.customer_secrets enable row level security;
revoke all on public.customer_secrets from anon, authenticated;

-- internal: verifies a password and records failed attempts (5 misses => 15 minute lock).
-- Returns a status instead of raising so the attempt counter is not rolled back.
create or replace function public._check_password(p_customer uuid, p_password text)
returns text language plpgsql security definer set search_path = '' as $$
declare s public.customer_secrets;
begin
  select * into s from public.customer_secrets where customer_id = p_customer for update;
  if not found then return 'none'; end if;
  if s.locked_until is not null and s.locked_until > now() then return 'locked'; end if;
  if s.pass_hash = extensions.crypt(p_password, s.pass_hash) then
    update public.customer_secrets set failed_attempts = 0, locked_until = null where customer_id = p_customer;
    return 'ok';
  end if;
  update public.customer_secrets
    set failed_attempts = case when failed_attempts + 1 >= 5 then 0 else failed_attempts + 1 end,
        locked_until = case when failed_attempts + 1 >= 5 then now() + interval '15 minutes' else null end
    where customer_id = p_customer;
  return 'wrong';
end $$;
revoke all on function public._check_password(uuid, text) from public, anon, authenticated;

drop function public.join_program(text,text,text,text,text,date);
create or replace function public.join_program(p_slug text, p_first text, p_last text, p_phone text, p_cc text, p_birthday date, p_password text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b public.businesses; c public.customers; st text;
begin
  select bz.* into b from public.businesses bz
    join public.programs p on p.business_id = bz.id and p.status = 'active'
    where bz.slug = p_slug;
  if not found then raise exception 'program not found'; end if;
  if char_length(trim(coalesce(p_first,''))) = 0 then raise exception 'name required'; end if;
  if char_length(coalesce(p_password,'')) < 6 then raise exception 'weak password'; end if;

  select * into c from public.customers
    where business_id = b.id and phone_cc = coalesce(p_cc,'IQ') and phone = p_phone;
  if found then
    st := public._check_password(c.id, p_password);
    if st = 'ok' then return jsonb_build_object('code', c.code); end if;
    if st = 'locked' then return jsonb_build_object('error', 'locked'); end if;
    if st = 'wrong' then return jsonb_build_object('error', 'wrong_password'); end if;
    -- 'none': the merchant added this customer by hand; the first password set claims the card
    insert into public.customer_secrets(customer_id, pass_hash)
      values (c.id, extensions.crypt(p_password, extensions.gen_salt('bf')));
    return jsonb_build_object('code', c.code);
  end if;

  c := public._insert_customer(b.id, p_first, p_last, p_phone, p_cc, '', p_birthday, null, 'qr');
  insert into public.customer_secrets(customer_id, pass_hash)
    values (c.id, extensions.crypt(p_password, extensions.gen_salt('bf')));
  return jsonb_build_object('code', c.code);
end $$;

create or replace function public.member_login(p_slug text, p_cc text, p_phone text, p_password text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.customers; st text;
begin
  select cu.* into c from public.customers cu
    join public.businesses b on b.id = cu.business_id
    where b.slug = p_slug and cu.phone_cc = coalesce(p_cc,'IQ') and cu.phone = p_phone;
  if not found then return jsonb_build_object('error', 'wrong_password'); end if;   -- do not reveal who is a member
  st := public._check_password(c.id, p_password);
  if st = 'ok' then return jsonb_build_object('code', c.code); end if;
  if st = 'locked' then return jsonb_build_object('error', 'locked'); end if;
  return jsonb_build_object('error', 'wrong_password');
end $$;

revoke all on function public.join_program(text,text,text,text,text,date,text), public.member_login(text,text,text,text) from public;
grant execute on function public.join_program(text,text,text,text,text,date,text), public.member_login(text,text,text,text) to anon, authenticated;
