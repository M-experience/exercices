-- Réglage d'affichage des modules (lisible par tous les comptes, modifiable par les admins)
insert into public.app_settings (key, value) values ('affichage', '{"modulateurs": false}'::jsonb)
on conflict (key) do nothing;

drop policy if exists settings_public_read on public.app_settings;
create policy settings_public_read on public.app_settings for select to authenticated using (key = 'affichage');

-- La Clé enregistre le nombre de questions affichées, pour une progression juste quand les modulateurs sont masqués
alter table public.ex_cle_result add column if not exists expected int not null default 10;

create or replace view public.ex_cle_summary with (security_invoker = true) as
select t.id as attempt_id,
       least(100, round(coalesce(r.answered, 0) * 100.0 / greatest(coalesce(r.expected, 10), 1)))::int as progress,
       case when r.cell is null then 'Pas encore de réponse'
            else r.cell || coalesce(case when jsonb_array_length(r.alerts) = 1 then ', 1 alerte'
                                         when jsonb_array_length(r.alerts) > 1 then ', ' || jsonb_array_length(r.alerts) || ' alertes' end, '') end as headline,
       jsonb_build_object('cell', r.cell, 'cell_index', r.cell_index, 'alerts', coalesce(jsonb_array_length(r.alerts), 0),
         'activite', a.name,
         'training', (select coalesce(jsonb_agg(jsonb_build_object('i', x.case_index, 'ok', x.success)), '[]'::jsonb) from ex_cle_training x where x.attempt_id = t.id)) as result
from attempts t
left join ex_cle_result r on r.attempt_id = t.id
left join ex_cle_activity a on a.attempt_id = t.id
join assignments g on g.id = t.assignment_id and g.type_code = 'cle';
