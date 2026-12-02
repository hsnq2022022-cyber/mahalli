-- trigger function must not be callable through the API (applied to production together with team_accounts)
revoke execute on function public.team_limit() from public, anon, authenticated;
