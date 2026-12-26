\set ON_ERROR_STOP on

-- Behavioural test for 2000010: the source site's attendance replaces EduLog's,
-- and the source lesson becomes the primary one replacing the primary entry when EduLog does not have it.
-- Transactional, so it leaves nothing behind.
BEGIN;

INSERT INTO auth.users(id, email) VALUES
  ('a1000000-0000-4000-8000-000000000001', 'source-overwrite@example.test')
ON CONFLICT (id) DO NOTHING;
UPDATE public.profiles SET account_status = 'active' WHERE account_status = 'pending';
INSERT INTO public.user_role_assignments(user_id, role_id, scope_type, scope_id, effective_from, effective_to, status)
SELECT 'a1000000-0000-4000-8000-000000000001', id, 'system', NULL, DATE '2020-01-01', NULL, 'active'
FROM public.roles WHERE code = 'teaching_owner' AND domain = 'teaching'
ON CONFLICT DO NOTHING;

INSERT INTO public.classrooms(id, name, user_id, teaching_id)
VALUES ('a3000000-0000-4000-8000-000000000001', 'Source Classroom', 'a1000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001');
INSERT INTO public.courses(id, subject, stage, user_id, teaching_id)
VALUES ('a4000000-0000-4000-8000-000000000001', 'Source Course', 'primary', 'a1000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001');
INSERT INTO public.lessons(id, course_id, title, sequence, user_id)
SELECT ('a5000000-0000-4000-8000-00000000000' || n)::uuid, 'a4000000-0000-4000-8000-000000000001', 'Lesson ' || n, n, 'a1000000-0000-4000-8000-000000000001'
FROM generate_series(1, 3) n;
INSERT INTO public.class_sessions(id, name, classroom_id, course_ids, start_time, end_time, user_id, start_date, end_date, teaching_id)
VALUES ('a6000000-0000-4000-8000-000000000001', 'Source Session', 'a3000000-0000-4000-8000-000000000001', ARRAY['a4000000-0000-4000-8000-000000000001']::uuid[], '09:00', '10:00', 'a1000000-0000-4000-8000-000000000001', DATE '2026-01-01', DATE '2026-03-31', 'a2000000-0000-4000-8000-000000000001');
INSERT INTO public.students(id, name, user_id)
SELECT ('a8000000-0000-4000-8000-00000000000' || n)::uuid, 'Source Student ' || n, 'a1000000-0000-4000-8000-000000000001'
FROM generate_series(1, 4) n;
INSERT INTO public.enrollments(id, student_id, course_id, classroom_id, class_session_id, status, user_id, start_date)
SELECT ('a9000000-0000-4000-8000-00000000000' || n)::uuid, ('a8000000-0000-4000-8000-00000000000' || n)::uuid,
  'a4000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001', 'a6000000-0000-4000-8000-000000000001',
  'regular', 'a1000000-0000-4000-8000-000000000001', DATE '2026-01-01'
FROM generate_series(1, 4) n;
INSERT INTO public.class_occurrences(id, class_session_id, occurrence_date, status, is_conducted)
VALUES ('aa000000-0000-4000-8000-000000000001', 'a6000000-0000-4000-8000-000000000001', DATE '2026-01-05', 'completed', true);
-- A teacher already entered every one of these; student 4 carries the system's own absence.
INSERT INTO public.occurrence_reports(id, enrollment_id, class_occurrence_id, content, attendance_status, absence_reason)
VALUES
  ('ab000000-0000-4000-8000-000000000001', 'a9000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-000000000001', '', 'absent', 'sick'),
  ('ab000000-0000-4000-8000-000000000002', 'a9000000-0000-4000-8000-000000000002', 'aa000000-0000-4000-8000-000000000001', '', 'present', NULL),
  ('ab000000-0000-4000-8000-000000000003', 'a9000000-0000-4000-8000-000000000003', 'aa000000-0000-4000-8000-000000000001', '', 'present', NULL),
  ('ab000000-0000-4000-8000-000000000004', 'a9000000-0000-4000-8000-000000000004', 'aa000000-0000-4000-8000-000000000001', '', 'absent', '原站點名單無此學生（自動）');

