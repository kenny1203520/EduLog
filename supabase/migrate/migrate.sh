#!/bin/sh
# Apply and verify EduLog's database migrations.
#
# docker-compose runs this once per start (service "db-migrate") before the API
# starts. It is safe to run any number of times:
#
#   1. Fresh database: applies every supabase/migrations/*.sql in order.
#   2. Existing EduLog database with no tracking table (v2.0.0-alpha.12 or
#      older, or one set up by hand): refused without touching it. Nothing
#      bridges such a database to the baseline; see "Upgrading" in
#      supabase/migrations/README.md.
#   3. Tracked database: applies only the files not recorded yet.
#
# Every file runs in its own transaction together with its tracking row in
# edulog_meta.schema_migrations. Afterwards the live schema is compared with
# supabase/migrations/schema-manifest.txt; any difference stops the start-up.
#
# Connection: the usual libpq variables (PGHOST, PGPORT, PGUSER, PGPASSWORD,
# PGDATABASE). Options:
#   EDULOG_MIGRATIONS_DIR      directory with the migration files (default: ../migrations next to this script)
#   EDULOG_MIGRATE_VERIFY_ONLY=true    apply nothing; only report pending files and check the schema
#   EDULOG_MIGRATE_ALLOW_DRIFT=true    report schema differences but do not fail
set -eu

script_dir=$(cd "$(dirname "$0")" && pwd)
migrations_dir=${EDULOG_MIGRATIONS_DIR:-$script_dir/../migrations}
manifest_sql=${EDULOG_MANIFEST_SQL:-$script_dir/manifest.sql}
verify_only=${EDULOG_MIGRATE_VERIFY_ONLY:-false}
allow_drift=${EDULOG_MIGRATE_ALLOW_DRIFT:-false}
work_dir=$(mktemp -d)
trap 'rm -rf "$work_dir"' EXIT

log() { printf 'edulog-migrate: %s\n' "$*"; }
fail() { printf 'edulog-migrate: ERROR: %s\n' "$*" >&2; exit 1; }
psql_run() { PGOPTIONS='-c client_min_messages=warning' psql -X -q -v ON_ERROR_STOP=1 "$@"; }
query() { psql_run -At -c "$1"; }
# Line endings do not count: a Windows checkout must match a Linux one.
checksum() { tr -d '\r' < "$1" | sha256sum | cut -d' ' -f1; }

[ -d "$migrations_dir" ] || fail "migration directory not found: $migrations_dir"

attempt=0
until query 'SELECT 1' >/dev/null 2>&1; do
  attempt=$((attempt + 1))
  [ "$attempt" -ge 60 ] && fail "database not reachable at ${PGHOST:-local socket}:${PGPORT:-5432}"
  sleep 2
done

# Run one SQL file inside a transaction that also writes its tracking row. The
# table lock serialises concurrent runners; a version another runner recorded
# in the meantime is skipped.
apply_file() {
  file=$1 version=$2 mode=$3
  name=$(basename "$file")
  sum=$(checksum "$file")
  wrapper="$work_dir/apply.sql"
  {
    printf '%s\n' '\set ON_ERROR_STOP on' 'BEGIN;'
    printf '%s\n' 'LOCK TABLE edulog_meta.schema_migrations IN SHARE ROW EXCLUSIVE MODE;'
    printf "SELECT EXISTS (SELECT 1 FROM edulog_meta.schema_migrations WHERE version = '%s') AS already_applied \\\\gset\n" "$version"
    printf '%s\n' '\if :already_applied' '\else'
    if [ "$mode" = applied ]; then printf '%s%s%s\n' '\i '"'" "$file" "'"; fi
    printf "SET search_path = ''; INSERT INTO edulog_meta.schema_migrations (version, name, checksum, mode) VALUES ('%s', '%s', '%s', '%s');\n" \
      "$version" "$name" "$sum" "$mode"
    printf '%s\n' '\endif' 'COMMIT;'
  } > "$wrapper"
  psql_run -f "$wrapper" >/dev/null
}

