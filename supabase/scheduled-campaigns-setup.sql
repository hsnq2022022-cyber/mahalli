-- ONE-TIME SETUP for scheduled campaigns (run by the project owner in the Supabase SQL editor; NOT a migration).
-- 1) Dashboard > Database > Extensions: enable pg_cron and pg_net.
-- 2) Edge Function secrets: add CRON_SECRET (a long random string) and redeploy the `wallet` function.
-- 3) Replace the two placeholders below, then run this script. Never commit the real secret.
select vault.create_secret('<SAME VALUE AS CRON_SECRET>', 'mahalli_cron_secret');
select cron.schedule('mahalli-run-due-campaigns', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://kaenadpxynaovsibnjfg.supabase.co/functions/v1/wallet',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'mahalli_cron_secret')),
    body := '{"action":"run-due"}'::jsonb);
$$);
-- 4) In site/app.js set CONFIG.scheduledCampaigns = true and publish.
