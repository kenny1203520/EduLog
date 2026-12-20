#!/bin/sh
# Apply and verify EduLog's database migrations.
#
# docker-compose runs this once per start (service "db-migrate") before the API
# starts. It is safe to run any number of times:
#
#   1. Fresh database: applies every supabase/migrations/*.sql in order.
#   2. Existing v2.0.0-alpha.12 database (no tracking table yet): applies the
#      bridge files that followed alpha.12 (legacy/1*.sql, safe to rerun), checks
#      that the schema matches the baseline, and records the baseline as
#      already applied. Databases older than alpha.12 must first apply the
#      alpha.12 chain (see supabase/migrations/README.md).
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
  -- applied: the file ran here; adopted: an alpha.12 database already had its effect.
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

if [ "$recorded" = 0 ] && [ "$has_app_schema" = t ]; then
  # An EduLog database from before the tracking table: v2.0.0-alpha.12 or a
  # later 1000xxx build. Older ones have to finish the alpha.12 chain first.
  at_alpha12=$(query "SELECT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'user_preferences' AND column_name = 'tutorial_state')")
  [ "$at_alpha12" = t ] || fail "this database predates v2.0.0-alpha.12. Upgrade it with the v2.0.0-alpha.12 release's migration chain first (see supabase/migrations/README.md)."
  [ "$verify_only" = true ] && fail "existing alpha.12 database has not been adopted yet; run without EDULOG_MIGRATE_VERIFY_ONLY"
  log "adopting an existing alpha.12 database"
  for bridge in $(find "$migrations_dir/legacy" -maxdepth 1 -type f -name '1*_*.sql' | LC_ALL=C sort); do
    log "applying legacy $(basename "$bridge")"
    psql_run -1 -f "$bridge" >/dev/null
  done
  if ! compare_manifest "$migrations_dir/schema-manifest.txt" "the baseline"; then
    [ "$allow_drift" = true ] || fail "refusing to adopt: the database does not match the alpha.12 schema. Lines marked '-' are missing from it, lines marked '+' are extra. Missing tables, policies or functions mean it is behind the v2.0.0-alpha.12 chain: bring it up to that chain first (see supabase/migrations/README.md, 'Upgrading'). The legacy bridge files above were rerun and are harmless to run again. EDULOG_MIGRATE_ALLOW_DRIFT=true adopts it anyway, which is only for a hand-made change."
    log "EDULOG_MIGRATE_ALLOW_DRIFT=true: adopting despite the differences"
  fi
  ensure_tracking_table
  for file in $files; do
    case $(basename "$file") in
      *_baseline_*) apply_file "$file" "$(version_of "$file")" adopted; log "recorded $(basename "$file") as adopted" ;;
    esac
  done
elif [ "$verify_only" != true ]; then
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
