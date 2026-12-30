\set ON_ERROR_STOP on

-- Rollback-only fixture for 2000014 to 2000016: for each kind of account, the rows RLS
-- returns now must be exactly the rows the previous predicates allow. The old
-- predicates are written out here from their 2000001/2000003 definitions.
BEGIN;
SELECT set_config('request.jwt.claim.role', 'service_role', true);

-- ---- Previous definitions --------------------------------------------------

CREATE FUNCTION pg_temp.old_can_access_student(p_student_id uuid, p_permission_key text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  SELECT p_permission_key IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.students student
    WHERE student.id = p_student_id AND (
      public.has_teaching_permission(auth.uid(), p_permission_key,
        NULL, NULL, NULL)
      OR EXISTS (
        SELECT 1 FROM public.enrollments enrollment
        LEFT JOIN public.classrooms classroom ON classroom.id = enrollment.classroom_id
        LEFT JOIN public.class_sessions session ON session.id = enrollment.class_session_id
        WHERE enrollment.student_id = student.id
          AND public.has_teaching_permission(auth.uid(), p_permission_key,
            COALESCE(session.teaching_id, classroom.teaching_id),
            COALESCE(classroom.id, session.classroom_id), session.id)
      )
    )
  );
$$;

CREATE FUNCTION pg_temp.old_can_access_enrollment(p_enrollment_id uuid, p_permission_key text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  SELECT p_permission_key IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.enrollments enrollment
    LEFT JOIN public.classrooms classroom ON classroom.id = enrollment.classroom_id
    LEFT JOIN public.class_sessions session ON session.id = enrollment.class_session_id
    WHERE enrollment.id = p_enrollment_id
      AND pg_temp.old_can_access_student(enrollment.student_id, p_permission_key)
      AND (
        (enrollment.class_session_id IS NULL AND enrollment.classroom_id IS NULL)
        OR public.has_teaching_permission(auth.uid(), p_permission_key,
          COALESCE(session.teaching_id, classroom.teaching_id),
          COALESCE(classroom.id, session.classroom_id), session.id)
      )
  );
$$;

CREATE FUNCTION pg_temp.old_accessible_class_session_ids(p_user_id uuid, p_permission_key text) RETURNS SETOF uuid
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

CREATE FUNCTION pg_temp.old_accessible_classroom_ids(p_user_id uuid, p_permission_key text) RETURNS SETOF uuid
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
-- Sessions 1 and 2 are in classroom 1, session 3 in classroom 2, session 4 in
-- classroom 3. Each has one enrolled student, two lessons (yesterday and 60
-- days ago) and a report for each: 8 occurrences and 8 reports.

