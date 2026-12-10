-- Configuration serveur (jamais exposée à l'API publique) et tâches planifiées
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.server_config (key text primary key, value text not null);
create or replace function public.server_config() returns jsonb
language sql stable security definer set search_path = private as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from private.server_config;
$$;
revoke execute on function public.server_config() from public, anon, authenticated;
grant execute on function public.server_config() to service_role;

insert into private.server_config (key, value) values
  ('PORTAIL_URL', 'https://onxjjjbrpbhbsiossmzf.supabase.co'),
  ('PORTAIL_KEY', 'sb_publishable_rhyF8TY8bVIdP20nKGIQzQ_xlEcqdaw'),
    ('APP_URL', 'https://exercices.ricod.net')
on conflict (key) do update set value = excluded.value;
-- secrets générés dans la base (jamais écrits ailleurs) ; seule l'empreinte du jeton est recopiée dans le portail
insert into private.server_config (key, value) values
  ('PORTAIL_TOKEN', encode(extensions.gen_random_bytes(32), 'hex')),
  ('CRON_SECRET', encode(extensions.gen_random_bytes(24), 'hex'))
on conflict (key) do nothing;

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- synchronisation du portail chaque nuit (3 h 17, heure de Paris en hiver) et rappels d'échéance (8 h 41)
select cron.schedule('sync-portail-nuit', '17 2 * * *', $c$
  select net.http_post(url := 'https://czjgvpzbqkanwycfwqxy.supabase.co/functions/v1/sync-portail',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',(select value from private.server_config where key='CRON_SECRET')),
    body := '{}'::jsonb, timeout_milliseconds := 60000);
$c$);
select cron.schedule('rappels-echeance', '41 7 * * *', $c$
  select net.http_post(url := 'https://czjgvpzbqkanwycfwqxy.supabase.co/functions/v1/notify',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',(select value from private.server_config where key='CRON_SECRET')),
    body := '{"kind":"rappels"}'::jsonb, timeout_milliseconds := 60000);
$c$);
