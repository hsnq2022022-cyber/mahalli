-- Normalise phone numbers so "0780 111 2222", "780-111-2222" and Arabic-Indic digits are the same member.
create or replace function public.norm_phone(p text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(
           regexp_replace(
             translate(coalesce(p,''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'),
             '[^0-9]', '', 'g'),
           '^0+', '');
$$;

update public.customers set phone = public.norm_phone(phone) where phone <> public.norm_phone(phone);

create or replace function public._insert_customer(p_business uuid, p_first text, p_last text, p_phone text, p_cc text, p_email text, p_birthday date, p_gender text, p_source text)
returns public.customers
language plpgsql security definer set search_path = '' as $$
declare c public.customers;
begin
  insert into public.customers(business_id, code, first_name, last_name, phone, phone_cc, email, birthday, gender, source)
  values (p_business, 'M-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)), trim(p_first), trim(coalesce(p_last,'')),
          public.norm_phone(p_phone), coalesce(p_cc,'IQ'), coalesce(p_email,''), p_birthday, nullif(p_gender,''), p_source)
  on conflict (business_id, phone_cc, phone) do update set first_name = public.customers.first_name
  returning * into c;
  insert into public.events(business_id, customer_id, kind)
    select c.business_id, c.id, 'join'
    where not exists (select 1 from public.events where customer_id = c.id and kind = 'join');
  return c;
end $$;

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
    where business_id = b.id and phone_cc = coalesce(p_cc,'IQ') and phone = public.norm_phone(p_phone);
  if found then
    st := public._check_password(c.id, p_password);
    if st = 'ok' then return jsonb_build_object('code', c.code); end if;
    if st = 'locked' then return jsonb_build_object('error', 'locked'); end if;
    if st = 'wrong' then return jsonb_build_object('error', 'wrong_password'); end if;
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
    where b.slug = p_slug and cu.phone_cc = coalesce(p_cc,'IQ') and cu.phone = public.norm_phone(p_phone);
  if not found then return jsonb_build_object('error', 'wrong_password'); end if;
  st := public._check_password(c.id, p_password);
  if st = 'ok' then return jsonb_build_object('code', c.code); end if;
  if st = 'locked' then return jsonb_build_object('error', 'locked'); end if;
  return jsonb_build_object('error', 'wrong_password');
end $$;

revoke all on function public.norm_phone(text) from public, anon, authenticated;
