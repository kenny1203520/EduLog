\set ON_ERROR_STOP on

-- koding_comparison_candidates() (1000185): a teacher sees only students
-- whose credentials they may read, only enrollments in classes they may read,
-- and only Orange Apple usernames. Everything rolls back.
BEGIN;

INSERT INTO auth.users(id, email)
SELECT ('c1850000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
       'koding-candidates-' || n || '@example.test'
FROM generate_series(1, 3) AS n;
UPDATE public.profiles SET account_status = 'active' WHERE account_status = 'pending';

INSERT INTO public.roles(id, name, domain) VALUES
  ('c1851000-0000-4000-8000-000000000001', 'Koding fixture credential reader', 'teaching'),
  ('c1851000-0000-4000-8000-000000000002', 'Koding fixture student reader', 'teaching');
INSERT INTO public.role_permission_policies(role_id, permission_id, scope_type, scope_id, effect)
SELECT fixture.role_id, permission.id, 'system', NULL, 'allow'
FROM (VALUES
  ('c1851000-0000-4000-8000-000000000001'::uuid, 'teaching.students.read'),
  ('c1851000-0000-4000-8000-000000000001'::uuid, 'teaching.student_credentials.read'),
  ('c1851000-0000-4000-8000-000000000002'::uuid, 'teaching.students.read')
) fixture(role_id, permission_key)
JOIN public.permissions permission ON permission.key = fixture.permission_key;

INSERT INTO public.classrooms(id, name) VALUES
  ('c1852000-0000-4000-8000-000000000001', 'Koding classroom A'),
  ('c1852000-0000-4000-8000-000000000002', 'Koding classroom B');
INSERT INTO public.courses(id, subject, stage) VALUES
  ('c1853000-0000-4000-8000-000000000001', 'Koding course', 'primary');
INSERT INTO public.class_sessions(id, name, classroom_id, course_ids, start_time, end_time, start_date) VALUES
  ('c1854000-0000-4000-8000-000000000001', 'Koding session A', 'c1852000-0000-4000-8000-000000000001',
   ARRAY['c1853000-0000-4000-8000-000000000001']::uuid[], '09:00', '10:00', DATE '2026-01-01'),
  ('c1854000-0000-4000-8000-000000000002', 'Koding session B', 'c1852000-0000-4000-8000-000000000002',
   ARRAY['c1853000-0000-4000-8000-000000000001']::uuid[], '11:00', '12:00', DATE '2026-01-01');

-- User 1 reads credentials in classroom A only; user 2 reads students
-- platform-wide but not credentials; user 3 has no role.
INSERT INTO public.user_role_assignments(user_id, role_id, scope_type, scope_id) VALUES
  ('c1850000-0000-4000-8000-000000000001', 'c1851000-0000-4000-8000-000000000001', 'classroom', 'c1852000-0000-4000-8000-000000000001'),
  ('c1850000-0000-4000-8000-000000000002', 'c1851000-0000-4000-8000-000000000002', 'system', NULL);

-- S1 and S3 are in A, S2 in B, S4 in both.
INSERT INTO public.students(id, name) VALUES
  ('c1855000-0000-4000-8000-000000000001', 'Koding S1'),
  ('c1855000-0000-4000-8000-000000000002', 'Koding S2'),
  ('c1855000-0000-4000-8000-000000000003', 'Koding S3'),
  ('c1855000-0000-4000-8000-000000000004', 'Koding S4');
INSERT INTO public.enrollments(id, student_id, course_id, classroom_id, class_session_id, koding_admission_id) VALUES
  ('c1856000-0000-4000-8000-000000000001', 'c1855000-0000-4000-8000-000000000001', 'c1853000-0000-4000-8000-000000000001',
   'c1852000-0000-4000-8000-000000000001', 'c1854000-0000-4000-8000-000000000001', 'adm-1'),
  ('c1856000-0000-4000-8000-000000000002', 'c1855000-0000-4000-8000-000000000002', 'c1853000-0000-4000-8000-000000000001',
   'c1852000-0000-4000-8000-000000000002', 'c1854000-0000-4000-8000-000000000002', 'adm-2'),
  ('c1856000-0000-4000-8000-000000000003', 'c1855000-0000-4000-8000-000000000003', 'c1853000-0000-4000-8000-000000000001',
   'c1852000-0000-4000-8000-000000000001', 'c1854000-0000-4000-8000-000000000001', NULL),
  ('c1856000-0000-4000-8000-000000000004', 'c1855000-0000-4000-8000-000000000004', 'c1853000-0000-4000-8000-000000000001',
   'c1852000-0000-4000-8000-000000000001', 'c1854000-0000-4000-8000-000000000001', NULL),
  ('c1856000-0000-4000-8000-000000000005', 'c1855000-0000-4000-8000-000000000004', 'c1853000-0000-4000-8000-000000000001',
   'c1852000-0000-4000-8000-000000000002', 'c1854000-0000-4000-8000-000000000002', NULL);
INSERT INTO public.student_credentials(student_id, platform, username, password) VALUES
  ('c1855000-0000-4000-8000-000000000001', 'Koding School (Orange Apple)', ' oa-s1 ', 'secret-s1'),
  ('c1855000-0000-4000-8000-000000000001', 'Scratch', 'scratch-s1', 'secret-scratch'),
  ('c1855000-0000-4000-8000-000000000002', 'Koding School', 'oa-s2', 'secret-s2'),
  ('c1855000-0000-4000-8000-000000000003', ' orange apple ', '   ', 'secret-s3'),
  ('c1855000-0000-4000-8000-000000000004', 'Orange Apple', 'oa-s4', 'secret-s4');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role', 'authenticated', true);

SELECT set_config('request.jwt.claim.sub', 'c1850000-0000-4000-8000-000000000001', true);
DO $$
DECLARE
  result jsonb := public.koding_comparison_candidates();
  ids text[];
  s1 jsonb;
  s3 jsonb;
  s4 jsonb;
BEGIN
  SELECT array_agg(value->>'id' ORDER BY value->>'name') INTO ids
  FROM jsonb_array_elements(result) WHERE value->>'id' LIKE 'c1855000-%';
  IF ids IS DISTINCT FROM ARRAY[
    'c1855000-0000-4000-8000-000000000001',
    'c1855000-0000-4000-8000-000000000003',
    'c1855000-0000-4000-8000-000000000004'
  ] THEN
    RAISE EXCEPTION 'classroom A reader sees the wrong students: %', ids;
  END IF;
  IF result::text LIKE '%secret%' OR result::text LIKE '%password%' THEN
    RAISE EXCEPTION 'candidates leak passwords: %', result;
  END IF;
  IF result::text LIKE '%scratch-s1%' THEN
    RAISE EXCEPTION 'candidates leak non-Koding accounts: %', result;
  END IF;

  SELECT value INTO s1 FROM jsonb_array_elements(result) WHERE value->>'id' = 'c1855000-0000-4000-8000-000000000001';
  IF jsonb_array_length(s1->'koding_accounts') <> 1 OR s1->'koding_accounts'->0->>'username' <> 'oa-s1' THEN
    RAISE EXCEPTION 'S1 Orange Apple account missing or untrimmed: %', s1;
  END IF;
  IF s1->'enrollments'->0->>'koding_admission_id' <> 'adm-1'
     OR s1->'enrollments'->0->>'class_session_name' <> 'Koding session A'
     OR s1->'enrollments'->0->>'course_id' <> 'c1853000-0000-4000-8000-000000000001' THEN
    RAISE EXCEPTION 'S1 enrollment shape differs: %', s1;
  END IF;

  SELECT value INTO s3 FROM jsonb_array_elements(result) WHERE value->>'id' = 'c1855000-0000-4000-8000-000000000003';
  IF jsonb_array_length(s3->'koding_accounts') <> 0 THEN
    RAISE EXCEPTION 'blank username counted as an account: %', s3;
  END IF;

  -- S4's classroom B enrollment is outside this teacher's scope.
  SELECT value INTO s4 FROM jsonb_array_elements(result) WHERE value->>'id' = 'c1855000-0000-4000-8000-000000000004';
  IF jsonb_array_length(s4->'enrollments') <> 1
     OR s4->'enrollments'->0->>'id' <> 'c1856000-0000-4000-8000-000000000004' THEN
    RAISE EXCEPTION 'S4 exposes an out-of-scope enrollment: %', s4;
  END IF;
END;
$$;

-- Reading students without credential read access lists nobody.
SELECT set_config('request.jwt.claim.sub', 'c1850000-0000-4000-8000-000000000002', true);
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(public.koding_comparison_candidates())
             WHERE value->>'id' LIKE 'c1855000-%') THEN
    RAISE EXCEPTION 'student reader without credential access sees candidates';
  END IF;
END;
$$;

SELECT set_config('request.jwt.claim.sub', 'c1850000-0000-4000-8000-000000000003', true);
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(public.koding_comparison_candidates())
             WHERE value->>'id' LIKE 'c1855000-%') THEN
    RAISE EXCEPTION 'user without a role sees candidates';
  END IF;
END;
$$;

RESET ROLE;
ROLLBACK;
