-- Random permission states: who can read which class, classroom, lesson and
-- report must follow from has_api_permission alone, whatever shortcut the
-- access functions take. Rollback-only.
--
-- The seed is fixed, so a failure repeats. To search further:
--   psql -v seed=0.7 -v states=400 -f supabase/tests/access_sets_random_integration.sql
\set ON_ERROR_STOP on
\if :{?seed}
\else
  \set seed 0.42
\endif
\if :{?states}
\else
  \set states 40
\endif

BEGIN;

-- ---- Reference -------------------------------------------------------------
-- The plain definitions of the two sets, resolving every grant one by one. When
-- a change means to alter who can read a class, change these with it.

CREATE FUNCTION pg_temp.reference_class_session_ids(p_user_id uuid, p_permission_key text) RETURNS SETOF uuid
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
BEGIN
  IF auth.role() <> 'service_role' AND (auth.uid() IS NULL OR auth.uid() <> p_user_id) THEN
    RETURN;
  END IF;
  IF public.has_api_permission(p_user_id, p_permission_key, NULL, NULL) THEN
    RETURN QUERY SELECT session.id FROM public.class_sessions session;
    RETURN;
  END IF;
  RETURN QUERY
    SELECT DISTINCT session.id
    FROM private.teaching_grant_targets(p_user_id) target
    JOIN public.class_sessions session
      ON session.id = target.class_session_id
      OR (target.class_session_id IS NULL AND session.classroom_id = target.classroom_id)
    WHERE public.has_api_permission(p_user_id, p_permission_key, session.classroom_id, session.id);
END;
$$;

CREATE FUNCTION pg_temp.reference_classroom_ids(p_user_id uuid, p_permission_key text) RETURNS SETOF uuid
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
BEGIN
  IF auth.role() <> 'service_role' AND (auth.uid() IS NULL OR auth.uid() <> p_user_id) THEN
    RETURN;
  END IF;
  IF public.has_api_permission(p_user_id, p_permission_key, NULL, NULL) THEN
    RETURN QUERY SELECT classroom.id FROM public.classrooms classroom;
    RETURN;
  END IF;
  RETURN QUERY
    SELECT DISTINCT target.classroom_id
    FROM private.teaching_grant_targets(p_user_id) target
    WHERE target.classroom_id IS NOT NULL
      AND public.has_api_permission(p_user_id, p_permission_key, target.classroom_id, target.class_session_id);
END;
$$;

-- ---- Fixtures --------------------------------------------------------------
-- Six accounts (the sixth disabled), five classrooms (the fifth without
-- classes), nine classes, six roles (the sixth in the system domain). Triggers
-- are off: a state may hold rows that the application would refuse.

SET LOCAL session_replication_role = replica;

