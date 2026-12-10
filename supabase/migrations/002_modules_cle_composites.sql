-- Exercices : les deux premiers modules (contrat commun : tables ex_<code>_*, vue ex_<code>_summary)
-- Les tables d'un module héritent des règles de la tentative :
--   l'élève lit et écrit les siennes tant qu'elle est en cours, l'enseignant du cours lit, l'admin lit tout.

-- =========================================================
-- Clé des agencements (cle)
-- =========================================================
create table public.ex_cle_activity (
  attempt_id uuid primary key references public.attempts(id) on delete cascade,
  name text not null default '',
  description text not null default '',
  updated_at timestamptz not null default now()
);
create table public.ex_cle_answers (
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  q int not null check (q between 1 and 10),
  option int check (option between 0 and 2),
  precision text not null default '',
  primary key (attempt_id, q)
);
create table public.ex_cle_result (
  attempt_id uuid primary key references public.attempts(id) on delete cascade,
  cell text,
  cell_index int,
  probs jsonb not null default '[]'::jsonb,
  alerts jsonb not null default '[]'::jsonb,
  answered int not null default 0,
  algo_version text not null default 'cle-1',
  computed_at timestamptz not null default now()
);
create table public.ex_cle_training (
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  case_index int not null,
  case_name text not null default '',
  proposed text,
  expected text,
  success boolean,
  done_at timestamptz not null default now(),
  primary key (attempt_id, case_index)
);

create or replace view public.ex_cle_summary with (security_invoker = true) as
select t.id as attempt_id,
       least(100, coalesce(r.answered, 0) * 10)::int as progress,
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

-- =========================================================
-- Atelier des composites (composites)
-- =========================================================
create table public.ex_composites_case (
  attempt_id uuid primary key references public.attempts(id) on delete cascade,
  name text not null default '',
  description text not null default '',
  articulation text not null default 'juxtaposée' check (articulation in ('juxtaposée','imbriquée')),
  recit text not null default '',
  analysis text not null default '',
  updated_at timestamptz not null default now()
);
create table public.ex_composites_tasks (
  id uuid primary key,
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  rank int not null check (rank between 1 and 5),
  name text not null default '',
  description text not null default '',
  weight int not null default 33 check (weight between 0 and 100)
);
create index on public.ex_composites_tasks (attempt_id);
create table public.ex_composites_answers (
  task_id uuid not null references public.ex_composites_tasks(id) on delete cascade,
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  q int not null check (q between 1 and 10),
  option int check (option between 0 and 2),
  precision text not null default '',
  primary key (task_id, q)
);
create index on public.ex_composites_answers (attempt_id);
create table public.ex_composites_result (
  attempt_id uuid primary key references public.attempts(id) on delete cascade,
  tasks jsonb not null default '[]'::jsonb,          -- agencement de chaque tâche
  dominant text,
  dominant_weight numeric,
  dispersion numeric,
  gravity jsonb,                                     -- {i, j, near}
  kind text,
  answered int not null default 0,
  expected int not null default 30,
  algo_version text not null default 'composites-1',
  computed_at timestamptz not null default now()
);

create or replace view public.ex_composites_summary with (security_invoker = true) as
select t.id as attempt_id,
       least(100, round(coalesce(r.answered, 0) * 90.0 / greatest(coalesce(r.expected, 30), 1))
         + case when length(coalesce(c.recit, '')) > 0 then 5 else 0 end
         + case when length(coalesce(c.analysis, '')) > 40 then 5 else 0 end)::int as progress,
       case when r.dominant is null then 'Pas encore de tâche décrite'
            else initcap(left(coalesce(r.kind, ''), 1)) || substr(coalesce(r.kind, ''), 2) || ', dominante ' || r.dominant
                 || ' (' || round(r.dominant_weight * 100) || ' %)' end as headline,
       jsonb_build_object('dominant', r.dominant, 'dominant_weight', r.dominant_weight, 'dispersion', r.dispersion,
         'kind', r.kind, 'gravity', r.gravity, 'tasks', r.tasks, 'cas', c.name, 'articulation', c.articulation) as result
from attempts t
left join ex_composites_result r on r.attempt_id = t.id
left join ex_composites_case c on c.attempt_id = t.id
join assignments g on g.id = t.assignment_id and g.type_code = 'composites';

-- =========================================================
-- RLS des tables de modules (même règle pour toutes)
-- =========================================================
do $$ declare tb text; begin
  foreach tb in array array['ex_cle_activity','ex_cle_answers','ex_cle_result','ex_cle_training',
                            'ex_composites_case','ex_composites_tasks','ex_composites_answers','ex_composites_result'] loop
    execute format('alter table public.%I enable row level security', tb);
    execute format('create policy %I on public.%I for select to authenticated using (public.can_read_attempt(attempt_id))', tb || '_r', tb);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.can_write_attempt(attempt_id))', tb || '_i', tb);
    execute format('create policy %I on public.%I for update to authenticated using (public.can_write_attempt(attempt_id)) with check (public.can_write_attempt(attempt_id))', tb || '_u', tb);
    execute format('create policy %I on public.%I for delete to authenticated using (public.can_write_attempt(attempt_id))', tb || '_d', tb);
  end loop;
end $$;
grant select on public.ex_cle_summary, public.ex_composites_summary to authenticated;

-- =========================================================
-- Catalogue
-- =========================================================
insert into public.exercise_types (code, name, description, version, icon, status, position, settings_schema) values
('composites', 'Atelier des composites',
 'Une organisation, plusieurs tâches pondérées, dix questions par tâche, puis un composite global (agencement dominant, dispersion, centre de gravité), un récit et une analyse rédigée par l''élève.',
 1, 'composite', 'actif', 1,
 '{"type":"object","properties":{
   "nb_taches":{"type":"integer","title":"Nombre de tâches","minimum":2,"maximum":5,"default":3},
   "cas_impose":{"type":"string","title":"Cas imposé (laisser vide pour un cas libre)","default":""},
   "exemple":{"type":"boolean","title":"Afficher l''exemple de la PME de rénovation","default":true},
   "aide_claude":{"type":"boolean","title":"Aide de Claude pour le récit","default":false}}}'::jsonb),
('cle', 'Clé des agencements',
 'Dix questions illustrées qui désignent l''agencement d''une activité sur la grille des neuf agencements, avec alertes de cohérence et cas d''entraînement.',
 1, 'cle', 'actif', 2,
 '{"type":"object","properties":{
   "activite_imposee":{"type":"string","title":"Activité imposée (laisser vide pour une activité libre)","default":""},
   "entrainement":{"type":"boolean","title":"Proposer les cas d''entraînement","default":true}}}'::jsonb);
