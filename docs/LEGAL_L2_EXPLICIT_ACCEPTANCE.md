# L2: explicit acceptance of an exact document edition

Date: 2026-12-06. Baseline: development / bd7b982.
Status: technical implementation; installation and user regression pending.
This is the second of the three remaining technical L2 packages.

## Confirmed previous package

Operator confirmed bd7b9829eeaca75551c9b9d066fb099fc28590de on staging backend,
45 manifest entries, 45 applied migrations, zero pending, check exit code 0.
After frontend deployment instructions, operator confirmed all staging checks work.
Local predecessor results: 1568 backend tests, 424 frontend tests and build passed.
DEV migration 45 and local UI checks passed. There are no published releases in
DEV according to the last supplied output. These are operator-reported results.

## Scope

- Owner-only acceptance of effective, reviewed TERMS and DPA editions.
- Authenticated API uses the resolved user and salon; neither comes from the body.
- Exact version, language and SHA256 of displayed content are required.
- Explicit unchecked checkbox and separate submit action after loading content.
- Database time and an immutable existing ledger receipt record the acceptance.
- Repeated identical request key returns the original receipt and timestamp.
- Changed payload for the same key fails. A new key or language cannot replace
  the acceptance already recorded for the same user, salon, document and version.
- Membership and active user/salon are rechecked in the database transaction.
- Publication and acceptance share an advisory transaction lock. A new edition
  published after reading invalidates a new acceptance of the old edition.
- Replaying a previously completed request remains possible after a new edition,
  provided the actor still has the current owner permission for that salon.
- Back navigation refreshes receipt history and restores document-button focus.
- Interrupted requests require a user retry; the UI reuses the same request ID.
- Stale responses after closing or changing scope are ignored and aborted.

Reading alone does not create acceptance. No prechecked boxes or automatic
acceptance are introduced. A receipt records an explicit action, not proof that
someone read or understood every word. No login/onboarding blocking is added.
Other five document types remain informational and cannot create receipts.

## Default disabled; no activation in this package

Only the exact server environment value LEGAL_ACCEPTANCE_ENABLED=true enables
wiring the new write service. Missing, false or any other value leaves POST
/api/legal/receipts disabled (409) and eligibility disabled. Do not add or enable
this variable during installation or staging verification of this package.
The existing document read/status responses retain their legacy disabled marker;
/api/legal/acceptance-status is the separate authoritative eligibility check.
Publishing an edition does not turn on acceptance. No release is published here.
With today's draft-only database, seven groups stay 'in preparation' and no form
appears, even if a flag were configured accidentally: no approved edition can be read.

Actual activation is a separate release decision after final provider identity,
reviewed texts and explicit approval. The proposed Hoodie Media identity has not
been confirmed registered. This technical package does not change that status,
complete legal review, authorize a public launch or close the entire L2 phase.

## API

GET /api/legal/acceptance-status?document_id=TERMS&version=1.0&language=hr
requires authentication, explicit x-salon-id, current owner role. When enabled,
it validates exact query keys, contract type, both language editions, current
version and archived text hash and reports whether this actor already accepted.
The GET creates no receipt, although enabled validation uses transient DB locks.

POST /api/legal/receipts requires Bearer transport, application/json (4 KiB limit),
explicit x-salon-id and current owner role. Exact JSON keys:
accepted=true, content_sha256, document_id, language, request_id (UUID v4), version.
No query parameters, actor IDs, salon IDs or caller timestamps are accepted.
New receipt returns 201; identical replay returns 200. Conflicts return 409.
Malformed/oversized JSON is sanitized to 400/413. Responses use private,no-store.
The API does not expose SQL, credentials, internal exception messages or other
users' receipts. Existing owner-scoped receipt history remains unchanged.

## Database and environment boundaries

No new migration, dependencies, seed or schema changes. Migration count stays 45.
No changes to backend/.env, frontend/.env or Render variables are included.
No email, WhatsApp, billing, DNS, landing deployment or indexing changes.
Synthetic acceptance tests create temporary schemas only in a local TEST database
and clean them up. No fake documents or receipts are inserted into DEV or staging.
No production flag is enabled by test helpers.

## Preparation verification

- 124 backend unit/API tests passed, including disabled behavior and parser guards.
- 61 real PostgreSQL 18.6 tests passed: existing ledger/publication plus 15 new
  explicit acceptance tests, including concurrency, permissions and stale editions.
- 444 frontend tests and frontend production build passed.
- DOM checks passed for unchecked state, explicit submit, duplicate click, same-key
  network retry, success date, unavailable state, cancellation and HR/EN.
- Integrated DOM/transport check passed for owner-only form after content read,
  authenticated exact-hash POST, receipt history refresh and return focus.
- Existing reader checks passed for content escaping, history label and navigation.
- Installer guards are validated separately before ZIP delivery.

Full backend regression must run on the user's local TEST database after install.
The package workspace results above are not a claim of full application regression.
PowerShell wrappers are supplied for Windows; Node tests ran on Linux here.

## Workflow and next package

Install with INSTALL_VERIFY.ps1; then run TEST_DATABASE.ps1 against .env.test.
No database migration step is needed. Verify local UI in disabled mode.
After results: commit/push, backend staging deployment before frontend, verify
45 migrations and existing disabled behavior. Preserve Auto-Deploy Off.
The third technical L2 package covers combined regression and final acceptance,
including documenting unresolved release/registration/activation prerequisites.
