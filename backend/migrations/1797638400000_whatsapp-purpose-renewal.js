export async function up(pgm) {
  await pgm.sql(`
    ALTER TABLE whatsapp_permission_events ADD COLUMN renewal_scope text
      CHECK (renewal_scope IS NULL OR (renewal_scope ~ '^[0-9a-f]{64}$'
        AND decision='granted' AND source='signed_form'));
    CREATE UNIQUE INDEX wa_renewal_evidence ON whatsapp_permission_events(salon_id,evidence_ref)
      WHERE renewal_scope IS NOT NULL;
    CREATE FUNCTION wa_stop_scope(s bigint,tel text) RETURNS text
      LANGUAGE sql STABLE STRICT SET search_path FROM CURRENT AS $$
        SELECT encode(sha256(convert_to(string_agg(event_id::text,',' ORDER BY event_id),'UTF8')),'hex')
        FROM whatsapp_inbound_opt_outs
        WHERE salon_id=s AND recipient_key=wa_recipient_key(s,tel)
      $$;
  `)
}
export async function down(pgm) {
  await pgm.sql(`
    LOCK TABLE whatsapp_permission_events IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN
      IF EXISTS(SELECT 1 FROM whatsapp_permission_events WHERE renewal_scope IS NOT NULL)
      THEN RAISE EXCEPTION 'WA_RENEWAL_DOWN_DENIED'; END IF;
    END $$;
    DROP FUNCTION wa_stop_scope(bigint,text);
    ALTER TABLE whatsapp_permission_events DROP COLUMN renewal_scope;
  `)
}
