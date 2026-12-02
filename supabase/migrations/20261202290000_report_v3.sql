-- Professional reports: previous-period comparison, returning customers, rewards earned, busiest hours and weekdays
-- (shop time zone), top customers. Owners and managers only; aggregated on the server for any data size.
create index if not exists events_biz_kind_created_idx on public.events(business_id, kind, created_at);
create index if not exists reward_grants_biz_granted_idx on public.reward_grants(business_id, granted_at);

create or replace function public.business_report(p_business uuid, p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d int := least(greatest(coalesce(p_days, 30), 1), 365); since timestamptz; prev timestamptz; r jsonb; tz text; today date;
begin
  if not (public.is_owner(p_business) or exists (select 1 from public.team_members
      where business_id = p_business and user_id = (select auth.uid()) and active and role = 'manager')) then
    raise exception 'not allowed';
  end if;
  select coalesce(nullif(timezone, ''), 'UTC') into tz from public.businesses where id = p_business;
  if not exists (select 1 from pg_timezone_names where name = tz) then tz := 'UTC'; end if;
  today := (now() at time zone tz)::date;
  since := ((today - (d - 1))::timestamp) at time zone tz;
  prev := since - make_interval(days => d);

  with ev as (select * from public.events where business_id = p_business and created_at >= prev),
  cur as (select * from ev where created_at >= since),
  old as (select * from ev where created_at < since),
  tot as (select
      count(*) filter (where kind = 'earn') as visits,
      coalesce(sum(amount) filter (where kind = 'earn'), 0) as earned,
      count(*) filter (where kind = 'redeem') as redeem,
      count(*) filter (where kind = 'join') as joined,
      count(distinct customer_id) filter (where kind = 'earn') as active
    from cur),
  ptot as (select
      count(*) filter (where kind = 'earn') as visits,
      count(*) filter (where kind = 'redeem') as redeem,
      count(*) filter (where kind = 'join') as joined,
      count(distinct customer_id) filter (where kind = 'earn') as active
    from old),
  ret as (select count(*) as n from (select customer_id from cur where kind = 'earn' group by 1 having count(*) >= 2) x),
  rew as (select count(*) as n from public.reward_grants where business_id = p_business and granted_at >= since)
  select jsonb_build_object(
    'days', d, 'tz', tz,
    'totals', (select jsonb_build_object('visits', visits, 'earn', earned, 'redeem', redeem, 'joined', joined, 'active', active,
                 'returning', (select n from ret), 'rewards', (select n from rew)) from tot),
    'prev', (select jsonb_build_object('visits', visits, 'redeem', redeem, 'joined', joined, 'active', active) from ptot),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('d', to_char(g.day, 'YYYY-MM-DD'),
        'earn', coalesce(x.earn, 0), 'redeem', coalesce(x.redeem, 0), 'joined', coalesce(x.joined, 0)) order by g.day), '[]'::jsonb)
      from generate_series(today - (d - 1), today, interval '1 day') g(day)
      left join (select (created_at at time zone tz)::date as day,
          count(*) filter (where kind = 'earn') as earn, count(*) filter (where kind = 'redeem') as redeem, count(*) filter (where kind = 'join') as joined
        from cur group by 1) x on x.day = g.day::date),
    'hours', (select jsonb_agg(coalesce(x.n, 0) order by h) from generate_series(0, 23) h
      left join (select extract(hour from created_at at time zone tz)::int as hr, count(*) as n from cur where kind = 'earn' group by 1) x on x.hr = h),
    'weekdays', (select jsonb_agg(coalesce(x.n, 0) order by w) from generate_series(0, 6) w
      left join (select extract(dow from created_at at time zone tz)::int as dw, count(*) as n from cur where kind = 'earn' group by 1) x on x.dw = w),
    'top', (select coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'visits', t.visits, 'redeem', t.redeem) order by t.visits desc, t.name), '[]'::jsonb) from (
      select c.first_name || case when c.last_name <> '' then ' ' || left(c.last_name, 1) || '.' else '' end as name,
             count(*) filter (where e.kind = 'earn') as visits, count(*) filter (where e.kind = 'redeem') as redeem
      from cur e join public.customers c on c.id = e.customer_id
      where e.kind in ('earn', 'redeem') group by c.id, c.first_name, c.last_name
      order by count(*) filter (where e.kind = 'earn') desc limit 5) t),
    'branches', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name,
        'visits', coalesce(x.visits, 0), 'redeem', coalesce(x.redeem, 0)) order by coalesce(x.visits, 0) desc), '[]'::jsonb)
      from public.branches b
      left join (select branch_id, count(*) filter (where kind = 'earn') as visits, count(*) filter (where kind = 'redeem') as redeem
        from cur where branch_id is not null group by 1) x on x.branch_id = b.id
      where b.business_id = p_business),
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('name', s.name, 'role', s.role,
        'visits', s.visits, 'redeem', s.redeem, 'last', s.last) order by s.visits desc), '[]'::jsonb) from (
      select coalesce(t.name, 'owner') as name, coalesce(t.role, 'owner') as role,
             count(*) filter (where e.kind = 'earn') as visits, count(*) filter (where e.kind = 'redeem') as redeem, max(e.created_at) as last
      from cur e
      left join public.team_members t on t.business_id = e.business_id and t.user_id = e.actor
      where e.kind in ('earn','redeem')
      group by 1, 2) s)
  ) into r;
  return r;
end $$;
revoke execute on function public.business_report(uuid, int) from public, anon;
grant execute on function public.business_report(uuid, int) to authenticated;
