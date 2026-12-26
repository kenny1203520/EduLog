\set ON_ERROR_STOP on
-- Behavioural test for 2000013: reference_report_page() returns exactly the
-- reports the read policy lets each account see, newest first.
BEGIN;
INSERT INTO auth.users(id, email) VALUES
  ('b1000000-0000-4000-8000-000000000001', 'reference-owner@example.test'),
  ('b1000000-0000-4000-8000-000000000002', 'reference-one-class@example.test'),
  ('b1000000-0000-4000-8000-000000000003', 'reference-none@example.test');
UPDATE public.profiles SET account_status = 'active' WHERE account_status = 'pending';
INSERT INTO public.user_role_assignments(user_id, role_id, scope_type, effective_from, status)
SELECT 'b1000000-0000-4000-8000-000000000001', id, 'system', DATE '2020-01-01', 'active' FROM public.roles WHERE code = 'teaching_owner' AND domain = 'teaching';
SET LOCAL session_replication_role = replica;
INSERT INTO public.classrooms(id, name) VALUES ('b3000000-0000-4000-8000-000000000001', 'reference room');
INSERT INTO public.courses(id, subject, stage) VALUES ('b4000000-0000-4000-8000-000000000001', 'reference course', 'x');
INSERT INTO public.lessons(id, course_id, title, sequence) VALUES ('b5000000-0000-4000-8000-000000000001', 'b4000000-0000-4000-8000-000000000001', 'L1', 1);
INSERT INTO public.class_sessions(id, name, classroom_id, course_ids, start_time, end_time)
SELECT md5('ref-session' || n)::uuid, 'R' || n, 'b3000000-0000-4000-8000-000000000001', ARRAY['b4000000-0000-4000-8000-000000000001']::uuid[], '09:00', '10:00' FROM generate_series(1, 3) n;
INSERT INTO public.students(id, name) SELECT md5('ref-student' || n)::uuid, 'ref ' || n FROM generate_series(1, 6) n;
INSERT INTO public.enrollments(id, student_id, course_id, class_session_id, status)
SELECT md5('ref-enr' || n)::uuid, md5('ref-student' || n)::uuid, 'b4000000-0000-4000-8000-000000000001', md5('ref-session' || (1 + n % 3))::uuid, 'regular' FROM generate_series(1, 6) n;
INSERT INTO public.class_occurrences(id, class_session_id, occurrence_date)
SELECT md5('ref-occ' || s || '-' || w)::uuid, md5('ref-session' || s)::uuid, DATE '2026-01-03' + 7 * w FROM generate_series(1, 3) s, generate_series(0, 1) w;
-- Both storage shapes: a lesson entry, and the older lesson_id with no entries.
INSERT INTO public.occurrence_reports(id, enrollment_id, class_occurrence_id, content, lesson_id, lesson_entries)
SELECT md5('ref-rep' || e || '-' || w)::uuid, md5('ref-enr' || e)::uuid, md5('ref-occ' || (1 + e % 3) || '-' || w)::uuid, 'text',
  'b5000000-0000-4000-8000-000000000001',
  CASE WHEN w = 0 THEN '[]'::jsonb ELSE jsonb_build_array(jsonb_build_object('lesson_id', 'b5000000-0000-4000-8000-000000000001')) END
FROM generate_series(1, 6) e, generate_series(0, 1) w;
SET LOCAL session_replication_role = origin;
INSERT INTO public.user_role_assignments(user_id, role_id, scope_type, scope_id, effective_from, status)
SELECT 'b1000000-0000-4000-8000-000000000002', id, 'class_session', md5('ref-session1')::uuid, DATE '2020-01-01', 'active' FROM public.roles WHERE code = 'teacher' AND domain = 'teaching' AND is_builtin;

CREATE FUNCTION pg_temp.check_reference(p_user uuid, p_expected int) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_lesson uuid := 'b5000000-0000-4000-8000-000000000001';
  v_policy uuid[];
  v_page uuid[];
  v_rest uuid[];
  v_total bigint;
  v_excluded bigint;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true), set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;
  SELECT coalesce(array_agg(r.id ORDER BY o.occurrence_date DESC, r.id DESC), '{}') INTO v_policy
  FROM public.occurrence_reports r JOIN public.class_occurrences o ON o.id = r.class_occurrence_id
  WHERE r.lesson_id = v_lesson;
  SELECT p.report_ids, p.total INTO v_page, v_total FROM public.reference_report_page(v_lesson, NULL, NULL, NULL, NULL, false, 3, 0) p;
  SELECT p.report_ids INTO v_rest FROM public.reference_report_page(v_lesson, NULL, NULL, NULL, NULL, false, 100, 3) p;
  SELECT p.total INTO v_excluded FROM public.reference_report_page(v_lesson, v_policy[1], NULL, NULL, NULL, false, 10, 0) p;
  RESET ROLE;
  IF cardinality(v_policy) <> p_expected OR v_total <> p_expected OR v_page || v_rest <> v_policy
     OR v_excluded <> greatest(p_expected - 1, 0) THEN
    RAISE EXCEPTION 'reference page for %: policy %, total %, excluded %', p_user, cardinality(v_policy), v_total, v_excluded;
  END IF;
END $$;
SELECT pg_temp.check_reference('b1000000-0000-4000-8000-000000000001', 12);
SELECT pg_temp.check_reference('b1000000-0000-4000-8000-000000000002', 4);
SELECT pg_temp.check_reference('b1000000-0000-4000-8000-000000000003', 0);
ROLLBACK;
