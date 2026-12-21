# EduLog database migrations

EduLog applies and checks its own database schema every time it starts. The `db-migrate` service in `docker-compose.yml` runs [`supabase/migrate/migrate.sh`](../migrate/migrate.sh) once Postgres, Auth, Storage and Realtime are healthy, and the API starts only after it succeeds. You do not run SQL files by hand.

## Layout

| Path | What it is |
| --- | --- |
| `2000001_baseline_schema.sql` | Tables, views, functions, sequences and types of the `public`, `private` and `edulog_auth` schemas |
| `2000002_baseline_reference_data.sql` | Built-in roles, permissions, role policies, the RBAC epoch, AI settings and the virtual classroom |
| `2000003_baseline_constraints_and_policies.sql` | Constraints, indexes, triggers and RLS policies |
| `2000004_baseline_privileges.sql` | Grants and default privileges (`anon` gets only `USAGE` on `public`) |
| `2000005_baseline_platform.sql` | EduLog objects on Supabase-owned tables: the `auth.users` trigger, the Storage and Realtime policies, the `authenticator` PostgREST query guard, and the `pg_graphql` drop |
| `schema-manifest.txt` | What the schema must contain once every file is applied; the runner compares the live database with it |
| `legacy/` | Archive of the old chain: `1000189` and `1000190` (the two migrations that followed alpha.12) and [its notes](legacy/CHAIN-HISTORY.md). The runner never applies them |

The baseline is the v2.0.0-alpha.12 chain (`1000001`–`1000188`), `1000189`–`1000190` and the three changes made after them (class sync status, makeup history eligibility, attendance sync for present students), consolidated with `pg_dump`. It produces the same schema as that chain plus those changes; CI checks this on every change.

## What the runner does

The runner records each applied file, with its SHA-256 checksum, in `edulog_meta.schema_migrations`. It handles three cases:

