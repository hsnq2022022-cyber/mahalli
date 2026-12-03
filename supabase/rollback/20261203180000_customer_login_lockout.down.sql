-- ROLLBACK for 20261203180000_customer_login_lockout.sql (customer lockout + per-IP failed-login limit).
-- NOT part of the migration path (this folder is never applied automatically). Run by an authorized operator, in one
-- transaction, only after the owner decides to revert. Tested locally against a fresh database: supabase/tests/migration_rollback.sh.
--
-- Restores the exact previous definitions (taken verbatim from the earlier migrations):
--   _check_password  (20261202110000): 5 wrong passwords -> 15 minute lock, no window
--   reset_member_password (20261202180000)
--   _join_core 7 args, join_program, join_program_verified (20261203130000)
--   member_login (20261202230000): old 'login' limiter, 20 attempts / 15 minutes per IP
-- Removes: _login_fail_blocked, _login_fail_record, _join_core (8 args), customer_secrets.window_start, rate_limits rows of
-- bucket 'login_fail'. Keeps: all customers, password hashes, failed_attempts and locked_until values (a customer who is locked
-- stays locked until locked_until), and every other rate_limits row.
-- Order matters (no moment without a working _join_core): old core first, callers next, new objects last.
begin;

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

create or replace function public.reset_member_password(p_customer uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare c public.customers; pw text := ''; alphabet text := 'abcdefghjkmnpqrstuvwxyz23456789'; bytes bytea; i int;
begin
  select * into c from public.customers where id = p_customer;
  if not found or not public.is_member(c.business_id) then raise exception 'not allowed'; end if;
  bytes := extensions.gen_random_bytes(10);
  for i in 0..9 loop pw := pw || substr(alphabet, (get_byte(bytes, i) % 31) + 1, 1); end loop;
  insert into public.customer_secrets(customer_id, pass_hash, failed_attempts, locked_until)
    values (c.id, extensions.crypt(pw, extensions.gen_salt('bf', 10)), 0, null)
    on conflict (customer_id) do update
      set pass_hash = excluded.pass_hash, failed_attempts = 0, locked_until = null;
  return pw;
end $$;
revoke execute on function public.reset_member_password(uuid) from public, anon;
grant execute on function public.reset_member_password(uuid) to authenticated;

create or replace function public._join_core(p_slug text, p_first text, p_last text, p_phone text, p_cc text, p_birthday date, p_password text)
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
revoke all on function public._join_core(text, text, text, text, text, date, text) from public, anon, authenticated;

create or replace function public.join_program(p_slug text, p_first text, p_last text, p_phone text, p_cc text, p_birthday date, p_password text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public._rate_ok('join', 30, 3600) then return jsonb_build_object('error', 'rate_limited'); end if;
  if coalesce((select (value #>> '{}')::boolean from public.ops_settings where key = 'captcha_required'), false) then
    return jsonb_build_object('error', 'captcha_required');
  end if;
  return public._join_core(p_slug, p_first, p_last, p_phone, p_cc, p_birthday, p_password);
end $$;
create or replace function public.join_program_verified(p_ip text, p_strict boolean, p_slug text, p_first text, p_last text,
                                                        p_phone text, p_cc text, p_birthday date, p_password text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare ip text := coalesce(nullif(btrim(p_ip), ''), 'unknown');
begin
  if not public._rate_ok_ip('join', ip, 30, 3600) then return jsonb_build_object('error', 'rate_limited'); end if;
  if p_strict and not public._rate_ok_ip('join_strict', ip, 5, 3600) then
    return jsonb_build_object('error', 'rate_limited');
  end if;
  return public._join_core(p_slug, p_first, p_last, p_phone, p_cc, p_birthday, p_password);
end $$;
create or replace function public.member_login(p_slug text, p_cc text, p_phone text, p_password text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.customers; st text;
begin
  if not public._rate_ok('login', 20, 900) then return jsonb_build_object('error', 'rate_limited'); end if;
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

drop function if exists public._join_core(text, text, text, text, text, text, date, text);
drop function if exists public._login_fail_blocked(text);
drop function if exists public._login_fail_record(text);
delete from public.rate_limits where bucket = 'login_fail';
alter table public.customer_secrets drop column if exists window_start;
commit;
