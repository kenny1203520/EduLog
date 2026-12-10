\set ON_ERROR_STOP on

-- Rollback-only coverage for 1000186: classless source enrollments are visible to
-- anyone who can view the student, and web_extension_source_enrollment creates,
-- remembers and reuses them.
-- UUIDs use the f1-fd namespace to avoid collisions in the shared integration DB.
BEGIN;
SELECT set_config('request.jwt.claim.role', 'service_role', true);

INSERT INTO auth.users(id, email) VALUES
  ('f1000000-0000-4000-8000-000000000101', 'source-enrollment-teacher@example.test'),
  ('f1000000-0000-4000-8000-000000000103', 'source-enrollment-outsider@example.test');
UPDATE public.profiles SET account_status = 'active'
WHERE auth_user_id IN ('f1000000-0000-4000-8000-000000000101', 'f1000000-0000-4000-8000-000000000103');

INSERT INTO public.classrooms(id, name, user_id, teaching_id) VALUES
  ('f3000000-0000-4000-8000-000000000101', 'Source Classroom', 'f1000000-0000-4000-8000-000000000101', 'f2000000-0000-4000-8000-000000000101');
INSERT INTO public.courses(id, subject, stage, user_id, teaching_id) VALUES
  ('f4000000-0000-4000-8000-000000000101', 'Current Course', 'primary', 'f1000000-0000-4000-8000-000000000101', 'f2000000-0000-4000-8000-000000000101'),
  ('f4000000-0000-4000-8000-000000000102', 'Earlier Course', 'primary', 'f1000000-0000-4000-8000-000000000101', 'f2000000-0000-4000-8000-000000000101');
INSERT INTO public.class_sessions(id, name, classroom_id, course_ids, start_time, end_time, user_id, start_date, end_date, teaching_id) VALUES
  ('f6000000-0000-4000-8000-000000000101', 'Source Session', 'f3000000-0000-4000-8000-000000000101', ARRAY['f4000000-0000-4000-8000-000000000101']::uuid[], '09:00', '10:00', 'f1000000-0000-4000-8000-000000000101', DATE '2026-01-01', DATE '2026-12-31', 'f2000000-0000-4000-8000-000000000101');
INSERT INTO public.teacher_records(id, profile_id)
SELECT 'fc000000-0000-4000-8000-000000000101', profile.id FROM public.profiles AS profile
WHERE profile.auth_user_id = 'f1000000-0000-4000-8000-000000000101';
INSERT INTO public.class_session_teachers(class_session_id, teacher_id, role_id, effective_from, effective_to)
SELECT 'f6000000-0000-4000-8000-000000000101', 'fc000000-0000-4000-8000-000000000101', role.id, DATE '2020-01-01', NULL
FROM public.roles AS role WHERE role.code = 'teacher' AND role.domain = 'teaching' AND role.is_builtin;

INSERT INTO public.students(id, name, user_id) VALUES
  ('f8000000-0000-4000-8000-000000000101', 'Source Student', 'f1000000-0000-4000-8000-000000000101'),
  ('f8000000-0000-4000-8000-000000000102', 'Unrelated Student', 'f1000000-0000-4000-8000-000000000101');
INSERT INTO public.enrollments(id, student_id, course_id, classroom_id, class_session_id, status, user_id, start_date, lesson_number) VALUES
  ('f9000000-0000-4000-8000-000000000101', 'f8000000-0000-4000-8000-000000000101', 'f4000000-0000-4000-8000-000000000101', 'f3000000-0000-4000-8000-000000000101', 'f6000000-0000-4000-8000-000000000101', 'regular', 'f1000000-0000-4000-8000-000000000101', DATE '2026-01-01', 1);

INSERT INTO public.web_extension_tokens(id, user_id, extension_origin, token_hash) VALUES
  ('fd000000-0000-4000-8000-000000000101', 'f1000000-0000-4000-8000-000000000101', 'chrome-extension://' || repeat('a', 32), repeat('f', 64)),
  ('fd000000-0000-4000-8000-000000000103', 'f1000000-0000-4000-8000-000000000103', 'chrome-extension://' || repeat('a', 32), repeat('e', 64));

DO $$
DECLARE
  v_result jsonb;
  v_input jsonb := jsonb_build_object(
    'source_origin', 'https://corp.orangeapple.co', 'source_admission_id', '55101', 'source_class_id', '880',
    'source_identity', 'student:701|course:code:EARLY', 'student_id', 'f8000000-0000-4000-8000-000000000101',
    'course_id', 'f4000000-0000-4000-8000-000000000102', 'enrollment_id', 'f9000000-0000-4000-8000-000000000102',
    'start_date', '2025-03-01', 'external_link', 'https://corp.orangeapple.co/dt_admissions/55101');
