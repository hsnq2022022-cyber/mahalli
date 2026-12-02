-- Security hardening after the independent audit.

-- 1) Input constraints: nothing that ends up in HTML attributes may carry markup or foreign URLs.
alter table public.card_designs add constraint card_designs_logo_url_chk
  check (logo_url is null or logo_url ~ '^https://kaenadpxynaovsibnjfg\.supabase\.co/storage/v1/object/public/logos/[0-9a-f-]{36}/[A-Za-z0-9._-]+$');
alter table public.card_designs add constraint card_designs_emoji_chk check (emoji !~ '[<>"''&]');
alter table public.customers add constraint customers_phone_cc_chk check (phone_cc ~ '^[A-Z]{2}$');
alter table public.customers add constraint customers_email_len_chk check (char_length(email) <= 254);
alter table public.branches  add constraint branches_phone_cc_chk check (phone_cc ~ '^[A-Z]{2}$');
alter table public.branches  add constraint branches_maps_url_chk check (maps_url = '' or maps_url ~* '^https://[^[:space:]<>"'']+$');
alter table public.team_members add constraint team_phone_cc_chk check (phone_cc ~ '^[A-Z]{2}$');

-- 2) Member codes: 96 bits for new members (existing 40-bit codes keep working).
create or replace function public._insert_customer(p_business uuid, p_first text, p_last text, p_phone text, p_cc text, p_email text, p_birthday date, p_gender text, p_source text)
returns public.customers
language plpgsql security definer set search_path = '' as $$
declare c public.customers;
begin
  insert into public.customers(business_id, code, first_name, last_name, phone, phone_cc, email, birthday, gender, source)
  values (p_business, 'M-' || upper(encode(extensions.gen_random_bytes(12),'hex')), trim(p_first), trim(coalesce(p_last,'')),
          public.norm_phone(p_phone), coalesce(p_cc,'IQ'), coalesce(p_email,''), p_birthday, nullif(p_gender,''), p_source)
  on conflict (business_id, phone_cc, phone) do update set first_name = public.customers.first_name
  returning * into c;
  insert into public.events(business_id, customer_id, kind)
    select c.business_id, c.id, 'join'
    where not exists (select 1 from public.events where customer_id = c.id and kind = 'join');
  return c;
end $$;

-- 3) join_program: no anonymous claim of hand-added members, per-business join throttle, stronger bcrypt, 8+ char passwords.
create or replace function public.join_program(p_slug text, p_first text, p_last text, p_phone text, p_cc text, p_birthday date, p_password text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b public.businesses; c public.customers; st text;
begin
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

  if (select count(*) from public.events e join public.customers c2 on c2.id = e.customer_id
        where e.business_id = b.id and e.kind = 'join' and c2.source = 'qr' and e.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'too many joins';
  end if;

  c := public._insert_customer(b.id, p_first, p_last, p_phone, p_cc, '', p_birthday, null, 'qr');
  insert into public.customer_secrets(customer_id, pass_hash)
    values (c.id, extensions.crypt(p_password, extensions.gen_salt('bf', 10)));
  return jsonb_build_object('code', c.code);
end $$;

-- 4) member_login: equal work for unknown numbers (no timing oracle)
create or replace function public.member_login(p_slug text, p_cc text, p_phone text, p_password text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.customers; st text;
begin
  select cu.* into c from public.customers cu
    join public.businesses b on b.id = cu.business_id
    where b.slug = p_slug and cu.phone_cc = coalesce(p_cc,'IQ') and cu.phone = public.norm_phone(p_phone);
  if not found then
    perform extensions.crypt(coalesce(p_password,''), '$2a$10$abcdefghijklmnopqrstuuAfDCfDQ3S5uZyD5P2n3Zq3x7cZq3yoS');
    return jsonb_build_object('error', 'wrong_password');
  end if;
  st := public._check_password(c.id, p_password);
  if st = 'ok' then return jsonb_build_object('code', c.code); end if;
  if st = 'locked' then return jsonb_build_object('error', 'locked'); end if;
  return jsonb_build_object('error', 'wrong_password');
end $$;

-- 5) member_card: the public card page only needs the last-name initial
create or replace function public.member_card(p_code text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('first', c.first_name, 'last', left(c.last_name, 1), 'code', c.code,
    'balance', c.balance, 'rewards', c.rewards, 'business', public.public_program(b.slug))
  from public.customers c join public.businesses b on b.id = c.business_id
  where c.code = upper(p_code);
$$;

-- 6) earn: bounded per call for stamp programs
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
  c.balance := c.balance + p_amount; c.earned := c.earned + p_amount;
  got := c.balance / p.required;
  c.balance := c.balance % p.required; c.rewards := c.rewards + got;
  update public.customers set balance=c.balance, earned=c.earned, rewards=c.rewards, last_visit=now()
    where id=c.id returning * into c;
  insert into public.events(business_id, customer_id, kind, amount, actor)
    values (c.business_id, c.id, 'earn', p_amount, (select auth.uid()));
  return c;
end $$;

-- 7) Defence in depth on table privileges (RLS stays the main barrier)
revoke all on all tables in schema public from anon;
revoke insert, update on public.customers from authenticated;
revoke insert, update, delete on public.events from authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