CREATE FUNCTION pg_temp.id(kind integer, n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS
  $$ SELECT format('15000000-0000-4000-%s-%s', 8000 + kind, lpad(n::text, 12, '0'))::uuid $$;
CREATE FUNCTION pg_temp.pick(n integer) RETURNS integer LANGUAGE sql VOLATILE AS
  $$ SELECT 1 + floor(random() * n)::integer $$;

INSERT INTO auth.users(id, email) SELECT pg_temp.id(1, n), 'random-access-' || n || '@example.test' FROM generate_series(1, 6) n;
INSERT INTO public.profiles(id, auth_user_id, account_status) SELECT pg_temp.id(2, n), pg_temp.id(1, n), 'active' FROM generate_series(1, 6) n;
UPDATE public.profiles SET account_status = 'disabled', disabled_at = now(), disabled_by = pg_temp.id(1, 1), disabled_reason = 'fixture'
WHERE auth_user_id = pg_temp.id(1, 6);
INSERT INTO public.classrooms(id, name) SELECT pg_temp.id(3, n), 'Random Classroom ' || n FROM generate_series(1, 5) n;
INSERT INTO public.class_sessions(id, name, classroom_id)
SELECT pg_temp.id(4, n), 'Random Session ' || n, pg_temp.id(3, 1 + n % 4) FROM generate_series(1, 9) n;
INSERT INTO public.roles(id, code, name, domain)
SELECT pg_temp.id(5, n), 'random_' || n, 'random_' || n, CASE n WHEN 6 THEN 'system' ELSE 'teaching' END FROM generate_series(1, 6) n;
INSERT INTO public.class_occurrences(id, class_session_id, occurrence_date)
SELECT pg_temp.id(6, n), pg_temp.id(4, n), CURRENT_DATE FROM generate_series(1, 9) n;
INSERT INTO public.students(id, name) SELECT pg_temp.id(7, n), 'Random Student ' || n FROM generate_series(1, 9) n;
INSERT INTO public.courses(id, subject, stage) VALUES (pg_temp.id(8, 1), 'Random Course', 'primary');
INSERT INTO public.enrollments(id, student_id, course_id, classroom_id, class_session_id, status, start_date)
SELECT pg_temp.id(9, n), pg_temp.id(7, n), pg_temp.id(8, 1), pg_temp.id(3, 1 + n % 4), pg_temp.id(4, n), 'regular', CURRENT_DATE - 30
FROM generate_series(1, 9) n;
INSERT INTO public.occurrence_reports(id, enrollment_id, class_occurrence_id, content)
SELECT pg_temp.id(10, n), pg_temp.id(9, n), pg_temp.id(6, n), '' FROM generate_series(1, 9) n;

-- The scope a policy, assignment or exclusion points at.
CREATE FUNCTION pg_temp.scope_id(p_scope text, p_classrooms integer, p_sessions integer) RETURNS uuid LANGUAGE sql VOLATILE AS $$
  SELECT CASE p_scope
    WHEN 'classroom' THEN pg_temp.id(3, pg_temp.pick(p_classrooms))
    WHEN 'class_session' THEN pg_temp.id(4, pg_temp.pick(p_sessions)) END;
$$;

-- Fill the permission tables. Kind 0: allow policies for the whole system only.
-- 1: also exclusions. 2: also class and classroom policies. 3: also denies.
CREATE FUNCTION pg_temp.random_state(p_kind integer, p_keys text[]) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO public.role_permission_policies(role_id, permission_id, scope_type, scope_id, effect)
  SELECT draw.role_id, draw.permission_id, draw.scope, pg_temp.scope_id(draw.scope, 5, 9),
    CASE WHEN p_kind = 3 AND random() < 0.3 THEN 'deny' ELSE 'allow' END
  FROM (
    SELECT pg_temp.id(5, n) AS role_id, permission.id AS permission_id,
      CASE WHEN p_kind >= 2 AND random() < 0.4 THEN (ARRAY['classroom', 'class_session'])[pg_temp.pick(2)] ELSE 'system' END AS scope
    FROM generate_series(1, 6) n, public.permissions permission
    WHERE permission.key = ANY (p_keys) AND random() < 0.35
  ) draw ON CONFLICT DO NOTHING;

  INSERT INTO public.role_inheritance(role_id, parent_role_id)
  SELECT pg_temp.id(5, n), pg_temp.id(5, n - 1) FROM generate_series(2, 5) n WHERE random() < 0.3;

  -- Dates start yesterday, today or tomorrow. Class 10 does not exist.
  INSERT INTO public.user_role_assignments(user_id, role_id, scope_type, scope_id, effective_from, effective_to, status)
  SELECT pg_temp.id(1, pg_temp.pick(6)), pg_temp.id(5, pg_temp.pick(6)), draw.scope, pg_temp.scope_id(draw.scope, 5, 10), draw.starts,
    CASE WHEN random() < 0.3 THEN draw.starts + (random() * 2)::integer END,
    (ARRAY['active', 'active', 'active', 'active', 'suspended', 'removed'])[pg_temp.pick(6)]
  FROM (
    SELECT (ARRAY['system', 'classroom', 'classroom', 'class_session', 'class_session', 'class_session'])[pg_temp.pick(6)] AS scope,
      CURRENT_DATE - 1 + (random() * 1.3)::integer AS starts
    FROM generate_series(1, 22)
  ) draw ON CONFLICT DO NOTHING;

  INSERT INTO public.class_session_teacher_role_grants
  SELECT (jsonb_populate_record(NULL::public.class_session_teacher_role_grants, jsonb_build_object(
    'id', gen_random_uuid(), 'teacher_assignment_id', gen_random_uuid(), 'class_session_id', pg_temp.id(4, pg_temp.pick(9)),
    'user_id', pg_temp.id(1, pg_temp.pick(6)), 'role_id', pg_temp.id(5, pg_temp.pick(5)),
    'effective_from', CURRENT_DATE - 1 + (random() * 1.3)::integer, 'created_at', now(), 'updated_at', now()))).*
  FROM generate_series(1, 4) ON CONFLICT DO NOTHING;

  IF p_kind IN (1, 3) THEN
    INSERT INTO public.user_role_assignment_exclusions(user_id, role_id, scope_type, scope_id, effective_from, effective_to)
    SELECT pg_temp.id(1, pg_temp.pick(5)), pg_temp.id(5, pg_temp.pick(5)), draw.scope, pg_temp.scope_id(draw.scope, 4, 9), draw.starts,
      CASE WHEN random() < 0.3 THEN draw.starts + (random() * 2)::integer END
    FROM (
      SELECT (ARRAY['classroom', 'class_session'])[pg_temp.pick(2)] AS scope, CURRENT_DATE - 1 + (random() * 1.3)::integer AS starts
      FROM generate_series(1, 6)
    ) draw ON CONFLICT DO NOTHING;
  END IF;
END;
$$;

-- ---- Comparison ------------------------------------------------------------

CREATE TEMP TABLE seen(kind text, id uuid);
GRANT SELECT, INSERT ON seen TO authenticated;
CREATE TEMP TABLE tally(sets integer, partial_sets integer, resolved_singly integer, partial_rows integer);
INSERT INTO tally VALUES (0, 0, 0, 0);

-- The two sets, for the current claims, about one user.
CREATE FUNCTION pg_temp.check_sets(p_label text, p_who uuid, p_keys text[]) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_key text; v_expected uuid[]; v_actual uuid[];
BEGIN
  FOREACH v_key IN ARRAY p_keys LOOP
    v_expected := ARRAY(SELECT id FROM pg_temp.reference_class_session_ids(p_who, v_key) id ORDER BY id);
    v_actual := ARRAY(SELECT id FROM public.accessible_class_session_ids(p_who, v_key) id ORDER BY id);
    IF v_actual IS DISTINCT FROM v_expected THEN
      RAISE EXCEPTION '%: classes for % are %, expected %', p_label, v_key, v_actual, v_expected;
    END IF;
    UPDATE tally SET sets = sets + 1, partial_sets = partial_sets + (cardinality(v_expected) BETWEEN 1 AND 8)::integer;
    v_expected := ARRAY(SELECT id FROM pg_temp.reference_classroom_ids(p_who, v_key) id ORDER BY id);
    v_actual := ARRAY(SELECT id FROM public.accessible_classroom_ids(p_who, v_key) id ORDER BY id);
    IF v_actual IS DISTINCT FROM v_expected THEN
      RAISE EXCEPTION '%: classrooms for % are %, expected %', p_label, v_key, v_actual, v_expected;
    END IF;
  END LOOP;
END;
$$;

-- The shared set of 2000014, and the lessons and reports an account sees
-- through row level security.
CREATE FUNCTION pg_temp.check_rows(p_label text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_kind text; v_keys text[]; v_set uuid[]; v_expected uuid[]; v_actual uuid[];
BEGIN
  TRUNCATE seen;
  SET LOCAL ROLE authenticated;
  INSERT INTO seen SELECT 'occurrences', id FROM public.class_occurrences;
  INSERT INTO seen SELECT 'reports', id FROM public.occurrence_reports;
  RESET ROLE;
  FOREACH v_kind IN ARRAY ARRAY['occurrences', 'reports'] LOOP
    v_keys := ARRAY['teaching.' || v_kind || '.read', 'teaching.' || v_kind || '.list'];
    v_expected := ARRAY(SELECT session.id FROM public.class_sessions session
      WHERE public.has_api_permission(auth.uid(), v_keys[1], session.classroom_id, session.id)
        OR public.has_api_permission(auth.uid(), v_keys[2], session.classroom_id, session.id) ORDER BY session.id);
    v_set := private.readable_class_session_ids(v_keys);
    IF v_set IS NULL THEN
      UPDATE tally SET resolved_singly = resolved_singly + 1;
    ELSIF ARRAY(SELECT session.id FROM public.class_sessions session WHERE session.id = ANY (v_set) ORDER BY session.id) <> v_expected THEN
      RAISE EXCEPTION '%: the class set for % is %, expected %', p_label, v_kind, v_set, v_expected;
    END IF;
    v_expected := CASE v_kind
      WHEN 'occurrences' THEN ARRAY(SELECT row.id FROM public.class_occurrences row
        WHERE row.class_session_id = ANY (v_expected) ORDER BY row.id)
      ELSE ARRAY(SELECT row.id FROM public.occurrence_reports row
        JOIN public.class_occurrences occurrence ON occurrence.id = row.class_occurrence_id
        WHERE occurrence.class_session_id = ANY (v_expected) OR public.can_access_occurrence_report(row.id) ORDER BY row.id) END;
    v_actual := ARRAY(SELECT seen.id FROM seen WHERE seen.kind = v_kind ORDER BY seen.id);
    IF v_actual <> v_expected THEN
      RAISE EXCEPTION '%: visible % are %, expected %', p_label, v_kind, v_actual, v_expected;
    END IF;
    UPDATE tally SET partial_rows = partial_rows + (cardinality(v_actual) BETWEEN 1 AND 8)::integer;
  END LOOP;
END;
$$;

-- As in Supabase, where auth.role() is NULL without a role claim.
CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS
  $$ SELECT NULLIF(current_setting('request.jwt.claim.role', true), '') $$;

SELECT setseed(:seed);
SELECT set_config('edulog_test.states', :'states', true);
DO $$
DECLARE
  v_state integer; v_user integer; v_role text; v_label text; v_tally record;
  v_keys CONSTANT text[] := ARRAY['teaching.class_sessions.read', 'teaching.classrooms.read', 'system.roles.read', NULL];
  v_all CONSTANT text[] := v_keys || ARRAY['teaching.occurrences.read', 'teaching.occurrences.list', 'teaching.reports.read', 'teaching.reports.list'];
BEGIN
  FOR v_state IN 1..current_setting('edulog_test.states')::integer LOOP
    PERFORM pg_temp.random_state(v_state % 4, v_all);
    -- Account 0 is nobody. Accounts 0 and 1 also come with other role claims, or none.
    FOR v_user IN 0..6 LOOP
      FOREACH v_role IN ARRAY CASE WHEN v_user < 2 THEN ARRAY['authenticated', 'service_role', 'anon', ''] ELSE ARRAY['authenticated'] END LOOP
        v_label := format('state %s, account %s, role %s', v_state, v_user, v_role);
        PERFORM set_config('request.jwt.claim.sub', CASE WHEN v_user = 0 THEN '' ELSE pg_temp.id(1, v_user)::text END, true),
          set_config('request.jwt.claim.role', v_role, true);
        PERFORM pg_temp.check_sets(v_label, pg_temp.id(1, greatest(v_user, 1)), v_keys);
        IF v_user = 1 THEN PERFORM pg_temp.check_sets(v_label || ', about account 2', pg_temp.id(1, 2), v_keys); END IF;
        IF v_role = 'authenticated' THEN PERFORM pg_temp.check_rows(v_label); END IF;
      END LOOP;
    END LOOP;
    DELETE FROM public.role_permission_policies WHERE role_id IN (SELECT pg_temp.id(5, n) FROM generate_series(1, 6) n);
    DELETE FROM public.role_inheritance WHERE role_id IN (SELECT pg_temp.id(5, n) FROM generate_series(1, 6) n);
    DELETE FROM public.user_role_assignments WHERE user_id IN (SELECT pg_temp.id(1, n) FROM generate_series(1, 6) n);
    DELETE FROM public.user_role_assignment_exclusions WHERE user_id IN (SELECT pg_temp.id(1, n) FROM generate_series(1, 6) n);
    DELETE FROM public.class_session_teacher_role_grants WHERE user_id IN (SELECT pg_temp.id(1, n) FROM generate_series(1, 6) n);
  END LOOP;
  -- Random states that never grant part of the classes would prove nothing.
  SELECT * INTO v_tally FROM tally;
  RAISE NOTICE 'compared % sets: % partial, % resolved singly, % partial row lists',
    v_tally.sets, v_tally.partial_sets, v_tally.resolved_singly, v_tally.partial_rows;
  IF v_tally.partial_sets * 20 < v_tally.sets OR v_tally.resolved_singly = 0 OR v_tally.partial_rows = 0 THEN
    RAISE EXCEPTION 'the random states no longer cover partial access';
  END IF;
END;
$$;

ROLLBACK;
