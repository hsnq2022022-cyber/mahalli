-- One JSON line describing the data: row counts of every table that is present, and order-independent
-- fingerprints of the values that matter most (balances, the ledger, reward grants, shops).
-- Run on the source inside the backup snapshot, and again on the restored copy: both lines must be equal.
-- The output contains counts and md5 digests only, never names, phones or e-mails.
select json_build_object(
  'counts', (
    select json_object_agg(t.k, t.n order by t.k) from (
      select table_schema || '.' || table_name as k,
             (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text::bigint as n
      from information_schema.tables
      where table_type = 'BASE TABLE'
        and (table_schema = 'public' or (table_schema = 'auth' and table_name in ('users', 'identities')))
    ) t),
  'customers', (select md5(coalesce(string_agg(concat_ws(':', id, business_id, balance, rewards, redeemed, earned, expired, phone_cc, phone, code), ',' order by id), ''))
                from public.customers),
  'events', (select md5(coalesce(string_agg(concat_ws(':', id, business_id, customer_id, kind, amount, delta, request_id, reward_grant_id, created_at), ',' order by id), ''))
             from public.events),
  'reward_grants', (select md5(coalesce(string_agg(concat_ws(':', id, customer_id, business_id, status, expires_at, granted_at), ',' order by id), ''))
                    from public.reward_grants),
  'businesses', (select md5(coalesce(string_agg(concat_ws(':', id, owner_id, slug, plan_status, plan_until), ',' order by id), ''))
                 from public.businesses),
  'programs', (select md5(coalesce(string_agg(concat_ws(':', business_id, type, required, status, reward_validity, reward_days), ',' order by business_id), ''))
               from public.programs),
  'branches', (select md5(coalesce(string_agg(concat_ws(':', id, business_id, name, active), ',' order by id), '')) from public.branches),
  'team_members', (select md5(coalesce(string_agg(concat_ws(':', id, business_id, user_id, role, active), ',' order by id), '')) from public.team_members),
  'integrity', json_build_object(
    -- each customer's reward counter equals their active reward grants
    'reward_counter_mismatches', (select count(*) from public.customers c
        where c.rewards <> (select count(*) from public.reward_grants g where g.customer_id = c.id and g.status = 'active')),
    'negative_balances', (select count(*) from public.customers where balance < 0 or rewards < 0)
  )
)::text;
