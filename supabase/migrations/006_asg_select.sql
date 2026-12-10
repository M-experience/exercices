-- Lecture d'une affectation : la règle ne relit pas la table (sinon la ligne créée n'est pas visible au retour de l'insertion)
drop policy asg_select on public.assignments;
create policy asg_select on public.assignments for select to authenticated using (public.teaches_course(course_id) or public.student_sees_assignment(id));