1. **Empty database**: it applies every file in version order, each in its own transaction together with its tracking row.
2. **A database that already has EduLog tables but no tracking table** (v2.0.0-alpha.12 or older): it stops with an error and changes nothing. Nothing upgrades such a database to the baseline; see [Upgrading](#upgrading).
3. **A tracked database**: it applies only the files it has not recorded yet.

After that it compares the live schema with `schema-manifest.txt` and fails on any difference. It also fails if a recorded file has changed or is no longer on disk. A missing file means an older EduLog image is running against a newer database.

Settings, for the `db-migrate` service or when you run the script yourself:

| Variable | Effect |
| --- | --- |
| `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` | Connection (Compose fills them in from `.env`; `PGUSER` comes from `EDULOG_MIGRATE_USER`, default `supabase_admin`). The role must own the objects in `public` or be able to act as their owner. Otherwise the runner stops at once and names the owner |
| `EDULOG_MIGRATE_VERIFY_ONLY=true` | Apply nothing; list pending files and check the schema |
| `EDULOG_MIGRATE_ALLOW_DRIFT=true` | Report schema differences but do not fail. Only for investigating a hand-made change |

If the start-up stops, read the reason with:

```sh
docker compose logs db-migrate
```

## Upgrading

- **A new install, or a database the runner already tracks** (it has `edulog_meta.schema_migrations`): take a backup, pull the new release and start it. The runner applies what is new.
- **A database at v2.0.0-alpha.12 or older cannot be upgraded automatically to this baseline.** The consolidated baseline replaced the chain that such a database was built with, and nothing bridges the two, so the runner refuses it and does not touch it. Choose one:
  - **Move the data into a fresh install (recommended).** Start the new release on an empty database so the runner builds the baseline. Stop the old server, then copy the data across: `pg_dump --data-only` of the `public` schema (and the users in `auth`) from the old database, restored into the new one. The tables are the same as in the alpha.12 chain; only a few function bodies and one index differ.
  - **Keep running the old chain.** Stay on `v2.0.0-alpha.12`, applying its `supabase/migrations/*.sql` (check out that tag and follow its `supabase/migrations/README.md`). Databases older than alpha.12 must in any case first apply the alpha.12 chain. The changes made after it are `legacy/1000189_*`, `legacy/1000190_*` and `2000006_class_sync_status.sql`, `2000007_history_makeup_eligible.sql`, `2000008_attendance_sync_present.sql` from commit `472545d8` (`git show 472545d8:supabase/migrations/<file>`); apply them by hand in that order.
- **A database that already tracked the old baseline files**: the baseline files `2000001`, `2000003` and `2000004` changed when `2000006`–`2000008` were folded in, so the runner reports `changed after it was applied` for them. Recreate that database from a backup of its data in a fresh install, as above. (A database that only ran an earlier alpha with the old files has nothing worth keeping to migrate in place: it was created from a pre-release baseline.)
- **Moving to a new server**: restore the backup on the new server (the roles from `pg_dumpall --roles-only`, then the `pg_dump` of the database) and start the new release there. CI runs exactly this path with seeded data.

The baseline drops `pg_graphql`, which EduLog does not use. If the migration role does not own that extension, the runner prints a warning; run `DROP EXTENSION pg_graphql;` as `supabase_admin`.

## Adding a migration

1. Add `supabase/migrations/2000NNN_short_name.sql` with the next free version above the highest one in the directory. `2000006`–`2000008` were folded into the baseline and are not reused. Do not edit a file that has been released: the runner checks the checksum of every file it has recorded.
2. Write plain SQL without `BEGIN`/`COMMIT`; the runner wraps the file in a transaction. Supabase's default privileges grant new functions and tables to `anon`, `authenticated` and `service_role`. So revoke what a new object should not expose (`REVOKE ... FROM PUBLIC, anon`) and grant only what the API needs. Never grant anything to `anon`, except the PostgREST pre-request guard `edulog_auth.reject_external_oauth()` (`2000009`): anonymous requests run it, and without EXECUTE the Postgres backend crashes. `supabase/tests/baseline_static_test.ts` checks these rules.
3. Apply it to a database and regenerate the manifest from that database:

   ```sh
   psql -At -f supabase/migrate/manifest.sql > supabase/migrations/schema-manifest.txt
   ```

   The manifest lists names, types, function-body hashes, RLS settings and grants. It does not include the server's formatting of SQL, so it stays stable across PostgreSQL versions.
4. Add or update an integration test in `supabase/tests/` and list it in `.github/workflows/database-integration.yml`.

To consolidate again later, `supabase/utils/squash-baseline.sh <chain-dir> [out-dir]` builds a database from a chain and writes the five baseline files. Move the files that were consolidated to `legacy/` only when a release has shipped them.

## Checks in CI

`.github/workflows/database-integration.yml`:

- **migration-and-rls**: bootstraps an empty Postgres, runs the runner twice (the second run must apply nothing), then runs the RLS and RPC integration tests.
- **schema-equivalence** ([`supabase/tests/schema_equivalence.sh`](../tests/schema_equivalence.sh)): compares a fresh baseline database with one built by the alpha.12 chain plus the later changes (applied directly, not by the runner), and checks that the runner refuses the second one. The `pg_dump --schema-only` output, the objects on Supabase tables, the default privileges, the reference data and the manifest must all be identical. It also checks that `schema-manifest.txt` is current.
- **backup-restore-upgrade** ([`supabase/tests/backup_restore_upgrade.sh`](../tests/backup_restore_upgrade.sh)): seeds a baseline database, backs it up, restores it on a new server, lets the runner check it and verifies the seeded rows.

`.github/workflows/api-contract-security.yml` runs the static checks in `supabase/tests/baseline_static_test.ts`.

## Supabase Auth settings outside the database

For authenticated self-service credential changes, configure Supabase Auth to require the current password for password updates. To match the email-change flow's new-address-only confirmation, disable Secure email change. These settings are not part of the database and must be applied in each environment.
