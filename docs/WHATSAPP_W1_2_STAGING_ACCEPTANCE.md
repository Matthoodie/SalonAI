# W1.2 staging inbound acceptance

Date: 2026-12-08
Status: Staging inbound receipt and durable persistence accepted.
Source commit: 5b4f278eb1a4bcfcc72ff56757d5ec28726a0144

## Confirmed evidence

Evidence consists of operator-provided terminal outputs and Meta
dashboard observations.

- Staging has 46 applied migrations with none pending.
- WhatsApp mode is receive-only.
- Verification and durable receiving are enabled.
- Outbound sending remains disabled.
- Meta callback verification completed.
- The messages webhook field is subscribed.
- Active inbox binding belongs to salon 1.
- Binding account and phone identifiers match backend configuration.
- Access token inspection confirmed the intended Meta App ID.
- The intended app subscription was added to the test WhatsApp account.
- The existing app subscription was preserved.
- A subsequent real test message reached zrihtan_staging.
- Total inbox events at the acceptance check: 1.
- Matching test messages: 1.
- Matching test messages belonging to salon 1: 1.
- Event ID: 1.
- Event kind: message.
- Event state: pending.
- Received at: 2026-12-08T19:15:06.661Z.
- Read-only database verification exited with code 0.

## Resolved integration issues

Callback verification initially rejected additional query parameters.
Validation now tolerates extra parameters while retaining required
parameter uniqueness, token validation and challenge validation.

The test WhatsApp account initially did not list the intended app
subscription. After adding it, a real message reached the staging inbox.

## Acceptance boundaries

- This verifies receipt and persistence of one real staging test message.
- Duplicate delivery was not separately demonstrated on staging.
- Local tests cover transactional inbox deduplication.
- The event remains pending; business processing is not yet demonstrated.
- No automatic reply or booking action was performed.
- No production phone number or commercial launch was approved.
- Meta dashboard test success alone was not treated as persistence evidence.
- Diagnostic database commands performed reads only.

## Follow-up

- Prepare controlled processing of pending inbox events.
- Define processing states, retries and failure handling.
- Preserve salon isolation and event idempotency.
- Keep outbound delivery disabled until separately implemented and tested.
- Remove temporary verification diagnostics in a subsequent tested change.

No tokens, phone numbers, message bodies or full webhook payloads
are included in this document.
