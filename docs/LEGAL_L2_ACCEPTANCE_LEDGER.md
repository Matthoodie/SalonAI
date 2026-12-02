# L2 — acceptance ledger foundation

Baseline: 8cfe917. Internal technical implementation, 2026-12-02.
This package does not close L2, approve any draft, enable an acceptance endpoint,
or authorize a public launch. No existing runtime imports the new service.

## Implemented

- Empty PostgreSQL archive for approved TERMS/DPA releases and immutable acceptance receipts.
- Canonical LF content with database-checked SHA256, exact version/language and immutable text.
- Both HR/EN releases must exist, agree on effective date, and be effective before a new receipt.
- Service requires an injected verified catalog and a connected pool. The installed real catalog
  still rejects every draft before opening a database connection. No approved release is seeded.
- Actor ID comes from trusted authenticated server context; body cannot supply actor, salon,
  role, hash or timestamp. Future route must supply currentUser.id/currentSalon.id.
- Active user, active salon and active OWNER membership rechecked and locked in the transaction.
  Admin/employee acceptance is deliberately unsupported pending an explicit delegation design.
  Application role checks alone do not prove legal authority to represent a business.
- Explicit accepted=true; informational PRIVACY/COOKIES documents cannot be contractual acceptance.
- Server/DB time, owner role and fixed explicit_checkbox method; no stored IP, UA or email.
- Same request UUID and same actor/salon/payload returns the original receipt/time.
  Reusing a UUID for another payload returns LEGAL_REQUEST_CONFLICT.
  A different UUID or language for an already accepted document/version returns
  LEGAL_VERSION_ALREADY_ACCEPTED; callers must retain the request UUID when retrying.
- Reads limited to the caller's own receipts in a salon where they are an active owner (latest 100).
  No arbitrary receipt ID lookup or cross-user audit UI exists in this package.
- Updates/deletes/truncation refused by ordinary ledger triggers. Referenced user/salon deletion
  is restricted rather than silently deleting evidence. This is not a permanent-retention decision.
  Controlled lawful purge/retention tooling and database-role hardening remain separate work.
- Empty-only down migration refuses to discard releases or receipts.

## Migration and testing

New migration: 1796256000000_create-legal-acceptance-ledger.js.
The staging migration manifest adds only this migration; its original 43 entries are unchanged.
Do not deploy the backend yet: its pre-deploy command would apply the new migration.

Run from backend:

    node --test tests/documentCatalog.test.js tests/legalAcceptance.test.js
    node scripts/legal-catalog-check.js --check
    node --env-file=.env.test --test --test-concurrency=1 tests/legalAcceptance.db.js

The DB suite requires a loopback PostgreSQL URL whose actual database is salonai_regression
or a name with a separated test component. It does not load .env. It creates randomized
legal_test_* schemas, relevant core fixtures and the new migration inside those schemas,
then removes those schemas. It does not migrate public or edit its migration history.
The runner needs CREATE SCHEMA permission. An abrupt killed process can leave a test schema;
do not delete anything outside the exact test schema identified by a later diagnosis.

The fixture uses synthetic approved texts solely inside test schemas. It never approves or
imports the repository's drafts. The concurrent request case uses two real connections.
No external API, mail or payment calls occur. PGlite is not an application dependency.

## Remaining integration

1. Review local PostgreSQL test results and migration compatibility before DEV/staging apply.
2. Implement a reviewed release workflow with archived approved HR/EN content and provider
   identity. Existing draft catalog cannot be activated by an environment variable or DB seed.
3. Connect authenticated routes and owner UI, showing actual approved documents/version and
   deliberate unchecked acceptance, with request UUID retry handling. Test end-to-end.
4. Review release supersession/reacceptance policy, retention and controlled removal. Historical
   accepted versions remain archived; current catalog must determine which versions may be accepted.
5. Keep public publication, unresolved provider details, billing and external-message activation
   outside this technical foundation. Respect planned W0-W3, M1-M2, R1-R2, pilot, B0-B2 order.