INSERT INTO public.web_extension_tokens(id, user_id, extension_origin, token_hash)
VALUES ('ac000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'chrome-extension://' || repeat('e', 32), repeat('e', 64));

INSERT INTO public.web_extension_mapping_memory(user_id, source_origin, kind, source_key, target_id, student_id, course_id, class_session_id)
VALUES ('a1000000-0000-4000-8000-000000000001', 'https://corp.orangeapple.co', 'admission', '6332', 'a9000000-0000-4000-8000-000000000001',
  'a8000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001', 'a6000000-0000-4000-8000-000000000001');

CREATE TEMP TABLE source_overwrite_state(job uuid, items jsonb) ON COMMIT DROP;
GRANT ALL ON source_overwrite_state TO service_role;

SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claim.role', 'service_role', true);
DO $$
DECLARE
  v_token constant uuid := 'ac000000-0000-4000-8000-000000000001';
  v_hash constant text := repeat('e', 64);
  v_job jsonb; v_preview jsonb; v_result jsonb; v_actions text;
BEGIN
  v_job := public.web_extension_workspace(v_token, v_hash, 'job', jsonb_build_object(
    'source_origin', 'https://corp.orangeapple.co', 'source_class_id', '11', 'date_from', '2026-01-01', 'date_to', '2026-03-31',
    'classroom_id', 'a3000000-0000-4000-8000-000000000001', 'course_id', 'a4000000-0000-4000-8000-000000000001',
    'class_session_id', 'a6000000-0000-4000-8000-000000000001'));
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  v_preview := public.web_extension_attendance_sync(v_token, v_hash, 'preview', jsonb_build_object('job_id', v_job->>'id', 'days', jsonb_build_array(
    jsonb_build_object('date', '2026-01-05', 'keep', jsonb_build_array(
      jsonb_build_object('enrollment_id', 'a9000000-0000-4000-8000-000000000001', 'source_status', 'present'),
      jsonb_build_object('enrollment_id', 'a9000000-0000-4000-8000-000000000002', 'source_status', 'absent'),
      jsonb_build_object('enrollment_id', 'a9000000-0000-4000-8000-000000000003', 'source_status', 'pending'),
      jsonb_build_object('enrollment_id', 'a9000000-0000-4000-8000-000000000004', 'source_status', 'absent'))))));
  SELECT string_agg(right(x->>'enrollment_id', 1) || ':' || (x->>'action'), ',' ORDER BY x->>'enrollment_id') INTO v_actions
    FROM jsonb_array_elements(v_preview->'items') x;
  IF v_actions IS DISTINCT FROM '1:present,2:source_absent,3:pending,4:source_absent' THEN
    RAISE EXCEPTION 'source status must replace a teacher value, got %', v_actions;
  END IF;
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  v_result := public.web_extension_attendance_sync(v_token, v_hash, 'apply', jsonb_build_object('job_id', v_job->>'id', 'items', v_preview->'items'));
  IF jsonb_array_length(v_result->'applied') <> 4 THEN RAISE EXCEPTION 'every previewed change applies: %', v_result; END IF;
  INSERT INTO source_overwrite_state VALUES ((v_job->>'id')::uuid, v_preview->'items');
END $$;

RESET ROLE;
DO $$
DECLARE v_state text;
BEGIN
  SELECT string_agg(attendance_status || COALESCE('/' || absence_reason, ''), ',' ORDER BY enrollment_id) INTO v_state
    FROM public.occurrence_reports WHERE class_occurrence_id = 'aa000000-0000-4000-8000-000000000001';
  IF v_state IS DISTINCT FROM 'present,absent,pending,absent' THEN RAISE EXCEPTION 'attendance after sync: %', v_state; END IF;
  -- A change made after the preview is never overwritten.
  UPDATE public.occurrence_reports SET attendance_status = 'absent', absence_reason = 'called in', version = version + 1
    WHERE id = 'ab000000-0000-4000-8000-000000000003';
END $$;

SET LOCAL ROLE service_role;
DO $$
DECLARE v_result jsonb;
BEGIN
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  SELECT public.web_extension_attendance_sync('ac000000-0000-4000-8000-000000000001', repeat('e', 64), 'apply',
    jsonb_build_object('job_id', job, 'items', (SELECT jsonb_agg(x) FROM jsonb_array_elements(items) x
      WHERE x->>'enrollment_id' = 'a9000000-0000-4000-8000-000000000003'))) INTO v_result FROM source_overwrite_state;
  IF v_result->'skipped'->0->>'reason' IS DISTINCT FROM 'PREVIEW_STALE' THEN RAISE EXCEPTION 'stale preview must be skipped: %', v_result; END IF;
END $$;

-- Lesson entries: report 1 records Lesson 1 (primary) and Lesson 2 (secondary).
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
DO $$
DECLARE v_version integer;
BEGIN
  SELECT version INTO v_version FROM public.occurrence_reports WHERE id = 'ab000000-0000-4000-8000-000000000001';
  PERFORM public.apply_occurrence_report_lifecycle('ab000000-0000-4000-8000-000000000001', v_version, jsonb_build_object(
    'lesson_entries', jsonb_build_array(
      jsonb_build_object('id', 'ad000000-0000-4000-8000-000000000001', 'enrollment_id', 'a9000000-0000-4000-8000-000000000001',
        'course_id', 'a4000000-0000-4000-8000-000000000001', 'lesson_id', 'a5000000-0000-4000-8000-000000000001', 'is_completed', false, 'progress_letter', 'B'),
      jsonb_build_object('id', 'ad000000-0000-4000-8000-000000000002', 'enrollment_id', 'a9000000-0000-4000-8000-000000000001',
        'course_id', 'a4000000-0000-4000-8000-000000000001', 'lesson_id', 'a5000000-0000-4000-8000-000000000002', 'is_completed', false, 'progress_letter', NULL)),
    'primary_lesson_entry_id', 'ad000000-0000-4000-8000-000000000001'), auth.uid(), 'update');
END $$;

-- history-bind: the source says this day was Lesson 2, then Lesson 3.
CREATE FUNCTION pg_temp.bind_source_lesson(p_history uuid, p_lesson uuid, p_key uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_input jsonb;
BEGIN
  INSERT INTO public.enrollment_history_reports(id, user_id, enrollment_id, report_date, source_origin, source_admission_id, source_key, identity_status, source_report_id, external_link, lesson_id, is_completed)
  VALUES (p_history, auth.uid(), 'a9000000-0000-4000-8000-000000000001', DATE '2026-01-05', 'https://corp.orangeapple.co', '6332', 'evidence:' || p_history, 'verified', right(p_history::text, 1),
    'https://corp.orangeapple.co/dt_admissions/6332/reports/' || right(p_history::text, 1) || '/edit', p_lesson, true);
  v_input := jsonb_build_object('history_id', p_history, 'class_occurrence_id', 'aa000000-0000-4000-8000-000000000001', 'history_version', 1,
    'key', p_key, 'include_fields', jsonb_build_array('lesson_id', 'is_completed'), 'overwrite', jsonb_build_array('lesson_id', 'is_completed'), 'include_internal', false);
  PERFORM public.enrollment_history_access('bind-preview', v_input);
  PERFORM public.enrollment_history_access('bind-apply', v_input);
END $$;

CREATE FUNCTION pg_temp.lesson_state() RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(right(x->>'lesson_id', 1) || CASE WHEN x->>'id' = r.primary_lesson_entry_id::text THEN '*' ELSE '' END
      || CASE WHEN (x->>'is_completed')::boolean THEN '+' ELSE '' END || COALESCE(x->>'progress_letter', ''), ',' ORDER BY x->>'lesson_id')
    || ' primary=' || right(r.lesson_id::text, 1)
  FROM public.occurrence_reports r, jsonb_array_elements(r.lesson_entries) x
  WHERE r.id = 'ab000000-0000-4000-8000-000000000001' GROUP BY r.lesson_id
$$;

DO $$
BEGIN
  PERFORM pg_temp.bind_source_lesson('ae000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000002', 'af000000-0000-4000-8000-000000000001');
  IF pg_temp.lesson_state() IS DISTINCT FROM '1B,2*+ primary=2' THEN
    RAISE EXCEPTION 'a secondary source lesson must only swap places with the primary: %', pg_temp.lesson_state();
  END IF;
  PERFORM pg_temp.bind_source_lesson('ae000000-0000-4000-8000-000000000002', 'a5000000-0000-4000-8000-000000000003', 'af000000-0000-4000-8000-000000000002');
  IF pg_temp.lesson_state() IS DISTINCT FROM '1B,3*+ primary=3' THEN
    RAISE EXCEPTION 'a new source lesson replaces the primary entry and keeps the secondary one: %', pg_temp.lesson_state();
  END IF;
END $$;

-- Atomic reconciliation during a sync: the source now says Lesson 1 again.
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claim.role', 'service_role', true);
DO $$
DECLARE v_batch jsonb; v_job uuid;
BEGIN
  SELECT job INTO v_job FROM source_overwrite_state;
  v_batch := jsonb_build_object('job_id', v_job, 'key', 'af000000-0000-4000-8000-000000000003', 'fingerprint', repeat('3', 64), 'rows', jsonb_build_array(jsonb_build_object(
    'source_id', 'history:evidence:lesson-1', 'target_id', 'ae000000-0000-4000-8000-000000000003', 'overwrite', '[]'::jsonb,
    'record', jsonb_build_object('kind', 'history_report', 'data', jsonb_build_object(
      'enrollment_id', 'a9000000-0000-4000-8000-000000000001', 'report_date', '2026-01-05', 'source_origin', 'https://corp.orangeapple.co',
      'source_admission_id', '6332', 'source_key', 'evidence:lesson-1', 'identity_status', 'verified', 'source_report_id', '401', 'external_link', 'https://corp.orangeapple.co/dt_admissions/6332/reports/401/edit', 'source_evidence', '[]'::jsonb, 'source_fields', '[]'::jsonb,
      'lesson_id', 'a5000000-0000-4000-8000-000000000001')),
    'history_reconciliation', jsonb_build_object('key', 'af000000-0000-4000-8000-000000000004', 'class_occurrence_id', 'aa000000-0000-4000-8000-000000000001',
      'include_fields', jsonb_build_array('lesson_id'), 'overwrite', jsonb_build_array('lesson_id'), 'include_internal', false,
      'lesson_entry', jsonb_build_object('enrollment_id', 'a9000000-0000-4000-8000-000000000001', 'course_id', 'a4000000-0000-4000-8000-000000000001',
        'lesson_id', 'a5000000-0000-4000-8000-000000000001', 'entry_id', 'ad000000-0000-4000-8000-000000000001')))));
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  PERFORM public.web_extension_workspace('ac000000-0000-4000-8000-000000000001', repeat('e', 64), 'preview', v_batch);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  PERFORM public.web_extension_workspace('ac000000-0000-4000-8000-000000000001', repeat('e', 64), 'apply', v_batch);
END $$;

RESET ROLE;
DO $$
BEGIN
  IF pg_temp.lesson_state() IS DISTINCT FROM '1*B,3+ primary=1' THEN
    RAISE EXCEPTION 'reconciliation must swap the primary entry back to Lesson 1: %', pg_temp.lesson_state();
  END IF;
END $$;

SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claim.role', 'service_role', true);
DO $$
DECLARE v_batch jsonb; v_job uuid;
BEGIN
  SELECT job INTO v_job FROM source_overwrite_state;
  v_batch := jsonb_build_object('job_id', v_job, 'key', 'af000000-0000-4000-8000-000000000005', 'fingerprint', repeat('5', 64), 'rows', jsonb_build_array(jsonb_build_object(
    'source_id', 'history:evidence:lesson-1', 'target_id', 'ae000000-0000-4000-8000-000000000003', 'overwrite', '[]'::jsonb,
    'record', jsonb_build_object('kind', 'history_report', 'data', jsonb_build_object(
      'enrollment_id', 'a9000000-0000-4000-8000-000000000001', 'report_date', '2026-01-05', 'source_origin', 'https://corp.orangeapple.co',
      'source_admission_id', '6332', 'source_key', 'evidence:lesson-1', 'identity_status', 'verified', 'source_report_id', '401', 'external_link', 'https://corp.orangeapple.co/dt_admissions/6332/reports/401/edit', 'source_evidence', '[]'::jsonb, 'source_fields', '[]'::jsonb,
      'lesson_id', 'a5000000-0000-4000-8000-000000000002')),
    'history_reconciliation', jsonb_build_object('key', 'af000000-0000-4000-8000-000000000006', 'class_occurrence_id', 'aa000000-0000-4000-8000-000000000001',
      'include_fields', jsonb_build_array('lesson_id'), 'overwrite', jsonb_build_array('lesson_id'), 'include_internal', false,
      'lesson_entry', jsonb_build_object('enrollment_id', 'a9000000-0000-4000-8000-000000000001', 'course_id', 'a4000000-0000-4000-8000-000000000001',
        'lesson_id', 'a5000000-0000-4000-8000-000000000002', 'entry_id', NULL)))));
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  PERFORM public.web_extension_workspace('ac000000-0000-4000-8000-000000000001', repeat('e', 64), 'preview', v_batch);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  PERFORM public.web_extension_workspace('ac000000-0000-4000-8000-000000000001', repeat('e', 64), 'apply', v_batch);
END $$;

RESET ROLE;
DO $$
BEGIN
  IF pg_temp.lesson_state() IS DISTINCT FROM '2*,3+ primary=2' THEN
    RAISE EXCEPTION 'reconciliation must replace the primary entry without keeping its lesson or progress: %', pg_temp.lesson_state();
  END IF;
END $$;

-- A report can also hold another course's lesson for the same student. That entry is
-- not the synced enrollment's to replace, even when it is the primary one.
INSERT INTO public.courses(id, subject, stage, user_id, teaching_id)
VALUES ('a4000000-0000-4000-8000-000000000002', 'Other Course', 'primary', 'a1000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001');
INSERT INTO public.lessons(id, course_id, title, sequence, user_id)
VALUES ('a5000000-0000-4000-8000-000000000004', 'a4000000-0000-4000-8000-000000000002', 'Other Lesson', 1, 'a1000000-0000-4000-8000-000000000001');
UPDATE public.class_sessions SET course_ids = ARRAY['a4000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000002']::uuid[]
WHERE id = 'a6000000-0000-4000-8000-000000000001';
INSERT INTO public.enrollments(id, student_id, course_id, classroom_id, class_session_id, status, user_id, start_date)
VALUES ('a9000000-0000-4000-8000-000000000005', 'a8000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000002',
  'a3000000-0000-4000-8000-000000000001', 'a6000000-0000-4000-8000-000000000001', 'regular', 'a1000000-0000-4000-8000-000000000001', DATE '2026-01-01');

-- Leaves the other course's completed lesson as the report's only, primary entry.
CREATE FUNCTION pg_temp.record_other_course() RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_version integer;
BEGIN
  SELECT version INTO v_version FROM public.occurrence_reports WHERE id = 'ab000000-0000-4000-8000-000000000001';
  PERFORM public.apply_occurrence_report_lifecycle('ab000000-0000-4000-8000-000000000001', v_version, jsonb_build_object(
    'lesson_entries', jsonb_build_array(jsonb_build_object('id', 'ad000000-0000-4000-8000-000000000004',
      'enrollment_id', 'a9000000-0000-4000-8000-000000000005', 'course_id', 'a4000000-0000-4000-8000-000000000002',
      'lesson_id', 'a5000000-0000-4000-8000-000000000004', 'is_completed', true, 'progress_letter', 'C')),
    'primary_lesson_entry_id', 'ad000000-0000-4000-8000-000000000004'), auth.uid(), 'update');
END $$;

DO $$
BEGIN
  PERFORM pg_temp.record_other_course();
  PERFORM pg_temp.bind_source_lesson('ae000000-0000-4000-8000-000000000007', 'a5000000-0000-4000-8000-000000000001', 'af000000-0000-4000-8000-000000000007');
  IF pg_temp.lesson_state() IS DISTINCT FROM '1*+,4+C primary=1' THEN
    RAISE EXCEPTION 'binding must not replace another course''s entry: %', pg_temp.lesson_state();
  END IF;
  PERFORM pg_temp.record_other_course();
END $$;

SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claim.role', 'service_role', true);
DO $$
DECLARE v_batch jsonb; v_job uuid;
BEGIN
  SELECT job INTO v_job FROM source_overwrite_state;
  v_batch := jsonb_build_object('job_id', v_job, 'key', 'af000000-0000-4000-8000-000000000008', 'fingerprint', repeat('8', 64), 'rows', jsonb_build_array(jsonb_build_object(
    'source_id', 'history:evidence:lesson-1', 'target_id', 'ae000000-0000-4000-8000-000000000003', 'overwrite', '[]'::jsonb,
    'record', jsonb_build_object('kind', 'history_report', 'data', jsonb_build_object(
      'enrollment_id', 'a9000000-0000-4000-8000-000000000001', 'report_date', '2026-01-05', 'source_origin', 'https://corp.orangeapple.co',
      'source_admission_id', '6332', 'source_key', 'evidence:lesson-1', 'identity_status', 'verified', 'source_report_id', '401', 'external_link', 'https://corp.orangeapple.co/dt_admissions/6332/reports/401/edit', 'source_evidence', '[]'::jsonb, 'source_fields', '[]'::jsonb,
      'lesson_id', 'a5000000-0000-4000-8000-000000000002')),
    'history_reconciliation', jsonb_build_object('key', 'af000000-0000-4000-8000-000000000009', 'class_occurrence_id', 'aa000000-0000-4000-8000-000000000001',
      'include_fields', jsonb_build_array('lesson_id'), 'overwrite', jsonb_build_array('lesson_id'), 'include_internal', false,
      'lesson_entry', jsonb_build_object('enrollment_id', 'a9000000-0000-4000-8000-000000000001', 'course_id', 'a4000000-0000-4000-8000-000000000001',
        'lesson_id', 'a5000000-0000-4000-8000-000000000002', 'entry_id', NULL)))));
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  PERFORM public.web_extension_workspace('ac000000-0000-4000-8000-000000000001', repeat('e', 64), 'preview', v_batch);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  PERFORM public.web_extension_workspace('ac000000-0000-4000-8000-000000000001', repeat('e', 64), 'apply', v_batch);
END $$;

RESET ROLE;
DO $$
BEGIN
  IF pg_temp.lesson_state() IS DISTINCT FROM '2*,4+C primary=2' THEN
    RAISE EXCEPTION 'reconciliation must not replace another course''s entry: %', pg_temp.lesson_state();
  END IF;
END $$;

ROLLBACK;
