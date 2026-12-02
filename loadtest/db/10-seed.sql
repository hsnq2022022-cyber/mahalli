-- Synthetic data only. 500 businesses (so the per-business join throttle does not distort a global test), 100k customers in business lt-1.
insert into auth.users(id, email) values ('00000000-0000-4000-8000-0000000000e1', 'load@test.local') on conflict do nothing;
insert into public.businesses(owner_id, name, slug)
  select '00000000-0000-4000-8000-0000000000e1', 'LT ' || g, 'lt-' || g from generate_series(1, 500) g;
update public.programs set status = 'active', required = 8;

create table if not exists lt_codes (n int primary key, code text, cid uuid);
do $$
declare h text := extensions.crypt('password12', extensions.gen_salt('bf', 10)); b uuid;
begin
  select id into b from public.businesses where slug = 'lt-1';
  insert into public.customers(business_id, code, first_name, last_name, phone, phone_cc, source)
    select b, 'M-' || upper(encode(extensions.gen_random_bytes(12), 'hex')), 'Load', 'User', (7000000000 + g)::text, 'IQ', 'qr' from generate_series(1, 100000) g;
  insert into public.customer_secrets(customer_id, pass_hash) select id, h from public.customers where business_id = b;
  insert into lt_codes select (phone::bigint - 7000000000)::int, code, id from public.customers where business_id = b;
end $$;
analyze;
