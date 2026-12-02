-- Scheduled campaigns: the owner picks a time, the audience is fixed (customer_ids) when the campaign is created,
-- and the Edge Function action 'run-due' (called every few minutes by pg_cron + pg_net, see supabase/scheduled-campaigns-setup.sql)
-- claims due rows atomically and sends them through Google Wallet.
alter table public.campaigns
  add column if not exists status text not null default 'sent' check (status in ('sent','scheduled','sending','failed')),
  add column if not exists customer_ids uuid[] not null default '{}';
create index if not exists campaigns_due_idx on public.campaigns(scheduled_at) where status = 'scheduled';

create or replace function public.claim_due_campaigns(p_limit int default 20)
returns table(id uuid, business_id uuid, text text, customer_ids uuid[])
language sql security definer set search_path = '' as $$
  update public.campaigns c set status = 'sending'
  where c.id in (select x.id from public.campaigns x
                 where x.status = 'scheduled' and x.scheduled_at <= now()
                 order by x.scheduled_at limit p_limit for update skip locked)
  returning c.id, c.business_id, c.text, c.customer_ids;
$$;
revoke all on function public.claim_due_campaigns(int) from public, anon, authenticated;
grant execute on function public.claim_due_campaigns(int) to service_role;
