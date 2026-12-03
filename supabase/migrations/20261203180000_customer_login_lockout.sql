-- Customer password lockout + per-IP failed-login limit. LOCAL TESTS ONLY until the owner approves applying it to production.
--
-- Per customer (customer_secrets), applied identically to member_login and to the existing-customer branch of join_program:
--   * 10 wrong passwords inside a 15-minute window that starts at the FIRST failure lock the account for 15 minutes
--     (the tenth wrong attempt itself still answers 'wrong_password'; the lock shows from the next attempt).
--   * a failure after the window has ended starts a new window (counter = 1, window_start = now()).
--   * a correct password resets counter, window and lock.
--   * attempts while locked answer 'locked' without checking the password and without touching counter or lock time,
--     so the lock is never extended. A correct password during a lock is also refused (unchanged behaviour).
--   * counters are per customer row; the row is locked (FOR UPDATE) for the whole check, so concurrent attempts
--     against one customer are counted exactly once each.
-- Per IP: separate rate_limits bucket 'login_fail', 30 FAILED logins per fixed 15-minute window. Only wrong
-- passwords and unknown phone numbers count; successes and attempts answered 'locked' do not. The check reads the
-- bucket row FOR UPDATE, so concurrent attempts from one IP cannot overshoot the limit. The signup bucket 'join'
-- (30/hour) is unchanged. The old 'login' bucket (20 attempts of ANY kind per 15 minutes) is removed from
-- member_login: it would trip before 30 failures could ever happen and it counted successful logins.
-- Existing error values are unchanged ('wrong_password', 'locked', 'rate_limited', 'added_by_merchant').

alter table public.customer_secrets add column if not exists window_start timestamptz;

create or replace function public._check_password(p_customer uuid, p_password text)
returns text language plpgsql security definer set search_path = '' as $$
declare s public.customer_secrets; n int; ws timestamptz;
begin
  select * into s from public.customer_secrets where customer_id = p_customer for update;
  if not found then return 'none'; end if;
  if s.locked_until is not null and s.locked_until > now() then return 'locked'; end if;   -- nothing is written while locked
  if s.pass_hash = extensions.crypt(p_password, s.pass_hash) then
    update public.customer_secrets set failed_attempts = 0, window_start = null, locked_until = null where customer_id = p_customer;
    return 'ok';
  end if;
  if s.window_start is null or s.window_start + interval '15 minutes' <= now() then
    n := 1; ws := now();                              -- first failure of a new window
  else
    n := s.failed_attempts + 1; ws := s.window_start;
  end if;
  update public.customer_secrets
    set failed_attempts = n, window_start = ws,
        locked_until = case when n >= 10 then now() + interval '15 minutes' else null end
    where customer_id = p_customer;
  return 'wrong';
end $$;
revoke all on function public._check_password(uuid, text) from public, anon, authenticated;

