-- Exercices : socle (comptes, organisation pédagogique, moteur d'exercices, évaluation)
-- Rôles globaux : etudiant (élève), enseignant, admin

create extension if not exists pgcrypto;

-- =========================================================
-- Comptes
-- =========================================================
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  role text not null default 'etudiant' check (role in ('etudiant','enseignant','admin')),
  active boolean not null default false,
  ai_budget_usd numeric(10,4) not null default 0.50,
  source text not null default 'externe' check (source in ('portail','externe')),
  etablissement text not null default '',
  is_test boolean not null default false,
  created_at timestamptz not null default now(),
  last_seen timestamptz
);

create table public.roster (
  email text primary key,
  full_name text not null default '',
  role text not null default 'etudiant' check (role in ('etudiant','enseignant','admin')),
  promotion text,
  etablissement text not null default '',
  source text not null default 'saisie' check (source in ('portail','saisie')),
  portal_id uuid,
  synced_at timestamptz,
  gone boolean not null default false,          -- n'apparaît plus dans le portail
  created_at timestamptz not null default now()
);

create table public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- =========================================================
-- Organisation pédagogique
-- =========================================================
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  year int not null,                              -- année de rentrée (2026 = 2026-2027)
  description text not null default '',
  owner_id uuid not null references public.profiles(id) on delete restrict,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.course_teachers (
  course_id uuid not null references public.courses(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'co' check (role in ('proprietaire','co')),
  created_at timestamptz not null default now(),
  primary key (course_id, teacher_id)
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  year int not null,
  source text not null default 'cours' check (source in ('portail','cours')),
  portal_key uuid unique,                         -- identifiant de la classe dans le portail
  semestre text,
  annee_etude text,
  owner_course uuid references public.courses(id) on delete cascade,   -- classe créée à la main
  created_at timestamptz not null default now()
);

create table public.course_classes (
  course_id uuid not null references public.courses(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  primary key (course_id, class_id)
);

create table public.enrollments (
  class_id uuid not null references public.classes(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'actif' check (status in ('actif','a_valider','retire')),
  joined_at timestamptz not null default now(),
  primary key (class_id, student_id)
);

-- élèves du portail connus avant leur première connexion
create table public.roster_classes (
  email text not null references public.roster(email) on delete cascade on update cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  primary key (email, class_id)
);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default encode(gen_random_bytes(18), 'hex'),
  email text not null,
  role text not null default 'etudiant' check (role in ('etudiant','enseignant','admin')),
  class_id uuid references public.classes(id) on delete cascade,
  invited_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz,
  mailed_at timestamptz
);

create table public.signup_links (
  code text primary key,
  class_id uuid not null references public.classes(id) on delete cascade,
  label text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  max_uses int,
  uses int not null default 0,
  revoked boolean not null default false,
  needs_approval boolean not null default true
);

-- =========================================================
-- Moteur d'exercices
-- =========================================================
create table public.exercise_types (
  code text primary key check (code ~ '^[a-z][a-z0-9_]{1,30}$'),
  name text not null,
  description text not null default '',
  version int not null default 1,
  icon text not null default '',
  status text not null default 'brouillon' check (status in ('brouillon','actif','retire')),
  settings_schema jsonb not null default '{"type":"object","properties":{}}'::jsonb,
  position int not null default 0,
  created_at timestamptz not null default now()
);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  type_code text not null references public.exercise_types(code),
  title text not null,
  instructions text not null default '',
  settings jsonb not null default '{}'::jsonb,
  opens_at timestamptz,
  due_at timestamptz,
  max_attempts int check (max_attempts is null or max_attempts > 0),
  retained_mode text not null default 'derniere' check (retained_mode in ('derniere','choix')),
  late_policy text not null default 'signale' check (late_policy in ('signale','lecture')),
  grading_scale text not null default 'sur20' check (grading_scale in ('sur20','lettres')),
  eval_visibility text not null default 'main' check (eval_visibility in ('main','auto')),
  notify_new boolean not null default false,
  notify_eval boolean not null default false,
  published boolean not null default false,
  position int not null default 0,
  prerequisite_id uuid references public.assignments(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (prerequisite_id is null or prerequisite_id <> id)
);

create table public.assignment_classes (
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  primary key (assignment_id, class_id)
);

create table public.assignment_overrides (
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  due_at timestamptz,
  extra_attempts int not null default 0,
  primary key (assignment_id, student_id)
);

create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  number int not null,
  status text not null default 'en_cours' check (status in ('en_cours','rendue','evaluee','abandonnee')),
  type_version int not null default 1,
  copied_from uuid references public.attempts(id) on delete set null,
  preview boolean not null default false,
  late boolean not null default false,
  is_retained boolean not null default false,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (assignment_id, student_id, number)
);
create unique index attempts_one_open on public.attempts (assignment_id, student_id) where status = 'en_cours';

create table public.attempt_payloads (
  attempt_id uuid primary key references public.attempts(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.evaluations (
  attempt_id uuid primary key references public.attempts(id) on delete cascade,
  evaluator_id uuid references public.profiles(id) on delete set null,
  scale text not null check (scale in ('sur20','lettres')),
  score numeric(4,2) check (score is null or (score >= 0 and score <= 20)),
  letter text check (letter is null or letter in ('A+','A','B+','B','C')),
  comment text not null default '' check (length(comment) <= 2000),
  published_at timestamptz,
  updated_at timestamptz not null default now(),
  check ((scale = 'sur20' and score is not null) or (scale = 'lettres' and letter is not null))
);

create table public.annotations (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  anchor jsonb not null default '{}'::jsonb,
  body text not null check (length(body) between 1 and 2000),
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

-- =========================================================
-- Journal, IA
-- =========================================================
create table public.activity (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  kind text not null,
  course_id uuid references public.courses(id) on delete cascade,
  target_type text,
  target_id uuid,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  attempt_id uuid references public.attempts(id) on delete set null,
  task text not null,
  model text not null,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  cost_usd numeric(12,6) not null default 0,
  created_at timestamptz not null default now()
);

create table public.app_feedback (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles(id) on delete set null,
  body text not null check (length(body) between 1 and 4000),
  context jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index on public.course_teachers (teacher_id);
create index on public.course_classes (class_id);
create index on public.enrollments (student_id);
create index on public.assignments (course_id, position);
create index on public.assignment_classes (class_id);
create index on public.attempts (student_id);
create index on public.attempts (assignment_id);
create index on public.annotations (attempt_id);
create index on public.activity (course_id, created_at desc);
create index on public.activity (created_at desc);
create index on public.ai_usage (user_id, created_at);
create index on public.invitations (lower(email));
create index on public.roster_classes (class_id);

-- =========================================================
-- Fonctions d'accès
-- =========================================================
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin' and active);
$$;

create or replace function public.is_active() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and active);
$$;

create or replace function public.is_teacher() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role in ('enseignant','admin') and active);
$$;

create or replace function public.teaches_course(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from course_teachers ct join profiles p on p.id = ct.teacher_id
    where ct.course_id = cid and ct.teacher_id = auth.uid() and p.active);
$$;

create or replace function public.teaches_class(clid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from course_classes cc where cc.class_id = clid and public.teaches_course(cc.course_id))
  or exists (select 1 from classes c where c.id = clid and c.owner_course is not null and public.teaches_course(c.owner_course));
$$;

-- l'élève connecté voit-il cette affectation ?
create or replace function public.student_sees_assignment(aid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from assignments a join courses c on c.id = a.course_id
    join course_classes cc on cc.course_id = a.course_id
    join enrollments e on e.class_id = cc.class_id and e.student_id = auth.uid() and e.status = 'actif'
    where a.id = aid and a.published and public.is_active()
      and (not exists (select 1 from assignment_classes ac where ac.assignment_id = a.id)
           or exists (select 1 from assignment_classes ac where ac.assignment_id = a.id and ac.class_id = e.class_id)));
$$;

create or replace function public.can_see_assignment(aid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.student_sees_assignment(aid)
      or exists (select 1 from assignments a where a.id = aid and public.teaches_course(a.course_id));
$$;

create or replace function public.owns_attempt(att uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from attempts t where t.id = att and t.student_id = auth.uid()) and public.is_active();
$$;

create or replace function public.can_read_attempt(att uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.owns_attempt(att) or exists (
    select 1 from attempts t join assignments a on a.id = t.assignment_id
    where t.id = att and public.teaches_course(a.course_id));
$$;

-- échéance effective (avec dérogation) d'un élève
create or replace function public.effective_due(aid uuid, sid uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select coalesce((select o.due_at from assignment_overrides o where o.assignment_id = aid and o.student_id = sid), a.due_at)
  from assignments a where a.id = aid;
$$;

-- l'élève peut-il encore écrire dans cette tentative ? (règle en base, pas seulement dans l'interface)
create or replace function public.can_write_attempt(att uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from attempts t join assignments a on a.id = t.assignment_id join courses c on c.id = a.course_id
    where t.id = att and t.student_id = auth.uid() and t.status = 'en_cours' and not c.archived
      and (t.preview or a.late_policy = 'signale' or public.effective_due(a.id, t.student_id) is null
           or public.effective_due(a.id, t.student_id) > now()))
  and public.is_active();
$$;

-- =========================================================
-- Création du profil à la première connexion
-- =========================================================
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare r roster; inv invitations; edm boolean; v_role text; v_active boolean; v_source text;
begin
  edm := lower(new.email) like '%@ecole-edm.fr';
  select * into r from roster where email = lower(new.email);
  select * into inv from invitations where lower(email) = lower(new.email) and used_at is null and expires_at > now()
    order by created_at desc limit 1;
  v_role := coalesce(case when inv.role = 'admin' or r.role = 'admin' then 'admin' end,
                     case when inv.role = 'enseignant' or r.role = 'enseignant' then 'enseignant' end,
                     'etudiant');
  v_active := (r.email is not null and not r.gone) or inv.id is not null;
  v_source := case when r.source = 'portail' then 'portail' else 'externe' end;
  insert into profiles (id, email, full_name, role, active, source, etablissement)
  values (new.id, lower(new.email),
          coalesce(nullif(r.full_name, ''), new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
          v_role, v_active, v_source,
          coalesce(nullif(r.etablissement, ''), new.raw_user_meta_data->>'etablissement', case when edm then 'EDM' else '' end));
  -- classes du portail
  insert into enrollments (class_id, student_id, status)
    select rc.class_id, new.id, 'actif' from roster_classes rc where rc.email = lower(new.email)
    on conflict do nothing;
  -- invitations nominatives encore valables
  insert into enrollments (class_id, student_id, status)
    select i.class_id, new.id, 'actif' from invitations i
    where lower(i.email) = lower(new.email) and i.used_at is null and i.expires_at > now() and i.class_id is not null
    on conflict do nothing;
  update invitations set used_at = now() where lower(email) = lower(new.email) and used_at is null;
  insert into activity (actor_id, kind, target_type, target_id, detail)
    values (new.id, 'compte_cree', 'profile', new.id, jsonb_build_object('email', lower(new.email), 'portail', r.email is not null, 'invitation', inv.id is not null));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- un utilisateur ne peut pas changer lui-même son rôle, son activation, son budget ni son adresse
create or replace function public.protect_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() and current_setting('exercices.trusted', true) is distinct from '1' then
    new.role := old.role; new.active := old.active; new.ai_budget_usd := old.ai_budget_usd;
    new.email := old.email; new.source := old.source; new.is_test := old.is_test;
  end if;
  return new;
end $$;
create trigger profiles_protect before update on public.profiles
for each row execute function public.protect_profile();

-- le propriétaire d'un cours en devient enseignant automatiquement
create or replace function public.course_owner_link() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into course_teachers (course_id, teacher_id, role) values (new.id, new.owner_id, 'proprietaire')
  on conflict (course_id, teacher_id) do update set role = 'proprietaire';
  return new;
end $$;
create trigger courses_owner after insert on public.courses for each row execute function public.course_owner_link();

-- une évaluation publiée fait passer la tentative au statut « évaluée »
create or replace function public.evaluation_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if new.published_at is not null then
    update attempts set status = 'evaluee' where id = new.attempt_id and status = 'rendue';
  else
    update attempts set status = 'rendue' where id = new.attempt_id and status = 'evaluee';
  end if;
  return new;
end $$;
create trigger evaluations_status before insert or update on public.evaluations
for each row execute function public.evaluation_status();

-- publication automatique selon le réglage de l'affectation
create or replace function public.evaluation_autopublish() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.published_at is null and exists (
    select 1 from attempts t join assignments a on a.id = t.assignment_id
    where t.id = new.attempt_id and a.eval_visibility = 'auto') then
    new.published_at := now();
  end if;
  return new;
end $$;
create trigger evaluations_autopub before insert on public.evaluations
for each row execute function public.evaluation_autopublish();

-- =========================================================
-- RPC : cycle d'une tentative
-- =========================================================
create or replace function public.start_attempt(p_assignment uuid, p_copy_from uuid default null, p_preview boolean default false)
returns attempts
language plpgsql security definer set search_path = public as $$
declare a assignments; c courses; t_type exercise_types; n_done int; extra int; cur attempts; res attempts; due timestamptz; pre_ok boolean;
begin
  select * into a from assignments where id = p_assignment;
  if a.id is null then raise exception 'Affectation introuvable'; end if;
  select * into c from courses where id = a.course_id;
  select * into t_type from exercise_types where code = a.type_code;
  if p_preview then
    if not public.teaches_course(a.course_id) then raise exception 'Aperçu réservé aux enseignants du cours'; end if;
  else
    if not public.student_sees_assignment(p_assignment) then raise exception 'Exercice non disponible'; end if;
    if c.archived then raise exception 'Le cours est archivé'; end if;
    if a.opens_at is not null and a.opens_at > now() then raise exception 'L''exercice n''est pas encore ouvert'; end if;
    due := public.effective_due(a.id, auth.uid());
    if due is not null and due < now() and a.late_policy = 'lecture' then raise exception 'L''échéance est passée'; end if;
    if a.prerequisite_id is not null then
      select exists (select 1 from attempts x where x.assignment_id = a.prerequisite_id and x.student_id = auth.uid()
                     and not x.preview and x.status in ('rendue','evaluee')) into pre_ok;
      if not pre_ok then raise exception 'Un exercice préalable doit d''abord être rendu'; end if;
    end if;
    select count(*) into n_done from attempts where assignment_id = a.id and student_id = auth.uid() and not preview and status <> 'abandonnee';
    select coalesce(extra_attempts, 0) into extra from assignment_overrides where assignment_id = a.id and student_id = auth.uid();
    if a.max_attempts is not null and n_done >= a.max_attempts + coalesce(extra, 0) then
      -- une tentative en cours sera abandonnée : elle ne compte plus
      if not exists (select 1 from attempts where assignment_id = a.id and student_id = auth.uid() and status = 'en_cours' and not preview)
         then raise exception 'Nombre maximal de tentatives atteint'; end if;
    end if;
  end if;
  if p_copy_from is not null and not exists (select 1 from attempts where id = p_copy_from and student_id = auth.uid() and assignment_id = a.id) then
    raise exception 'Tentative d''origine invalide';
  end if;
  update attempts set status = 'abandonnee', updated_at = now()
    where assignment_id = a.id and student_id = auth.uid() and status = 'en_cours';
  insert into attempts (assignment_id, student_id, number, type_version, copied_from, preview)
  values (a.id, auth.uid(), coalesce((select max(number) from attempts where assignment_id = a.id and student_id = auth.uid()), 0) + 1,
          coalesce(t_type.version, 1), p_copy_from, p_preview)
  returning * into res;
  if p_copy_from is not null then
    insert into attempt_payloads (attempt_id, data) select res.id, data from attempt_payloads where attempt_id = p_copy_from;
  end if;
  if not p_preview then
    insert into activity (actor_id, kind, course_id, target_type, target_id, detail)
    values (auth.uid(), 'tentative_ouverte', a.course_id, 'attempt', res.id, jsonb_build_object('assignment', a.id, 'numero', res.number));
  end if;
  return res;
end $$;

create or replace function public.touch_attempt(p_attempt uuid) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare d timestamptz;
begin
  if not public.can_write_attempt(p_attempt) then raise exception 'Tentative non modifiable'; end if;
  update attempts set updated_at = now() where id = p_attempt returning updated_at into d;
  update profiles set last_seen = now() where id = auth.uid();
  return d;
end $$;

create or replace function public.submit_attempt(p_attempt uuid) returns attempts
language plpgsql security definer set search_path = public as $$
declare t attempts; a assignments; due timestamptz;
begin
  if not public.can_write_attempt(p_attempt) then raise exception 'Tentative non modifiable'; end if;
  select * into t from attempts where id = p_attempt;
  select * into a from assignments where id = t.assignment_id;
  due := public.effective_due(a.id, t.student_id);
  update attempts set status = 'rendue', submitted_at = now(), updated_at = now(),
    late = (due is not null and now() > due)
    where id = p_attempt returning * into t;
  if not t.preview and a.retained_mode = 'derniere' then
    update attempts set is_retained = (id = p_attempt) where assignment_id = a.id and student_id = t.student_id and not preview;
  elsif not t.preview and not exists (select 1 from attempts where assignment_id = a.id and student_id = t.student_id and is_retained) then
    update attempts set is_retained = true where id = p_attempt;
  end if;
  if not t.preview then
    insert into activity (actor_id, kind, course_id, target_type, target_id, detail)
    values (auth.uid(), 'tentative_rendue', a.course_id, 'attempt', t.id, jsonb_build_object('assignment', a.id, 'numero', t.number, 'retard', t.late));
  end if;
  select * into t from attempts where id = p_attempt;
  return t;
end $$;

-- enseignant : rouvrir une tentative rendue pour correction
create or replace function public.reopen_attempt(p_attempt uuid) returns attempts
language plpgsql security definer set search_path = public as $$
declare t attempts; a assignments;
begin
  select * into t from attempts where id = p_attempt;
  select * into a from assignments where id = t.assignment_id;
  if not public.teaches_course(a.course_id) then raise exception 'Réservé aux enseignants du cours'; end if;
  if exists (select 1 from attempts where assignment_id = t.assignment_id and student_id = t.student_id and status = 'en_cours' and id <> t.id) then
    raise exception 'L''élève a déjà une tentative en cours';
  end if;
  update attempts set status = 'en_cours', submitted_at = null, updated_at = now() where id = p_attempt returning * into t;
  delete from evaluations where attempt_id = p_attempt and published_at is null;
  insert into activity (actor_id, kind, course_id, target_type, target_id) values (auth.uid(), 'tentative_rouverte', a.course_id, 'attempt', t.id);
  return t;
end $$;

-- enseignant : désigner la tentative retenue
create or replace function public.set_retained(p_attempt uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t attempts; a assignments;
begin
  select * into t from attempts where id = p_attempt;
  select * into a from assignments where id = t.assignment_id;
  if not public.teaches_course(a.course_id) then raise exception 'Réservé aux enseignants du cours'; end if;
  update attempts set is_retained = (id = p_attempt) where assignment_id = t.assignment_id and student_id = t.student_id and not preview;
end $$;

-- =========================================================
-- RPC : inscriptions
-- =========================================================
create or replace function public.signup_link_info(p_code text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('ok', true, 'classe', cl.name, 'cours', (select string_agg(c.title, ', ') from course_classes cc join courses c on c.id = cc.course_id where cc.class_id = cl.id))
  from signup_links l join classes cl on cl.id = l.class_id
  where l.code = upper(p_code) and not l.revoked and (l.expires_at is null or l.expires_at > now()) and (l.max_uses is null or l.uses < l.max_uses);
$$;

create or replace function public.claim_signup(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare l signup_links; c text; recent int;
begin
  if auth.uid() is null then return 'sans_session'; end if;
  c := upper(coalesce(nullif(p_code, ''), (select raw_user_meta_data->>'signup_code' from auth.users where id = auth.uid())));
  if c is null then return 'sans_code'; end if;
  select * into l from signup_links where code = c for update;
  if l.code is null or l.revoked or (l.expires_at is not null and l.expires_at <= now()) or (l.max_uses is not null and l.uses >= l.max_uses) then
    return 'lien_invalide';
  end if;
  if exists (select 1 from enrollments where class_id = l.class_id and student_id = auth.uid()) then return 'deja'; end if;
  update signup_links set uses = uses + 1 where code = l.code;
  perform set_config('exercices.trusted', '1', true);
  update profiles set active = true,
    etablissement = coalesce(nullif(etablissement, ''), (select raw_user_meta_data->>'etablissement' from auth.users where id = auth.uid()), ''),
    full_name = coalesce(nullif(full_name, ''), (select raw_user_meta_data->>'full_name' from auth.users where id = auth.uid()), '')
    where id = auth.uid();
  perform set_config('exercices.trusted', '0', true);
  insert into enrollments (class_id, student_id, status)
  values (l.class_id, auth.uid(), case when l.needs_approval then 'a_valider' else 'actif' end);
  insert into activity (actor_id, kind, target_type, target_id, detail)
  values (auth.uid(), 'inscription_code', 'class', l.class_id, jsonb_build_object('code', l.code, 'a_valider', l.needs_approval));
  return case when l.needs_approval then 'a_valider' else 'ok' end;
end $$;

-- informations d'une invitation (avant connexion)
create or replace function public.invitation_info(p_token text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('email', i.email, 'role', i.role, 'classe', cl.name,
         'existe', exists (select 1 from profiles p where p.email = lower(i.email)))
  from invitations i left join classes cl on cl.id = i.class_id
  where i.token = p_token and i.used_at is null and i.expires_at > now();
$$;

-- élève connecté : rejoindre la classe d'une invitation qui lui est adressée (compte déjà existant)
create or replace function public.accept_invitation(p_token text) returns text
language plpgsql security definer set search_path = public as $$
declare i invitations; me profiles;
begin
  select * into me from profiles where id = auth.uid();
  select * into i from invitations where token = p_token and used_at is null and expires_at > now();
  if i.id is null then return 'invalide'; end if;
  if lower(i.email) <> me.email then return 'autre_adresse'; end if;
  perform set_config('exercices.trusted', '1', true);
  update profiles set active = true,
    role = case when i.role = 'admin' then 'admin' when i.role = 'enseignant' and me.role = 'etudiant' then 'enseignant' else me.role end
    where id = me.id;
  perform set_config('exercices.trusted', '0', true);
  if i.class_id is not null then
    insert into enrollments (class_id, student_id, status) values (i.class_id, me.id, 'actif')
    on conflict (class_id, student_id) do update set status = 'actif';
  end if;
  update invitations set used_at = now() where id = i.id;
  return 'ok';
end $$;

-- comptes de test (admin) et enseignants : liste des enseignants actifs, pour ajouter des co-enseignants
create or replace function public.teacher_directory() returns table (id uuid, full_name text, email text)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.email from profiles p
  where public.is_teacher() and p.active and p.role in ('enseignant','admin') order by p.full_name;
$$;

-- =========================================================
-- RLS
-- =========================================================
alter table public.profiles enable row level security;
alter table public.roster enable row level security;
alter table public.app_settings enable row level security;
alter table public.courses enable row level security;
alter table public.course_teachers enable row level security;
alter table public.classes enable row level security;
alter table public.course_classes enable row level security;
alter table public.enrollments enable row level security;
alter table public.roster_classes enable row level security;
alter table public.invitations enable row level security;
alter table public.signup_links enable row level security;
alter table public.exercise_types enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_classes enable row level security;
alter table public.assignment_overrides enable row level security;
alter table public.attempts enable row level security;
alter table public.attempt_payloads enable row level security;
alter table public.evaluations enable row level security;
alter table public.annotations enable row level security;
alter table public.activity enable row level security;
alter table public.ai_usage enable row level security;
alter table public.app_feedback enable row level security;

-- profils : soi-même, l'admin, les enseignants pour les élèves de leurs classes et les autres enseignants
create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid() or public.is_admin()
  or (public.is_teacher() and (role in ('enseignant','admin')
      or exists (select 1 from enrollments e where e.student_id = profiles.id and public.teaches_class(e.class_id))))
  or exists (select 1 from course_teachers ct join course_classes cc on cc.course_id = ct.course_id
             join enrollments e on e.class_id = cc.class_id and e.student_id = auth.uid()
             where ct.teacher_id = profiles.id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());
create policy profiles_delete on public.profiles for delete to authenticated using (public.is_admin());

create policy roster_admin on public.roster for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy roster_teacher on public.roster for select to authenticated using (
  public.is_teacher() and exists (select 1 from roster_classes rc where rc.email = roster.email and public.teaches_class(rc.class_id)));

create policy settings_read on public.app_settings for select to authenticated using (public.is_teacher());
create policy settings_admin on public.app_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- cours
create policy courses_select on public.courses for select to authenticated using (
  public.teaches_course(id)
  or exists (select 1 from course_classes cc join enrollments e on e.class_id = cc.class_id
             where cc.course_id = courses.id and e.student_id = auth.uid() and e.status = 'actif'));
create policy courses_insert on public.courses for insert to authenticated with check (public.is_teacher() and owner_id = auth.uid());
create policy courses_update on public.courses for update to authenticated using (public.teaches_course(id)) with check (public.teaches_course(id));
create policy courses_delete on public.courses for delete to authenticated using (public.is_admin() or owner_id = auth.uid());

create policy ct_select on public.course_teachers for select to authenticated using (
  public.teaches_course(course_id) or exists (select 1 from courses c where c.id = course_id));
create policy ct_write on public.course_teachers for insert to authenticated with check (public.teaches_course(course_id) and role = 'co');
create policy ct_delete on public.course_teachers for delete to authenticated using (
  public.teaches_course(course_id) and role = 'co');

-- classes
create policy classes_select on public.classes for select to authenticated using (
  public.is_teacher() or exists (select 1 from enrollments e where e.class_id = classes.id and e.student_id = auth.uid()));
create policy classes_insert on public.classes for insert to authenticated with check (
  public.is_admin() or (source = 'cours' and owner_course is not null and public.teaches_course(owner_course)));
create policy classes_update on public.classes for update to authenticated using (
  public.is_admin() or (source = 'cours' and owner_course is not null and public.teaches_course(owner_course)));
create policy classes_delete on public.classes for delete to authenticated using (
  public.is_admin() or (source = 'cours' and owner_course is not null and public.teaches_course(owner_course)));

create policy cc_select on public.course_classes for select to authenticated using (
  public.teaches_course(course_id) or exists (select 1 from enrollments e where e.class_id = course_classes.class_id and e.student_id = auth.uid()));
create policy cc_write on public.course_classes for insert to authenticated with check (public.teaches_course(course_id));
create policy cc_delete on public.course_classes for delete to authenticated using (public.teaches_course(course_id));

create policy enr_select on public.enrollments for select to authenticated using (student_id = auth.uid() or public.teaches_class(class_id));
create policy enr_write on public.enrollments for insert to authenticated with check (public.teaches_class(class_id));
create policy enr_update on public.enrollments for update to authenticated using (public.teaches_class(class_id)) with check (public.teaches_class(class_id));
create policy enr_delete on public.enrollments for delete to authenticated using (public.teaches_class(class_id));

create policy rc_select on public.roster_classes for select to authenticated using (public.teaches_class(class_id));
create policy rc_admin on public.roster_classes for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy inv_select on public.invitations for select to authenticated using (public.is_admin() or (class_id is not null and public.teaches_class(class_id)));
create policy inv_insert on public.invitations for insert to authenticated with check (
  invited_by = auth.uid() and (public.is_admin() or (role = 'etudiant' and class_id is not null and public.teaches_class(class_id))));
create policy inv_delete on public.invitations for delete to authenticated using (public.is_admin() or (class_id is not null and public.teaches_class(class_id)));

create policy sl_select on public.signup_links for select to authenticated using (public.teaches_class(class_id));
create policy sl_insert on public.signup_links for insert to authenticated with check (public.teaches_class(class_id) and created_by = auth.uid());
create policy sl_update on public.signup_links for update to authenticated using (public.teaches_class(class_id)) with check (public.teaches_class(class_id));
create policy sl_delete on public.signup_links for delete to authenticated using (public.teaches_class(class_id));

-- catalogue
create policy types_select on public.exercise_types for select to authenticated using (status <> 'brouillon' or public.is_admin());
create policy types_admin on public.exercise_types for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- affectations
create policy asg_select on public.assignments for select to authenticated using (public.can_see_assignment(id));
create policy asg_insert on public.assignments for insert to authenticated with check (public.teaches_course(course_id));
create policy asg_update on public.assignments for update to authenticated using (public.teaches_course(course_id)) with check (public.teaches_course(course_id));
create policy asg_delete on public.assignments for delete to authenticated using (public.teaches_course(course_id));

create policy ac_select on public.assignment_classes for select to authenticated using (public.can_see_assignment(assignment_id));
create policy ac_write on public.assignment_classes for all to authenticated
  using (exists (select 1 from assignments a where a.id = assignment_id and public.teaches_course(a.course_id)))
  with check (exists (select 1 from assignments a where a.id = assignment_id and public.teaches_course(a.course_id)));

create policy ao_select on public.assignment_overrides for select to authenticated using (
  student_id = auth.uid() or exists (select 1 from assignments a where a.id = assignment_id and public.teaches_course(a.course_id)));
create policy ao_write on public.assignment_overrides for all to authenticated
  using (exists (select 1 from assignments a where a.id = assignment_id and public.teaches_course(a.course_id)))
  with check (exists (select 1 from assignments a where a.id = assignment_id and public.teaches_course(a.course_id)));

-- tentatives : écrites seulement par les fonctions RPC
create policy att_select on public.attempts for select to authenticated using (public.can_read_attempt(id));
create policy att_admin on public.attempts for delete to authenticated using (public.is_admin() or (preview and student_id = auth.uid()));

create policy ap_select on public.attempt_payloads for select to authenticated using (public.can_read_attempt(attempt_id));
create policy ap_insert on public.attempt_payloads for insert to authenticated with check (public.can_write_attempt(attempt_id));
create policy ap_update on public.attempt_payloads for update to authenticated using (public.can_write_attempt(attempt_id)) with check (public.can_write_attempt(attempt_id));

-- évaluations : l'élève ne voit qu'une évaluation publiée
create policy ev_select on public.evaluations for select to authenticated using (
  (public.owns_attempt(attempt_id) and published_at is not null)
  or exists (select 1 from attempts t join assignments a on a.id = t.assignment_id where t.id = attempt_id and public.teaches_course(a.course_id)));
create policy ev_write on public.evaluations for all to authenticated
  using (exists (select 1 from attempts t join assignments a on a.id = t.assignment_id where t.id = attempt_id and public.teaches_course(a.course_id)))
  with check (exists (select 1 from attempts t join assignments a on a.id = t.assignment_id where t.id = attempt_id and t.status in ('rendue','evaluee') and public.teaches_course(a.course_id)));

create policy an_select on public.annotations for select to authenticated using (
  exists (select 1 from attempts t join assignments a on a.id = t.assignment_id where t.id = attempt_id and public.teaches_course(a.course_id))
  or (public.owns_attempt(attempt_id) and exists (select 1 from evaluations e where e.attempt_id = annotations.attempt_id and e.published_at is not null)));
create policy an_write on public.annotations for all to authenticated
  using (exists (select 1 from attempts t join assignments a on a.id = t.assignment_id where t.id = attempt_id and public.teaches_course(a.course_id)))
  with check (author_id = auth.uid() and exists (select 1 from attempts t join assignments a on a.id = t.assignment_id where t.id = attempt_id and public.teaches_course(a.course_id)));

create policy act_select on public.activity for select to authenticated using (public.is_admin() or (course_id is not null and public.teaches_course(course_id)));
create policy act_insert on public.activity for insert to authenticated with check (
  actor_id = auth.uid() and (course_id is null or public.teaches_course(course_id) or public.is_active()));

create policy ai_select on public.ai_usage for select to authenticated using (user_id = auth.uid() or public.is_admin());

create policy fb_insert on public.app_feedback for insert to authenticated with check (user_id = auth.uid());
create policy fb_admin on public.app_feedback for select to authenticated using (public.is_admin());

-- =========================================================
-- Droits d'exécution
-- =========================================================
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.protect_profile() from public, anon, authenticated;
revoke execute on function public.course_owner_link() from public, anon, authenticated;
revoke execute on function public.evaluation_status() from public, anon, authenticated;
revoke execute on function public.evaluation_autopublish() from public, anon, authenticated;
revoke execute on function public.start_attempt(uuid, uuid, boolean) from public, anon;
revoke execute on function public.touch_attempt(uuid) from public, anon;
revoke execute on function public.submit_attempt(uuid) from public, anon;
revoke execute on function public.reopen_attempt(uuid) from public, anon;
revoke execute on function public.set_retained(uuid) from public, anon;
revoke execute on function public.claim_signup(text) from public, anon;
revoke execute on function public.accept_invitation(text) from public, anon;
revoke execute on function public.teacher_directory() from public, anon;
grant execute on function public.start_attempt(uuid, uuid, boolean) to authenticated;
grant execute on function public.touch_attempt(uuid) to authenticated;
grant execute on function public.submit_attempt(uuid) to authenticated;
grant execute on function public.reopen_attempt(uuid) to authenticated;
grant execute on function public.set_retained(uuid) to authenticated;
grant execute on function public.claim_signup(text) to authenticated;
grant execute on function public.accept_invitation(text) to authenticated;
grant execute on function public.teacher_directory() to authenticated;
grant execute on function public.signup_link_info(text) to anon, authenticated;
grant execute on function public.invitation_info(text) to anon, authenticated;
do $$ declare f text; begin
  foreach f in array array['is_admin()','is_active()','is_teacher()','teaches_course(uuid)','teaches_class(uuid)',
    'student_sees_assignment(uuid)','can_see_assignment(uuid)','owns_attempt(uuid)','can_read_attempt(uuid)',
    'effective_due(uuid, uuid)','can_write_attempt(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- =========================================================
-- Données de départ
-- =========================================================
insert into public.invitations (email, role, expires_at) values ('manuel.experience@gmail.com', 'admin', now() + interval '365 days');
insert into public.app_settings (key, value) values
  ('sync', '{"auto": true, "invite_new": false}'::jsonb),
  ('mail_templates', '{}'::jsonb);
