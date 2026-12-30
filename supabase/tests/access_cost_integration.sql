-- The work of an access check must depend on what the user may see, not on the
-- size of the school. Time differs between machines, so this counts how often
-- the permission functions run, for a school and then for one four times as
-- large. Rollback-only.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL track_functions = 'all';
SET LOCAL session_replication_role = replica;

CREATE FUNCTION pg_temp.id(kind integer, n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS
  $$ SELECT format('16000000-0000-4000-%s-%s', 8000 + kind, lpad(n::text, 12, '0'))::uuid $$;

-- Account 1 teaches classes 1-3, account 2 has classroom 1, account 3 teaches in
-- the whole system, and account 4 is account 1 with an exclusion for class 3,
-- which makes the access functions resolve each of its classes.
INSERT INTO auth.users(id, email) SELECT pg_temp.id(1, n), 'access-cost-' || n || '@example.test' FROM generate_series(1, 4) n;
INSERT INTO public.profiles(id, auth_user_id, account_status) SELECT pg_temp.id(2, n), pg_temp.id(1, n), 'active' FROM generate_series(1, 4) n;
INSERT INTO public.courses(id, subject, stage) VALUES (pg_temp.id(8, 1), 'Cost Course', 'primary');

-- Classes p_from to p_to, one classroom each after classroom 1, which has the
-- first three. Every class has a student with one lesson and report.
CREATE FUNCTION pg_temp.grow(p_from integer, p_to integer) RETURNS void LANGUAGE sql AS $$
  INSERT INTO public.classrooms(id, name) SELECT pg_temp.id(3, n), 'Cost Classroom ' || n FROM generate_series(p_from, p_to) n;
  INSERT INTO public.class_sessions(id, name, classroom_id)
  SELECT pg_temp.id(4, n), 'Cost Session ' || n, pg_temp.id(3, CASE WHEN n <= 3 THEN 1 ELSE n END) FROM generate_series(p_from, p_to) n;
  INSERT INTO public.class_occurrences(id, class_session_id, occurrence_date)
  SELECT pg_temp.id(6, n), pg_temp.id(4, n), CURRENT_DATE FROM generate_series(p_from, p_to) n;
  INSERT INTO public.students(id, name) SELECT pg_temp.id(7, n), 'Cost Student ' || n FROM generate_series(p_from, p_to) n;
  INSERT INTO public.enrollments(id, student_id, course_id, classroom_id, class_session_id, status, start_date)
  SELECT pg_temp.id(9, n), pg_temp.id(7, n), pg_temp.id(8, 1), pg_temp.id(3, CASE WHEN n <= 3 THEN 1 ELSE n END), pg_temp.id(4, n), 'regular', CURRENT_DATE - 30
  FROM generate_series(p_from, p_to) n;
  INSERT INTO public.occurrence_reports(id, enrollment_id, class_occurrence_id, content)
  SELECT pg_temp.id(10, n), pg_temp.id(9, n), pg_temp.id(6, n), '' FROM generate_series(p_from, p_to) n;
$$;
SELECT pg_temp.grow(1, 50);

INSERT INTO public.user_role_assignments(user_id, role_id, scope_type, scope_id, effective_from, status)
SELECT pg_temp.id(1, fixture.account), role.id, fixture.scope, fixture.scope_id, CURRENT_DATE - 30, 'active'
FROM (
  SELECT account, 'class_session', pg_temp.id(4, n) FROM unnest(ARRAY[1, 4]) account, generate_series(1, 3) n
  UNION ALL SELECT 2, 'classroom', pg_temp.id(3, 1)
  UNION ALL SELECT 3, 'system', NULL
) fixture(account, scope, scope_id)
CROSS JOIN public.roles role WHERE role.code = 'teacher' AND role.domain = 'teaching';
INSERT INTO public.user_role_assignment_exclusions(user_id, role_id, scope_type, scope_id, effective_from)
SELECT pg_temp.id(1, 4), role.id, 'class_session', pg_temp.id(4, 3), CURRENT_DATE - 30
FROM public.roles role WHERE role.code = 'teacher' AND role.domain = 'teaching';

-- What the pages ask for. own_rows is how many rows accounts 1, 2 and 4 get.
CREATE TEMP TABLE reads(name text, query text, own_rows integer[]);
INSERT INTO reads VALUES
  ('one class', format('SELECT id FROM public.class_sessions WHERE id = %L', pg_temp.id(4, 1)), '{1,1,1}'),
  ('all classes', 'SELECT id FROM public.class_sessions', '{3,3,2}'),
  ('all classrooms', 'SELECT id FROM public.classrooms', '{1,1,1}'),
  ('the lessons of a class', format('SELECT id FROM public.class_occurrences WHERE class_session_id = %L', pg_temp.id(4, 1)), '{1,1,1}'),
  ('the reports of a student with class names', format(
    'SELECT report.id FROM public.occurrence_reports report
     JOIN public.class_occurrences occurrence ON occurrence.id = report.class_occurrence_id
     JOIN public.class_sessions session ON session.id = occurrence.class_session_id
     JOIN public.classrooms classroom ON classroom.id = session.classroom_id
     WHERE report.enrollment_id = %L', pg_temp.id(9, 1)), '{1,1,1}');
GRANT SELECT ON reads TO authenticated;

CREATE TEMP TABLE costs(school integer, account integer, name text, calls bigint, found integer);

-- Calls of the functions that resolve permissions, in this transaction so far.
CREATE FUNCTION pg_temp.permission_calls() RETURNS bigint LANGUAGE sql VOLATILE AS $$
  SELECT COALESCE(sum(calls), 0)::bigint FROM pg_stat_xact_user_functions
  WHERE schemaname IN ('public', 'private')
    AND funcname IN ('has_api_permission', 'has_teaching_permission', 'resolve_scoped_permission', 'resolve_user_permission',
      'can_access_class_session', 'can_access_report', 'can_access_occurrence_report');
$$;

CREATE FUNCTION pg_temp.measure(p_school integer) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_account integer; v_read record; v_before bigint; v_found integer;
BEGIN
  FOR v_account IN 1..4 LOOP
    PERFORM set_config('request.jwt.claim.sub', pg_temp.id(1, v_account)::text, true), set_config('request.jwt.claim.role', 'authenticated', true);
    FOR v_read IN SELECT * FROM reads LOOP
      v_before := pg_temp.permission_calls();
      SET LOCAL ROLE authenticated;
      EXECUTE format('SELECT count(*) FROM (%s) result', v_read.query) INTO v_found;
      RESET ROLE;
      INSERT INTO costs VALUES (p_school, v_account, v_read.name, pg_temp.permission_calls() - v_before, v_found);
    END LOOP;
  END LOOP;
END;
$$;

ANALYZE public.classrooms, public.class_sessions, public.class_occurrences, public.enrollments, public.occurrence_reports;
SELECT pg_temp.measure(50);
SELECT pg_temp.grow(51, 200);
ANALYZE public.classrooms, public.class_sessions, public.class_occurrences, public.enrollments, public.occurrence_reports;
SELECT pg_temp.measure(200);

SELECT small.account, small.name, small.calls AS calls_50_classes, large.calls AS calls_200_classes
FROM costs small JOIN costs large USING (account, name) WHERE small.school = 50 AND large.school = 200 ORDER BY 1, 2;

DO $$
DECLARE v_bad record;
BEGIN
  IF (SELECT sum(calls) FROM costs) < 20 THEN RAISE EXCEPTION 'the permission functions are not being counted'; END IF;
  SELECT costs.* INTO v_bad FROM costs JOIN reads USING (name)
  WHERE costs.account <> 3 AND costs.found <> reads.own_rows[CASE costs.account WHEN 4 THEN 3 ELSE costs.account END] LIMIT 1;
  IF FOUND THEN RAISE EXCEPTION 'account % found % rows for "%"', v_bad.account, v_bad.found, v_bad.name; END IF;
  SELECT small.account, small.name, small.calls AS before, large.calls AS after INTO v_bad
  FROM costs small JOIN costs large USING (account, name)
  WHERE small.school = 50 AND large.school = 200 AND large.calls > small.calls LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'account %: reading "%" checks permissions % times with 50 classes but % times with 200. A policy or access function resolves classes the user has no grant in.',
      v_bad.account, v_bad.name, v_bad.before, v_bad.after;
  END IF;
END;
$$;

ROLLBACK;
