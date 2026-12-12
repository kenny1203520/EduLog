#!/usr/bin/env bash
# Backup -> restore -> upgrade, the path a self-hosted install takes when it
# moves to a new server and a new release at the same time.
#
#   supabase/tests/backup_restore_upgrade.sh [legacy-ref]
#
# 1. source:  the <legacy-ref> (default v2.0.0-alpha.12) migration chain plus
#             supabase/tests/backup_restore_seed.sql
# 2. backup:  pg_dumpall --roles-only and pg_dump --format=custom of the database
# 3. target:  a new, empty PostgreSQL server; the roles and the dump are restored
# 4. upgrade: supabase/migrate/migrate.sh adopts the restored database, applies
#             what is new and checks the schema manifest; a second run is a no-op
# Fails unless the seeded rows read back unchanged after the upgrade.
set -euo pipefail
export MSYS_NO_PATHCONV=1

root=$(cd "$(dirname "$0")/../.." && pwd)
root_mount=$(cd "$root" && (pwd -W 2>/dev/null || pwd))
legacy_ref=${1:-v2.0.0-alpha.12}
image=${SCHEMA_CHECK_POSTGRES_IMAGE:-postgres:15}
work=$(mktemp -d)
prefix="edulog-backup-check-$$"
cleanup() {
  docker rm -f "$prefix-source" "$prefix-target" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

start_db() {
  docker run -d --name "$prefix-$1" -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=edulog \
    -v "$root_mount/supabase:/edulog/supabase:ro" "$image" >/dev/null
  for _ in $(seq 1 60); do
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

# The seeded rows, the columns a teacher sees, in a stable order.
read_seed() {
  sql "$1" -At <<'SQL'
SELECT 'profile ' || p.auth_user_id || ' ' || p.account_status FROM public.profiles p
  WHERE p.auth_user_id = 'b1100000-0000-4000-8000-000000000001'
UNION ALL SELECT 'role ' || a.user_id || ' ' || r.code || ' ' || a.scope_type || ' ' || a.status
  FROM public.user_role_assignments a JOIN public.roles r ON r.id = a.role_id
  WHERE a.user_id = 'b1100000-0000-4000-8000-000000000001'
UNION ALL SELECT 'classroom ' || id || ' ' || name FROM public.classrooms WHERE id::text LIKE 'b13%'
UNION ALL SELECT 'course ' || id || ' ' || subject || ' ' || stage FROM public.courses WHERE id::text LIKE 'b14%'
UNION ALL SELECT 'lesson ' || id || ' ' || title || ' ' || sequence FROM public.lessons WHERE id::text LIKE 'b15%'
UNION ALL SELECT 'session ' || id || ' ' || name || ' ' || start_time || '-' || end_time || ' ' || start_date || '..' || end_date
  FROM public.class_sessions WHERE id::text LIKE 'b16%'
UNION ALL SELECT 'student ' || id || ' ' || name FROM public.students WHERE id::text LIKE 'b17%'
UNION ALL SELECT 'enrollment ' || id || ' ' || student_id || ' ' || course_id || ' ' || class_session_id || ' ' || status || ' ' || start_date
  FROM public.enrollments WHERE id::text LIKE 'b18%'
UNION ALL SELECT 'occurrence ' || id || ' ' || occurrence_date || ' ' || status || ' ' || is_conducted
  FROM public.class_occurrences WHERE id::text LIKE 'b1a%'
UNION ALL SELECT 'report ' || id || ' ' || enrollment_id || ' ' || lesson_id || ' ' || is_completed || ' ' || attendance_status || ' ' || content
  FROM public.occurrence_reports WHERE id::text LIKE 'b1b%'
ORDER BY 1;
SQL
}

start_db source
start_db target

echo "== source: $legacy_ref chain and seed data"
mkdir -p "$work/legacy"
git -C "$root_mount" archive "$legacy_ref" supabase/migrations | tar -x -C "$work/legacy"
tr -d '\r' < "$root/supabase/tests/postgres_bootstrap.sql" | sql source >/dev/null
for file in "$work/legacy/supabase/migrations"/*.sql; do tr -d '\r' < "$file" | sql source >/dev/null; done
tr -d '\r' < "$root/supabase/tests/backup_restore_seed.sql" | sql source >/dev/null
read_seed source > "$work/before.txt"
[[ "$(wc -l < "$work/before.txt")" -ge 12 ]] || { echo "seed data incomplete:" >&2; cat "$work/before.txt" >&2; exit 1; }

echo "== backup"
docker exec "$prefix-source" pg_dumpall -U postgres --roles-only > "$work/roles.sql"
docker exec "$prefix-source" pg_dump -U postgres -d edulog --format=custom > "$work/edulog.dump"
echo "backup: $(wc -c < "$work/edulog.dump") bytes"

echo "== restore into a new server"
# The new server already has the postgres role.
grep -vE '^(CREATE|ALTER) ROLE postgres( |;)' "$work/roles.sql" | sql target >/dev/null
docker exec -i "$prefix-target" pg_restore -U postgres -d edulog --exit-on-error < "$work/edulog.dump"
diff -u "$work/before.txt" <(read_seed target) || { echo "restore changed the seed data" >&2; exit 1; }

echo "== upgrade the restored database"
migrate target | tee "$work/upgrade.log"
grep -q 'adopt' "$work/upgrade.log" || { echo "the runner did not adopt the restored database" >&2; exit 1; }
migrate target | tee "$work/rerun.log"
if grep -q 'applying' "$work/rerun.log"; then echo "second run applied something" >&2; exit 1; fi

read_seed target > "$work/after.txt"
if diff -u "$work/before.txt" "$work/after.txt"; then
  echo "OK: $(wc -l < "$work/after.txt") seeded rows unchanged after backup, restore and upgrade"
else
  echo "FAIL: seeded rows changed (- before backup, + after upgrade)" >&2
  exit 1
fi
