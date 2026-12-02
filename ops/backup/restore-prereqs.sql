-- Prerequisites for restoring MAHALLI's public schema into a SCRATCH plain Postgres (restore checks and drills).
-- A real Supabase project already has all of this; never run it there.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists auth;
-- RLS policies reference auth.uid(); Supabase provides it
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
-- the dump recreates schema public with its grants
drop schema if exists public cascade;
