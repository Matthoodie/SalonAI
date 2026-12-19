export async function up(pgm){
  await pgm.sql(`CREATE TABLE wa_booking_pilot_turns(
    salon_id bigint NOT NULL, binding_id bigint NOT NULL, event_id bigint NOT NULL UNIQUE,
    turn smallint NOT NULL CHECK(turn BETWEEN 1 AND 6),
    run_id uuid NOT NULL,
    state text NOT NULL DEFAULT 'unknown' CHECK(state IN ('unknown','accepted','rejected','silent')),
    provider_id text UNIQUE CHECK(length(provider_id) BETWEEN 7 AND 512),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY(salon_id,turn),
    CHECK ((state='accepted')=(provider_id IS NOT NULL)),
    FOREIGN KEY(event_id,binding_id,salon_id)
      REFERENCES whatsapp_inbox_events(id,binding_id,salon_id) ON DELETE RESTRICT
  )`)
}
export async function down(pgm){
  await pgm.sql(`LOCK TABLE wa_booking_pilot_turns IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN IF EXISTS(SELECT 1 FROM wa_booking_pilot_turns)
    THEN RAISE EXCEPTION 'PILOT_HAS_HISTORY'; END IF; END $$;
    DROP TABLE wa_booking_pilot_turns`)
}
