-- One successful scan = exactly one stamp, enforced by the database.
--
-- Found in production (ledger of 2026-12-02): the same customer received stamps of 1, 1, 1, 2, 3 and 8 within
-- seconds. Two things allowed it, both on the cashier screen:
--   * a "+ / -" picker let the cashier choose how many stamps one scan gives (earn() accepted 1..10 for stamps);
--   * after a successful stamp the confirm button was enabled again, and every further press was a NEW operation
--     with its own request id, so idempotency (which only protects the SAME operation) could not stop it.
--
-- earn() is changed in place (no second stamping path). For a STAMPS program:
--   1. p_amount must be 1. Anything else is refused ('invalid amount'): the server never picks a different
--      number silently, and an old cached page that still sends 2..10 gets an error instead of extra stamps.
--   2. A second stamp for the same customer within stamp_min_interval_seconds (default 10, ops_settings; 0 = off)
--      is refused ('duplicate_scan'). It is evaluated under the customer row lock that earn() already takes, so two
--      concurrent requests are serialised and only the first wins. A retry of an applied request (same request_id)
--      is answered before this check and still returns the card as it is.
-- Points programs keep their behaviour: there the amount is derived from the purchase value.
-- Existing events and balances are not touched; historical earn events with amount > 1 stay as they are.
--
-- Also: programs.stamps_expire_days can no longer be 0 or negative. The program screen sent 0 when the "days" box
-- was cleared, which _expire() read as one day and would then zero the stamps of every customer who had not visited
-- since yesterday (the only code path besides completing a card that sets a balance to 0; verified locally).

-- Self-contained: this migration must work on the schema production has today, so it does not rely on the operations
-- migrations (20261203100000 and later, not applied yet) having created ops_settings. Same definition as theirs:
-- whichever runs first creates it, the other finds it ("if not exists").
create table if not exists public.ops_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.ops_settings enable row level security;
revoke all on public.ops_settings from anon, authenticated;
insert into public.ops_settings(key, value) values ('stamp_min_interval_seconds', '10'::jsonb) on conflict (key) do nothing;

-- same signature, so create-or-replace keeps the callers (PostgREST) and the grants working
create or replace function public.earn(p_customer uuid, p_amount int default 1, p_request_id uuid default null)
returns public.customers
language plpgsql security definer set search_path = '' as $$
declare c public.customers; p public.programs; got int; br uuid; prev public.events; ev uuid; g uuid; i int; gap int;
begin
  if p_amount < 1 or p_amount > 100000 then raise exception 'invalid amount'; end if;
  select * into c from public.customers where id = p_customer for update;
  if not found or not public.is_member(c.business_id) then raise exception 'not allowed'; end if;
  -- the row lock above serialises duplicates of the same request; one that was applied returns the card as it is now
  if p_request_id is not null then
    select * into prev from public.events where request_id = p_request_id;
    if found then
      if prev.customer_id is distinct from c.id or prev.kind <> 'earn' or prev.amount <> p_amount then
        raise exception 'request_id reused';
      end if;
      return c;
    end if;
    if exists (select 1 from public.request_tombstones where request_id = p_request_id) then raise exception 'request_cancelled'; end if;
  end if;
  select * into p from public.programs where business_id = c.business_id;
  if not found or p.status <> 'active' then raise exception 'program is not active'; end if;
  if not public._plan_ok(c.business_id) then raise exception 'plan_inactive'; end if;
  if p.type = 'stamps' then
    if p_amount <> 1 then raise exception 'invalid amount'; end if;
    gap := coalesce((select (s.value #>> '{}')::int from public.ops_settings s where s.key = 'stamp_min_interval_seconds'), 10);
    if gap > 0 and exists (select 1 from public.events e
                           where e.customer_id = c.id and e.kind = 'earn' and e.created_at > now() - make_interval(secs => gap)) then
      raise exception 'duplicate_scan';
    end if;
  end if;
  perform public._expire(null, c.id);
  select * into c from public.customers where id = p_customer;
  select branch_id into br from public.team_members where business_id = c.business_id and user_id = (select auth.uid()) and active;
  c.balance := c.balance + p_amount; c.earned := c.earned + p_amount;
  got := c.balance / p.required;
  c.balance := c.balance % p.required;
  insert into public.events(business_id, customer_id, kind, amount, delta, actor, branch_id, request_id)
    values (c.business_id, c.id, 'earn', p_amount, p_amount, (select auth.uid()), br, p_request_id)
    returning id into ev;
  for i in 1..got loop
    insert into public.reward_grants(customer_id, business_id, expires_at)
      values (c.id, c.business_id,
              case when p.reward_validity = 'limited' then now() + make_interval(days => greatest(p.reward_days, 1)) end)
      returning id into g;
    insert into public.events(business_id, customer_id, kind, amount, delta, actor, branch_id, reward_grant_id, parent_event_id)
      values (c.business_id, c.id, 'reward_issued', 1, -p.required, (select auth.uid()), br, g, ev);
  end loop;
  update public.customers set balance = c.balance, earned = c.earned, rewards = rewards + got, last_visit = now()
    where id = c.id returning * into c;
  return c;
end $$;
revoke all on function public.earn(uuid, int, uuid) from public, anon;
grant execute on function public.earn(uuid, int, uuid) to authenticated;

-- the stamp-expiry window must be a real number of days (the existing row is 180)
alter table public.programs drop constraint if exists programs_stamps_expire_days_chk;
alter table public.programs add constraint programs_stamps_expire_days_chk check (stamps_expire_days between 1 and 3650) not valid;
alter table public.programs validate constraint programs_stamps_expire_days_chk;
