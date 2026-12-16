export async function up(pgm) {
  await pgm.sql(`
    ALTER TABLE clients ADD CONSTRAINT wa_client_salon_identity UNIQUE (id,salon_id);
    CREATE TABLE whatsapp_contact_versions (
      client_id bigint PRIMARY KEY,
      salon_id bigint NOT NULL,
      revision bigint NOT NULL DEFAULT 1 CHECK (revision>0),
      FOREIGN KEY (client_id,salon_id) REFERENCES clients(id,salon_id) ON DELETE CASCADE
    );
    CREATE TABLE whatsapp_permission_events (
      id bigserial PRIMARY KEY,
      salon_id bigint NOT NULL,
      client_id bigint NOT NULL,
      revision bigint NOT NULL CHECK (revision>0),
      purpose text NOT NULL CHECK (purpose IN ('appointment_updates','reminders')),
      decision text NOT NULL CHECK (decision IN ('granted','withdrawn')),
      language text CHECK (language IN ('hr','en')),
      source text NOT NULL CHECK (source IN ('signed_form','client_action','inbound_opt_out')),
      evidence_ref uuid NOT NULL,
      request_id uuid NOT NULL,
      recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      FOREIGN KEY (client_id,salon_id) REFERENCES clients(id,salon_id) ON DELETE RESTRICT,
      UNIQUE (salon_id,client_id,request_id),
      CHECK (decision='withdrawn' OR (language IS NOT NULL AND source<>'inbound_opt_out'))
    );
    CREATE INDEX wa_permission_latest ON whatsapp_permission_events
      (salon_id,client_id,revision,purpose,id DESC);
    CREATE FUNCTION wa_contact_revision_changed() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
    BEGIN
      INSERT INTO whatsapp_contact_versions(client_id,salon_id,revision) VALUES(NEW.id,NEW.salon_id,2)
        ON CONFLICT(client_id) DO UPDATE SET revision=whatsapp_contact_versions.revision+1;
      RETURN NEW;
    END $$;
    CREATE TRIGGER wa_contact_changed AFTER UPDATE OF phone_normalized,active ON clients
      FOR EACH ROW WHEN (OLD.phone_normalized IS DISTINCT FROM NEW.phone_normalized
        OR OLD.active IS DISTINCT FROM NEW.active)
      EXECUTE FUNCTION wa_contact_revision_changed();
  `)
}
export async function down(pgm) {
  await pgm.sql(`
    LOCK TABLE whatsapp_permission_events,whatsapp_contact_versions IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN
      IF EXISTS(SELECT 1 FROM whatsapp_permission_events) OR EXISTS(SELECT 1 FROM whatsapp_contact_versions)
      THEN RAISE EXCEPTION 'WA_PERMISSION_DOWN_DENIED'; END IF;
    END $$;
    DROP TRIGGER wa_contact_changed ON clients;
    DROP FUNCTION wa_contact_revision_changed();
    DROP TABLE whatsapp_permission_events,whatsapp_contact_versions;
    ALTER TABLE clients DROP CONSTRAINT wa_client_salon_identity;
  `)
}
