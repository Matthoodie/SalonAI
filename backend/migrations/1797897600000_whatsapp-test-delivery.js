export async function up(pgm){
  await pgm.sql(`
    CREATE TABLE whatsapp_test_delivery (
      slot boolean PRIMARY KEY DEFAULT true CHECK (slot),
      salon_id bigint NOT NULL, binding_id bigint NOT NULL, event_id bigint NOT NULL,
      reserved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      state text NOT NULL DEFAULT 'unknown' CHECK (state IN ('unknown','accepted','rejected','blocked')),
      provider_id text CHECK (length(provider_id) BETWEEN 7 AND 512),
      http_status int CHECK (http_status BETWEEN 100 AND 599),
      finished_at timestamptz,
      CHECK ((state='accepted')=(provider_id IS NOT NULL)),
      CHECK (state<>'accepted' OR (http_status IS NOT NULL AND http_status BETWEEN 200 AND 299)),
      CHECK (state<>'rejected' OR (http_status IS NOT NULL AND http_status BETWEEN 400 AND 499)),
      CHECK (state='unknown' OR finished_at IS NOT NULL),
      FOREIGN KEY (event_id,binding_id,salon_id)
        REFERENCES whatsapp_inbox_events(id,binding_id,salon_id) ON DELETE RESTRICT
    );
  `)
}
export async function down(pgm){
  await pgm.sql(`
    LOCK TABLE whatsapp_test_delivery IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN
      IF EXISTS(SELECT 1 FROM whatsapp_test_delivery) THEN RAISE EXCEPTION 'WA_TEST_DELIVERY_NOT_EMPTY'; END IF;
    END $$;
    DROP TABLE whatsapp_test_delivery;
  `)
}
