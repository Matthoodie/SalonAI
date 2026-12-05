# L2: approved editions and reading (technical package 1 of 3)

Date: 2026-12-06. Baseline: development / 5187d18.
Status: implementation prepared; local user validation and deployment pending.

## Behavior

Authenticated users can read an approved, effective HR or EN edition by its exact
identifier and version. Both language editions must exist with matching version
and effective date. Seven document groups are supported. Older effective editions
remain readable and are labelled historical. Future editions remain unavailable.
The reader shows version, language and effective date and renders plain text only.
Back navigation restores button focus; closing/changing scope cancels stale reads.
No acceptance controls or public publication endpoint are introduced.

## Migration 45

1796428800000_expand-legal-document-releases expands release document types and
adds an immutable publication audit. Receipt types remain TERMS and DPA only.
It does not insert releases, publication records or receipts. Existing ledger
immutability remains in place. Rollback refuses populated publication data.
The staging manifest retains the previous 44 entries and appends this migration.
Deploying this code requires migration 45 first; do not start the new local backend
against a 44-migration DEV database. TEST validation precedes DEV and staging.

## Local database command

backend/scripts/legal-release-migrate.js supports --test or --dev, --check or
--apply, and --database NAME. It requires DATABASE_URL supplied by the process,
rejects nonlocal hosts, validates all 45 migration hashes and exact history 44/45,
checks the actual database name and serializes application with the migrator lock.
Only the pending 45th migration is allowed. No seed, reset or down is supported.
Use .env.test only for TEST; never substitute .env in the TEST workflow.
A pre-existing DATABASE_URL environment variable takes precedence over --env-file;
the provided TEST script rejects it to prevent accidental target substitution.

## Future operator publication (not part of this installation)

backend/scripts/legal-release.js --help describes the operator command.
--check --bundle FILE validates a UTF-8 JSON bundle offline without DB access.
--publish additionally requires the exact source SHA256 and explicit DB name.
Publishing is limited to loopback salonai_dev in APP_ENV=development or validated
Render-internal zrihtan_staging with APP_ENV=staging and RENDER=true.
No production target is supported by this package.

Bundle schema_version is 1. provider requires registered_name, registration_id,
registered_address, country=HR and contact_email. approval requires status=approved,
reviewed_at (UTC ISO milliseconds) and review_reference. documents contains complete
HR/EN pairs with id, version, language, effective_at, content_format=plain_text,
content_text and content_sha256. Version is numeric major.minor[.patch]. Content
hash is SHA256 of exact UTF-8 text with LF endings. Changed existing editions,
non-increasing versions/effective dates and incomplete language pairs are rejected.
All inserts and the immutable audit record share one transaction. Repeating the
same bundle is idempotent. No acceptance receipts are created by publication.

Validation checks structure and operator-supplied approval, not legal adequacy or
actual business registration. The operator must independently verify provider
identity, complete final texts and obtain appropriate review before publication.
Hoodie Media remains an unregistered proposed identity according to the last
confirmed decision. No approved release bundle is supplied or auto-published.
Synthetic provider data exists only in isolated automated test fixtures.
Existing 14 drafts remain drafts; all seven cards remain 'in preparation' until
an actual reviewed edition is explicitly published. acceptance_enabled stays false.

## Verification performed in preparation

- 63 isolated backend tests passed (existing document API + publication + CLI guards).
- 46 PostgreSQL tests passed (33 existing ledger + 13 new publication/reading).
- Real PostgreSQL 18.6 migration 44 -> 45, repeat zero and empty down/up passed.
- 424 frontend tests passed; frontend build passed.
- DOM checks: HR/EN, plain-text escaping, historical label, heading/back focus,
  cancellation, stale reply and error state; no acceptance controls.
- Installer baseline, dirty-worktree and tamper guards tested separately.

Full backend regression must run on the user's local TEST database after install.
No claim is made here that the full backend suite ran in the package workspace.

## Next

After TEST results: DEV migration, local review, explicit commit/push, backend
Render deployment before frontend and staging verification. Then package 2:
explicit acceptance API/UI linked to an exact edition. Package 3: integrated L2
regression and acceptance. Actual activation still depends on final provider/texts.
