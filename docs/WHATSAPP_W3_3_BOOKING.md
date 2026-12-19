# W3.3 Controlled local appointment booking

Baseline e33efd3e813f5022f746ce51fa30302cb69b8e47. Migration 58 adds booking receipts and a supporting index.
Use the local migration wrapper for TEST first, then DEV. Keep webhook disabled locally.
No webhook integration, public booking route, automatic sending or AI. No staging writes via this CLI.

From backend with a local .env and no inherited DATABASE_URL

    node --env-file=.env scripts/whatsapp-booking-catalog.js --dev --database salonai_dev --salon 1 --check
    node --env-file=.env scripts/whatsapp-booking-catalog.js --dev --database salonai_dev --salon 1 --employees
    node --env-file=.env scripts/whatsapp-booking-catalog.js --dev --database salonai_dev --salon 1 --interactive hr

Use hr or en and optionally append an employee ID after the language.
The preview uses distinct start times. Choose a qualified employee to restrict suggestions.
Preview confirmation produces a proposal only. No slot is held.

For a single deliberate DEV write set W33_CONFIRM to ONE_DEV_BOOKING in the process environment
and replace --interactive with --book-dev. Clear the variable in finally.
Use NE to stop. DA or YES at final confirmation commits one person appointment for one service,
a new synthetic ZRIHTAN W33 TEST client and a receipt together. A conflicting phone blocks the test.
Do not reset receipts. After an uncertain outcome inspect --check and the calendar before taking any action.
The appointment occupies real local calendar time. Cancel through the application if needed.
Cancellation keeps the receipt. The client persists. This exercise cannot be repeated on that salon with an existing receipt.

The transaction checks offer age, current price, duration, names, active salon, qualification and availability.
It locks the employee, uses the appointment service and records the request within the transaction.
Tests cover concurrent confirmation and a competing slot request. Existing sender matching is exercised
with synthetic TEST data only. Real sender authentication and live WhatsApp booking remain outside W3.3.
