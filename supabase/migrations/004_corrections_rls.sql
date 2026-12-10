-- Le propriétaire voit son cours dès sa création (le lien course_teachers est créé par un déclencheur AFTER)
drop policy courses_select on public.courses;
create policy courses_select on public.courses for select to authenticated using (
  owner_id = auth.uid() or public.teaches_course(id)
  or exists (select 1 from course_classes cc join enrollments e on e.class_id = cc.class_id
             where cc.course_id = courses.id and e.student_id = auth.uid() and e.status = 'actif'));