ensure_tracking_table() {
  psql_run <<'SQL'
CREATE SCHEMA IF NOT EXISTS edulog_meta;
REVOKE ALL ON SCHEMA edulog_meta FROM PUBLIC;
CREATE TABLE IF NOT EXISTS edulog_meta.schema_migrations (
  version text PRIMARY KEY,
  name text NOT NULL,
  checksum text NOT NULL,
  -- applied: the file ran here. adopted: only in rows written by earlier runners.
  mode text NOT NULL CHECK (mode IN ('applied', 'adopted')),
  applied_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON edulog_meta.schema_migrations FROM PUBLIC;
SQL
}

compare_manifest() {
  expected=$1 label=$2
  psql_run -At -f "$manifest_sql" > "$work_dir/actual-manifest.txt"
  if diff -u "$expected" "$work_dir/actual-manifest.txt" > "$work_dir/manifest.diff"; then
    log "schema matches $label"
    return 0
  fi
  printf 'edulog-migrate: schema differs from %s (- expected, + database):\n' "$label" >&2
  grep -E '^[-+][^-+]' "$work_dir/manifest.diff" | head -n 200 >&2
  return 1
}

version_of() { basename "$1" | sed -n 's/^\([0-9][0-9]*\)_.*\.sql$/\1/p'; }

files=$(find "$migrations_dir" -maxdepth 1 -type f -name '[0-9]*_*.sql' | LC_ALL=C sort)
[ -n "$files" ] || fail "no migrations in $migrations_dir"

tracked=$(query "SELECT to_regclass('edulog_meta.schema_migrations') IS NOT NULL")
recorded=0
if [ "$tracked" = t ]; then recorded=$(query 'SELECT count(*) FROM edulog_meta.schema_migrations'); fi
has_app_schema=$(query "SELECT to_regclass('public.classrooms') IS NOT NULL")

# An EduLog database from before the tracking table (v2.0.0-alpha.12 or older)
# cannot be brought to the baseline by this runner. Stop before changing anything.
if [ "$recorded" = 0 ] && [ "$has_app_schema" = t ]; then
  fail "this database already has EduLog tables but no migration tracking (edulog_meta.schema_migrations), so it was created by v2.0.0-alpha.12 or older. This runner cannot upgrade it and has not changed it. Move its data into a fresh v2.0.0-alpha.14 or newer install (pg_dump of the data, then restore) or follow 'Upgrading' in supabase/migrations/README.md."
fi

# Objects owned by a role this connection cannot act as can not be replaced or
# altered; PostgreSQL then stops halfway with "must be owner of ...". Say so up
# front. Superusers and members of the owning role pass.
if [ "$has_app_schema" = t ]; then
  foreign_owners=$(query "SELECT string_agg(DISTINCT pg_catalog.pg_get_userbyid(o.owner), ', ')
    FROM (
      SELECT p.proowner AS owner, p.oid, 'pg_catalog.pg_proc'::regclass AS cls
      FROM pg_catalog.pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname <> 'rls_auto_enable'
      UNION ALL
      SELECT c.relowner, c.oid, 'pg_catalog.pg_class'::regclass
      FROM pg_catalog.pg_class c
      WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm', 'S')
    ) o
    WHERE NOT pg_catalog.pg_has_role(current_user, o.owner, 'USAGE')
      AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_depend d WHERE d.classid = o.cls AND d.objid = o.oid AND d.deptype = 'e')")
  if [ -n "$foreign_owners" ]; then
    fail "the objects in schema public are owned by $foreign_owners, but this run connects as $(query 'SELECT current_user'), which cannot alter them. Connect as the owner: set PGUSER (db-migrate uses EDULOG_MIGRATE_USER, default supabase_admin)."
  fi
fi

if [ "$verify_only" != true ]; then
  ensure_tracking_table
fi

pending=0
for file in $files; do
  version=$(version_of "$file")
  [ -n "$version" ] || continue
  row=""
  if [ "$(query "SELECT to_regclass('edulog_meta.schema_migrations') IS NOT NULL")" = t ]; then
    row=$(query "SELECT checksum || ' ' || mode FROM edulog_meta.schema_migrations WHERE version = '$version'")
  fi
  if [ -n "$row" ]; then
    # A changed file that already ran means the database and the code disagree.
    case $row in
      "$(checksum "$file") "*) ;;
      *) fail "$(basename "$file") changed after it was applied (recorded checksum ${row%% *}). Migrations must not be edited; add a new one." ;;
    esac
    continue
  fi
  pending=$((pending + 1))
  if [ "$verify_only" = true ]; then
    log "pending: $(basename "$file")"
  else
    log "applying $(basename "$file")"
    apply_file "$file" "$version" applied
  fi
done

if [ "$(query "SELECT to_regclass('edulog_meta.schema_migrations') IS NOT NULL")" = t ]; then
  unknown=$(query "SELECT string_agg(name, ', ' ORDER BY version) FROM edulog_meta.schema_migrations")
  for name in $(printf '%s' "$unknown" | tr ',' ' '); do
    [ -f "$migrations_dir/$name" ] || fail "the database recorded $name, which this EduLog version does not have. It is newer than this release; do not downgrade."
  done
fi

if [ "$verify_only" = true ] && [ "$pending" -gt 0 ]; then
  fail "$pending migration(s) pending"
fi

if ! compare_manifest "$migrations_dir/schema-manifest.txt" "schema-manifest.txt"; then
  [ "$allow_drift" = true ] || fail "the database schema does not match this EduLog version. Fix the differences above, or set EDULOG_MIGRATE_ALLOW_DRIFT=true to start anyway."
  log "EDULOG_MIGRATE_ALLOW_DRIFT=true: continuing despite the differences"
fi

[ "$pending" -gt 0 ] && [ "$verify_only" != true ] && query "NOTIFY pgrst, 'reload schema'" >/dev/null
log "database is up to date"
