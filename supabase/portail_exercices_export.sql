-- À appliquer sur la base du PORTAIL (projet absences-edm) : accès en lecture seule pour Exercices.
-- La vue n'est pas exposée par l'API ; seule la fonction exercices_export(jeton) l'est, et elle exige le jeton
-- détenu par la fonction serveur sync-portail d'Exercices (secret PORTAIL_TOKEN). Seule son empreinte est stockée ici.
create schema if not exists exercices_link;
revoke all on schema exercices_link from public, anon, authenticated;

create table if not exists exercices_link.config (
  id int primary key default 1 check (id = 1),
  token_sha256 text not null,
  updated_at timestamptz not null default now()
);
insert into exercices_link.config (id, token_sha256) values (1, '<empreinte sha256 du jeton PORTAIL_TOKEN conservé dans private.server_config d''Exercices>')
on conflict (id) do update set token_sha256 = excluded.token_sha256, updated_at = now();

create or replace view exercices_link.exercices_export as
select p.id as portal_id, lower(p.email) as email, coalesce(p.nom, '') as nom, coalesce(p.prenom, '') as prenom,
       case when p.role::text = 'etudiant' then 'etudiant'
            when p.role::text in ('enseignant','responsable','admin') or coalesce(p.enseignant, false) then 'enseignant' end as role,
       p.promotion, coalesce(nullif(p.etablissement, ''), 'EDM') as etablissement,
       coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'nom', c.nom, 'annee_scolaire', c.annee_scolaire,
                   'semestre', c.semestre, 'annee_etude', c.annee_etude))
                 from public.affectations a join public.classes c on c.id = a.classe_id
                 where a.etudiant_id = p.id and not coalesce(c.test, false)), '[]'::jsonb) as classes
from public.profils p
where not coalesce(p.test, false) and p.email is not null
  and (p.role::text in ('etudiant','enseignant','responsable','admin') or coalesce(p.enseignant, false));

create or replace function public.exercices_export(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if p_token is null or encode(extensions.digest(p_token, 'sha256'), 'hex') is distinct from (select token_sha256 from exercices_link.config where id = 1) then
    raise exception 'acces refuse' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'personnes', (select coalesce(jsonb_agg(to_jsonb(e)), '[]'::jsonb) from exercices_link.exercices_export e),
    'classes', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nom', c.nom, 'annee_scolaire', c.annee_scolaire,
                  'semestre', c.semestre, 'annee_etude', c.annee_etude)), '[]'::jsonb) from public.classes c where not coalesce(c.test, false)),
    'genere_le', now());
end $$;
revoke execute on function public.exercices_export(text) from public, authenticated;
grant execute on function public.exercices_export(text) to anon;
