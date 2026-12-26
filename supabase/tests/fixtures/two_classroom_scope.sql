-- Two classrooms, each with a course, a class session, one enrolled student and
-- yesterday's empty report, plus a platform holiday. The including test sets
-- :prefix (the first eight hex digits of every id) and :label (name prefix).
INSERT INTO public.classrooms(id, name) VALUES
  ((:'prefix' || '-0000-4000-8000-0000000000c1')::uuid, :'label' || ' Classroom One'),
  ((:'prefix' || '-0000-4000-8000-0000000000c2')::uuid, :'label' || ' Classroom Two');
INSERT INTO public.courses(id, subject, stage) VALUES
  ((:'prefix' || '-0000-4000-8000-0000000000d1')::uuid, :'label' || ' Course One', 'primary'),
  ((:'prefix' || '-0000-4000-8000-0000000000d2')::uuid, :'label' || ' Course Two', 'primary');
INSERT INTO public.class_sessions(id, name, classroom_id, course_ids, start_time, end_time, start_date) VALUES
  ((:'prefix' || '-0000-4000-8000-0000000000e1')::uuid, :'label' || ' Session One', (:'prefix' || '-0000-4000-8000-0000000000c1')::uuid,
   ARRAY[(:'prefix' || '-0000-4000-8000-0000000000d1')::uuid]::uuid[], '09:00', '10:00', CURRENT_DATE - 30),
  ((:'prefix' || '-0000-4000-8000-0000000000e2')::uuid, :'label' || ' Session Two', (:'prefix' || '-0000-4000-8000-0000000000c2')::uuid,
   ARRAY[(:'prefix' || '-0000-4000-8000-0000000000d2')::uuid]::uuid[], '11:00', '12:00', CURRENT_DATE - 30);

INSERT INTO public.students(id, name) VALUES
  ((:'prefix' || '-0000-4000-8000-0000000000a1')::uuid, :'label' || ' Student One'),
  ((:'prefix' || '-0000-4000-8000-0000000000a2')::uuid, :'label' || ' Student Two');
INSERT INTO public.enrollments(id, student_id, course_id, classroom_id, class_session_id, status, start_date, lesson_number) VALUES
  ((:'prefix' || '-0000-4000-8000-0000000000b1')::uuid, (:'prefix' || '-0000-4000-8000-0000000000a1')::uuid, (:'prefix' || '-0000-4000-8000-0000000000d1')::uuid,
   (:'prefix' || '-0000-4000-8000-0000000000c1')::uuid, (:'prefix' || '-0000-4000-8000-0000000000e1')::uuid, 'regular', CURRENT_DATE - 30, 1),
  ((:'prefix' || '-0000-4000-8000-0000000000b2')::uuid, (:'prefix' || '-0000-4000-8000-0000000000a2')::uuid, (:'prefix' || '-0000-4000-8000-0000000000d2')::uuid,
   (:'prefix' || '-0000-4000-8000-0000000000c2')::uuid, (:'prefix' || '-0000-4000-8000-0000000000e2')::uuid, 'regular', CURRENT_DATE - 30, 1);
INSERT INTO public.class_occurrences(id, class_session_id, occurrence_date, status, is_conducted) VALUES
  ((:'prefix' || '-0000-4000-8000-000000000011')::uuid, (:'prefix' || '-0000-4000-8000-0000000000e1')::uuid, CURRENT_DATE - 1, 'completed', true),
  ((:'prefix' || '-0000-4000-8000-000000000012')::uuid, (:'prefix' || '-0000-4000-8000-0000000000e2')::uuid, CURRENT_DATE - 1, 'completed', true);
INSERT INTO public.occurrence_reports(id, enrollment_id, class_occurrence_id, content, version, is_completed, attendance_status) VALUES
  ((:'prefix' || '-0000-4000-8000-000000000021')::uuid, (:'prefix' || '-0000-4000-8000-0000000000b1')::uuid, (:'prefix' || '-0000-4000-8000-000000000011')::uuid, '', 1, false, 'present'),
  ((:'prefix' || '-0000-4000-8000-000000000022')::uuid, (:'prefix' || '-0000-4000-8000-0000000000b2')::uuid, (:'prefix' || '-0000-4000-8000-000000000012')::uuid, '', 1, false, 'present')
ON CONFLICT (enrollment_id, class_occurrence_id) DO UPDATE SET attendance_status = 'present', content = '', is_completed = false;
INSERT INTO public.holidays(id, name, start_date, end_date) VALUES
  ((:'prefix' || '-0000-4000-8000-000000000031')::uuid, :'label' || ' Platform Holiday', CURRENT_DATE + 10, CURRENT_DATE + 11);
