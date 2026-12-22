#!/usr/bin/env bash
# Prove that the baseline is the alpha.12 chain plus what followed it.
#
#   supabase/tests/schema_equivalence.sh [legacy-ref]
#
# Builds two throwaway PostgreSQL databases with Docker:
#   fresh   empty database, then supabase/migrate/migrate.sh
#   legacy  the full 1000xxx chain from <legacy-ref> (default v2.0.0-alpha.12),
#           1000189 and 1000190 from supabase/migrations/legacy/, and the three
#           changes made after them (2000006-2000008 at $POST_ALPHA12_REF, a
#           commit of develop) and every migration in supabase/migrations/ that
#           follows the baseline (2000009 and later), applied directly with psql
# and fails unless pg_dump --schema-only, the objects on Supabase-owned tables,
# default privileges, the reference data's natural keys and the schema manifest
# are identical. The fresh runner is started twice to prove a rerun changes
# nothing. The runner must also refuse the alpha.12-shaped database without
# changing it: nothing bridges such a database to the baseline.
# Also checks that supabase/migrations/schema-manifest.txt is current.
set -euo pipefail
export MSYS_NO_PATHCONV=1

root=$(cd "$(dirname "$0")/../.." && pwd)
root_mount=$(cd "$root" && (pwd -W 2>/dev/null || pwd))
legacy_ref=${1:-v2.0.0-alpha.12}
post_ref=${POST_ALPHA12_REF:-472545d8}
image=${SCHEMA_CHECK_POSTGRES_IMAGE:-postgres:15}
work=$(mktemp -d)
prefix="edulog-schema-check-$$"
cleanup() {
  docker rm -f "$prefix-fresh" "$prefix-legacy" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

start_db() {
  docker run -d --name "$prefix-$1" -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=edulog \
    -v "$root_mount/supabase:/edulog/supabase:ro" "$image" >/dev/null
}
wait_db() {
  for attempt in $(seq 1 60); do
    docker exec "$prefix-$1" pg_isready -U postgres -d edulog -h 127.0.0.1 >/dev/null 2>&1 && return 0
    sleep 1
  done
  docker logs "$prefix-$1"; return 1
}
sql() { local db=$1; shift; docker exec -i -e PGOPTIONS='-c client_min_messages=warning' "$prefix-$db" psql -X -q -U postgres -d edulog -v ON_ERROR_STOP=1 "$@"; }
migrate() {
  docker exec -e PGUSER=postgres -e PGDATABASE=edulog -e PGHOST=127.0.0.1 -e PGPASSWORD=postgres \
    "$prefix-$1" sh /edulog/supabase/migrate/migrate.sh
}

start_db fresh
start_db legacy
wait_db fresh
wait_db legacy

echo "== legacy: applying the $legacy_ref migration chain"
mkdir -p "$work/legacy"
git -C "$root_mount" archive "$legacy_ref" supabase/migrations | tar -x -C "$work/legacy"
tr -d '\r' < "$root/supabase/tests/postgres_bootstrap.sql" | sql legacy >/dev/null
count=0
for file in "$work/legacy/supabase/migrations"/*.sql; do tr -d '\r' < "$file" | sql legacy >/dev/null; count=$((count + 1)); done
for file in "$root/supabase/migrations/legacy"/1*.sql; do tr -d '\r' < "$file" | sql legacy >/dev/null; count=$((count + 1)); done
for name in 2000006_class_sync_status 2000007_history_makeup_eligible 2000008_attendance_sync_present; do
  git -C "$root_mount" show "$post_ref:supabase/migrations/$name.sql" | tr -d '\r' | sql legacy >/dev/null; count=$((count + 1))
done
# Migrations added after the baseline are part of the schema the fresh database
# gets from the runner, so the upgraded one needs them too.
for file in "$root/supabase/migrations"/[0-9]*.sql; do
  case "$file" in *_baseline_*) continue ;; esac
  tr -d '\r' < "$file" | sql legacy >/dev/null; count=$((count + 1))
done
echo "applied $count legacy migrations"

echo "== fresh: bootstrap"
tr -d '\r' < "$root/supabase/tests/postgres_bootstrap.sql" | sql fresh >/dev/null

echo "== fresh: migrate (first run)"
migrate fresh
echo "== fresh: migrate (second run must be a no-op)"
migrate fresh | tee "$work/fresh-rerun.log"
if grep -q 'applying' "$work/fresh-rerun.log"; then echo "second run applied something" >&2; exit 1; fi

echo "== legacy: migrate must refuse an alpha.12-shaped database and leave it alone"
if migrate legacy > "$work/legacy-refusal.log" 2>&1; then echo "the runner accepted an alpha.12 database" >&2; exit 1; fi
grep -q 'cannot upgrade' "$work/legacy-refusal.log" || { echo "unexpected refusal message:" >&2; cat "$work/legacy-refusal.log" >&2; exit 1; }
[[ "$(sql legacy -At -c "SELECT to_regnamespace('edulog_meta') IS NULL")" == t ]] || { echo "the refused run changed the database" >&2; exit 1; }

# normalize_global_teaching_row() stamps an id generated when each database was
# created, so its literal differs between any two databases.
schema_dump() {
  docker exec "$prefix-$1" pg_dump -U postgres -d "$2" --schema-only --no-owner \
    -n public -n private -n edulog_auth | grep -vE '^\\(un)?restrict ' \
    | sed -E "s/(NEW\\.teaching_id := ')[0-9a-f-]{36}('::uuid)/\\1<global-teaching-id>\\2/"
}

# pg_dump prints some expressions differently once they have been through a
# dump and restore (nested ANDs in CHECK constraints lose their parentheses).
# The baseline is such a restore, so give the upgraded schema the same round
# trip before comparing it again.
roundtrip_legacy_schema() {
  sql legacy -c 'CREATE DATABASE roundtrip'
  rt() { docker exec -i -e PGOPTIONS='-c client_min_messages=warning' "$prefix-legacy" psql -X -q -U postgres -d roundtrip -v ON_ERROR_STOP=1 "$@"; }
  tr -d '\r' < "$root/supabase/tests/postgres_bootstrap.sql" | rt >/dev/null
  # Start from no default grants; the dump restores the ones the chain left.
  rt -c 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated, service_role' \
     -c 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role' \
     -c 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated, service_role' \
     -c 'CREATE EXTENSION IF NOT EXISTS "uuid-ossp"'
  docker exec "$prefix-legacy" pg_dump -U postgres -d edulog --schema-only --no-owner -n public -n private -n edulog_auth \
    | grep -vE '^\\(un)?restrict |^CREATE SCHEMA public;$|^COMMENT ON SCHEMA public ' | rt >/dev/null
  schema_dump legacy roundtrip > "$work/legacy.schema.sql"
}

snapshot() {
  local db=$1
  schema_dump "$db" edulog > "$work/$db.schema.sql"
  sql "$db" -At > "$work/$db.extra.txt" <<'SQL'
SET search_path = '';
SELECT 'trigger ' || t.tgrelid::regclass || ' ' || pg_catalog.pg_get_triggerdef(t.oid)
FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c ON c.oid = t.tgrelid JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE NOT t.tgisinternal AND n.nspname IN ('auth', 'storage', 'realtime')
UNION ALL
SELECT format('policy %s.%s %s %s %s %s using=%s check=%s', schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check)
FROM pg_catalog.pg_policies WHERE schemaname IN ('auth', 'storage', 'realtime')
UNION ALL
SELECT format('default-acl %s %s %s %s', defaclrole::regrole, COALESCE(defaclnamespace::regnamespace::text, '-'), defaclobjtype, defaclacl)
FROM pg_catalog.pg_default_acl
UNION ALL
SELECT format('column-grant %s.%s.%s %s %s', table_schema, table_name, column_name, grantee, privilege_type)
FROM information_schema.column_privileges WHERE table_schema = 'auth' AND grantee IN ('anon', 'authenticated', 'service_role')
UNION ALL
SELECT format('extension %s %s', extname, extnamespace::regnamespace) FROM pg_catalog.pg_extension
UNION ALL
SELECT 'role ' || code || ' ' || name || ' ' || domain FROM public.roles
UNION ALL
SELECT 'permission ' || key || ' ' || domain || ' ' || resource || ' ' || action FROM public.permissions
UNION ALL
SELECT 'role-permission ' || r.code || ' ' || p.key || ' ' || to_jsonb(rp) - 'id' - 'role_id' - 'permission_id' - 'scope_id' - 'created_at' - 'updated_at'
FROM public.role_permission_policies rp JOIN public.roles r ON r.id = rp.role_id JOIN public.permissions p ON p.id = rp.permission_id
UNION ALL
SELECT 'row-count ' || table_name || ' ' || (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM public.%I', table_name), false, true, '')))[1]::text
FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
ORDER BY 1;
SQL
  docker exec -i "$prefix-$db" psql -X -q -U postgres -d edulog -At < "$root/supabase/migrate/manifest.sql" > "$work/$db.manifest.txt"
}
snapshot fresh
snapshot legacy

status=0
if ! diff -q "$work/legacy.schema.sql" "$work/fresh.schema.sql" >/dev/null; then
  echo "pg_dump output differs before a restore round trip; comparing after one:"
  diff -u "$work/legacy.schema.sql" "$work/fresh.schema.sql" | grep -E '^[-+][^-+]' | head -n 20 || true
  roundtrip_legacy_schema
fi
for part in schema.sql extra.txt manifest.txt; do
  if diff -u "$work/legacy.$part" "$work/fresh.$part" > "$work/$part.diff"; then
    echo "OK: $part identical ($(wc -l < "$work/fresh.$part") lines)"
  else
    echo "FAIL: $part differs (- upgraded $legacy_ref, + fresh baseline):" >&2
    head -n 200 "$work/$part.diff" >&2
    status=1
  fi
done
if diff -u "$root/supabase/migrations/schema-manifest.txt" "$work/fresh.manifest.txt" > "$work/committed.diff"; then
  echo "OK: supabase/migrations/schema-manifest.txt is current"
else
  echo "FAIL: supabase/migrations/schema-manifest.txt is out of date. Regenerate it with:" >&2
  echo "  psql -At -f supabase/migrate/manifest.sql > supabase/migrations/schema-manifest.txt" >&2
  head -n 100 "$work/committed.diff" >&2
  status=1
fi
exit $status
