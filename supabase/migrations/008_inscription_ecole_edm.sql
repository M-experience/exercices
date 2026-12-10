-- Toute adresse @ecole-edm.fr vérifiée (Google, lien par courriel, confirmation d'inscription) ouvre un compte élève actif.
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
  v_active := (r.email is not null and not r.gone) or inv.id is not null or (edm and new.email_confirmed_at is not null);
  v_source := case when r.source = 'portail' then 'portail' else 'externe' end;
  insert into profiles (id, email, full_name, role, active, source, etablissement)
  values (new.id, lower(new.email),
          coalesce(nullif(r.full_name, ''), new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
          v_role, v_active, v_source,
          coalesce(nullif(r.etablissement, ''), new.raw_user_meta_data->>'etablissement', case when edm then 'EDM' else '' end));
  insert into enrollments (class_id, student_id, status)
    select rc.class_id, new.id, 'actif' from roster_classes rc where rc.email = lower(new.email)
    on conflict do nothing;
  insert into enrollments (class_id, student_id, status)
    select i.class_id, new.id, 'actif' from invitations i
    where lower(i.email) = lower(new.email) and i.used_at is null and i.expires_at > now() and i.class_id is not null
    on conflict do nothing;
  update invitations set used_at = now() where lower(email) = lower(new.email) and used_at is null;
  insert into activity (actor_id, kind, target_type, target_id, detail)
    values (new.id, 'compte_cree', 'profile', new.id, jsonb_build_object('email', lower(new.email), 'portail', r.email is not null, 'invitation', inv.id is not null, 'ecole_edm', edm));
  return new;
end $$;

-- adresse @ecole-edm.fr confirmée plus tard (lien par courriel) : le compte s'ouvre à ce moment
create or replace function public.activate_edm_on_confirm() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.email_confirmed_at is not null and old.email_confirmed_at is null and lower(new.email) like '%@ecole-edm.fr' then
    perform set_config('exercices.trusted', '1', true);
    update profiles set active = true, etablissement = coalesce(nullif(etablissement, ''), 'EDM')
      where id = new.id and not active;
  end if;
  return new;
end $$;
drop trigger if exists on_auth_user_confirmed on auth.users;
create trigger on_auth_user_confirmed after update of email_confirmed_at on auth.users
for each row execute function public.activate_edm_on_confirm();

-- comptes @ecole-edm.fr déjà créés et confirmés mais restés inactifs
select set_config('exercices.trusted', '1', true);
update public.profiles p set active = true
from auth.users u
where u.id = p.id and not p.active and lower(u.email) like '%@ecole-edm.fr' and u.email_confirmed_at is not null;
