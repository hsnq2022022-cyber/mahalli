-- Google Wallet: saved passes must follow the card design and the program, like they follow branch locations.
--
-- Passes now carry a picture of the stamp grid (heroImage, drawn by the wallet-stamps function from the card's icon,
-- colours and stamp count) and, as before, the "n/N" progress built from programs.required. Before this migration a
-- design or program change reached a saved pass only when that customer's balance happened to change.
--
-- Now:
--   card_designs: emoji, bg, fg, accent or shape changes  -> the business's saved passes are marked pending,
--                 but only while the picture can be affected: the program is a stamp program and the card shape is
--                 (or was) 'stamps'. A colour change on a points card or a 'number' card changes nothing on the pass.
--   programs:     required or type changes -> always pending (the progress text and labels change).
-- "Pending" is exactly what a balance change does (version +1, wallet_dirty): the existing worker (claim_wallet_sync /
-- wallet_sync_done, every 5 minutes, retries with backoff) pushes the new pass to Google; a newer change made while a
-- push is in flight keeps the card pending (version check in wallet_sync_done). Only customers of the changed row's
-- own business who received a save link (wallet_issued_at) are touched. Writing card_designs / programs is already
-- restricted to the owner by RLS. Balances, rewards, events and expiry are not touched.
-- Additive and re-runnable: one helper, two trigger functions, two triggers.

create or replace function public._wallet_mark_business(p_business uuid) returns void
language sql security definer set search_path = '' as $$
  update public.customers
     set wallet_version = wallet_version + 1, wallet_dirty = true, wallet_sync_attempts = 0, wallet_next_attempt_at = null
   where business_id = p_business and wallet_issued_at is not null;
$$;

create or replace function public._wallet_mark_design() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.emoji, new.bg, new.fg, new.accent, new.shape) is distinct from (old.emoji, old.bg, old.fg, old.accent, old.shape)
     and (old.shape = 'stamps' or new.shape = 'stamps')
     and exists (select 1 from public.programs p where p.business_id = new.business_id and p.type = 'stamps') then
    perform public._wallet_mark_business(new.business_id);
  end if;
  return null;
end $$;

create or replace function public._wallet_mark_program() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.required, new.type) is distinct from (old.required, old.type) then
    perform public._wallet_mark_business(new.business_id);
  end if;
  return null;
end $$;

revoke all on function public._wallet_mark_business(uuid) from public, anon, authenticated;
revoke all on function public._wallet_mark_design() from public, anon, authenticated;
revoke all on function public._wallet_mark_program() from public, anon, authenticated;

drop trigger if exists card_designs_wallet_mark on public.card_designs;
create trigger card_designs_wallet_mark after update of emoji, bg, fg, accent, shape
  on public.card_designs for each row execute function public._wallet_mark_design();

drop trigger if exists programs_wallet_mark on public.programs;
create trigger programs_wallet_mark after update of required, type
  on public.programs for each row execute function public._wallet_mark_program();
