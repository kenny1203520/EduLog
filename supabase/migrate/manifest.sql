-- EduLog schema manifest: one sorted line per database object EduLog owns.
--
-- supabase/migrate/migrate.sh compares this with supabase/migrations/schema-manifest.txt
-- after every run. It records names, types, routine bodies, row-level security
-- and grants, but not deparsed expressions (defaults, view text, policy
-- conditions), whose formatting changes between PostgreSQL major versions.
-- CI compares full pg_dump output for those.
--
-- Objects that belong to an extension (uuid-ossp lives in public on a plain
-- PostgreSQL server) are left out, and so are privileges an object's owner
-- holds on its own objects. Routine bodies are hashed without carriage
-- returns, so a chain applied from a Windows checkout matches.
SET search_path = '';
WITH app_schema(name) AS (VALUES ('public'), ('private'), ('edulog_auth')),
rel AS (
  SELECT c.oid, n.nspname, c.relname, c.relkind, c.relowner, c.relacl,
         c.relrowsecurity, c.relforcerowsecurity
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname IN (SELECT name FROM app_schema)
    AND c.relkind IN ('r', 'p', 'v', 'm', 'f', 'S')
    AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_depend d
      WHERE d.classid = 'pg_catalog.pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e')
),
fn AS (
  SELECT p.oid, p.oid::regprocedure::text AS signature, p.proowner, p.proacl, p.prokind,
         p.provolatile, p.prosecdef, p.proleakproof, p.proisstrict, p.proconfig,
         -- normalize_global_teaching_row() stamps the database's own former
         -- global teaching id, generated when that database was created.
         CASE WHEN p.proname = 'normalize_global_teaching_row'
           THEN regexp_replace(replace(p.prosrc, E'\r', ''), '''[0-9a-f-]{36}''::uuid', '''<global-teaching-id>''::uuid', 'g')
           ELSE replace(p.prosrc, E'\r', '') END AS body
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname IN (SELECT name FROM app_schema)
    -- The Supabase image ships its own public.rls_auto_enable() event-trigger helper.
    AND NOT (n.nspname = 'public' AND p.proname = 'rls_auto_enable')
    AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_depend d
      WHERE d.classid = 'pg_catalog.pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')
),
-- Only the roles the API and PostgREST act as. Supabase grants its own
-- service roles (supabase_admin, dashboard_user, ...) differently per image.
grantee AS (
  SELECT r.oid, r.rolname FROM pg_catalog.pg_roles r
  WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
  UNION ALL SELECT 0, 'PUBLIC'
),
platform_table(oid) AS (
  SELECT c.oid FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE (n.nspname, c.relname) IN (('auth', 'users'), ('storage', 'objects'), ('storage', 'buckets'), ('realtime', 'messages'))
),
line(text) AS (
  SELECT format('schema %s', n.nspname)
  FROM pg_catalog.pg_namespace n WHERE n.nspname IN (SELECT name FROM app_schema)
  UNION ALL
  SELECT format('schema-grant %s %s %s', n.nspname, g.rolname, a.privilege_type)
  FROM pg_catalog.pg_namespace n
  CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(n.nspacl, pg_catalog.acldefault('n', n.nspowner))) a
  JOIN grantee g ON g.oid = a.grantee
  WHERE n.nspname IN (SELECT name FROM app_schema) AND a.grantee <> n.nspowner
  UNION ALL
  SELECT format('relation %s.%s kind=%s rls=%s force_rls=%s', nspname, relname, relkind, relrowsecurity, relforcerowsecurity)
  FROM rel
  UNION ALL
  -- A view column that comes from auth.users (user_accounts.email) is varchar(255)
  -- on the Supabase image and text on a plain server; compare it as text.
  SELECT format('column %s.%s.%s %s not_null=%s default=%s', rel.nspname, rel.relname, a.attname,
    CASE WHEN rel.relkind = 'v'
      THEN regexp_replace(pg_catalog.format_type(a.atttypid, a.atttypmod), '^character varying(\(\d+\))?$', 'text')
      ELSE pg_catalog.format_type(a.atttypid, a.atttypmod) END,
    a.attnotnull, a.atthasdef)
  FROM rel JOIN pg_catalog.pg_attribute a ON a.attrelid = rel.oid
  WHERE a.attnum > 0 AND NOT a.attisdropped
  UNION ALL
  SELECT format('constraint %s.%s.%s type=%s', rel.nspname, rel.relname, con.conname, con.contype)
  FROM rel JOIN pg_catalog.pg_constraint con ON con.conrelid = rel.oid
  UNION ALL
  SELECT format('index %s.%s.%s unique=%s', rel.nspname, rel.relname, i.relname, x.indisunique)
  FROM rel JOIN pg_catalog.pg_index x ON x.indrelid = rel.oid JOIN pg_catalog.pg_class i ON i.oid = x.indexrelid
  UNION ALL
  SELECT format('routine %s kind=%s volatility=%s security_definer=%s leakproof=%s strict=%s returns=%s config=%s body=%s',
    signature, prokind, provolatile, prosecdef, proleakproof, proisstrict,
    pg_catalog.pg_get_function_result(oid), COALESCE(array_to_string(proconfig, ','), ''), md5(body))
  FROM fn
  UNION ALL
  SELECT format('trigger %s %s type=%s enabled=%s function=%s', t.tgrelid::regclass, t.tgname, t.tgtype, t.tgenabled, t.tgfoid::regprocedure)
  FROM pg_catalog.pg_trigger t
  WHERE NOT t.tgisinternal AND (t.tgrelid IN (SELECT oid FROM rel)
    -- On Supabase-owned tables, only triggers that call EduLog functions.
    OR (t.tgrelid IN (SELECT oid FROM platform_table) AND t.tgfoid IN (SELECT oid FROM fn)))
  UNION ALL
  SELECT format('policy %s %s cmd=%s permissive=%s roles=%s', p.polrelid::regclass, p.polname, p.polcmd, p.polpermissive,
    (SELECT string_agg(COALESCE(g.rolname, 'PUBLIC'), ',' ORDER BY COALESCE(g.rolname, 'PUBLIC'))
     FROM unnest(p.polroles) r LEFT JOIN pg_catalog.pg_roles g ON g.oid = r))
  FROM pg_catalog.pg_policy p
  WHERE p.polrelid IN (SELECT oid FROM rel)
    -- On Supabase-owned tables, only EduLog's policies: the OAuth boundary and
    -- the ones whose conditions call EduLog functions.
    OR (p.polrelid IN (SELECT oid FROM platform_table)
      AND (p.polname = 'reject_external_oauth'
        OR COALESCE(pg_catalog.pg_get_expr(p.polqual, p.polrelid), '') || ' ' || COALESCE(pg_catalog.pg_get_expr(p.polwithcheck, p.polrelid), '')
           ~ '\m(public|private|edulog_auth)\.'))
  UNION ALL
  SELECT format('grant %s.%s %s %s', rel.nspname, rel.relname, g.rolname, a.privilege_type)
  FROM rel
  CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(rel.relacl,
    pg_catalog.acldefault(CASE WHEN rel.relkind = 'S' THEN 's' ELSE 'r' END::"char", rel.relowner))) a
  JOIN grantee g ON g.oid = a.grantee
  WHERE a.grantee <> rel.relowner
  UNION ALL
  SELECT format('column-grant %s.%s %s %s', c.oid::regclass, att.attname, g.rolname, a.privilege_type)
  FROM pg_catalog.pg_attribute att
  JOIN pg_catalog.pg_class c ON c.oid = att.attrelid
  CROSS JOIN LATERAL pg_catalog.aclexplode(att.attacl) a
  JOIN grantee g ON g.oid = a.grantee
  WHERE att.attacl IS NOT NULL AND NOT att.attisdropped AND a.grantee <> c.relowner
    AND (c.oid IN (SELECT oid FROM rel) OR c.oid IN (SELECT oid FROM platform_table))
  UNION ALL
  SELECT format('role-setting %s %s', r.rolname, cfg)
  FROM pg_catalog.pg_db_role_setting s
  JOIN pg_catalog.pg_roles r ON r.oid = s.setrole
  CROSS JOIN LATERAL unnest(s.setconfig) cfg
  WHERE s.setdatabase = 0 AND cfg LIKE 'pgrst.%'
  UNION ALL
  SELECT format('routine-grant %s %s %s', fn.signature, g.rolname, a.privilege_type)
  FROM fn
  CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(fn.proacl, pg_catalog.acldefault('f', fn.proowner))) a
  JOIN grantee g ON g.oid = a.grantee
  WHERE a.grantee <> fn.proowner
)
SELECT text FROM line ORDER BY text COLLATE "C";
