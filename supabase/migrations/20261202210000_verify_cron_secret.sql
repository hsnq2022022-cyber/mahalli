-- The cron secret lives only in Supabase Vault (generated server-side, never typed or pasted anywhere); the Edge Function
-- checks the incoming x-cron-secret header through this service-role-only function instead of an environment variable.
create or replace function public.verify_cron_secret(p text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare s text;
begin
  select decrypted_secret into s from vault.decrypted_secrets where name = 'mahalli_cron_secret';
  return s is not null and p is not null
    and extensions.digest(p, 'sha256') = extensions.digest(s, 'sha256');
end $$;
revoke all on function public.verify_cron_secret(text) from public, anon, authenticated;
grant execute on function public.verify_cron_secret(text) to service_role;
