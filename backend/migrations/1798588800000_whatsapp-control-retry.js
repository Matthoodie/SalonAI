export async function up(pgm){
  await pgm.sql(`
    ALTER TABLE wa_booking_controls
      DROP CONSTRAINT wa_booking_controls_pkey,
      ADD COLUMN attempt smallint NOT NULL DEFAULT 1 CHECK(attempt IN (1,2)),
      ADD PRIMARY KEY(salon_id,attempt);
    CREATE UNIQUE INDEX wa_control_enabled ON wa_booking_controls(salon_id) WHERE enabled;
    ALTER TABLE wa_booking_replies ADD COLUMN accepted_at timestamptz;
    CREATE UNIQUE INDEX wa_control_one_per_salon ON wa_booking_replies(salon_id) WHERE booked;
  `)
}
export async function down(pgm){
  await pgm.sql(`
    LOCK TABLE wa_booking_controls,wa_booking_replies IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN IF EXISTS(SELECT FROM wa_booking_controls WHERE attempt=2)
      OR EXISTS(SELECT FROM wa_booking_replies WHERE accepted_at IS NOT NULL)
      THEN RAISE EXCEPTION 'RETRY_HISTORY_PRESENT'; END IF; END $$;
    DROP INDEX wa_control_one_per_salon;
    ALTER TABLE wa_booking_replies DROP COLUMN accepted_at;
    DROP INDEX wa_control_enabled;
    ALTER TABLE wa_booking_controls DROP CONSTRAINT wa_booking_controls_pkey,
      DROP COLUMN attempt, ADD PRIMARY KEY(salon_id);
  `)
}
