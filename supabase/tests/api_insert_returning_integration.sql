\set ON_ERROR_STOP on

-- Rollback-only fixture for 2000016. The API creates most rows as the signed-in
-- user with INSERT ... RETURNING, and Postgres then also applies the read policy
-- to the new row. A read policy that looks the row up by its own id cannot see it
-- yet and refuses the whole insert. So for every table the API inserts into as
-- the user, an account that may insert and read must get the row back.
-- server/src/routes/rest/userInsertCoverage.test.ts checks that no table is missing.
BEGIN;
SELECT set_config('request.jwt.claim.role', 'service_role', true);

CREATE FUNCTION pg_temp.id(p_suffix text) RETURNS uuid LANGUAGE sql IMMUTABLE AS
  $$ SELECT ('20160000-0000-4000-8000-' || lpad(p_suffix, 12, '0'))::uuid $$;

-- 1 class teacher, 2 teacher of the other class, 3 disabled class teacher,
-- 4 system-wide teacher, 5 teaching owner, 6 system-wide teacher excluded from
-- class two, 7 teacher by the class list of class one, 8 viewer of class one,
-- 9 no role.
INSERT INTO auth.users(id, email)
SELECT pg_temp.id(n::text), 'insert-returning-' || n || '@example.test' FROM generate_series(1, 9) n;
UPDATE public.profiles SET account_status = 'active' WHERE account_status = 'pending';

\set prefix '20160000'
\set label 'Insert'
\ir fixtures/two_classroom_scope.sql

INSERT INTO public.user_role_assignments(user_id, role_id, scope_type, scope_id, effective_from, status)
SELECT pg_temp.id(fixture.account), role.id, fixture.scope, pg_temp.id(fixture.class), DATE '2020-01-01', 'active'
FROM (VALUES
  ('1', 'teacher', 'class_session', 'e1'), ('2', 'teacher', 'class_session', 'e2'),
  ('3', 'teacher', 'class_session', 'e1'), ('4', 'teacher', 'system', NULL),
  ('5', 'teaching_owner', 'system', NULL), ('6', 'teacher', 'system', NULL),
  ('8', 'viewer', 'class_session', 'e1')
) fixture(account, role, scope, class)
JOIN public.roles role ON role.code = fixture.role AND role.domain = 'teaching' AND role.is_builtin;
INSERT INTO public.user_role_assignment_exclusions(user_id, role_id, scope_type, scope_id, effective_from)
SELECT pg_temp.id('6'), id, 'class_session', pg_temp.id('e2'), DATE '2020-01-01'
FROM public.roles WHERE code = 'teacher' AND domain = 'teaching' AND is_builtin;
INSERT INTO public.teacher_records(id, profile_id)
SELECT pg_temp.id('f7'), id FROM public.profiles WHERE auth_user_id = pg_temp.id('7');
INSERT INTO public.class_session_teachers(class_session_id, teacher_id, role_id, effective_from)
SELECT pg_temp.id('e1'), pg_temp.id('f7'), id, CURRENT_DATE - 30
FROM public.roles WHERE code = 'teacher' AND domain = 'teaching' AND is_builtin;
UPDATE public.profiles SET account_status = 'disabled', disabled_at = now(), disabled_by = pg_temp.id('5'), disabled_reason = 'fixture'
WHERE auth_user_id = pg_temp.id('3');

-- The lessons exist without their reports, as when a teacher opens a new one.
DELETE FROM public.occurrence_reports WHERE id IN (pg_temp.id('21'), pg_temp.id('22'));

-- ---- Checks ----------------------------------------------------------------

-- Runs the insert as the account. Returns the ids the API would get, or NULL
-- when the database refused it. Any other error stops the test.
CREATE FUNCTION pg_temp.insert_as(p_account text, p_sql text) RETURNS uuid[] LANGUAGE plpgsql AS $$
DECLARE v_ids uuid[];
BEGIN
  PERFORM set_config('request.jwt.claim.sub', pg_temp.id(p_account)::text, true),
    set_config('request.jwt.claim.role', 'authenticated', true);
  BEGIN
    SET LOCAL ROLE authenticated;
    EXECUTE 'WITH source AS (' || p_sql || ') SELECT COALESCE(array_agg(id), ''{}'') FROM source' INTO v_ids;
  EXCEPTION
    WHEN insufficient_privilege THEN v_ids := NULL;
    WHEN OTHERS THEN
      -- The class list also refuses a role above the caller's own, before RLS.
      IF SQLERRM <> 'GRANT_EXCEEDS_CALLER' THEN RAISE; END IF;
      v_ids := NULL;
  END;
  RESET ROLE;
  RETURN v_ids;
