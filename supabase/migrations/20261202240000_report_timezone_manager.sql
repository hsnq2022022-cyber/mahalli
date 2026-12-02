-- Reports: day boundaries in the shop's time zone (businesses.timezone) and managers may read them.
create or replace function public.business_report(p_business uuid, p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d int := least(greatest(coalesce(p_days, 30), 1), 365); since timestamptz; r jsonb; tz text; today date;
begin
  -- owners and managers (not cashiers)
  if not (public.is_owner(p_business) or exists (select 1 from public.team_members
      where business_id = p_business and user_id = (select auth.uid()) and active and role = 'manager')) then
    raise exception 'not allowed';
  end if;
  -- days follow the shop's own time zone, not UTC
  select coalesce(nullif(timezone, ''), 'UTC') into tz from public.businesses where id = p_business;
  if not exists (select 1 from pg_timezone_names where name = tz) then tz := 'UTC'; end if;
  today := (now() at time zone tz)::date;
  since := ((today - (d - 1))::timestamp) at time zone tz;
  select jsonb_build_object(
    'days', d,
    'totals', (select jsonb_build_object(
        'earn', coalesce(sum(amount) filter (where kind = 'earn'), 0),
        'visits', count(*) filter (where kind = 'earn'),
        'redeem', count(*) filter (where kind = 'redeem'),
        'joined', count(*) filter (where kind = 'join'),
        'active', count(distinct customer_id) filter (where kind = 'earn'))
      from public.events where business_id = p_business and created_at >= since),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('d', to_char(g.day, 'YYYY-MM-DD'),
        'earn', coalesce(x.earn, 0), 'redeem', coalesce(x.redeem, 0), 'joined', coalesce(x.joined, 0)) order by g.day), '[]'::jsonb)
      from generate_series(today - (d - 1), today, interval '1 day') g(day)
      left join (select (created_at at time zone tz)::date as day,
          count(*) filter (where kind = 'earn') as earn, count(*) filter (where kind = 'redeem') as redeem, count(*) filter (where kind = 'join') as joined
        from public.events where business_id = p_business and created_at >= since group by 1) x on x.day = g.day::date),
    'branches', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name,
        'visits', coalesce(x.visits, 0), 'redeem', coalesce(x.redeem, 0)) order by coalesce(x.visits, 0) desc), '[]'::jsonb)
      from public.branches b
      left join (select branch_id, count(*) filter (where kind = 'earn') as visits, count(*) filter (where kind = 'redeem') as redeem
        from public.events where business_id = p_business and created_at >= since and branch_id is not null group by 1) x on x.branch_id = b.id
      where b.business_id = p_business),
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('name', s.name, 'role', s.role,
        'visits', s.visits, 'redeem', s.redeem, 'last', s.last) order by s.visits desc), '[]'::jsonb) from (
      select coalesce(t.name, 'owner') as name, coalesce(t.role, 'owner') as role,
             count(*) filter (where e.kind = 'earn') as visits, count(*) filter (where e.kind = 'redeem') as redeem, max(e.created_at) as last
      from public.events e
      left join public.team_members t on t.business_id = e.business_id and t.user_id = e.actor
      where e.business_id = p_business and e.created_at >= since and e.kind in ('earn','redeem')
      group by 1, 2) s)
  ) into r;
  return r;
end $$;
revoke execute on function public.business_report(uuid, int) from public, anon;
grant execute on function public.business_report(uuid, int) to authenticated;
