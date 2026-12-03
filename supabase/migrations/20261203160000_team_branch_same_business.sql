-- Task 6 (permissions audit). NOT APPLIED to production: apply only with the owner's approval.
-- Defect: team_members.branch_id is a plain foreign key, so an owner could point their cashier at a branch of ANOTHER
-- business (the owner policies only check business_id). earn/redeem then copy that foreign branch_id into events.
-- Fix: a staff member's branch must belong to the same business. Only rows whose branch_id is written (insert, or an
-- update that changes it) are checked, so existing rows and unrelated updates keep working.
create or replace function public._team_branch_same_business() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.branch_id is not null
     and (tg_op = 'INSERT' or new.branch_id is distinct from old.branch_id or new.business_id is distinct from old.business_id)
     and not exists (select 1 from public.branches b where b.id = new.branch_id and b.business_id = new.business_id) then
    raise exception 'branch_not_in_business';
  end if;
  return new;
end $$;
revoke all on function public._team_branch_same_business() from public, anon, authenticated;
drop trigger if exists team_branch_same_business_trg on public.team_members;
create trigger team_branch_same_business_trg before insert or update on public.team_members
  for each row execute function public._team_branch_same_business();
