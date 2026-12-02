# L2 browser storage observations

Observation date: 2026-12-02
Status: Internal technical evidence; not a published cookie policy.
Source baseline reviewed: 22b1ce5.
Evidence: operator browser observations and limited source inspection.

## Landing preview

Origin: https://zrihtan-landing-preview.onrender.com

The operator reported empty Local Storage, Session Storage and
cookies for this origin during the inspected session.

Google-domain cookies were observed separately in DevTools.
Their presence has not been attributed to application code.
This observation is not a universal claim that all visits are cookie-free.

## Staging application

Origin: https://staging.zrihtan.com

The operator confirmed these Local Storage keys after logout:

- __clerk_environment
- clerk_telemetry_throttler
- salonai:appearance:v1:<user-id>
- salonai:language:v1:<user-id>

The appearance and language preferences remained after logout.
The inspected themePreference.js and languagePreference.js use
user-scoped keys and store the selected preferences.

A selected-salon Session Storage key was observed earlier:
salonai:selected-salon:<user-id>.

In the repeated logout test, one Session Storage entry remained.
Its value was reported as 1, but its exact key was not reconfirmed.
A stored selection is not evidence of authorization.

## Cookies and logout

The earlier signed-in inventory included __session and a suffixed
variant. Neither appeared in the supplied earlier post-logout list.

The repeated post-logout test reported five remaining cookies.
Their exact names and domains were not supplied for that run.

The operator confirmed that after logout and refresh:
- the sign-in screen appeared;
- the salon could not be accessed without signing in again.

This is a manual UI observation, not a complete server-side
session-revocation or authorization test.

No cookie values, session tokens or raw browser exports are recorded here.

## Remaining verification

- Inspect the installed Clerk SDK and effective telemetry configuration.
- Do not infer telemetry transmission from a Local Storage key alone.
- The reviewed main.jsx has no explicit ClerkProvider telemetry option;
  this does not establish all build-time or runtime settings.
- Verify retention and cleanup behaviour before final policy wording.
- Repeat the relevant inventory for production Clerk configuration.
- Keep provider identity and other unresolved L2 decisions open.

This document does not approve public launch or close the entire L2 phase.
