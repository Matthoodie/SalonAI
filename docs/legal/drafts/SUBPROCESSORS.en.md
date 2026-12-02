# External services — working register

ID: ZRIHTAN-SUBPROCESSORS | Language: en
Version: 0.1 | Created: 2026-12-02 | Effective date: NOT SET
Status: INTERNAL DRAFT — NOT FOR PUBLICATION OR ACCEPTANCE
Professional review: pending. This package does not close L2.

This is a working service register, not an approved final subprocessor list.
Names are brands; exact legal entities are unconfirmed. Determine roles for each flow.
Do not claim every service is a subprocessor or that all processing takes place in the EU.

| Service | Confirmed function/use | Data/flow | Review status |
|---|---|---|---|
| Render | Staging app, PostgreSQL and landing preview hosting | Requests, database, technical logs | Frankfurt database confirmed; other locations/flows and contracts OPEN |
| Clerk | Authentication on a development instance | Account, identity, session | Production setup, terms and retention OPEN |
| OpenAI | Local pricelist recognition; no staging key | Image/PDF, prompt and result | Contracting account, regions and retention OPEN; store:false is insufficient evidence |
| Resend | Controlled DEV support delivery | Address, notification, delivery identifier | Staging/production activation and contract review OPEN |
| Porkbun | Domain and info email forwarding | Registration data and, separately, message content | Separate registration and forwarding; roles/terms OPEN |
| Google/Gmail | Destination for forwarded enquiries | Messages, senders and replies | Personal inbox confirmed; suitability of business arrangement OPEN |
| GitHub | Source code and documentation | Repository and possible development logs | Customer-data storage is not intended; this package did not audit secrets |
| Cloudflare | Technical traces observed in HTTP/cookie inspections | Network/security data | Direct account not confirmed; inspect Render/Clerk chain, do not invent a separate contract |

## Open items for each row

S01: account owner and full contracting entity.
S02: agreement, document version/date and evidence it applies to the actual account.
S03: data, role, storage/processing regions, remote access and transfers.
S04: retention, backups and a demonstrable deletion procedure.
S05: downstream providers and change-notification process.

## Proposed change procedure

Internally record each new service and its flow before activation. Update both languages,
compare terms with existing processing and complete the necessary contract review.
Authorisation, notice to the salon and objection handling remain OPEN in the DPA.
WhatsApp and billing are not active services in this list; add them according to actual W/B-phase decisions.

Usage evidence: ../L2_PROCESSING_EVIDENCE.md. The draft status does not permit public publication.
