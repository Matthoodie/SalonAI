# Cookies and browser storage — working draft

ID: ZRIHTAN-COOKIES | Language: en
Version: 0.1 | Created: 2026-12-02 | Effective date: NOT SET
Status: INTERNAL DRAFT — NOT FOR PUBLICATION OR ACCEPTANCE
Professional review: pending. Proposed wording is not an active contract.

## 1. Observation scope

Landing preview and staging application were inspected separately. Observations are limited to
operator-reported sessions on 2026-12-02, not every visit or a production audit.
For the landing preview origin, the operator reported empty Local Storage, Session Storage and cookies.
Separately observed Google cookies were not attributed to landing code.
Hosting requests may generate server logs even when browser storage is empty.

## 2. Staging inventory

| Technology / name | Purpose or observation | Duration / evidence limit |
|---|---|---|
| Local Storage: salonai:appearance:v1:<user-id> | Selected theme | Remained after logout; reviewed helper has no expiry mechanism |
| Local Storage: salonai:language:v1:<user-id> | Selected language | Remained after logout; reviewed helper has no expiry mechanism |
| Local Storage: __clerk_environment | Clerk entry; exact internal purpose under review | Retention and production behaviour OPEN |
| Local Storage: clerk_telemetry_throttler | Previously observed entry associated with Clerk telemetry | Presence is not proof of transmission; cleanup/retention OPEN |
| Session Storage: salonai:selected-salon:<user-id> | Previously observed salon selection | One entry remained after logout; final key not reconfirmed. Tab restoration may affect duration |
| Cookies: __session and variants | Previously observed while signed in | Absent from the earlier post-logout list; final production session lifetime OPEN |
| Cookies: __clerk_db_jwt and variants | Observed on staging with a Clerk development instance | Do not copy this as the final production inventory |
| Cookies: __client_uat and variants | Clerk entry observed on zrihtan.com | Exact purpose, lifetime and classification depend on configuration and remain OPEN |
| Cookies: __cf_bm / _cfuvid | Observed on Clerk-related domains | Exact necessity, purpose and lifetime in the final configuration OPEN |

Cookie values, tokens and actual user identifiers are not published.
A stored salon selection is not authorisation; the backend checks access separately.

## 3. Telemetry — update to the earlier report

Reviewed frontend/src/main.jsx at commit 4eb92b7 sets telemetry={false} on ClerkProvider.
This updates the earlier statement in L2_BROWSER_STORAGE_OBSERVATIONS.md that no explicit setting existed.
After the change, the operator observed no requests under the telemetry filter during sign-in and navigation.
This is limited evidence, not proof of the absence of all other network requests or differently named telemetry.

## 4. Managing storage

Theme and language can be changed in the app. Their reviewed helpers set no expiry period.
Clearing site data in the browser may remove preferences and sign the user out;
it does not automatically delete the account or server-side salon data. Signing out is not claimed to remove every entry.
C01 OPEN: decide retention/cleanup of persistent preferences and verify implementation.
C02 OPEN: final domains, purposes and durations with production Clerk configuration.

## 5. Optional-technology decision

Do not label all entries necessary merely because an SDK creates them.
Under AZOP guidance, necessity depends on the requested service; non-essential technologies
requiring consent must not activate beforehand. Acceptance and rejection should be equally easy.
C03 OPEN: classify persistent preferences and other entries and implement choice/consent if required.
This package adds no banner, analytics, marketing tags or optional integrations.
Source: https://azop.hr/kolacici-gdpr/ and https://azop.hr/obrada-osobnih-podataka-kolacici/

## 6. Before publication

C04 OPEN: compare the final inventory against the deployed build and upload/external-content flows.
Provider information remains in PROVIDER.en.md; questions can be sent to info@zrihtan.com.
Statements must match the actual release and both languages must cover the same scope.
