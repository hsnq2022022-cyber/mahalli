-- One JSON line describing the database: row counts, order-independent fingerprints of the business data that
-- matters most (balances, the ledger, reward grants, shops, programs, branches, team), and fingerprints of the
-- SCHEMA (columns, constraints incl. foreign keys, indexes, triggers, functions, row-level-security flags and
-- policies, sequence definitions, and the API roles' grants on tables and functions).
-- Run on the source inside the backup snapshot, and again on the restored copy: both lines must be equal.
-- The output has counts and md5 digests only, never names, phones or e-mails.
--
-- search_path = pg_catalog makes every deparsed expression schema-qualified, so the same schema prints the same
-- text on the source (Supabase) and on the scratch server whatever their default search paths are.
set search_path = pg_catalog;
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
  'schema', json_build_object(
    'tables', (select md5(coalesce(string_agg(format('%s %s %s %s', c.relname, c.relkind, c.relrowsecurity, c.relforcerowsecurity), E'\n' order by c.relname), ''))
               from pg_class c join pg_namespace n on n.oid = c.relnamespace
               where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'S')),
    'columns', (select md5(coalesce(string_agg(format('%s.%s %s %s %s %s', c.relname, a.attname, format_type(a.atttypid, a.atttypmod), a.attnotnull,
                       coalesce(pg_get_expr(d.adbin, d.adrelid), ''), a.attgenerated), E'\n' order by c.relname, a.attnum), ''))
                from pg_class c join pg_namespace n on n.oid = c.relnamespace
                join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
                left join pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum
                where n.nspname = 'public' and c.relkind in ('r', 'p')),
    'constraints', (select md5(coalesce(string_agg(format('%s %s %s', c.relname, k.conname, pg_get_constraintdef(k.oid)), E'\n' order by c.relname, k.conname), ''))
                    from pg_constraint k join pg_class c on c.oid = k.conrelid join pg_namespace n on n.oid = c.relnamespace
                    where n.nspname = 'public'),
    'indexes', (select md5(coalesce(string_agg(indexdef, E'\n' order by indexname), '')) from pg_indexes where schemaname = 'public'),
    'triggers', (select md5(coalesce(string_agg(format('%s %s %s', c.relname, t.tgenabled, pg_get_triggerdef(t.oid)), E'\n' order by c.relname, t.tgname), ''))
                 from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
                 where n.nspname = 'public' and not t.tgisinternal),
    'functions', (select md5(coalesce(string_agg(format('%s(%s) %s', p.proname, pg_get_function_identity_arguments(p.oid), md5(pg_get_functiondef(p.oid))), E'\n'
                       order by p.proname, pg_get_function_identity_arguments(p.oid)), ''))
                  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.prokind in ('f', 'p')),
    'policies', (select md5(coalesce(string_agg(format('%s %s %s %s %s %s %s', tablename, policyname, permissive, roles::text, cmd, coalesce(qual, ''), coalesce(with_check, '')),
                       E'\n' order by tablename, policyname), ''))
                 from pg_policies where schemaname = 'public'),
    'sequences', (select md5(coalesce(string_agg(format('%s %s %s %s %s %s %s', sequencename, data_type, start_value, min_value, max_value, increment_by, cycle),
                       E'\n' order by sequencename), ''))
                  from pg_sequences where schemaname = 'public'),
    -- who can read / write / execute what through the API
    'table_grants', (select md5(coalesce(string_agg(format('%s %s %s', c.relname, r.rolname, p.priv), E'\n' order by c.relname, r.rolname, p.priv), ''))
                     from pg_class c join pg_namespace n on n.oid = c.relnamespace
                     cross join (select rolname from pg_roles where rolname in ('anon', 'authenticated', 'service_role')) r
                     cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) p(priv)
                     where n.nspname = 'public' and c.relkind in ('r', 'p') and has_table_privilege(r.rolname, c.oid, p.priv)),
    'function_grants', (select md5(coalesce(string_agg(format('%s(%s) %s', p.proname, pg_get_function_identity_arguments(p.oid), r.rolname), E'\n'
                          order by p.proname, pg_get_function_identity_arguments(p.oid), r.rolname), ''))
                        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                        cross join (select rolname from pg_roles where rolname in ('anon', 'authenticated', 'service_role')) r
                        where n.nspname = 'public' and p.prokind in ('f', 'p') and has_function_privilege(r.rolname, p.oid, 'EXECUTE'))
  ),
  'integrity', json_build_object(
    -- each customer's reward counter equals their active reward grants
    'reward_counter_mismatches', (select count(*) from public.customers c
        where c.rewards <> (select count(*) from public.reward_grants g where g.customer_id = c.id and g.status = 'active')),
    'negative_balances', (select count(*) from public.customers where balance < 0 or rewards < 0),
    -- every sequence owned by a column is at or beyond the largest value in it (so the next insert cannot collide)
    'sequences_behind', (select count(*) from (
        select format('select coalesce(max(%I), 0) as m from %I.%I', a.attname, n.nspname, c.relname) as q, sc.relname as seq
        from pg_depend d
        join pg_class sc on sc.oid = d.objid and sc.relkind = 'S'
        join pg_namespace sn on sn.oid = sc.relnamespace and sn.nspname = 'public'
        join pg_class c on c.oid = d.refobjid
        join pg_namespace n on n.oid = c.relnamespace
        join pg_attribute a on a.attrelid = c.oid and a.attnum = d.refobjsubid
        where d.classid = 'pg_class'::regclass and d.refclassid = 'pg_class'::regclass and d.deptype in ('a', 'i')
      ) x
      where (xpath('/row/m/text()', query_to_xml(x.q, false, true, '')))[1]::text::numeric
            > coalesce((select s.last_value from pg_sequences s where s.schemaname = 'public' and s.sequencename = x.seq), 0))
  )
)::text;
