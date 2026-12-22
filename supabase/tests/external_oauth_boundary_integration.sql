BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_roles, unnest(rolconfig) AS config
    WHERE rolname = 'authenticator'
      AND config = 'pgrst.db_pre_request=edulog_auth.reject_external_oauth'
  ) THEN
    RAISE EXCEPTION 'PostgREST query guard is missing';
  END IF;
END;
$$;

GRANT SELECT ON storage.objects, storage.buckets, realtime.messages TO authenticated;
CREATE POLICY oauth_test_existing_access ON storage.objects FOR SELECT TO authenticated USING (true);
CREATE POLICY oauth_test_existing_access ON storage.buckets FOR SELECT TO authenticated USING (true);
CREATE POLICY oauth_test_existing_access ON realtime.messages FOR SELECT TO authenticated USING (true);

INSERT INTO storage.objects DEFAULT VALUES;
INSERT INTO storage.buckets DEFAULT VALUES;
INSERT INTO realtime.messages DEFAULT VALUES;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"role":"authenticated"}', true);

DO $$
BEGIN
  PERFORM edulog_auth.reject_external_oauth();
  IF NOT EXISTS (SELECT FROM storage.objects)
     OR NOT EXISTS (SELECT FROM storage.buckets)
     OR NOT EXISTS (SELECT FROM realtime.messages) THEN
    RAISE EXCEPTION 'First-party sessions lost storage or realtime access';
  END IF;
END;
$$;

SELECT set_config('request.jwt.claims', '{"role":"authenticated","client_id":"2de29e6b-ca8a-4bcc-b4ed-2ba362952c15"}', true);

DO $$
BEGIN
  BEGIN
    PERFORM edulog_auth.reject_external_oauth();
    RAISE EXCEPTION 'External token passed PostgREST pre-request guard';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  IF EXISTS (SELECT FROM storage.objects)
     OR EXISTS (SELECT FROM storage.buckets)
     OR EXISTS (SELECT FROM realtime.messages) THEN
    RAISE EXCEPTION 'External token passed Storage or Realtime RLS';
  END IF;
END;
$$;

-- PostgREST keeps its statements prepared per pooled connection, so an
-- anonymous request (the gateway health check, or any call with only the anon
-- key) can run a guard statement that service_role prepared earlier. Without
-- EXECUTE for anon that crashed the backend on supabase/postgres 15.14.1.112.
RESET ROLE;
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);
PREPARE pre_request_guard AS SELECT edulog_auth.reject_external_oauth();
EXECUTE pre_request_guard;

RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
EXECUTE pre_request_guard;

ROLLBACK;
