\set ON_ERROR_STOP on

-- Rollback-only coverage for 1000184 update_enrollment_history_report:
-- scoped edit permission, version check, linked-history guard, value checks,
-- and that only the listed fields change.
-- UUIDs use the e1-ed namespace to avoid collisions in the shared integration DB.
BEGIN;
SELECT set_config('request.jwt.claim.role', 'service_role', true);

INSERT INTO auth.users(id, email) VALUES
  ('e1000000-0000-4000-8000-000000000101', 'unscheduled-teacher@example.test'),
  ('e1000000-0000-4000-8000-000000000103', 'unscheduled-outsider@example.test');
UPDATE public.profiles SET account_status = 'active' WHERE account_status = 'pending';

INSERT INTO public.classrooms(id, name, user_id, teaching_id) VALUES
  ('e3000000-0000-4000-8000-000000000101', 'Unscheduled Classroom', 'e1000000-0000-4000-8000-000000000101', 'e2000000-0000-4000-8000-000000000101');
INSERT INTO public.courses(id, subject, stage, user_id, teaching_id) VALUES
  ('e4000000-0000-4000-8000-000000000101', 'Unscheduled Course', 'primary', 'e1000000-0000-4000-8000-000000000101', 'e2000000-0000-4000-8000-000000000101'),
  ('e4000000-0000-4000-8000-000000000102', 'Other Course', 'primary', 'e1000000-0000-4000-8000-000000000101', 'e2000000-0000-4000-8000-000000000101');
INSERT INTO public.lessons(id, course_id, title, sequence, user_id) VALUES
  ('e5000000-0000-4000-8000-000000000101', 'e4000000-0000-4000-8000-000000000101', 'Lesson 1', 1, 'e1000000-0000-4000-8000-000000000101'),
  ('e5000000-0000-4000-8000-000000000102', 'e4000000-0000-4000-8000-000000000102', 'Other Lesson', 1, 'e1000000-0000-4000-8000-000000000101');
INSERT INTO public.class_sessions(id, name, classroom_id, course_ids, start_time, end_time, user_id, start_date, end_date, teaching_id) VALUES
  ('e6000000-0000-4000-8000-000000000101', 'Unscheduled Session', 'e3000000-0000-4000-8000-000000000101', ARRAY['e4000000-0000-4000-8000-000000000101']::uuid[], '09:00', '10:00', 'e1000000-0000-4000-8000-000000000101', DATE '2026-01-01', DATE '2026-12-31', 'e2000000-0000-4000-8000-000000000101');
INSERT INTO public.teacher_records(id, profile_id)
SELECT 'ec000000-0000-4000-8000-000000000101', profile.id FROM public.profiles AS profile
WHERE profile.auth_user_id = 'e1000000-0000-4000-8000-000000000101';
INSERT INTO public.class_session_teachers(class_session_id, teacher_id, role_id, effective_from, effective_to)
SELECT 'e6000000-0000-4000-8000-000000000101', 'ec000000-0000-4000-8000-000000000101', role.id, DATE '2020-01-01', NULL
FROM public.roles AS role WHERE role.code = 'teacher' AND role.domain = 'teaching' AND role.is_builtin;

INSERT INTO public.students(id, name, user_id)
VALUES ('e8000000-0000-4000-8000-000000000101', 'Unscheduled Student', 'e1000000-0000-4000-8000-000000000101');
INSERT INTO public.enrollments(id, student_id, course_id, classroom_id, class_session_id, status, user_id, start_date, lesson_number) VALUES
  ('e9000000-0000-4000-8000-000000000101', 'e8000000-0000-4000-8000-000000000101', 'e4000000-0000-4000-8000-000000000101', 'e3000000-0000-4000-8000-000000000101', 'e6000000-0000-4000-8000-000000000101', 'regular', 'e1000000-0000-4000-8000-000000000101', DATE '2026-01-01', 1);
INSERT INTO public.class_occurrences(id, class_session_id, occurrence_date, status, is_conducted)
VALUES ('ea000000-0000-4000-8000-000000000101', 'e6000000-0000-4000-8000-000000000101', DATE '2026-01-05', 'completed', true);
INSERT INTO public.occurrence_reports(id, enrollment_id, class_occurrence_id, content)
VALUES ('eb000000-0000-4000-8000-000000000101', 'e9000000-0000-4000-8000-000000000101', 'ea000000-0000-4000-8000-000000000101', 'bound report');

