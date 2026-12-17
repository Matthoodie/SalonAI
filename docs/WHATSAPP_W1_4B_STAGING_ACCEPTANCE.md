# W1.4B staging review

17 December 2026. Operator report, development baseline ca12c90.

- Staging migration and inspection reported successful.
- All 14 read-only SQL examples matched expectations. STOP, ODJAVA and UNSUBSCRIBE
  matched with the tested casing and whitespace. STOP!, START and Odjava termina did not.
- Normalization, salon separation and invalid-number handling passed.
- Zero opt-out and permission events. Two inbox events and two completed jobs.
- Worker check found no eligible, failed, waiting, busy or expired jobs.
- Receive-only mode, sending disabled. Login, logout and return login worked.

The SQL examples performed no writes. No live STOP delivery or new block was demonstrated
on staging. Review free-text opt-out requests and retention before enabling outbound traffic.
