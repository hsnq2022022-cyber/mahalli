-- Live dashboard: new members (QR sign-ups) and stamps appear on every open owner/cashier screen without reloading.
-- Supabase Realtime applies the tables' RLS (is_member) to each subscriber, so a shop only receives its own rows.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'customers') then
      alter publication supabase_realtime add table public.customers;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'events') then
      alter publication supabase_realtime add table public.events;
    end if;
  end if;
end $$;
