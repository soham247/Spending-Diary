# Retire expense descriptions: production rollout

## Recorded production status

Migrations 0007–0009 completed and were verified in production on November 16,
2026 at 20:05 IST (14:35 UTC). The earlier isolated restore verified the
backup before the production migration. The execution record ends after
database verification. App promotion and traffic reopening are unverified.

Before operating on production, verify the current migration journal, schema,
deployed version, and traffic gate. When the journal and schema confirm
0007–0009, continue with app cutover or confirm it already happened. Do not
rerun the migration or manually reapply the backfill.

## Execution record

- Production matched migrations 0000-0006 before release. Stored migration hashes
  matched the local SQL after normalizing Windows line endings; no migration
  content drift was found.
- Captured an encrypted backup of the complete application schemas, `public`
  and `drizzle`, including credentials and migration history. This does not
  back up Supabase-managed schemas outside the application.
- Restored the archive into a disposable, isolated PostgreSQL 17 database and
  compared every row in all 22 public tables before proceeding. Comparisons
  ignore row ordering because database collations can differ.
- Backup directory, local and excluded from Git:
  `.postman/local/production-backups/2026-11-16T14-34-47-214Z-ba431d/`.
  `application.dump.dpapi` is the encrypted archive;
  `baseline.json.dpapi` contains the encrypted comparison baseline;
  `metadata.json` and `result.json` record verification and execution results.
  Windows DPAPI CurrentUser encryption requires the same Windows user profile
  for recovery. Preserve that recovery capability with the backup.
- The Docker backup client used a temporary loopback-only relay to the same
  direct endpoint because Docker could not reach its IPv6 address. No pooled
  connection was used. The relay and isolated restore container were stopped.
- Applied 0007-0009 with Drizzle, then verified all three migration journal
  entries and their file hashes.
- Verified all 14 expenses, including the 2 soft-deleted expenses: merged notes
  exactly match the baseline, versions increased once, and other expense
  fields are unchanged. The description column is absent and the nullable
  category-preferences column is present.
- Compared all 22 public tables against their expected post-migration state.
  Participants, ledger entries, settlements and balances are unchanged; both
  deferred balance constraint triggers remain enabled.

## Release contents

Deploy the category-first app together with these ordered migrations:

1. `0007_expense_description_to_notes.sql` preserves each description followed by
   existing notes, separated by a blank line. It includes soft-deleted expenses
   and increments each expense version once to reject stale edits.
2. `0008_retire_expense_description.sql` drops the description column.
3. `0009_category_preferences.sql` adds nullable private category preferences on users.
   Deploy the minimal picker with these migrations; preserve all old category labels.

Details maps to `expenses.notes` and supports 4,000 characters. Category supplies
the display title. Historical activity snapshots stay intact. Amounts, dates,
participants, ledger entries, settlements and balances are not changed.

The old app requires description; the new app cannot create expenses while the
old NOT NULL description column remains. Neither app/database mismatch is a
supported serving state. Use the maintenance-window sequence below, rather than
the general README instruction to migrate while the old app continues serving.

## Pre-migration checklist for an unmigrated database

The checklist and migration steps below record the procedure used before
production migration. Use those steps for rehearsal on an isolated database.

- Pin the exact reviewed commit and its migrations. Keep the previous deployment
  and its matching database recovery procedure available.
- Compare the target's migration journal with `drizzle/meta/_journal.json` and
  the migration file hashes. The pre-migration baseline is `0006`. Stop and
  reconcile any missing, modified, partial or later migrations.
- Run `npm.cmd run verify` and the browser checks against isolated fixtures.
  Rehearse migration and recovery on an isolated copy of the pre-release schema.
  The existing migration regression test covers null/empty notes, both fields,
  whitespace, maximum former field lengths and soft-deleted expenses.
- Build and stage the exact new app artifact with the intended production
  configuration, without exposing it to production traffic or using production
  for preview tests. Test the flow against a separate migrated database first.
- Arrange a maintenance gate covering every app/API entry point, old deployment
  URLs and background jobs. This repository has no built-in maintenance switch;
  verify the chosen hosting/access controls before scheduling the window. If a
  complete gate is unavailable, stop and prepare an expand/contract release
  instead of running this destructive migration under traffic.
- Arrange an access-controlled, encrypted full database backup and a verified
  restore procedure. Keep it outside Git and retain the original description,
  notes, version and migration journal. Never print credentials or expense text
  into deployment logs. A database backup includes sensitive auth data too.

## Migration procedure and app cutover

1. Close the traffic gate. Pause cron/background callers and drain in-flight
   requests and database transactions. Confirm old browser tabs and direct
   deployment URLs cannot reach mutation endpoints. Ask users to refresh when
   service resumes; versions alone do not make the old client compatible.
