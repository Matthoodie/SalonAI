export async function up(pgm){
  await pgm.sql(`
    CREATE FUNCTION wa_lock_client_number() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.phone_normalized IS NOT NULL THEN
        PERFORM pg_advisory_xact_lock(hashtextextended('wa-client/'||NEW.salon_id::text||'/'||
          ltrim(btrim(NEW.phone_normalized),'+'),0));
      END IF;
      RETURN NEW;
    END $$;
    CREATE TRIGGER wa_number_lock BEFORE INSERT OR UPDATE OF salon_id,phone_normalized
      ON clients FOR EACH ROW EXECUTE FUNCTION wa_lock_client_number();

    ALTER TABLE wa_session_events DROP CONSTRAINT wa_session_events_outcome_check;
    ALTER TABLE wa_session_events ADD CONSTRAINT wa_session_events_outcome_check
      CHECK(outcome IN ('silent','simulated','uncertain','controlled'));
    CREATE TABLE wa_booking_controls(
      salon_id bigint PRIMARY KEY, binding_id bigint NOT NULL, client_id bigint NOT NULL,
      run_id uuid NOT NULL UNIQUE, contact_key bytea NOT NULL CHECK(octet_length(contact_key)=32),
      after_event bigint NOT NULL, challenge text NOT NULL CHECK(challenge ~ '^[0-9]{6}$'),
      started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      expires_at timestamptz NOT NULL DEFAULT clock_timestamp()+interval '10 minutes',
      enabled boolean NOT NULL DEFAULT false,
      UNIQUE(run_id,binding_id,salon_id),
      FOREIGN KEY(binding_id,salon_id) REFERENCES whatsapp_inbox_bindings(id,salon_id),
      FOREIGN KEY(client_id,salon_id) REFERENCES clients(id,salon_id)
    );
    CREATE TABLE wa_booking_replies(
      event_id bigint PRIMARY KEY REFERENCES wa_session_events(event_id),
      run_id uuid NOT NULL, binding_id bigint NOT NULL, salon_id bigint NOT NULL,
      turn smallint NOT NULL CHECK(turn BETWEEN 1 AND 6),
      booked boolean NOT NULL,
      terminal boolean NOT NULL,
      state text NOT NULL DEFAULT 'unknown' CHECK(state IN ('unknown','accepted','rejected')),
      provider_id text UNIQUE,
      reserved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      UNIQUE(run_id,turn),
      CHECK((state='accepted')=(provider_id IS NOT NULL)),
      FOREIGN KEY(event_id,binding_id,salon_id) REFERENCES whatsapp_inbox_events(id,binding_id,salon_id),
      FOREIGN KEY(run_id,binding_id,salon_id) REFERENCES wa_booking_controls(run_id,binding_id,salon_id)
    );
    CREATE UNIQUE INDEX wa_control_one_booking ON wa_booking_replies(run_id) WHERE booked;
  `)
}
export async function down(pgm){
  await pgm.sql(`LOCK TABLE wa_booking_controls,wa_booking_replies IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN IF EXISTS(SELECT FROM wa_booking_controls)
      THEN RAISE EXCEPTION 'CONTROL_HISTORY_PRESENT'; END IF; END $$;
    DROP TABLE wa_booking_replies,wa_booking_controls;
    ALTER TABLE wa_session_events DROP CONSTRAINT wa_session_events_outcome_check;
    ALTER TABLE wa_session_events ADD CONSTRAINT wa_session_events_outcome_check
      CHECK(outcome IN ('silent','simulated','uncertain'));
    DROP TRIGGER wa_number_lock ON clients;
    DROP FUNCTION wa_lock_client_number()`)
}
