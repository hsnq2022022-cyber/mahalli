-- Reports: events remember the branch of the acting team member, and business_report() aggregates on the server
-- (daily activity, per branch, per cashier) so it works for any number of events.
alter table public.events add column if not exists branch_id uuid references public.branches(id) on delete set null;
create index if not exists events_branch_idx on public.events(branch_id);
create index if not exists events_actor_idx2 on public.events(business_id, actor, created_at desc);

create or replace function public.earn(p_customer uuid, p_amount int default 1)
returns public.customers
language plpgsql security definer set search_path = '' as $$
declare c public.customers; p public.programs; got int; br uuid;
begin
  if p_amount < 1 or p_amount > 100000 then raise exception 'invalid amount'; end if;
  select * into c from public.customers where id = p_customer for update;
  if not found or not public.is_member(c.business_id) then raise exception 'not allowed'; end if;
  select * into p from public.programs where business_id = c.business_id;
  if not found or p.status <> 'active' then raise exception 'program is not active'; end if;
  if p.type = 'stamps' and p_amount > 10 then raise exception 'invalid amount'; end if;
  perform public._expire(null, c.id);
  select * into c from public.customers where id = p_customer;
  select branch_id into br from public.team_members where business_id = c.business_id and user_id = (select auth.uid()) and active;
  c.balance := c.balance + p_amount; c.earned := c.earned + p_amount;
  got := c.balance / p.required;
  c.balance := c.balance % p.required;
  if got > 0 then
    insert into public.reward_grants(customer_id, business_id, expires_at)
      select c.id, c.business_id,
             case when p.reward_validity = 'limited' then now() + make_interval(days => greatest(p.reward_days, 1)) end
      from generate_series(1, got);
  end if;
  update public.customers set balance = c.balance, earned = c.earned, rewards = rewards + got, last_visit = now()
    where id = c.id returning * into c;
  insert into public.events(business_id, customer_id, kind, amount, actor, branch_id)
    values (c.business_id, c.id, 'earn', p_amount, (select auth.uid()), br);
  return c;
end $$;

create or replace function public.redeem(p_customer uuid)
returns public.customers
language plpgsql security definer set search_path = '' as $$
declare c public.customers; g uuid; br uuid;
begin
  select * into c from public.customers where id = p_customer for update;
  if not found or not public.is_member(c.business_id) then raise exception 'not allowed'; end if;
  perform public._expire(null, c.id);
  select branch_id into br from public.team_members where business_id = c.business_id and user_id = (select auth.uid()) and active;
  select id into g from public.reward_grants
    where customer_id = c.id and status = 'active'
    order by expires_at nulls last, granted_at limit 1 for update;
  if g is null then raise exception 'no reward available'; end if;
  update public.reward_grants set status = 'redeemed' where id = g;
  update public.customers set rewards = rewards - 1, redeemed = redeemed + 1 where id = c.id returning * into c;
  insert into public.events(business_id, customer_id, kind, actor, branch_id)
    values (c.business_id, c.id, 'redeem', (select auth.uid()), br);
  return c;
end $$;


create or replace function public.business_report(p_business uuid, p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d int := least(greatest(coalesce(p_days, 30), 1), 365); since timestamptz; r jsonb;
begin
  if not public.is_owner(p_business) then raise exception 'not allowed'; end if;
  since := date_trunc('day', now()) - make_interval(days => d - 1);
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
      from generate_series(since::date, now()::date, interval '1 day') g(day)
      left join (select created_at::date as day,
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
