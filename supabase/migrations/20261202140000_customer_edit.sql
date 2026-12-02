-- Edit a customer's name/birthday. Balances and phone are NOT editable here (balances only through earn/redeem).
-- Delete stays the existing owner-only RLS policy cust_del (events and secrets cascade).
create or replace function public.update_customer(p_customer uuid, p_first text, p_last text, p_birthday date)
returns public.customers language plpgsql security definer set search_path = '' as $$
declare c public.customers;
begin
  select * into c from public.customers where id = p_customer;
  if not found or not public.is_member(c.business_id) then raise exception 'not allowed'; end if;
  if char_length(btrim(coalesce(p_first,''))) not between 1 and 30 or char_length(coalesce(p_last,'')) > 30 then
    raise exception 'invalid name';
  end if;
  update public.customers set first_name = btrim(p_first), last_name = btrim(coalesce(p_last,'')), birthday = p_birthday
    where id = p_customer returning * into c;
  return c;
end $$;
revoke execute on function public.update_customer(uuid,text,text,date) from public, anon;
grant execute on function public.update_customer(uuid,text,text,date) to authenticated;

-- Delete a customer and everything tied to them (events, password hash cascade). Owner only.
create or replace function public.delete_customer(p_customer uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare b uuid;
begin
  select business_id into b from public.customers where id = p_customer;
  if not found or not public.is_owner(b) then raise exception 'not allowed'; end if;
  delete from public.customers where id = p_customer;
end $$;
revoke execute on function public.delete_customer(uuid) from public, anon;
grant execute on function public.delete_customer(uuid) to authenticated;