-- a counter-side reset must also clear the window anchor
create or replace function public.reset_member_password(p_customer uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare c public.customers; pw text := ''; alphabet text := 'abcdefghjkmnpqrstuvwxyz23456789'; bytes bytea; i int;
begin
  select * into c from public.customers where id = p_customer;
  if not found or not public.is_member(c.business_id) then raise exception 'not allowed'; end if;
  bytes := extensions.gen_random_bytes(10);
  for i in 0..9 loop pw := pw || substr(alphabet, (get_byte(bytes, i) % 31) + 1, 1); end loop;
  insert into public.customer_secrets(customer_id, pass_hash, failed_attempts, window_start, locked_until)
    values (c.id, extensions.crypt(pw, extensions.gen_salt('bf', 10)), 0, null, null)
    on conflict (customer_id) do update
      set pass_hash = excluded.pass_hash, failed_attempts = 0, window_start = null, locked_until = null;
  return pw;
end $$;
revoke execute on function public.reset_member_password(uuid) from public, anon;
grant execute on function public.reset_member_password(uuid) to authenticated;

-- per-IP failed-login limit ------------------------------------------------------------------------------------
-- true when the IP has used up its failed-login allowance in the current window (does not count the caller).
-- Locks the bucket row (if any) until the transaction ends, so a following record call is serialised per IP.
create or replace function public._login_fail_blocked(p_ip text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare w timestamptz; n int;
begin
  if p_ip is null or p_ip = '' then return false; end if;   -- not an HTTP call (SQL, cron)
  w := to_timestamp(floor(extract(epoch from now()) / 900) * 900);
  -- make sure the row exists first: FOR UPDATE on a missing row locks nothing, and a burst at the start of a window
  -- would otherwise all pass the check together
  insert into public.rate_limits(bucket, ip, window_start, hits) values ('login_fail', p_ip, w, 0)
    on conflict on constraint rate_limits_pkey do nothing;
  select hits into n from public.rate_limits where bucket = 'login_fail' and ip = p_ip and window_start = w for update;
  return coalesce(n, 0) >= 30;
end $$;

create or replace function public._login_fail_record(p_ip text)
returns void language plpgsql security definer set search_path = '' as $$
declare w timestamptz;
begin
  if p_ip is null or p_ip = '' then return; end if;
  w := to_timestamp(floor(extract(epoch from now()) / 900) * 900);
  insert into public.rate_limits(bucket, ip, window_start, hits) values ('login_fail', p_ip, w, 1)
    on conflict on constraint rate_limits_pkey do update set hits = public.rate_limits.hits + 1;
end $$;
revoke all on function public._login_fail_blocked(text), public._login_fail_record(text) from public, anon, authenticated;

-- sign-up core now needs the client IP for the failed-login limit on the existing-customer branch.
-- It is a NEW overload (8 args). The old 7-arg _join_core is dropped only at the very end, after join_program and
-- join_program_verified point at the new one, so there is never a moment without a working _join_core even if the
-- runner applies this file statement by statement (not in one transaction).
create or replace function public._join_core(p_ip text, p_slug text, p_first text, p_last text, p_phone text, p_cc text, p_birthday date, p_password text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b public.businesses; c public.customers; st text;
begin
  -- checked for every call, new or existing customer, so a blocked IP learns nothing about which numbers exist
  if public._login_fail_blocked(p_ip) then return jsonb_build_object('error', 'rate_limited'); end if;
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
    if st = 'wrong' then
      perform public._login_fail_record(p_ip);
      return jsonb_build_object('error', 'wrong_password');
    end if;
    -- 'none': added by the merchant. Never let an anonymous caller claim it. Counted as a failed login for the IP
    -- (same as member_login), so probing merchant-added numbers cannot be done at unlimited speed.
    perform public._login_fail_record(p_ip);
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

create or replace function public.join_program(p_slug text, p_first text, p_last text, p_phone text, p_cc text, p_birthday date, p_password text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public._rate_ok('join', 30, 3600) then return jsonb_build_object('error', 'rate_limited'); end if;
  if coalesce((select (value #>> '{}')::boolean from public.ops_settings where key = 'captcha_required'), false) then
    return jsonb_build_object('error', 'captcha_required');
  end if;
  return public._join_core(public._client_ip(), p_slug, p_first, p_last, p_phone, p_cc, p_birthday, p_password);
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
  return public._join_core(ip, p_slug, p_first, p_last, p_phone, p_cc, p_birthday, p_password);
end $$;

revoke all on function public._join_core(text, text, text, text, text, text, date, text) from public, anon, authenticated;

create or replace function public.member_login(p_slug text, p_cc text, p_phone text, p_password text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.customers; st text; ip text := public._client_ip();
begin
  if public._login_fail_blocked(ip) then return jsonb_build_object('error', 'rate_limited'); end if;
  select cu.* into c from public.customers cu
    join public.businesses b on b.id = cu.business_id
    where b.slug = p_slug and cu.phone_cc = coalesce(p_cc,'IQ') and cu.phone = public.norm_phone(p_phone);
  if not found then
    perform extensions.crypt(coalesce(p_password,''), '$2a$10$abcdefghijklmnopqrstuuAfDCfDQ3S5uZyD5P2n3Zq3x7cZq3yoS');
    perform public._login_fail_record(ip);
    return jsonb_build_object('error', 'wrong_password');
  end if;
  st := public._check_password(c.id, p_password);
  if st = 'ok' then return jsonb_build_object('code', c.code); end if;
  if st = 'locked' then return jsonb_build_object('error', 'locked'); end if;
  perform public._login_fail_record(ip);   -- 'wrong', or 'none' (merchant-added customer without a password: counted in _join_core too)
  return jsonb_build_object('error', 'wrong_password');
end $$;

-- last step: the old 7-arg core is no longer referenced by anything
drop function if exists public._join_core(text, text, text, text, text, date, text);
