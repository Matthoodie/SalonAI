export async function up(pgm) {
  await pgm.sql(`
    ALTER TABLE whatsapp_inbox_events ADD CONSTRAINT whatsapp_event_processing_identity UNIQUE(id,binding_id,salon_id);
    CREATE TABLE whatsapp_processing_jobs (
      id bigserial PRIMARY KEY,
      event_id bigint NOT NULL,
      binding_id bigint NOT NULL,
      salon_id bigint NOT NULL,
      stage text NOT NULL DEFAULT 'classify-v1' CHECK(stage='classify-v1'),
      state text NOT NULL DEFAULT 'ready' CHECK(state IN ('ready','processing','retry','done','failed')),
      attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 3),
      lease_token uuid,
      lease_until timestamptz,
      next_attempt_at timestamptz NOT NULL DEFAULT now(),
      outcome text CHECK(outcome IN ('text_ready','status_recorded','manual_review')),
      last_error text CHECK(last_error IN ('worker_failed','lease_expired')),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      finished_at timestamptz,
      UNIQUE(event_id,stage),
      FOREIGN KEY(event_id,binding_id,salon_id) REFERENCES whatsapp_inbox_events(id,binding_id,salon_id) ON DELETE RESTRICT,
      CHECK((state='processing' AND lease_token IS NOT NULL AND lease_until IS NOT NULL AND attempts>0)
         OR (state<>'processing' AND lease_token IS NULL AND lease_until IS NULL)),
      CHECK((state='done' AND outcome IS NOT NULL) OR (state<>'done' AND outcome IS NULL)),
      CHECK((state IN ('done','failed') AND finished_at IS NOT NULL) OR (state NOT IN ('done','failed') AND finished_at IS NULL)),
      CHECK(state<>'failed' OR attempts=3)
    );
    CREATE INDEX whatsapp_processing_salon ON whatsapp_processing_jobs(salon_id,state,next_attempt_at,id);
  `)
}
export async function down(pgm) {
  await pgm.sql(`DO $$ BEGIN
    IF EXISTS(SELECT 1 FROM whatsapp_processing_jobs) THEN RAISE EXCEPTION 'WHATSAPP_PROCESSING_DOWN_DENIED'; END IF;
    END $$;
    DROP TABLE whatsapp_processing_jobs;
    ALTER TABLE whatsapp_inbox_events DROP CONSTRAINT whatsapp_event_processing_identity;`)
}