BEGIN
  -- An outsider cannot create an enrollment for a student they cannot view.
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  BEGIN
    PERFORM public.web_extension_source_enrollment('fd000000-0000-4000-8000-000000000103', repeat('e', 64), 'ensure', v_input);
    RAISE EXCEPTION 'outsider created a source enrollment';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'PERMISSION_DENIED' THEN RAISE; END IF;
  END;

  -- The link must point at the admission itself.
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  BEGIN
    PERFORM public.web_extension_source_enrollment('fd000000-0000-4000-8000-000000000101', repeat('f', 64), 'ensure',
      v_input || '{"external_link":"https://corp.orangeapple.co/dt_admissions/1"}');
    RAISE EXCEPTION 'mismatched link accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'INVALID_IMPORT' THEN RAISE; END IF;
  END;

  -- The class teacher creates a classless, completed enrollment.
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  v_result := public.web_extension_source_enrollment('fd000000-0000-4000-8000-000000000101', repeat('f', 64), 'ensure', v_input);
  IF (v_result->>'created')::boolean IS NOT TRUE OR v_result->'enrollment'->>'class_session_id' IS NOT NULL
    OR v_result->'enrollment'->>'status' <> 'completed' THEN
    RAISE EXCEPTION 'unexpected create result: %', v_result;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.web_extension_source_links WHERE user_id = 'f1000000-0000-4000-8000-000000000101'
      AND source_kind = 'enrollment' AND source_id = '55101' AND edulog_id = 'f9000000-0000-4000-8000-000000000102')
    OR NOT EXISTS (SELECT 1 FROM public.web_extension_mapping_memory WHERE user_id = 'f1000000-0000-4000-8000-000000000101'
      AND kind = 'admission' AND source_key = '55101' AND target_id = 'f9000000-0000-4000-8000-000000000102' AND class_session_id IS NULL) THEN
    RAISE EXCEPTION 'source enrollment was not remembered';
  END IF;

  -- Asking again returns the remembered enrollment instead of creating another.
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  v_result := public.web_extension_source_enrollment('fd000000-0000-4000-8000-000000000101', repeat('f', 64), 'ensure',
    v_input || '{"enrollment_id":"f9000000-0000-4000-8000-000000000199"}');
  IF (v_result->>'created')::boolean OR v_result->'enrollment'->>'id' <> 'f9000000-0000-4000-8000-000000000102' THEN
    RAISE EXCEPTION 'remembered enrollment not reused: %', v_result;
  END IF;

  -- A student the caller has never taught cannot get a source enrollment.
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  BEGIN
    PERFORM public.web_extension_source_enrollment('fd000000-0000-4000-8000-000000000101', repeat('f', 64), 'ensure',
      v_input || '{"source_admission_id":"55102","external_link":"https://corp.orangeapple.co/dt_admissions/55102","student_id":"f8000000-0000-4000-8000-000000000102","enrollment_id":"f9000000-0000-4000-8000-000000000103"}');
    RAISE EXCEPTION 'unrelated student accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'PERMISSION_DENIED' THEN RAISE; END IF;
  END;
END $$;

-- An unscheduled report saved under the classless source enrollment.
INSERT INTO public.enrollment_history_reports(id, user_id, enrollment_id, report_date, source_origin, source_admission_id, source_report_id, source_key, identity_status, content, external_link) VALUES
  ('fe000000-0000-4000-8000-000000000101', 'f1000000-0000-4000-8000-000000000101', 'f9000000-0000-4000-8000-000000000102', DATE '2025-03-08', 'https://corp.orangeapple.co', '55101', '66101', 'report:66101', 'verified', 'source comment', 'https://corp.orangeapple.co/dt_admissions/55101/reports/66101/edit');

SET LOCAL ROLE authenticated;

DO $$
BEGIN
  -- The class teacher sees the classless enrollment through the student.
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000101', true);
  PERFORM set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-000000000101","role":"authenticated"}', true);
  IF NOT public.can_access_enrollment('f9000000-0000-4000-8000-000000000102', 'teaching.enrollments.read') THEN
    RAISE EXCEPTION 'teacher cannot read the source enrollment';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.enrollments WHERE id = 'f9000000-0000-4000-8000-000000000102') THEN
    RAISE EXCEPTION 'source enrollment hidden by RLS';
  END IF;
  IF jsonb_array_length(public.enrollment_history_access('list', jsonb_build_object('enrollment_id', 'f9000000-0000-4000-8000-000000000102'))->'items') <> 1 THEN
    RAISE EXCEPTION 'unscheduled report of a classless enrollment is not listed';
  END IF;

  -- Someone who cannot view the student cannot see it.
  PERFORM set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000103', true);
  PERFORM set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-000000000103","role":"authenticated"}', true);
  IF public.can_access_enrollment('f9000000-0000-4000-8000-000000000102', 'teaching.enrollments.read')
    OR EXISTS (SELECT 1 FROM public.enrollments WHERE id = 'f9000000-0000-4000-8000-000000000102') THEN
    RAISE EXCEPTION 'outsider can read the source enrollment';
  END IF;
  IF jsonb_array_length(public.enrollment_history_access('list', jsonb_build_object('enrollment_id', 'f9000000-0000-4000-8000-000000000102'))->'items') <> 0 THEN
    RAISE EXCEPTION 'outsider can list the unscheduled report';
  END IF;
END $$;

ROLLBACK;
