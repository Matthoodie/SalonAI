export async function up(pgm) {
  await pgm.sql(`
    CREATE TABLE whatsapp_permission_audit (
      event_id bigint PRIMARY KEY REFERENCES whatsapp_permission_events(id) ON DELETE RESTRICT,
      actor_id bigint NOT NULL CHECK (actor_id > 0),
      actor_role text NOT NULL CHECK (actor_role IN ('owner','admin')),
      expected_event bigint CHECK (expected_event > 0),
      recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
    );
  `)
}
export async function down(pgm) {
  await pgm.sql(`
    LOCK TABLE whatsapp_permission_audit IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN
      IF EXISTS(SELECT 1 FROM whatsapp_permission_audit)
      THEN RAISE EXCEPTION 'WA_AUDIT_DOWN_DENIED'; END IF;
    END $$;
    DROP TABLE whatsapp_permission_audit;
  `)
}