END;
$$;

-- Creating a report. Each case starts without the report and leaves none behind.
CREATE FUNCTION pg_temp.check_report(p_account text, p_class integer, p_allowed boolean) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_enrollment uuid := pg_temp.id('b' || p_class);
  v_occurrence uuid := pg_temp.id('1' || p_class);
  v_conflict text;
  v_ids uuid[];
  v_stored uuid[];
  v_visible uuid[];
BEGIN
  FOREACH v_conflict IN ARRAY ARRAY['', ' ON CONFLICT (enrollment_id, class_occurrence_id) DO NOTHING'] LOOP
    v_ids := pg_temp.insert_as(p_account, format(
      'INSERT INTO public.occurrence_reports(enrollment_id, class_occurrence_id, content, version) VALUES (%L, %L, ''new'', 1)%s RETURNING id',
      v_enrollment, v_occurrence, v_conflict));
    v_stored := ARRAY(SELECT id FROM public.occurrence_reports
      WHERE enrollment_id = v_enrollment AND class_occurrence_id = v_occurrence);
    SET LOCAL ROLE authenticated;
    v_visible := ARRAY(SELECT id FROM public.occurrence_reports
      WHERE enrollment_id = v_enrollment AND class_occurrence_id = v_occurrence);
    RESET ROLE;
    IF p_allowed AND (v_ids IS NULL OR cardinality(v_ids) <> 1 OR v_ids <> v_stored OR v_ids <> v_visible) THEN
      RAISE EXCEPTION 'account % must create and see a report of class %: returned %, stored %, visible %',
        p_account, p_class, v_ids, v_stored, v_visible;
    ELSIF NOT p_allowed AND (v_ids IS NOT NULL OR cardinality(v_stored) <> 0) THEN
      RAISE EXCEPTION 'account % must not create a report of class %: returned %, stored %', p_account, p_class, v_ids, v_stored;
    END IF;
    DELETE FROM public.occurrence_reports WHERE id = ANY (v_stored);
  END LOOP;
END;
$$;
SELECT pg_temp.check_report('1', 1, true);   -- class teacher
SELECT pg_temp.check_report('1', 2, false);  -- the same teacher in another class
SELECT pg_temp.check_report('2', 1, false);  -- teacher of another class
SELECT pg_temp.check_report('2', 2, true);
SELECT pg_temp.check_report('3', 1, false);  -- disabled account
SELECT pg_temp.check_report('4', 1, true);   -- system-wide teacher
SELECT pg_temp.check_report('5', 1, true);   -- teaching owner
SELECT pg_temp.check_report('6', 1, true);   -- each row is checked on its own
SELECT pg_temp.check_report('6', 2, false);  -- the excluded class
SELECT pg_temp.check_report('7', 1, true);   -- teacher by the class list
SELECT pg_temp.check_report('7', 2, false);
SELECT pg_temp.check_report('8', 1, false);  -- may read reports, not create them
SELECT pg_temp.check_report('9', 1, false);

