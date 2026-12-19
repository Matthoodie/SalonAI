export async function up(pgm){
  await pgm.sql(`
    CREATE TABLE wa_sessions(
      id uuid PRIMARY KEY,
      salon_id bigint NOT NULL, binding_id bigint NOT NULL, contact_key bytea NOT NULL,
      state text NOT NULL CHECK(state IN ('open','closed','expired','confirmed','uncertain')),
      snapshot jsonb,
      turns smallint NOT NULL CHECK(turns BETWEEN 1 AND 6),
      expires_at timestamptz NOT NULL,
      UNIQUE(id,binding_id,salon_id),
      FOREIGN KEY(binding_id,salon_id) REFERENCES whatsapp_inbox_bindings(id,salon_id),
      CHECK((state='open')=(snapshot IS NOT NULL)),
      CHECK(state<>'open' OR turns<6)
    );
    CREATE UNIQUE INDEX wa_session_active ON wa_sessions(salon_id,binding_id,contact_key)
      WHERE state='open';
    CREATE INDEX wa_session_timeout ON wa_sessions(salon_id,binding_id,expires_at) WHERE state='open';
    CREATE TABLE wa_session_events(
      event_id bigint PRIMARY KEY, binding_id bigint NOT NULL, salon_id bigint NOT NULL,
      session_id uuid, contact_key bytea, provider_time bigint,
      outcome text NOT NULL CHECK(outcome IN ('silent','simulated','uncertain')),
      created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      FOREIGN KEY(event_id,binding_id,salon_id) REFERENCES whatsapp_inbox_events(id,binding_id,salon_id),
      FOREIGN KEY(session_id,binding_id,salon_id) REFERENCES wa_sessions(id,binding_id,salon_id)
    );
    CREATE INDEX wa_session_history ON wa_session_events(salon_id,binding_id,contact_key,event_id DESC);
  `)
}
export async function down(pgm){
  await pgm.sql(`LOCK TABLE wa_session_events,wa_sessions IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN IF EXISTS(SELECT FROM wa_sessions) OR EXISTS(SELECT FROM wa_session_events)
    THEN RAISE EXCEPTION 'SESSION_HISTORY_PRESENT'; END IF; END $$;
    DROP TABLE wa_session_events,wa_sessions`)
}