CREATE FUNCTION pg_temp.id(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS
  $$ SELECT ('14000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;

-- Accounts 1-23 are users 1-23.
INSERT INTO auth.users(id, email)
SELECT pg_temp.id(n), 'faster-access-' || n || '@example.test' FROM generate_series(1, 23) n;
UPDATE public.profiles SET account_status = 'active' WHERE account_status = 'pending';

INSERT INTO public.classrooms(id, name)
SELECT pg_temp.id(100 + n), 'Faster Classroom ' || n FROM generate_series(1, 3) n;
INSERT INTO public.courses(id, subject, stage) VALUES (pg_temp.id(200), 'Faster Course', 'primary');
INSERT INTO public.class_sessions(id, name, classroom_id, course_ids, start_time, end_time, start_date)
SELECT pg_temp.id(300 + n), 'Faster Session ' || n, pg_temp.id(100 + room), ARRAY[pg_temp.id(200)], '09:00', '10:00', CURRENT_DATE - 120
FROM (VALUES (1, 1), (2, 1), (3, 2), (4, 3)) fixture(n, room);
-- Student 5 is enrolled nowhere, 6 is account 13's own record, and 7 is enrolled
-- without a class (a trigger clears the classroom of such an enrollment).
INSERT INTO public.students(id, name, user_id)
SELECT pg_temp.id(400 + n), 'Faster Student ' || n, CASE WHEN n = 6 THEN pg_temp.id(13) END
FROM generate_series(1, 7) n;
INSERT INTO public.enrollments(id, student_id, course_id, classroom_id, class_session_id, status, start_date)
SELECT pg_temp.id(500 + n), pg_temp.id(400 + n), pg_temp.id(200), session.classroom_id, session.id, 'regular', CURRENT_DATE - 120
FROM generate_series(1, 4) n JOIN public.class_sessions session ON session.id = pg_temp.id(300 + n);
INSERT INTO public.enrollments(id, student_id, course_id, classroom_id, status, start_date)
VALUES (pg_temp.id(507), pg_temp.id(407), pg_temp.id(200), pg_temp.id(101), 'regular', CURRENT_DATE - 120);
INSERT INTO public.class_occurrences(id, class_session_id, occurrence_date)
SELECT pg_temp.id(600 + 10 * n + age), pg_temp.id(300 + n), CURRENT_DATE - CASE age WHEN 1 THEN 1 ELSE 60 END
FROM generate_series(1, 4) n, generate_series(1, 2) age;
INSERT INTO public.occurrence_reports(id, enrollment_id, class_occurrence_id, content)
SELECT pg_temp.id(700 + 10 * n + age), pg_temp.id(500 + n), pg_temp.id(600 + 10 * n + age), ''
FROM generate_series(1, 4) n, generate_series(1, 2) age
ON CONFLICT (enrollment_id, class_occurrence_id) DO NOTHING;

CREATE FUNCTION pg_temp.assign(p_user integer, p_role text, p_scope text, p_scope_id uuid DEFAULT NULL) RETURNS void LANGUAGE sql AS $$
  INSERT INTO public.user_role_assignments(user_id, role_id, scope_type, scope_id, effective_from, status)
  SELECT pg_temp.id(p_user), role.id, p_scope, p_scope_id, DATE '2020-01-01', 'active'
  FROM public.roles role WHERE role.code = p_role AND role.domain = 'teaching';
$$;
SELECT pg_temp.assign(1, 'teaching_owner', 'system');
SELECT pg_temp.assign(2, 'teacher', 'system');
SELECT pg_temp.assign(3, 'teacher', 'system');
SELECT pg_temp.assign(4, 'teacher', 'system');
SELECT pg_temp.assign(5, 'teacher', 'classroom', pg_temp.id(101));
SELECT pg_temp.assign(6, 'teacher', 'class_session', pg_temp.id(301));
SELECT pg_temp.assign(12, 'teacher', 'system');
-- A role can allow through its parent, or allow only the list key.
INSERT INTO public.roles(code, name, domain)
SELECT code, code, 'teaching' FROM unnest(ARRAY['fa_child', 'fa_grandchild', 'fa_list_only', 'fa_empty']) code;
INSERT INTO public.role_inheritance(role_id, parent_role_id)
SELECT child.id, parent.id
FROM (VALUES ('fa_child', 'teacher'), ('fa_grandchild', 'fa_child')) link(child, parent)
JOIN public.roles child ON child.code = link.child AND child.domain = 'teaching'
JOIN public.roles parent ON parent.code = link.parent AND parent.domain = 'teaching';
INSERT INTO public.role_permission_policies(role_id, permission_id, scope_type, effect)
SELECT role.id, permission.id, 'system', 'allow' FROM public.roles role
JOIN public.permissions permission ON permission.key IN ('teaching.occurrences.list', 'teaching.reports.list')
WHERE role.code = 'fa_list_only';
SELECT pg_temp.assign(15, 'fa_grandchild', 'system');
SELECT pg_temp.assign(16, 'fa_grandchild', 'class_session', pg_temp.id(303));
SELECT pg_temp.assign(17, 'fa_list_only', 'classroom', pg_temp.id(101));
-- Holding a role is not enough: this one allows nothing.
SELECT pg_temp.assign(23, 'fa_empty', 'system');
SELECT pg_temp.assign(23, 'fa_empty', 'classroom', pg_temp.id(101));
SELECT pg_temp.assign(23, 'fa_empty', 'class_session', pg_temp.id(303));
-- Assignments that do not count today: not started, ended, removed.
SELECT pg_temp.assign(n, 'teacher', 'system') FROM generate_series(18, 20) n;
SELECT pg_temp.assign(n, 'teacher', 'classroom', pg_temp.id(101)) FROM generate_series(18, 20) n;
SELECT pg_temp.assign(n, 'teacher', 'class_session', pg_temp.id(303)) FROM generate_series(18, 20) n;
UPDATE public.user_role_assignments SET effective_from = CURRENT_DATE + 1 WHERE user_id = pg_temp.id(18);
UPDATE public.user_role_assignments SET effective_to = CURRENT_DATE - 1 WHERE user_id = pg_temp.id(19);
UPDATE public.user_role_assignments SET status = 'removed' WHERE user_id = pg_temp.id(20);
-- The last day still counts.
UPDATE public.user_role_assignments SET effective_from = CURRENT_DATE, effective_to = CURRENT_DATE WHERE user_id = pg_temp.id(6);
-- An exclusion that has ended, and one that has not started, take nothing away.
SELECT pg_temp.assign(n, 'teacher', 'system') FROM generate_series(21, 22) n;
INSERT INTO public.user_role_assignment_exclusions(user_id, role_id, scope_type, scope_id, effective_from, effective_to)
SELECT pg_temp.id(fixture.n), role.id, 'class_session', pg_temp.id(302), fixture.starts, fixture.ends
FROM (VALUES (21, DATE '2020-01-01', CURRENT_DATE - 1), (22, CURRENT_DATE + 1, NULL::date)) fixture(n, starts, ends)
CROSS JOIN public.roles role WHERE role.code = 'teacher' AND role.domain = 'teaching';
INSERT INTO public.user_role_assignment_exclusions(user_id, role_id, scope_type, scope_id, effective_from)
SELECT pg_temp.id(fixture.n), role.id, fixture.scope, fixture.scope_id, DATE '2020-01-01'
FROM (VALUES (3, 'class_session', pg_temp.id(302)), (4, 'classroom', pg_temp.id(101))) fixture(n, scope, scope_id)
CROSS JOIN public.roles role WHERE role.code = 'teacher' AND role.domain = 'teaching';
-- The last day of an exclusion still counts.
UPDATE public.user_role_assignment_exclusions SET effective_to = CURRENT_DATE WHERE user_id = pg_temp.id(4);
UPDATE public.profiles SET account_status = 'disabled', disabled_at = now(), disabled_by = pg_temp.id(1), disabled_reason = 'fixture'
WHERE auth_user_id = pg_temp.id(12);

-- Account 7 teaches session 3 by the class list; account 8's listing on
-- session 4 ended 30 days ago and covers only the 60-day-old lesson.
INSERT INTO public.teacher_records(id, profile_id)
SELECT pg_temp.id(800 + n), profile.id FROM generate_series(7, 8) n
JOIN public.profiles profile ON profile.auth_user_id = pg_temp.id(n);
INSERT INTO public.class_session_teachers(class_session_id, teacher_id, role_id, effective_from, effective_to)
SELECT fixture.session_id, fixture.teacher_id, role.id, CURRENT_DATE - 90, fixture.effective_to
FROM (VALUES (pg_temp.id(303), pg_temp.id(807), NULL::date), (pg_temp.id(304), pg_temp.id(808), CURRENT_DATE - 30))
  fixture(session_id, teacher_id, effective_to)
CROSS JOIN public.roles role WHERE role.code = 'teacher' AND role.domain = 'teaching';

-- Account 23 is also on the class list of session 3, with that same role.
INSERT INTO public.teacher_records(id, profile_id)
SELECT pg_temp.id(823), profile.id FROM public.profiles profile WHERE profile.auth_user_id = pg_temp.id(23);
INSERT INTO public.class_session_teachers(class_session_id, teacher_id, role_id, effective_from)
SELECT pg_temp.id(303), pg_temp.id(823), role.id, CURRENT_DATE - 90 FROM public.roles role WHERE role.code = 'fa_empty' AND role.domain = 'teaching';

-- ---- Comparison ------------------------------------------------------------

CREATE TEMP TABLE seen(kind text, id uuid);
GRANT SELECT, INSERT ON seen TO authenticated;

-- The class and classroom sets are those of the previous functions, for the
-- current claims, asked about the account itself and about another one.
CREATE FUNCTION pg_temp.check_sets(p_user integer) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_key text; v_who uuid;
BEGIN
  FOREACH v_who IN ARRAY ARRAY[pg_temp.id(p_user), pg_temp.id(CASE p_user WHEN 5 THEN 6 ELSE 5 END)] LOOP
    FOREACH v_key IN ARRAY ARRAY['teaching.class_sessions.read', 'teaching.class_sessions.list',
      'teaching.classrooms.read', 'teaching.reports.read', 'teaching.reports.list', 'system.roles.read', NULL] LOOP
      IF ARRAY(SELECT id FROM public.accessible_class_session_ids(v_who, v_key) id ORDER BY id)
        IS DISTINCT FROM ARRAY(SELECT id FROM pg_temp.old_accessible_class_session_ids(v_who, v_key) id ORDER BY id) THEN
        RAISE EXCEPTION 'account %: readable classes changed for %', p_user, v_key;
      END IF;
      IF ARRAY(SELECT id FROM public.accessible_classroom_ids(v_who, v_key) id ORDER BY id)
        IS DISTINCT FROM ARRAY(SELECT id FROM pg_temp.old_accessible_classroom_ids(v_who, v_key) id ORDER BY id) THEN
        RAISE EXCEPTION 'account %: readable classrooms changed for %', p_user, v_key;
      END IF;
    END LOOP;
  END LOOP;
END;
$$;

-- p_branch is how the set function must answer: 'all' classes, the granted
-- 'targets' only, or 'row' (NULL: the policy checks each row). Visible counts
-- are of the fixture rows.
CREATE FUNCTION pg_temp.check_account(p_user integer, p_branch text, p_occurrences integer, p_reports integer) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_kind text; v_keys text[]; v_set uuid[]; v_expected uuid[]; v_old uuid[]; v_new uuid[]; v_branch text; v_count integer;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', pg_temp.id(p_user)::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  TRUNCATE seen;
  SET LOCAL ROLE authenticated;
  INSERT INTO seen SELECT 'occurrences', id FROM public.class_occurrences;
  INSERT INTO seen SELECT 'reports', id FROM public.occurrence_reports;
  INSERT INTO seen SELECT 'students', id FROM public.students;
  INSERT INTO seen SELECT 'enrollments', id FROM public.enrollments;
  RESET ROLE;

  FOR v_kind IN SELECT unnest(ARRAY['occurrences', 'reports', 'students', 'enrollments']) LOOP
    -- The old predicates run here as the table owner, past RLS, with the
    -- account's claims.
    IF v_kind = 'occurrences' THEN
      v_old := ARRAY(SELECT row.id FROM public.class_occurrences row
        WHERE public.can_access_class_session(row.class_session_id, 'teaching.occurrences.read')
          OR public.can_access_class_session(row.class_session_id, 'teaching.occurrences.list'));
    ELSIF v_kind = 'reports' THEN
      v_old := ARRAY(SELECT row.id FROM public.occurrence_reports row
        WHERE public.can_access_occurrence_report(row.id)
          OR public.can_access_report(row.id, 'teaching.reports.read')
          OR public.can_access_report(row.id, 'teaching.reports.list'));
    ELSIF v_kind = 'students' THEN
      v_old := ARRAY(SELECT row.id FROM public.students row
        WHERE public.has_api_permission(auth.uid(), 'teaching.students.read', NULL, NULL)
          OR pg_temp.old_can_access_student(row.id, 'teaching.students.read')
          OR row.user_id = auth.uid());
    ELSE
      v_old := ARRAY(SELECT row.id FROM public.enrollments row
        WHERE pg_temp.old_can_access_enrollment(row.id, 'teaching.enrollments.read')
          OR pg_temp.old_can_access_enrollment(row.id, 'teaching.enrollments.list'));
    END IF;
    v_new := ARRAY(SELECT seen.id FROM seen WHERE seen.kind = v_kind);
    IF EXISTS (
      (SELECT unnest(v_old) EXCEPT SELECT unnest(v_new))
      UNION ALL (SELECT unnest(v_new) EXCEPT SELECT unnest(v_old))
    ) THEN
      RAISE EXCEPTION 'account %: % differ. old only: %, new only: %', p_user, v_kind,
        ARRAY(SELECT unnest(v_old) EXCEPT SELECT unnest(v_new)),
        ARRAY(SELECT unnest(v_new) EXCEPT SELECT unnest(v_old));
    END IF;
    IF v_kind IN ('occurrences', 'reports') THEN
      v_count := (SELECT count(*) FROM unnest(v_new) visible(id) WHERE visible.id::text LIKE '14000000-%');
      IF v_count <> (CASE v_kind WHEN 'occurrences' THEN p_occurrences ELSE p_reports END) THEN
        RAISE EXCEPTION 'account %: % visible fixture %', p_user, v_count, v_kind;
      END IF;
    END IF;
  END LOOP;

  -- The set equals its definition, and takes the intended branch.
  FOREACH v_kind IN ARRAY ARRAY['occurrences', 'reports'] LOOP
    v_keys := ARRAY['teaching.' || v_kind || '.read', 'teaching.' || v_kind || '.list'];
    SET LOCAL ROLE authenticated;
    v_set := private.readable_class_session_ids(v_keys);
    RESET ROLE;
    v_branch := CASE WHEN v_set IS NULL THEN 'row'
      WHEN cardinality(v_set) = (SELECT count(*) FROM public.class_sessions) THEN 'all' ELSE 'targets' END;
    IF v_branch <> p_branch THEN
      RAISE EXCEPTION 'account %: % took branch %, expected %', p_user, v_kind, v_branch, p_branch;
    END IF;
    v_expected := ARRAY(SELECT session.id FROM public.class_sessions session
      WHERE public.has_api_permission(auth.uid(), v_keys[1], session.classroom_id, session.id)
        OR public.has_api_permission(auth.uid(), v_keys[2], session.classroom_id, session.id));
    IF v_set IS NOT NULL AND NOT (v_set @> v_expected AND v_set <@ v_expected) THEN
      RAISE EXCEPTION 'account %: % class set is %, expected %', p_user, v_kind, v_set, v_expected;
    END IF;
    -- The same as the other two checks the policies used.
    IF EXISTS (
      SELECT 1 FROM public.class_sessions session, unnest(v_keys) key
      WHERE public.can_access_class_session(session.id, key)
          IS DISTINCT FROM public.has_api_permission(auth.uid(), key, session.classroom_id, session.id)
        OR public.has_teaching_permission(auth.uid(), key, session.teaching_id, session.classroom_id, session.id)
          IS DISTINCT FROM public.has_api_permission(auth.uid(), key, session.classroom_id, session.id)
    ) THEN
      RAISE EXCEPTION 'account %: % permission helpers disagree', p_user, v_kind;
    END IF;
  END LOOP;

  IF EXISTS (
    SELECT 1
    FROM (SELECT id FROM public.students UNION ALL SELECT pg_temp.id(999) UNION ALL SELECT NULL) student,
      unnest(ARRAY['teaching.students.read', 'teaching.students.update', 'teaching.students.delete',
        'teaching.enrollments.read', 'teaching.enrollments.list', 'teaching.student_contacts.read', NULL]) key
    WHERE public.can_access_student(student.id, key) IS DISTINCT FROM pg_temp.old_can_access_student(student.id, key)
  ) THEN
    RAISE EXCEPTION 'account %: can_access_student changed', p_user;
  END IF;
  PERFORM pg_temp.check_sets(p_user);
END;
$$;

-- No class-level policy or deny exists yet.
SELECT pg_temp.check_account(1, 'all', 8, 8);      -- system owner
SELECT pg_temp.check_account(2, 'all', 8, 8);      -- system teacher
SELECT pg_temp.check_account(3, 'row', 6, 6);      -- system role, one class excluded
SELECT pg_temp.check_account(4, 'row', 4, 4);      -- system role, one classroom excluded
SELECT pg_temp.check_account(5, 'targets', 4, 4);  -- classroom teacher
SELECT pg_temp.check_account(6, 'targets', 2, 2);  -- class teacher
SELECT pg_temp.check_account(7, 'targets', 2, 2);  -- class-list teacher
SELECT pg_temp.check_account(8, 'targets', 0, 1);  -- class-list assignment ended
SELECT pg_temp.check_account(12, 'targets', 0, 0); -- disabled account
SELECT pg_temp.check_account(13, 'targets', 0, 0); -- no role
SELECT pg_temp.check_account(15, 'all', 8, 8);     -- system role allowed through two parents
SELECT pg_temp.check_account(16, 'targets', 2, 2); -- the same role in one class
SELECT pg_temp.check_account(17, 'targets', 4, 4); -- only the list key
SELECT pg_temp.check_account(18, 'targets', 0, 0); -- assignments not started
SELECT pg_temp.check_account(19, 'targets', 0, 0); -- assignments ended
SELECT pg_temp.check_account(20, 'targets', 0, 0); -- assignments removed
SELECT pg_temp.check_account(21, 'all', 8, 8);     -- exclusion ended
SELECT pg_temp.check_account(22, 'all', 8, 8);     -- exclusion not started
SELECT pg_temp.check_account(23, 'targets', 0, 2); -- a role that allows nothing; its class list still shows the reports

-- A classroom without classes, and an assignment to a class that no longer exists.
SELECT set_config('request.jwt.claim.role', 'service_role', true);
INSERT INTO public.classrooms(id, name) VALUES (pg_temp.id(104), 'Faster Classroom 4');
SELECT pg_temp.assign(13, 'teacher', 'classroom', pg_temp.id(104));
SELECT pg_temp.assign(13, 'teacher', 'class_session', pg_temp.id(399));
SELECT set_config('request.jwt.claim.sub', pg_temp.id(13)::text, true), set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_temp.check_sets(13);
DO $$
BEGIN
  IF ARRAY(SELECT public.accessible_classroom_ids(pg_temp.id(13), 'teaching.classrooms.read')) <> ARRAY[pg_temp.id(104)] THEN
    RAISE EXCEPTION 'a granted classroom without classes must be readable';
  END IF;
END;
$$;

-- With an exclusion, each granted class is resolved on its own.
SELECT set_config('request.jwt.claim.role', 'service_role', true);
SELECT pg_temp.assign(13, 'teacher', 'classroom', pg_temp.id(101));
INSERT INTO public.user_role_assignment_exclusions(user_id, role_id, scope_type, scope_id, effective_from)
SELECT pg_temp.id(13), role.id, 'class_session', pg_temp.id(302), DATE '2020-01-01'
FROM public.roles role WHERE role.code = 'teacher' AND role.domain = 'teaching';
SELECT pg_temp.check_account(13, 'row', 2, 2);

-- A service_role claim leaves the answer to the old checks.
SELECT set_config('request.jwt.claim.role', 'service_role', true);
SELECT pg_temp.check_sets(6);
DO $$
BEGIN
  IF private.readable_class_session_ids(ARRAY['teaching.reports.read']) IS NOT NULL THEN
    RAISE EXCEPTION 'a service_role claim must be checked row by row';
  END IF;
END;
$$;

SELECT set_config('request.jwt.claim.role', 'service_role', true);
INSERT INTO public.roles(code, name, domain)
SELECT code, code, 'teaching' FROM unnest(ARRAY['fa_classroom_deny', 'fa_scoped_allow', 'fa_class_allow', 'fa_system_deny']) code;
CREATE FUNCTION pg_temp.policy(p_code text, p_scope text, p_scope_id uuid, p_effect text) RETURNS void LANGUAGE sql AS $$
  INSERT INTO public.role_permission_policies(role_id, permission_id, scope_type, scope_id, effect)
  SELECT role.id, permission.id, p_scope, p_scope_id, p_effect
  FROM public.roles role
  JOIN public.permissions permission ON permission.key IN (
    'teaching.occurrences.read', 'teaching.occurrences.list', 'teaching.reports.read', 'teaching.reports.list')
  WHERE role.code = p_code AND role.domain = 'teaching';
$$;

-- A class-level allow with no deny anywhere: only the policy's scope says that
-- the role does not reach every class.
SELECT pg_temp.policy('fa_scoped_allow', 'classroom', pg_temp.id(102), 'allow');
SELECT pg_temp.assign(10, 'fa_scoped_allow', 'system');
SELECT pg_temp.check_account(10, 'row', 2, 2);
SELECT pg_temp.check_account(5, 'row', 4, 4);
SELECT set_config('request.jwt.claim.role', 'service_role', true);
DELETE FROM public.role_permission_policies policy USING public.roles role
WHERE role.id = policy.role_id AND role.code = 'fa_scoped_allow';

-- A deny at system scope, on a role held in session 3 only. No class-level
-- policy exists, so only the deny keeps this owner off the every-class shortcut.
SELECT pg_temp.policy('fa_system_deny', 'system', NULL, 'deny');
SELECT pg_temp.assign(14, 'teaching_owner', 'system');
SELECT pg_temp.assign(14, 'fa_system_deny', 'class_session', pg_temp.id(303));
SELECT pg_temp.check_account(14, 'row', 6, 6);

-- Class-level policies.
SELECT set_config('request.jwt.claim.role', 'service_role', true);
SELECT pg_temp.policy('fa_classroom_deny', 'classroom', pg_temp.id(101), 'deny');
SELECT pg_temp.policy('fa_scoped_allow', 'classroom', pg_temp.id(102), 'allow');
SELECT pg_temp.policy('fa_class_allow', 'class_session', pg_temp.id(301), 'allow');
SELECT pg_temp.assign(9, 'teacher', 'system');
SELECT pg_temp.assign(9, 'fa_classroom_deny', 'system');
SELECT pg_temp.assign(11, 'fa_class_allow', 'class_session', pg_temp.id(301));

SELECT pg_temp.check_account(1, 'row', 8, 8);
SELECT pg_temp.check_account(2, 'row', 8, 8);
SELECT pg_temp.check_account(3, 'row', 6, 6);
SELECT pg_temp.check_account(5, 'row', 4, 4);
SELECT pg_temp.check_account(8, 'row', 0, 1);
SELECT pg_temp.check_account(9, 'row', 4, 4);       -- classroom-scoped deny
SELECT pg_temp.check_account(10, 'row', 2, 2);      -- scoped allow outside any grant
SELECT pg_temp.check_account(11, 'row', 2, 2);      -- class assignment with class allow
SELECT pg_temp.check_account(12, 'targets', 0, 0);

-- Supabase's auth.role() is NULL without a role claim. Asking about another
-- account must still give nothing, not the classes of the current one.
CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS
  $$ SELECT NULLIF(current_setting('request.jwt.claim.role', true), '') $$;
SELECT set_config('request.jwt.claim.role', '', true);
SELECT set_config('request.jwt.claim.sub', pg_temp.id(6)::text, true);
SELECT pg_temp.check_sets(6);

-- anon has no table access and cannot run the helpers.
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT set_config('request.jwt.claim.role', 'anon', true);
DO $$
DECLARE v_table text;
BEGIN
  IF has_schema_privilege('anon', 'private', 'USAGE')
     OR has_function_privilege('anon', 'private.readable_class_session_ids(text[])', 'EXECUTE')
     OR has_function_privilege('anon', 'private.occurrence_class_session_id(uuid)', 'EXECUTE')
     OR has_function_privilege('anon', 'private.can_access_occurrence_class(uuid,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon must not reach the new helpers';
  END IF;
  SET LOCAL ROLE anon;
  FOREACH v_table IN ARRAY ARRAY['class_occurrences', 'occurrence_reports', 'students', 'enrollments'] LOOP
    BEGIN
      EXECUTE format('SELECT count(*) FROM public.%I', v_table);
      RAISE EXCEPTION 'anon could select from %', v_table;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
  END LOOP;
END;
$$;

ROLLBACK;
