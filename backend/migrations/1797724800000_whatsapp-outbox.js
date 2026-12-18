export async function up(pgm) {
  await pgm.sql(`
    CREATE UNIQUE INDEX wa_outbox_appointment_identity ON appointments(id,salon_id);
    CREATE TABLE whatsapp_outbox (
      id bigserial PRIMARY KEY,
      salon_id bigint NOT NULL,
      binding_id bigint NOT NULL,
      appointment_id bigint NOT NULL,
      client_id bigint NOT NULL,
      appointment_version timestamptz NOT NULL CHECK (isfinite(appointment_version)),
      contact_revision bigint NOT NULL CHECK (contact_revision>0),
      permission_event_id bigint NOT NULL REFERENCES whatsapp_permission_events(id) ON DELETE RESTRICT,
      kind text NOT NULL CHECK (kind IN ('confirmation','change','cancellation','reminder')),
      purpose text GENERATED ALWAYS AS
        (CASE WHEN kind='reminder' THEN 'reminders' ELSE 'appointment_updates' END) STORED,
      language text NOT NULL CHECK (language IN ('hr','en')),
      scheduled_at timestamptz NOT NULL CHECK (isfinite(scheduled_at)),
      created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      state text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','cancelled')),
      cancelled_at timestamptz,
      cancel_reason text CHECK (cancel_reason IN ('superseded','appointment_cancelled','permission_changed','manual')),
      CHECK ((state='queued' AND cancelled_at IS NULL AND cancel_reason IS NULL)
        OR (state='cancelled' AND cancelled_at IS NOT NULL AND isfinite(cancelled_at) AND cancel_reason IS NOT NULL)),
      FOREIGN KEY (binding_id,salon_id) REFERENCES whatsapp_inbox_bindings(id,salon_id) ON DELETE RESTRICT,
      FOREIGN KEY (client_id,salon_id) REFERENCES clients(id,salon_id) ON DELETE RESTRICT,
      FOREIGN KEY (appointment_id,salon_id) REFERENCES appointments(id,salon_id) ON DELETE RESTRICT,
      UNIQUE (salon_id,appointment_id,kind,appointment_version)
    );
    CREATE INDEX wa_outbox_due ON whatsapp_outbox(salon_id,scheduled_at,id) WHERE state='queued';
    CREATE UNIQUE INDEX wa_outbox_one_reminder ON whatsapp_outbox(salon_id,appointment_id)
      WHERE kind='reminder' AND state='queued';
    CREATE FUNCTION wa_outbox_guard() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
    BEGIN
      IF TG_OP='UPDATE' THEN
        IF OLD.state <> 'queued' OR NEW.state <> 'cancelled'
          OR (to_jsonb(NEW)-ARRAY['state','cancelled_at','cancel_reason','purpose'])
             IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['state','cancelled_at','cancel_reason','purpose'])
        THEN RAISE EXCEPTION 'WA_OUTBOX_TRANSITION'; END IF;
        RETURN NEW;
      END IF;
      IF NEW.state <> 'queued' OR NOT EXISTS (
        SELECT 1 FROM appointments a
        JOIN clients c ON c.salon_id=a.salon_id AND c.id=a.client_id
        JOIN salons s ON s.id=a.salon_id AND s.active
        JOIN whatsapp_inbox_bindings b ON b.salon_id=s.id AND b.id=NEW.binding_id AND b.active
        LEFT JOIN whatsapp_contact_versions v ON v.client_id=c.id AND v.salon_id=c.salon_id
        JOIN whatsapp_permission_events e ON e.id=NEW.permission_event_id
          AND e.client_id=c.id AND e.salon_id=c.salon_id
          AND e.revision=COALESCE(v.revision,1) AND e.revision=NEW.contact_revision
          AND e.purpose=CASE WHEN NEW.kind='reminder' THEN 'reminders' ELSE 'appointment_updates' END
        WHERE a.salon_id=NEW.salon_id AND a.id=NEW.appointment_id AND a.updated_at=NEW.appointment_version
          AND a.client_id=NEW.client_id AND c.active AND wa_recipient_key(c.salon_id,c.phone_normalized) IS NOT NULL
          AND e.decision='granted' AND e.language=NEW.language
          AND e.renewal_scope IS NOT DISTINCT FROM wa_stop_scope(c.salon_id,c.phone_normalized)
          AND NOT EXISTS (SELECT 1 FROM whatsapp_permission_events n WHERE n.salon_id=e.salon_id
            AND n.client_id=e.client_id AND n.revision=e.revision AND n.purpose=e.purpose AND n.id>e.id)
          AND ((NEW.kind='cancellation' AND a.status='cancelled') OR
            (NEW.kind<>'cancellation' AND a.status='confirmed' AND a.starts_at>clock_timestamp()
              AND NEW.scheduled_at<a.starts_at))
      ) THEN RAISE EXCEPTION 'WA_OUTBOX_INELIGIBLE'; END IF;
      RETURN NEW;
    END $$;
    CREATE TRIGGER wa_outbox_guard BEFORE INSERT OR UPDATE ON whatsapp_outbox
      FOR EACH ROW EXECUTE FUNCTION wa_outbox_guard();
  `)
}
export async function down(pgm) {
  await pgm.sql(`
    LOCK TABLE whatsapp_outbox IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN
      IF EXISTS(SELECT 1 FROM whatsapp_outbox) THEN RAISE EXCEPTION 'WA_OUTBOX_DOWN_DENIED'; END IF;
    END $$;
    DROP TABLE whatsapp_outbox;
    DROP FUNCTION wa_outbox_guard();
    DROP INDEX wa_outbox_appointment_identity;
  `)
}
