-- F-04: prepare CAPTCHA-verified customer sign-up without changing current behaviour.
--
-- Today the page calls join_program directly (anon). The per-IP limit (30/h) and the per-shop cap (60 QR
-- sign-ups/h) stay exactly as they are. What this adds:
--   * join_program_verified(...): the same sign-up, callable ONLY by the service role from the Edge Function
--     'join', after that function has verified a Cloudflare Turnstile token on the server. The function passes
--     the client's IP, so the per-IP limit keeps working (PostgREST would otherwise see the function's IP).
--     p_strict = true (CAPTCHA provider unreachable) applies a much lower per-IP limit (5/h) instead of failing open.
--   * ops_settings.captcha_required (default false): when switched on, the direct anon call answers
--     'captcha_required', so only verified sign-ups get through. Switch it on only after the page sends
--     Turnstile tokens (needs a widget = a UI change that has not been approved yet).
-- Existing members logging in through join_program are unaffected while the setting is off; when it is on,
-- they log in through member_login (unchanged) or the verified path.

insert into public.ops_settings(key, value) values ('captcha_required', 'false'::jsonb) on conflict (key) do nothing;

-- the same counter as _rate_ok, for an IP given by a trusted caller
create or replace function public._rate_ok_ip(p_bucket text, p_ip text, p_max int, p_window_secs int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare w timestamptz; n int;
begin
  if p_ip is null or p_ip = '' then return true; end if;
  w := to_timestamp(floor(extract(epoch from now()) / p_window_secs) * p_window_secs);
  insert into public.rate_limits(bucket, ip, window_start, hits) values (p_bucket, p_ip, w, 1)
    on conflict on constraint rate_limits_pkey do update set hits = public.rate_limits.hits + 1
    returning hits into n;
  return n <= p_max;
end $$;

-- body of the sign-up, shared by both entry points (identical rules to the previous join_program)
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

-- public entry point (anon): unchanged behaviour unless captcha_required is switched on
create or replace function public.join_program(p_slug text, p_first text, p_last text, p_phone text, p_cc text, p_birthday date, p_password text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public._rate_ok('join', 30, 3600) then return jsonb_build_object('error', 'rate_limited'); end if;
  if coalesce((select (value #>> '{}')::boolean from public.ops_settings where key = 'captcha_required'), false) then
    return jsonb_build_object('error', 'captcha_required');
  end if;
  return public._join_core(p_slug, p_first, p_last, p_phone, p_cc, p_birthday, p_password);
end $$;

-- service-role entry point, used only after a server-side CAPTCHA verification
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

revoke all on function public._rate_ok_ip(text, text, int, int), public._join_core(text, text, text, text, text, date, text),
  public.join_program_verified(text, boolean, text, text, text, text, text, date, text)
  from public, anon, authenticated;
grant execute on function public.join_program_verified(text, boolean, text, text, text, text, text, date, text) to service_role;
