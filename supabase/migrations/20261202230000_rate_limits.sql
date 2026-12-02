-- Per-IP rate limits for the anonymous RPCs (join, member login, card page).
-- The client IP comes from Cloudflare's cf-connecting-ip header, which callers cannot forge (checked in production:
-- a forged CF-Connecting-IP is rejected by Cloudflare, while the first X-Forwarded-For entry is caller-controlled).
-- Limits return {"error":"rate_limited"} instead of raising, so the counter is kept.
create table if not exists public.rate_limits (
  bucket text not null,
  ip text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (bucket, ip, window_start)
);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

create or replace function public._client_ip() returns text
language sql stable set search_path = '' as $$
  select nullif(btrim(coalesce(
    current_setting('request.headers', true)::jsonb ->> 'cf-connecting-ip',
    (string_to_array(current_setting('request.headers', true)::jsonb ->> 'x-forwarded-for', ','))[
      array_length(string_to_array(current_setting('request.headers', true)::jsonb ->> 'x-forwarded-for', ','), 1)],
    '')), '');
$$;

create or replace function public._rate_ok(p_bucket text, p_max int, p_window_secs int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_ip text := public._client_ip(); w timestamptz; n int;
begin
  if v_ip is null then return true; end if;   -- not an HTTP call (SQL, cron): nothing to limit
  w := to_timestamp(floor(extract(epoch from now()) / p_window_secs) * p_window_secs);
  insert into public.rate_limits(bucket, ip, window_start, hits) values (p_bucket, v_ip, w, 1)
    on conflict on constraint rate_limits_pkey do update set hits = public.rate_limits.hits + 1
    returning hits into n;
  return n <= p_max;
end $$;
revoke all on function public._rate_ok(text, int, int), public._client_ip() from public, anon, authenticated;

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

  if (select count(*) from public.events e join public.customers c2 on c2.id = e.customer_id
        where e.business_id = b.id and e.kind = 'join' and c2.source = 'qr' and e.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'too many joins';
  end if;

  c := public._insert_customer(b.id, p_first, p_last, p_phone, p_cc, '', p_birthday, null, 'qr');
  insert into public.customer_secrets(customer_id, pass_hash)
    values (c.id, extensions.crypt(p_password, extensions.gen_salt('bf', 10)));
  return jsonb_build_object('code', c.code);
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

create or replace function public.member_card(p_code text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare cid uuid; r jsonb;
begin
  if not public._rate_ok('card', 120, 600) then return jsonb_build_object('error', 'rate_limited'); end if;
  select id into cid from public.customers where code = upper(p_code);
  if cid is null then return null; end if;
  perform public._expire(null, cid);
  select jsonb_build_object('first', c.first_name, 'last', left(c.last_name, 1), 'code', c.code,
    'balance', c.balance, 'rewards', c.rewards, 'business', public.public_program(b.slug)) into r
  from public.customers c join public.businesses b on b.id = c.business_id where c.id = cid;
  return r;
end $$;

-- old windows are removed hourly
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('mahalli-rate-cleanup') where exists (select 1 from cron.job where jobname = 'mahalli-rate-cleanup');
    perform cron.schedule('mahalli-rate-cleanup', '17 * * * *', $c$delete from public.rate_limits where window_start < now() - interval '1 day'$c$);
  end if;
end $$;
