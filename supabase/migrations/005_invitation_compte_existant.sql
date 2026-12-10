-- Invitation d'une personne qui a déjà un compte : inscription directe dans la classe (elle est prévenue par courriel)
create or replace function public.invitation_existing() returns trigger
language plpgsql security definer set search_path = public as $$
declare p profiles;
begin
  select * into p from profiles where email = lower(new.email);
  if p.id is not null and new.class_id is not null then
    insert into enrollments (class_id, student_id, status) values (new.class_id, p.id, 'actif')
    on conflict (class_id, student_id) do update set status = 'actif';
    if not p.active then
      perform set_config('exercices.trusted', '1', true);
      update profiles set active = true where id = p.id;
      perform set_config('exercices.trusted', '0', true);
    end if;
    new.used_at := now();
  end if;
  return new;
end $$;
revoke execute on function public.invitation_existing() from public, anon, authenticated;
create trigger invitations_existing before insert on public.invitations for each row execute function public.invitation_existing();
