export async function up(pgm) {
  await pgm.sql(`
    CREATE FUNCTION wa_recipient_key(s bigint, tel text) RETURNS bytea
      LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
      SELECT CASE WHEN btrim(tel) ~ '^[+]?[1-9][0-9]{6,14}$'
        THEN sha256(convert_to(s::text || ':' || ltrim(btrim(tel),'+'),'UTF8')) END
    $$;
    CREATE FUNCTION wa_opt_out_command(item jsonb) RETURNS boolean
      LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
      SELECT item->>'type'='text' AND jsonb_typeof(item#>'{text,body}')='string'
        AND upper(btrim(item#>>'{text,body}', E' \t\r\n') COLLATE "C")
          IN ('STOP','ODJAVA','UNSUBSCRIBE')
    $$;
    CREATE TABLE whatsapp_inbound_opt_outs (
      event_id bigint PRIMARY KEY,
      binding_id bigint NOT NULL,
      salon_id bigint NOT NULL,
      recipient_key bytea CHECK (octet_length(recipient_key)=32),
      received_at timestamptz NOT NULL,
      FOREIGN KEY (event_id,binding_id,salon_id)
        REFERENCES whatsapp_inbox_events(id,binding_id,salon_id) ON DELETE RESTRICT
    );
    CREATE INDEX wa_opt_out_lookup ON whatsapp_inbound_opt_outs(salon_id,recipient_key);
    CREATE FUNCTION wa_register_opt_out() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
    BEGIN
      INSERT INTO whatsapp_inbound_opt_outs(event_id,binding_id,salon_id,recipient_key,received_at)
      VALUES (NEW.id,NEW.binding_id,NEW.salon_id,wa_recipient_key(NEW.salon_id,NEW.payload->>'from'),NEW.received_at);
      RETURN NEW;
    END $$;
    CREATE TRIGGER wa_inbound_opt_out AFTER INSERT ON whatsapp_inbox_events
      FOR EACH ROW WHEN (NEW.kind='message' AND wa_opt_out_command(NEW.payload))
      EXECUTE FUNCTION wa_register_opt_out();
    INSERT INTO whatsapp_inbound_opt_outs(event_id,binding_id,salon_id,recipient_key,received_at)
      SELECT id,binding_id,salon_id,wa_recipient_key(salon_id,payload->>'from'),received_at
      FROM whatsapp_inbox_events WHERE kind='message' AND wa_opt_out_command(payload)
      ON CONFLICT(event_id) DO NOTHING;
  `)
}
export async function down(pgm) {
  await pgm.sql(`
    LOCK TABLE whatsapp_inbox_events,whatsapp_inbound_opt_outs IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN
      IF EXISTS(SELECT 1 FROM whatsapp_inbound_opt_outs) THEN RAISE EXCEPTION 'WA_OPT_OUT_DOWN_DENIED'; END IF;
    END $$;
    DROP TRIGGER wa_inbound_opt_out ON whatsapp_inbox_events;
    DROP FUNCTION wa_register_opt_out();
    DROP TABLE whatsapp_inbound_opt_outs;
    DROP FUNCTION wa_opt_out_command(jsonb);
    DROP FUNCTION wa_recipient_key(bigint,text);
  `)
}
