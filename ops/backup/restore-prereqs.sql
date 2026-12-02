-- Prerequisites for restoring MAHALLI's public schema into a SCRATCH plain Postgres (restore checks and drills).
-- A real Supabase project already has all of this; never run it there (restore_check.sh refuses Supabase hosts).
-- The dump's GRANT statements name Supabase's service roles; they must exist, or the restore stops at the first one.
do $$
declare r text;
begin
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
  foreach r in array array['anon', 'authenticated', 'authenticator', 'postgres', 'supabase_admin', 'supabase_auth_admin',
                           'supabase_storage_admin', 'supabase_read_only_user', 'dashboard_user', 'pgbouncer'] loop
    if not exists (select 1 from pg_roles where rolname = r) then execute format('create role %I nologin', r); end if;
  end loop;
end $$;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists auth;
-- RLS policies reference auth.uid(); Supabase provides it
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
-- the dump recreates schema public with its grants
drop schema if exists public cascade;
