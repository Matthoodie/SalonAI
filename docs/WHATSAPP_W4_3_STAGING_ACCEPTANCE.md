# W4.3 - WhatsApp Controlled Booking Staging Acceptance

Acceptance date: 2026-12-20

## Status

VERIFIED - Controlled staging integration acceptance.

## Source baseline

- Branch: development
- Commit: 2d1501c531f09e687d6af4b42d05a3f3012d5717
- Database: zrihtan_staging
- Salon ID: 1
- Database migrations: 62
- Local and GitHub baseline synchronized.
- Working tree clean before documentation.

## Retry preflight

- Checks passed: 20/20
- Failed checks: 0
- Ready for retry: true
- Previous replies: 4
- Previous bookings: 0
- Meta read requests: 3
- Database writes: 0
- Messages sent: 0
- Booking actions: 0

## Controlled booking acceptance

- Accepted conversation turns: 3
- Final conversation state: finished
- Booking actions: 1
- Process exit code: 0
- Appointment visible in staging calendar: user confirmed

## Final cumulative control results

- Runs: 2
- Replies: 7
- Accepted replies: 7
- Delivered replies: 7
- Bookings: 1
- Uncertain replies: 0
- Rejected replies: 0
- Failed deliveries: 0
- Number lock: enabled
- Armed: false

## Durable conversation results

- Sessions: 2
- Events: 7
- Uncertain events: 0
- Automatic sending: false

## Outbox

- Total: 0
- Queued: 0
- Due: 0
- Cancelled: 0

## Final configuration

- Mode: receive-only
- Webhook verification: enabled
- Durable receiving: enabled
- Sending: disabled
- Temporary shell variables removed.

## Final inspection side effects

- Database writes: 0
- Messages sent: 0
- Booking actions: 0
- AI calls: 0

## Acceptance boundaries

This document records the successful controlled staging
booking and final read-only inspection.

It does not authorize unrestricted production sending,
unattended production booking, or commercial activation.

Production credentials, operational readiness, applicable
Meta approvals and activation controls remain subject to
the existing R1/R2 acceptance criteria.

Existing staging evidence is retained.

No access tokens, phone numbers, private message contents
or temporary confirmation codes are included.

## Roadmap continuation

W4.3 controlled staging acceptance is complete.

Next phase: M1 - Mobile usability.

Remaining roadmap:

M1 -> M2 -> R1 -> R2 -> PILOT -> B0 -> B1 -> B2 -> V1

No additional W4 or W5 development phase is introduced.
