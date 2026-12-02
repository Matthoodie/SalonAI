# L2 — offline document catalog

Baseline: ccd9146. Date: 2026-12-02. Scope: technical preparation, not publication or legal approval.

## What this implements

- Fourteen existing HR/EN draft documents are registered by ID, version, path and SHA256.
- LF/CRLF are canonicalised before hashing; BOM, isolated CR and NUL are rejected. No text trimming.
- Every document requires its counterpart with the same version; duplicate/unknown entries fail closed.
- The loader reads only fixed repository paths, rejects symlinks, invalid UTF-8 and oversized files.
- Loaded entries are immutable snapshots. Changes to source input objects cannot activate acceptance.
- Version 1 accepts only internal drafts. Every requireAcceptableDocument call for a known draft
  throws LEGAL_DRAFT_NOT_ACCEPTABLE. Unknown versions/documents also fail.
- Editing status to approved, setting an effective date or changing the review flag is rejected.

## Commands from backend

    node --test tests/documentCatalog.test.js
    node scripts/legal-catalog-check.js --check

Expected check: 14 documents, 7 language pairs, 14 drafts, acceptance_enabled=false.
This is a successful integrity check, not an error and not readiness for contract acceptance.
No npm installation, dotenv, DB, network, migration, HTTP route or acceptance write is used.
The script resolves the repository from its own path, not the terminal's cwd.
Render's backend-only checkout may not include docs/: run this check in the full LOCAL repository.
Do not add it to the Render build or start command.

## Files

- backend/src/legal/documentCatalog.json: versioned hash registry.
- backend/src/legal/documentCatalog.js: pure validator and draft rejection.
- backend/src/legal/documentCatalogFiles.js: bounded local file loader.
- backend/scripts/legal-catalog-check.js: offline command.
- backend/tests/documentCatalog.test.js: unit, file and CLI tests.

## Limits and next integration

The module is intentionally not imported by the application yet. It does not authenticate users,
record acceptance, provide approved releases, create a DB table or render public legal pages.
It is not a cryptographic signature: someone able to edit both content and manifest can change hashes.
Git review and future approved-release controls must protect that boundary.
The current reviewed draft hash is an integrity reference, not a professional-review certificate.

Next implementation: examine existing migration, identity, membership and transaction patterns;
introduce durable version/acceptance storage and tests for tenant isolation and idempotence.
Add an approved-release transition only with explicit release metadata and reviewed content.
No arbitrary client status/date/hash should be trusted. Draft content must remain unacceptable.
Acceptance records need server identity/time, salon authority where applicable and immutable document reference.
Privacy notice and optional consent remain separate from contract acceptance.

No existing application or legal draft is modified. Roadmap order and unresolved provider decisions remain unchanged.
