// Static checks on the consolidated baseline and on migrations added after it.
//
// The per-migration text tests went away with the 1000xxx chain they read.
// What they protected is checked here against the end state: the baseline
// SQL and supabase/migrations/schema-manifest.txt (one line per object,
// grant, policy and routine). Behaviour is covered by the *_integration.sql
// suite, which runs against a database built from the baseline.
import { assert, assertEquals, assertFalse, assertStringIncludes } from 'https://deno.land/std@0.177.1/testing/asserts.ts'

const migrationDir = new URL('../migrations/', import.meta.url)
const readText = async (url: URL) => (await Deno.readTextFile(url)).replace(/\r\n/g, '\n')
const migrationFiles: string[] = []
for await (const entry of Deno.readDir(migrationDir)) {
  if (entry.isFile && /^\d+_.*\.sql$/.test(entry.name)) migrationFiles.push(entry.name)
}
// Byte order, as the runner applies them.
migrationFiles.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
const baselineFiles = migrationFiles.filter(name => name.includes('_baseline_'))
const laterFiles = migrationFiles.filter(name => !name.includes('_baseline_'))
const baseline = (await Promise.all(baselineFiles.map(name => readText(new URL(name, migrationDir))))).join('\n')
const manifest = (await readText(new URL('schema-manifest.txt', migrationDir))).split('\n').filter(Boolean)
const has = (line: string) => manifest.includes(line)
const linesStarting = (prefix: string) => manifest.filter(line => line.startsWith(prefix))

/** The body of one function as pg_dump wrote it into the baseline. */
function functionBody(signaturePrefix: string) {
  const start = baseline.indexOf(`CREATE FUNCTION ${signaturePrefix}`)
  assert(start >= 0, `${signaturePrefix} is missing from the baseline`)
  const next = baseline.indexOf('\nCREATE ', start + 1)
  return baseline.slice(start, next < 0 ? undefined : next)
}

Deno.test('the baseline is five ordered files and the manifest lists their objects', () => {
  assertEquals(baselineFiles, [
    '2000001_baseline_schema.sql',
    '2000002_baseline_reference_data.sql',
    '2000003_baseline_constraints_and_policies.sql',
    '2000004_baseline_privileges.sql',
    '2000005_baseline_platform.sql',
  ])
  assert(manifest.length > 2000, 'schema-manifest.txt looks truncated')
  assertEquals([...manifest].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)), manifest, 'manifest must stay sorted (C collation)')
  assertFalse(/^[ \t]*(?:BEGIN|COMMIT)[ \t]*;/m.test(baseline), 'the runner owns the transaction; baseline files must not open their own')
})

Deno.test('anon has no table, sequence or function privileges in the application schemas', () => {
  // The one exception is the PostgREST pre-request guard (2000009): anonymous
  // requests run it too, and without EXECUTE the backend crashes.
  const anon = manifest.filter(line => / anon /.test(line))
  assertEquals(anon, [
    'routine-grant edulog_auth.reject_external_oauth() anon EXECUTE',
    'schema-grant edulog_auth anon USAGE',
    'schema-grant public anon USAGE',
  ])
  const grantsToAnon = baseline.split(';').filter(statement => /^\s*GRANT\b[\s\S]*\bTO\b[\s\S]*\banon\b/i.test(statement))
  assertEquals(grantsToAnon.map(statement => statement.trim()), ['GRANT USAGE ON SCHEMA public TO anon'])
})

Deno.test('service-role-only stores stay closed to signed-in users', () => {
  for (const table of ['api_rate_limit_buckets', 'api_session_activity', 'single_lesson_transfers', 'web_extension_tokens']) {
    assert(has(`relation public.${table} kind=r rls=t force_rls=f`), `${table} must have RLS enabled`)
    assertEquals(linesStarting(`grant public.${table} `).filter(line => !line.includes(' service_role ')), [],
      `${table} must only be granted to service_role`)
  }
  assertEquals(linesStarting('routine-grant public.consume_api_rate_limit(text,integer,integer) '),
    ['routine-grant public.consume_api_rate_limit(text,integer,integer) service_role EXECUTE'])
  assertFalse(functionBody('public.consume_api_rate_limit(').includes('auth.uid()'))
})

Deno.test('RBAC epoch is readable by signed-in users and writable only by service_role', () => {
  assert(has('relation public.rbac_policy_epoch kind=r rls=t force_rls=f'))
  assertEquals(linesStarting('grant public.rbac_policy_epoch authenticated '), ['grant public.rbac_policy_epoch authenticated SELECT'])
})

