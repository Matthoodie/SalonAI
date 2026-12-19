export async function up(pgm){
  await pgm.sql(`CREATE UNIQUE INDEX wa_visit_tenant ON appointments(id,salon_id);
  CREATE TABLE wa_booking_receipts(
    salon_id bigint NOT NULL REFERENCES salons(id) ON DELETE RESTRICT,
    request_id uuid NOT NULL,
    fingerprint text NOT NULL CHECK(fingerprint ~ '^[0-9a-f]{64}$'),
    appointment_id bigint NOT NULL UNIQUE,
    FOREIGN KEY(appointment_id,salon_id) REFERENCES appointments(id,salon_id) ON DELETE RESTRICT,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY(salon_id,request_id)
  )`)
}
export async function down(pgm){
  await pgm.sql(`LOCK TABLE wa_booking_receipts IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN IF EXISTS(SELECT 1 FROM wa_booking_receipts) THEN
      RAISE EXCEPTION 'WA_BOOKING_RECEIPTS_PRESENT'; END IF; END $$;
    DROP TABLE wa_booking_receipts; DROP INDEX wa_visit_tenant`)
}