2. Take the final backup after writes stop, using the direct connection. Record
   its secure location, timestamp and restoration instructions. For an operator
   with an existing PostgreSQL service profile pointing to the direct endpoint:

   ```powershell
   pg_dump --dbname="service=spending_diary_release" --format=custom --file="<secure backup path>"
   ```

   Inspect the archive with `pg_restore --list` and verify it restores into a
   separate database. Do not rely solely on the command's exit code or on a
   provider backup whose restore availability has not been checked.

3. Capture a private baseline keyed by expense ID: expected merged notes,
   version + 1 and all other expense fields. Also retain exact comparisons for
   participants, ledger entries, settlements and balances. Record row counts,
   including deleted expenses. Check for expected merged notes longer than
   4,000 characters and for versions that would overflow the integer column;
   resolve either before proceeding, without truncating data.
4. For an unmigrated target confirmed at `0006`, load its reviewed direct
   connection as `DIRECT_URL`. Confirm the database identity and direct
   endpoint without printing the connection string. Use one migration runner:

   ```powershell
   npm.cmd run db:migrate
   ```

   Production execution requires the release go-ahead. Do not use the pooled runtime
   URL, `drizzle-kit push`, individual pasted migration statements or hand-edited
   journal entries. The installed Drizzle PostgreSQL migrator executes pending
   migrations and their journal inserts in one transaction.

5. While traffic stays closed, verify all three new journal entries and the absent
   description column. Compare every migrated expense against the private
   baseline: merged notes match exactly, versions increased once, and all other
   expense fields and the financial tables are unchanged. Confirm both deferred
   balance constraint triggers remain enabled. Stop on any mismatch.
6. Promote the staged new app to production. Keep the gate closed until it is
   serving the new artifact; do not route traffic back to the old app against
   the migrated database. Check logs and read-only expense, deleted-history,
   group, friend and invite views through restricted operator access.
7. Reopen traffic only after schema and app checks pass. Resume jobs, refresh
   clients and verify category-only creation plus optional Details with the
   next explicitly approved real expense. Do not create disposable financial
   records in production or run the fixture API/browser suites against it.
   Watch validation failures, version conflicts and server errors.

## Read-only database checks

Run through an authorized direct connection. These are partial checks; the
private row-by-row baseline comparison remains required.

```sql
SELECT current_database();

SELECT id, hash, created_at
FROM drizzle.__drizzle_migrations
ORDER BY created_at DESC
LIMIT 4;

SELECT column_name, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'expenses'
  AND column_name IN ('description', 'notes');

SELECT column_name, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'users'
  AND column_name = 'category_preferences';

SELECT count(*) AS expense_count,
       count(*) FILTER (WHERE deleted_at IS NOT NULL) AS deleted_count,
       max(length(notes)) AS longest_notes
FROM public.expenses;

SELECT tgname, tgenabled, tgdeferrable, tginitdeferred
FROM pg_trigger
WHERE tgrelid IN ('public.expenses'::regclass,
                  'public.expense_participants'::regclass)
  AND tgname IN ('trg_participants_balance_check',
                 'trg_expenses_balance_check');
```

Expect `notes` as the only matching expense column, a nullable
`users.category_preferences` column, and two enabled, deferrable, initially
deferred balance triggers. Inspect their definitions against the reviewed
trigger migration too.

## Recovery

- If migration fails, keep the gate closed. Check the actual schema and journal
  before retrying; a disconnected client may not know whether commit succeeded.
  The migrator journal prevents a committed backfill from being applied twice.
- Before traffic reopens, a failed app cutover can recover by restoring the
  final backup into an isolated replacement database, verifying it matches the
  old schema and baseline, and routing the previous app to that restored
  database under the maintenance gate. Restore the full schema/data/journal as
  a consistent set. Do not disable triggers or hard-delete financial records.
- Do not attempt to recover original fields by splitting notes on blank lines:
  both original fields may already contain them. Do not merely redeploy the old
  app after the column drop.
- After production writes resume, keep all new records and prefer a forward
  fix. Restoring the pre-window backup would lose those writes and requires a
  separately reviewed reconciliation and recovery plan.

## Evidence and remaining release work

Local validation from implementation: 303 unit/integration tests passed,
including the migration and balance-trigger tests; typecheck, ESLint, production
build and Drizzle generation/check passed. Postman reported 164 requests and
403 assertions with zero failures (`Postman exit code: 0.`). The full browser suite
passed 56 scenarios. After the final category-picker polish, all three category
scenarios passed on targeted rerun, including 64-character shortcut wrapping.

The execution record covers the encrypted backup, isolated restore, production
migration and post-migration row comparisons. The user confirmed maintenance was
active during execution. Verify current hosting and traffic status separately.
