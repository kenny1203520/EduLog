-- PostgREST runs the pre-request guard (authenticator's pgrst.db_pre_request)
-- for every request, including anonymous ones: the gateway's health check and
-- any call that carries only the public anon key.
--
-- The guard was granted to authenticated and service_role only. PostgREST keeps
-- its statements prepared on each pooled connection, so an anonymous request
-- that reuses a statement a service_role request prepared skips the schema
-- lookup and fails the EXECUTE check at run time. On supabase/postgres
-- 15.14.1.112 that error path crashes the backend (SIGSEGV), which restarts
-- every connection. The function only reads the request's JWT claims and
-- touches no data, so anon may run it. This is the one function anon may
-- execute; supabase/tests/baseline_static_test.ts pins that.
GRANT USAGE ON SCHEMA edulog_auth TO anon;
GRANT EXECUTE ON FUNCTION edulog_auth.reject_external_oauth() TO anon;
