-- Wallet cards follow server-side expiry: _expire() marks changed customers who have a Wallet card as wallet_dirty,
-- and the Edge Function's cron action ('run-due', every 5 minutes) pushes their new balance to Google Wallet.
alter table public.customers add column if not exists wallet_dirty boolean not null default false;
create index if not exists customers_wallet_dirty_idx on public.customers(id) where wallet_dirty;

create or replace function public._expire(p_business uuid default null, p_customer uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.customers c set expired = c.expired + c.balance, balance = 0, wallet_dirty = (c.wallet_issued_at is not null)
    from public.programs p
    where p.business_id = c.business_id
      and (p_business is null or c.business_id = p_business)
      and (p_customer is null or c.id = p_customer)
      and p.stamps_expire = 'days' and c.balance > 0 and c.last_visit is not null
      and c.last_visit < now() - make_interval(days => greatest(p.stamps_expire_days, 1));

  update public.reward_grants g set status = 'expired'
    where g.status = 'active' and g.expires_at is not null and g.expires_at <= now()
      and (p_business is null or g.business_id = p_business)
      and (p_customer is null or g.customer_id = p_customer);
  -- separate statement: it must see the grants just expired above
  update public.customers c
    set rewards = (select count(*) from public.reward_grants x where x.customer_id = c.id and x.status = 'active'),
        wallet_dirty = (c.wallet_issued_at is not null)
    where c.rewards > 0
      and (p_business is null or c.business_id = p_business)
      and (p_customer is null or c.id = p_customer)
      and c.rewards <> (select count(*) from public.reward_grants x where x.customer_id = c.id and x.status = 'active');
end $$;
revoke all on function public._expire(uuid, uuid) from public, anon, authenticated;

create or replace function public.claim_wallet_dirty(p_limit int default 200)
returns setof uuid language sql security definer set search_path = '' as $$
  update public.customers c set wallet_dirty = false
  where c.id in (select x.id from public.customers x where x.wallet_dirty limit p_limit for update skip locked)
  returning c.id;
$$;
revoke all on function public.claim_wallet_dirty(int) from public, anon, authenticated;
grant execute on function public.claim_wallet_dirty(int) to service_role;