-- Every other table the API inserts into as the user. None of these accounts
-- holds rbac.manage, which would hide the fault. The first account may insert;
-- the second, where there is one, may not.
CREATE FUNCTION pg_temp.check_insert(p_allowed text, p_refused text, p_sql text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_ids uuid[];
BEGIN
  IF EXISTS (SELECT 1 FROM public.resolve_user_permission(pg_temp.id(p_allowed), 'rbac.manage', NULL, NULL) p
    WHERE p.is_allowed AND NOT p.is_denied) THEN
    RAISE EXCEPTION 'account % is an administrator and proves nothing', p_allowed;
  END IF;
  -- Refused first: the allowed insert stays, and could be a duplicate.
  IF p_refused IS NOT NULL AND pg_temp.insert_as(p_refused, p_sql) IS NOT NULL THEN
    RAISE EXCEPTION 'account % must be refused: %', p_refused, p_sql;
  END IF;
  v_ids := pg_temp.insert_as(p_allowed, p_sql);
  IF v_ids IS NULL OR cardinality(v_ids) <> 1 THEN
    RAISE EXCEPTION 'account % must insert and get the row back (got %): %', p_allowed, v_ids, p_sql;
  END IF;
END;
$$;
SELECT pg_temp.check_insert(allowed, refused, format(statement, pg_temp.id(a), pg_temp.id(b), pg_temp.id(c)))
FROM (VALUES
  ('1', '2', 'INSERT INTO public.class_occurrences(class_session_id, occurrence_date, status) VALUES (%L, CURRENT_DATE + 5, ''scheduled'') ON CONFLICT (class_session_id, occurrence_date) DO NOTHING RETURNING id', 'e1', NULL, NULL),
  ('5', '9', 'INSERT INTO public.class_session_teachers(class_session_id, teacher_id, role_id, effective_from) SELECT %L, %L, id, CURRENT_DATE - 60 FROM public.roles WHERE code = ''assistant'' AND domain = ''teaching'' RETURNING id', 'e1', 'f7', NULL),
  ('1', '2', 'INSERT INTO public.holidays(name, start_date, end_date, class_session_ids) VALUES (''class'', CURRENT_DATE + 20, CURRENT_DATE + 20, ARRAY[%L]::uuid[]) RETURNING id', 'e1', NULL, NULL),
  ('4', '1', 'INSERT INTO public.holidays(name, start_date, end_date) VALUES (''everyone'', CURRENT_DATE + 21, CURRENT_DATE + 21) RETURNING id', NULL, NULL, NULL),
  ('4', '1', 'INSERT INTO public.courses(subject, stage) VALUES (''Insert new course'', ''primary'') RETURNING id', NULL, NULL, NULL),
  ('4', '1', 'INSERT INTO public.lessons(course_id, title, sequence) VALUES (%L, ''Insert new lesson'', 901) RETURNING id', 'd1', NULL, NULL),
  ('4', '1', 'INSERT INTO public.classroom_schedules(classroom_id, day_of_week, start_time, end_time) VALUES (%L, 1, ''09:00'', ''10:00'') RETURNING id', 'c1', NULL, NULL),
  ('4', '1', 'SELECT (public.create_classroom_with_details(''{"name":"Insert new classroom"}'')->>''id'')::uuid AS id', NULL, NULL, NULL),
  ('4', '1', 'INSERT INTO public.students(name) VALUES (''Insert new student'') RETURNING id', NULL, NULL, NULL),
  ('5', '4', 'INSERT INTO public.student_contacts(student_id, name, relation) VALUES (%L, ''Insert contact'', ''parent'') RETURNING id', 'a1', NULL, NULL),
  ('5', '4', 'INSERT INTO public.student_schools(student_id, name) VALUES (%L, ''Insert school'') RETURNING id', 'a1', NULL, NULL),
  ('5', '4', 'INSERT INTO public.student_credentials(student_id, platform, username) VALUES (%L, ''p'', ''u'') RETURNING id', 'a1', NULL, NULL),
  ('5', '4', 'INSERT INTO public.teacher_credentials(teacher_id, platform, username) VALUES (%L, ''p'', ''u'') RETURNING id', 'f7', NULL, NULL),
  ('4', '1', 'INSERT INTO public.report_templates(name, content, instructor_id) VALUES (''Insert template'', '''', %L) RETURNING id', '4', NULL, NULL),
  ('1', '2', 'INSERT INTO public.copy_templates(user_id, template_type, scope_type, scope_entity_id, template_text) VALUES (%L, ''course_copy'', ''user_default'', ''user_default'', '''') RETURNING id', '1', NULL, NULL),
  ('1', '2', 'INSERT INTO public.user_preferences(user_id, time_zone) VALUES (%L, ''Asia/Taipei'') RETURNING user_id AS id', '1', NULL, NULL),
  ('1', '2', 'INSERT INTO public.user_entity_visibility_preferences(user_id, entity_type, entity_id, is_hidden) VALUES (%L, ''classroom'', %L, true) RETURNING id', '1', 'c1', NULL)
) fixture(allowed, refused, statement, a, b, c);

-- A lesson that does not exist gives no access, not a system-wide check.
DO $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', pg_temp.id('4')::text, true);
  IF private.can_access_occurrence_class(NULL, 'teaching.reports.read') OR private.can_access_occurrence_class(pg_temp.id('99'), 'teaching.reports.read')
    OR private.can_access_occurrence_class(pg_temp.id('11'), NULL) OR NOT private.can_access_occurrence_class(pg_temp.id('11'), 'teaching.reports.read') THEN
    RAISE EXCEPTION 'can_access_occurrence_class gives a wrong answer';
  END IF;
END;
$$;
ROLLBACK;