INSERT INTO public.enrollment_history_reports(id, user_id, enrollment_id, report_date, source_origin, source_admission_id, source_report_id, source_key, identity_status, content, class_notes, external_link, linked_report_id) VALUES
  ('ed000000-0000-4000-8000-000000000101', 'e1000000-0000-4000-8000-000000000101', 'e9000000-0000-4000-8000-000000000101', DATE '2026-01-08', 'https://corp.orangeapple.co', '78101', '99101', 'report:99101', 'verified', 'source comment', 'source internal', 'https://corp.orangeapple.co/dt_admissions/78101/reports/99101/edit', NULL),
  ('ed000000-0000-4000-8000-000000000102', 'e1000000-0000-4000-8000-000000000101', 'e9000000-0000-4000-8000-000000000101', DATE '2026-01-05', 'https://corp.orangeapple.co', '78101', '99102', 'report:99102', 'verified', 'bound comment', NULL, 'https://corp.orangeapple.co/dt_admissions/78101/reports/99102/edit', 'eb000000-0000-4000-8000-000000000101');

SET LOCAL ROLE authenticated;

DO $$
DECLARE v_result jsonb;
BEGIN
  -- A user without teaching access cannot edit.
  PERFORM set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000103', true);
  BEGIN
    PERFORM public.update_enrollment_history_report('{"history_id":"ed000000-0000-4000-8000-000000000101","history_version":1,"fields":{"content":"x"}}');
    RAISE EXCEPTION 'outsider edited an unscheduled report';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'PERMISSION_DENIED' THEN RAISE; END IF;
  END;

  PERFORM set_config('request.jwt.claim.sub', 'e1000000-0000-4000-8000-000000000101', true);

  -- The class teacher edits only the listed fields and the version advances.
  v_result := public.update_enrollment_history_report('{"history_id":"ed000000-0000-4000-8000-000000000101","history_version":1,"fields":{"content":"teacher comment","class_participation":4.5,"attendance_status":"present","lesson_id":"e5000000-0000-4000-8000-000000000101"}}');
  IF (v_result->>'version')::integer <> 2 OR v_result->>'content' <> 'teacher comment' OR (v_result->>'class_participation')::numeric <> 4.5
    OR v_result->>'class_notes' <> 'source internal' OR v_result->>'external_link' <> 'https://corp.orangeapple.co/dt_admissions/78101/reports/99101/edit' THEN
    RAISE EXCEPTION 'unexpected update result: %', v_result;
  END IF;

  -- A stale version is rejected.
  BEGIN
    PERFORM public.update_enrollment_history_report('{"history_id":"ed000000-0000-4000-8000-000000000101","history_version":1,"fields":{"content":"stale"}}');
    RAISE EXCEPTION 'stale version accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'VERSION_CONFLICT' THEN RAISE; END IF;
  END;

  -- A history already bound to an occurrence report is read-only here.
  BEGIN
    PERFORM public.update_enrollment_history_report('{"history_id":"ed000000-0000-4000-8000-000000000102","history_version":1,"fields":{"content":"x"}}');
    RAISE EXCEPTION 'linked history edited';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'HISTORY_ALREADY_LINKED_CONFLICT' THEN RAISE; END IF;
  END;

  -- Fields outside the editable set, lessons of another course and non-http links are rejected.
  BEGIN
    PERFORM public.update_enrollment_history_report('{"history_id":"ed000000-0000-4000-8000-000000000101","history_version":2,"fields":{"linked_report_id":"eb000000-0000-4000-8000-000000000101"}}');
    RAISE EXCEPTION 'non-editable field accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'INVALID_ARGUMENT_FIELD' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.update_enrollment_history_report('{"history_id":"ed000000-0000-4000-8000-000000000101","history_version":2,"fields":{"lesson_id":"e5000000-0000-4000-8000-000000000102"}}');
    RAISE EXCEPTION 'lesson of another course accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'INVALID_REFERENCE' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.update_enrollment_history_report('{"history_id":"ed000000-0000-4000-8000-000000000101","history_version":2,"fields":{"external_link":"javascript:alert(1)"}}');
    RAISE EXCEPTION 'non-http link accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'INVALID_EXTERNAL_LINK' THEN RAISE; END IF;
  END;
END $$;

ROLLBACK;
