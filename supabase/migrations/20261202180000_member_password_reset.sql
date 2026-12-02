-- Customers have no email and there is no SMS provider, so a forgotten password is reset at the counter:
-- a shop member generates a one-time temporary password and tells it to the customer. Also gives a login to customers added manually.
create or replace function public.reset_member_password(p_customer uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare c public.customers; pw text := ''; alphabet text := 'abcdefghjkmnpqrstuvwxyz23456789'; bytes bytea; i int;
begin
  select * into c from public.customers where id = p_customer;
  if not found or not public.is_member(c.business_id) then raise exception 'not allowed'; end if;
  bytes := extensions.gen_random_bytes(10);
  for i in 0..9 loop pw := pw || substr(alphabet, (get_byte(bytes, i) % 31) + 1, 1); end loop;
  insert into public.customer_secrets(customer_id, pass_hash, failed_attempts, locked_until)
    values (c.id, extensions.crypt(pw, extensions.gen_salt('bf', 10)), 0, null)
    on conflict (customer_id) do update
      set pass_hash = excluded.pass_hash, failed_attempts = 0, locked_until = null;
  return pw;
end $$;
revoke execute on function public.reset_member_password(uuid) from public, anon;
grant execute on function public.reset_member_password(uuid) to authenticated;