Deno.test('authenticated-wide policies are limited to the three scoped ones', () => {
  assertEquals(manifest.filter(line => line.startsWith('policy ') && line.includes(' cmd=* permissive=t roles=authenticated')), [
    'policy public.report_versions Report version access is scoped cmd=* permissive=t roles=authenticated',
    'policy public.role_inheritance RBAC administrators manage role inheritance cmd=* permissive=t roles=authenticated',
    'policy public.user_role_assignments RBAC managers can manage role assignments cmd=* permissive=t roles=authenticated',
  ])
  const scalarAuthUid = (baseline.match(/\(\s*SELECT\s+auth\.uid\(\)/gi) ?? []).length
  assert(scalarAuthUid >= 12, `policies must use scalar auth.uid() initplans, found ${scalarAuthUid}`)
})

Deno.test('rendered external links are limited to http(s) on every linked table', () => {
  for (const table of ['students', 'classrooms', 'class_sessions', 'enrollments', 'enrollment_history_reports']) {
    assert(has(`constraint public.${table}.${table}_external_link_http_check type=c`), `${table} lacks the http(s) check`)
  }
  assertFalse(/_external_link_http_check[^\n]*NOT VALID/.test(baseline))
})

Deno.test('the permission catalogue includes the canonical teacher actions', () => {
  for (const action of ['create', 'read', 'update', 'delete', 'list', 'manage']) {
    assertStringIncludes(baseline, `'teaching.teachers.${action}'`)
  }
})

Deno.test('RBAC and classroom role assignment functions keep their guards', () => {
  assertStringIncludes(functionBody('public.replace_role_permission_policies('), 'RBAC_MANAGE_REQUIRED')
  assertStringIncludes(baseline, 'CLASSROOM_ROLE_ASSIGNMENT_OVERLAP')
  const effectiveRoles = functionBody('public.get_effective_teaching_roles(')
  assertStringIncludes(effectiveRoles, 'PARTITION BY directives.role_id')
  assertFalse(/PARTITION BY\s+role_id\b/.test(effectiveRoles))
})

Deno.test('the OAuth boundary guards PostgREST and the Supabase-owned tables', () => {
  assert(has('role-setting authenticator pgrst.db_pre_request=edulog_auth.reject_external_oauth'))
  for (const table of ['realtime.messages', 'storage.buckets', 'storage.objects']) {
    assert(has(`policy ${table} reject_external_oauth cmd=* permissive=f roles=PUBLIC`), `${table} lacks the OAuth guard`)
  }
})

Deno.test('the effective-role RPC logs only safe diagnostics', async () => {
  const rbacRouter = await readText(new URL('../../server/src/routes/rest/rbacRouter.ts', import.meta.url))
  assertStringIncludes(rbacRouter, "event: 'effective_teaching_roles_query_failed'")
  assertStringIncludes(rbacRouter, 'database_error_code: result.error.code')
  assertFalse(/effective_teaching_roles_query_failed[\s\S]{0,400}result\.error\.message/.test(rbacRouter))
})

// ---- Rules for migrations added after the baseline -------------------------

function privilegeStatements(sql: string): string[][] {
  const uncommented = sql.split('\n').map(line => {
    const comment = line.indexOf('--')
    return comment < 0 ? line : line.slice(0, comment)
  }).join('\n')
  return uncommented.split(';').map(statement => statement.toLowerCase().match(/[a-z_][a-z_0-9]*/g) ?? [])
}

function functionPrivileges(sql: string) {
  return privilegeStatements(sql).flatMap(tokens => {
    const operation = tokens.findIndex(token => token === 'grant' || token === 'revoke')
    if (operation < 0) return []
    const on = tokens.indexOf('on', operation + 1)
    if (on < 0 || tokens[on + 1] !== 'function') return []
    const verb = tokens[operation]
    const separator = tokens.lastIndexOf(verb === 'grant' ? 'to' : 'from')
    if (separator <= on + 1) return []
    return [{ verb, roles: tokens.slice(separator + 1), target: tokens.slice(on + 2, separator).join('.') }]
  })
}

// Functions a migration after the baseline may grant to anon, with the reason.
const anonFunctionGrants = new Set([
  'edulog_auth.reject_external_oauth', // PostgREST pre-request guard; anonymous requests run it (2000009)
])

Deno.test('privilege scan supports multiline statements, comments and reordered roles', () => {
  const sql = `-- GRANT EXECUTE ON FUNCTION public.demo() TO anon;
    REVOKE ALL ON FUNCTION public.demo(text) FROM authenticated, -- explanation
      anon, PUBLIC;
    GRANT EXECUTE ON FUNCTION public.demo(text) TO authenticated, anon;`
  const [revoke, grant] = functionPrivileges(sql)
  assert(revoke.verb === 'revoke' && revoke.roles.join(',') === 'authenticated,anon,public')
  assert(grant.verb === 'grant' && grant.roles.includes('anon'))
})

Deno.test('migrations after the baseline revoke function access from anon and never grant it', async () => {
  for (const name of laterFiles) {
    const sql = await readText(new URL(name, migrationDir))
    assertFalse(/^[ \t]*(?:BEGIN|COMMIT)[ \t]*;/im.test(sql), `${name}: the runner wraps each file in a transaction`)
    for (const { verb, roles, target } of functionPrivileges(sql)) {
      if (verb === 'revoke' && roles.includes('public')) {
        assert(roles.includes('anon'), `${name}: function revocation from PUBLIC must also revoke from anon`)
      }
      assertFalse(verb === 'grant' && roles.includes('anon') && !anonFunctionGrants.has(target),
        `${name} must not grant ${target} to anon`)
    }
  }
})

Deno.test('new migrations are numbered after the baseline', () => {
  for (const name of laterFiles) {
    assert(Number(/^(\d+)/.exec(name)?.[1]) > 2000005, `${name} must sort after the baseline`)
  }
})
