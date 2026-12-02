-- Team accounts: cashiers/managers sign in with their OWN account (not the owner's).
-- Flow: the owner adds a team member -> the row gets a one-time invite code -> the member creates an account on the
-- site, enters the code and claim_team_invite() links their auth user to the row. At most 4 team members per business.

alter table public.team_members
  add column if not exists invite_code text unique default upper(encode(extensions.gen_random_bytes(8), 'hex'));
create unique index if not exists team_members_user_uniq on public.team_members(user_id) where user_id is not null;

create or replace function public.team_limit() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.team_members where business_id = new.business_id) >= 4 then
    raise exception 'team_limit';
  end if;
  return new;
end $$;
drop trigger if exists team_limit_trg on public.team_members;
create trigger team_limit_trg before insert on public.team_members for each row execute function public.team_limit();

-- the owner sees the whole team (with invite codes); a member sees only their own row
drop policy if exists team_members_sel on public.team_members;
create policy team_members_sel on public.team_members for select to authenticated
  using (public.is_owner(business_id) or user_id = (select auth.uid()));

create or replace function public.claim_team_invite(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare r public.team_members;
begin
  if (select auth.uid()) is null then raise exception 'not allowed'; end if;
  select * into r from public.team_members
    where invite_code = upper(btrim(coalesce(p_code,''))) and user_id is null and active for update;
  if not found then raise exception 'invalid_invite'; end if;
  update public.team_members set user_id = (select auth.uid()), invite_code = null where id = r.id;
  return r.business_id;
end $$;
revoke execute on function public.claim_team_invite(text) from public, anon;
grant execute on function public.claim_team_invite(text) to authenticated;
