-- Google Wallet proximity: saved passes must follow branch location changes.
--
-- Wallet passes carry the branch coordinates (merchantLocations); Google decides whether, when and at what
-- distance a nearby notification is shown. Before this migration a change to a branch (coordinates, active,
-- nearby, delete) updated the database only: passes already saved on phones kept the old locations until that
-- customer's balance happened to change.
--
-- Now an INSERT/UPDATE/DELETE on public.branches that changes the set of locations a pass would carry
-- (active AND nearby AND valid coordinates) marks the business's Wallet passes pending, exactly like a balance
-- change does (version +1, wallet_dirty): the existing worker (claim_wallet_sync / wallet_sync_done, every
-- 5 minutes, retries with backoff) pushes them to Google. No client can reach other businesses' rows: the
-- trigger only touches customers of the changed branch's own business, and writing branches is already
-- restricted to the owner by RLS. Balances, rewards, events and expiry are not touched.
-- Additive and re-runnable: one function, one trigger.

-- the pass location of a branch: 'lat,lng' when the pass would carry it, NULL otherwise.
-- Same rule as validLocations() in supabase/functions/wallet/pass.ts.
create or replace function public._branch_wallet_point(p_active boolean, p_nearby boolean, p_lat double precision, p_lng double precision)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_active and p_nearby
     and p_lat is not null and p_lng is not null
     and p_lat between -90 and 90 and p_lng between -180 and 180
     and not (p_lat = 0 and p_lng = 0)
    then p_lat::text || ',' || p_lng::text end
$$;

create or replace function public._wallet_mark_branch() returns trigger
language plpgsql security definer set search_path = '' as $$
declare o text; n text; bid uuid;
begin
  if tg_op <> 'INSERT' then o := public._branch_wallet_point(old.active, old.nearby, old.lat, old.lng); end if;
  if tg_op <> 'DELETE' then n := public._branch_wallet_point(new.active, new.nearby, new.lat, new.lng); end if;
  if o is distinct from n then
    bid := case when tg_op = 'DELETE' then old.business_id else new.business_id end;
    update public.customers
       set wallet_version = wallet_version + 1, wallet_dirty = true, wallet_sync_attempts = 0, wallet_next_attempt_at = null
     where business_id = bid and wallet_issued_at is not null;
  end if;
  return null;
end $$;
revoke all on function public._wallet_mark_branch() from public, anon, authenticated;
revoke all on function public._branch_wallet_point(boolean, boolean, double precision, double precision) from public, anon, authenticated;

drop trigger if exists branches_wallet_mark on public.branches;
create trigger branches_wallet_mark after insert or delete or update of active, nearby, lat, lng
  on public.branches for each row execute function public._wallet_mark_branch();
