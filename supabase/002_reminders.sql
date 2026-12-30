-- Morning and night reminders. Run this after the app is online.
-- Change the two values marked CHANGE ME first. Don't save the changed file in Git.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Supabase keeps these encrypted. Running this file again replaces them.
delete from vault.secrets where name in ('harian_url', 'harian_remind');
select vault.create_secret('https://harian.ruzzidan.site', 'harian_url');      -- CHANGE ME: your app's address
select vault.create_secret('paste REMIND_SECRET here', 'harian_remind');       -- CHANGE ME: same as in Vercel

-- Times are in UTC. Malaysia is 8 hours ahead.
select cron.schedule('harian-morning', '30 23 * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'harian_url') || '/api/remind?when=morning',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'harian_remind')))
$$);                                                                            -- 7:30 am

select cron.schedule('harian-night', '0 14 * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'harian_url') || '/api/remind?when=night',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'harian_remind')))
$$);                                                                            -- 10:00 pm
