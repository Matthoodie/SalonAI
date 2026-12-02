# ZRIHTAN — privacy notice

ID: ZRIHTAN-PRIVACY | Version: 0.1 | Language: en
Draft date: 2026-12-02 | Effective date: NOT SET
Status: INTERNAL DRAFT — NOT FOR PUBLICATION OR ACCEPTANCE
Professional review: not completed. Matching translation: PRIVACY.hr.md.

## 1. Scope and responsible party

This draft describes known landing, staging and support flows and marks unconfirmed
parts of the future service. ZRIHTAN is the product name. Hoodie Media has not been
confirmed as a registered entity, and a planned business does not replace the
identity of the person responsible for current processing.

[OPEN P01/P02: identify the actual controller and contact for each current and
future flow; align with PROVIDER.en.md. Enquiries: info@zrihtan.com.]

Working allocation for the future service: the salon determines the purposes of
its customer records, and the provider processes those data for the salon. Roles
for own contacts, support and security require separate assessment.
[OPEN P03: confirm allocation for each actual flow.]
This text is not a data processing agreement or a substitute for the salon's notice
to its customers.

## 2. Data and purposes

| Flow | Data and purpose | Status |
|---|---|---|
| Landing visit | IP address, time and technical request information may be processed for page delivery and protection | Verify actual Render/CDN logs |
| Enquiry or demo | Sender address, enquiry content and replies, for communication | Forwarding to Gmail confirmed; no automatic newsletter subscription |
| Sign-in | Account identifier, contact, address verification and session, for authentication and access control | Clerk and application backend; exact fields and retention PENDING |
| Salon operations | Memberships, staff, customer details and appointments, for running the salon | Scope depends on entered data and user role |
| Grooming | Pet details, notes, measurements and photographs linked to an owner | Not automatically anonymous; final inventory scope PENDING |
| In-app support | Author, ticket/reply text, status and operator records | Feature development confirmed; final-service retention and access PENDING |
| Support email notification | Recipient address, ticket number and delivery status | Resend confirmed in a controlled DEV test; do not claim automatic production sending is enabled |

These data may originate from the account user, an authorized salon member,
a person sending an enquiry, and authentication and hosting systems.
Do not send sensitive or unnecessary data in support free text.

## 3. Legal bases and required data

[OPEN P03: confirm the purpose and GDPR Article 6 basis for each flow; where
legitimate interest is used, describe the interest and assessment; where consent
is used, define separate collection and withdrawal.]

A B2B label does not determine the basis for employee or customer data.
Blanket consent for all processing is not proposed as a solution.

An email reply requires a reply contact; without it the operator cannot respond.
Sign-in and permissions require account data. [OPEN P04: confirm required and
optional fields, consequences of not providing them and any statutory requirements.]

## 4. Recipients and locations

Known services: Render for hosting; Clerk for authentication; Porkbun for mail
forwarding; Google/Gmail for receiving and handling enquiries; Resend in a controlled
sending test. These are service names, not a verified list of contractual legal
entities or subprocessors. GitHub is used for code; do not put customer data or
secrets in the repository.

[OPEN P05: confirm the contracting entity, role, data, access, agreement/DPA where
applicable, subprocessors and processing locations for each flow.]

Frankfurt for the staging database and Ireland for Resend sending do not prove
that all logs, support and other processing remain in the EU.
[OPEN P06: confirm transfers outside the EEA, applicable safeguards and how to
obtain a copy of them.]

## 5. Retention and deletion

[OPEN P07: define and implement periods or criteria separately for enquiries,
accounts, salon data, support, technical logs, message delivery and backups.]

Signing out does not delete an account or salon. User-account deletion must not
be equated with deleting the entire salon without review. This draft does not
promise immediate deletion of every backup or an already implemented self-service
export/deletion facility.

## 6. Browser storage

In the inspected landing preview session, Local Storage, Session Storage and
cookies for its origin were empty. This is not a claim about all visits or server logs.

Staging contained __clerk_environment and clerk_telemetry_throttler, plus
salonai:appearance:v1:<user-id> and salonai:language:v1:<user-id> for theme and language.
Preferences remained after logout. A salonai:selected-salon:<user-id> key had
previously been observed in Session Storage for the salon selection.

Clerk session/development cookies and Cloudflare __cf_bm / _cfuvid were observed.
The exact production inventory, purposes and lifetimes require confirmation.
Clearing browser storage may remove local preferences and sign the user out,
but does not delete database or inbox records.

ClerkProvider uses telemetry={false}; no matching requests were observed in the
operator's network review filtered by telemetry. This is not a complete network audit.
[OPEN P08: final inventory and decision on managing optional technologies.]

## 7. Requests and rights

Enquiries can be sent to info@zrihtan.com. Subject to applicable conditions,
rights include access, rectification, erasure, restriction, portability and objection;
consent can be withdrawn where it is the processing basis. A complaint may be lodged
with a competent supervisory authority, including Croatia's AZOP: https://azop.hr/.

For customer data held by a salon, the responsible salon must be identified.
The operator must not disclose or delete another salon's data without verification.
Do not send a password or token to establish identity.
[OPEN P09: confirm the responsible person, applicable deadlines, proportionate
identity/authority verification and tested export, deletion and secure-response workflow.]

## 8. Planned features and changes

WhatsApp flows, future AI booking and billing are not confirmed as active by this
draft. Other possible AI features, including price-list recognition, require a
separate inventory; do not claim the project uses no AI at all.
[OPEN P10: confirm whether GDPR Article 22 decision-making/profiling exists;
describe it if applicable.]

Update the relevant notices before activating new flows. Final changes must have
a version, effective date and archive; the user notification procedure is not yet
set. The current date is the draft date, not an effective date.

Source for professional review: GDPR, Articles 6, 12–22, 28 and 44–49:
https://eur-lex.europa.eu/eli/reg/2016/679/oj
