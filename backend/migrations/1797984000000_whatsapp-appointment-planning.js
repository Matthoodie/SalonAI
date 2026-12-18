export async function up(pgm){
  await pgm.sql(`
    CREATE TABLE whatsapp_appointment_plans (
      salon_id bigint PRIMARY KEY,
      binding_id bigint NOT NULL,
      enabled boolean NOT NULL DEFAULT false,
      reminder_minutes integer NOT NULL CHECK (reminder_minutes BETWEEN 1 AND 10080),
      FOREIGN KEY (binding_id,salon_id) REFERENCES whatsapp_inbox_bindings(id,salon_id) ON DELETE RESTRICT
    );
    CREATE INDEX wa_outbox_plan_lookup ON whatsapp_outbox(salon_id,appointment_id)
      WHERE state='queued';
    CREATE FUNCTION wa_plan_appointment() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
    DECLARE
      plan whatsapp_appointment_plans%ROWTYPE;
      notice text;
      due timestamptz;
      current_timepoint timestamptz := clock_timestamp();
      changed boolean := false;
    BEGIN
      SELECT * INTO plan FROM whatsapp_appointment_plans
        WHERE salon_id=NEW.salon_id AND enabled FOR SHARE;
      IF NOT FOUND THEN RETURN NEW; END IF;
      IF TG_OP='UPDATE' THEN
        changed := ROW(OLD.status,OLD.client_id,OLD.starts_at,OLD.ends_at,OLD.employee_id,
          OLD.service_id,OLD.price_cents,OLD.duration_minutes,OLD.recipient_revision)
          IS DISTINCT FROM ROW(NEW.status,NEW.client_id,NEW.starts_at,NEW.ends_at,NEW.employee_id,
          NEW.service_id,NEW.price_cents,NEW.duration_minutes,NEW.recipient_revision);
        IF NOT changed AND OLD.updated_at=NEW.updated_at THEN RETURN NEW; END IF;
        UPDATE whatsapp_outbox SET state='cancelled',cancelled_at=current_timepoint,
          cancel_reason=CASE WHEN NEW.status='cancelled' THEN 'appointment_cancelled' ELSE 'superseded' END
          WHERE salon_id=NEW.salon_id AND appointment_id=NEW.id AND state='queued';
        -- Never reuse the same version for a different recipient or time.
        IF OLD.updated_at=NEW.updated_at THEN RETURN NEW; END IF;
      END IF;
      IF NEW.starts_at<=current_timepoint OR NOT isfinite(NEW.starts_at)
        OR NEW.updated_at IS NULL OR NOT isfinite(NEW.updated_at) THEN RETURN NEW; END IF;
      IF NEW.status='confirmed' THEN
        IF TG_OP='INSERT' OR OLD.status<>'confirmed' OR NEW.client_id<>OLD.client_id THEN
          notice := 'confirmation';
        ELSIF changed THEN notice := 'change';
        END IF;
      ELSIF TG_OP='UPDATE' AND NEW.status='cancelled' AND OLD.status='confirmed'
        AND NEW.client_id=OLD.client_id THEN notice := 'cancellation';
      ELSE RETURN NEW;
      END IF;
      due := NEW.starts_at - make_interval(mins=>plan.reminder_minutes);
      BEGIN
        INSERT INTO whatsapp_outbox(salon_id,binding_id,appointment_id,client_id,
          appointment_version,contact_revision,permission_event_id,kind,language,scheduled_at)
        SELECT NEW.salon_id,plan.binding_id,NEW.id,c.id,NEW.updated_at,p.revision,p.id,
          x.kind,p.language,x.scheduled_at
        FROM clients c
        JOIN salons s ON s.id=c.salon_id AND s.active
        JOIN whatsapp_inbox_bindings b ON b.salon_id=s.id AND b.id=plan.binding_id AND b.active
        LEFT JOIN whatsapp_contact_versions v ON v.salon_id=c.salon_id AND v.client_id=c.id
        CROSS JOIN (VALUES (notice,'appointment_updates',current_timepoint),
          ('reminder','reminders',due)) AS x(kind,purpose,scheduled_at)
        JOIN LATERAL (
          SELECT e.* FROM whatsapp_permission_events e WHERE e.salon_id=c.salon_id
            AND e.client_id=c.id AND e.revision=COALESCE(v.revision,1) AND e.purpose=x.purpose
          ORDER BY e.id DESC LIMIT 1
        ) p ON true
        WHERE c.salon_id=NEW.salon_id AND c.id=NEW.client_id AND c.active
          AND wa_recipient_key(c.salon_id,c.phone_normalized) IS NOT NULL
          AND x.kind IS NOT NULL AND (x.kind<>'reminder' OR (NEW.status='confirmed' AND due>current_timepoint))
          AND p.decision='granted' AND p.language IN ('hr','en')
          AND p.renewal_scope IS NOT DISTINCT FROM wa_stop_scope(c.salon_id,c.phone_normalized)
          AND NOT EXISTS (SELECT 1 FROM whatsapp_inbound_opt_outs WHERE salon_id=s.id AND recipient_key IS NULL)
        ON CONFLICT (salon_id,appointment_id,kind,appointment_version) DO NOTHING;
      EXCEPTION WHEN raise_exception THEN
        IF SQLERRM<>'WA_OUTBOX_INELIGIBLE' THEN RAISE; END IF;
      END;
      RETURN NEW;
    END $$;
    CREATE TRIGGER wa_appointment_plan AFTER INSERT OR UPDATE ON appointments
      FOR EACH ROW EXECUTE FUNCTION wa_plan_appointment();

    CREATE FUNCTION wa_plan_off() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
    BEGIN
      IF TG_OP='DELETE' OR NOT NEW.enabled OR NEW.binding_id<>OLD.binding_id THEN
        UPDATE whatsapp_outbox SET state='cancelled',cancel_reason='manual',cancelled_at=clock_timestamp()
          WHERE salon_id=OLD.salon_id AND binding_id=OLD.binding_id AND state='queued';
      END IF;
      RETURN NULL;
    END $$;
    CREATE TRIGGER wa_plan_disabled AFTER UPDATE OR DELETE ON whatsapp_appointment_plans
      FOR EACH ROW WHEN (OLD.enabled) EXECUTE FUNCTION wa_plan_off();
  `)
}
export async function down(pgm){
  await pgm.sql(`
    LOCK TABLE appointments,whatsapp_appointment_plans IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN
      IF EXISTS(SELECT 1 FROM whatsapp_appointment_plans)
      THEN RAISE EXCEPTION 'WA_PLAN_DOWN_DENIED'; END IF;
    END $$;
    DROP TRIGGER wa_appointment_plan ON appointments;
    DROP FUNCTION wa_plan_appointment();
    DROP TABLE whatsapp_appointment_plans;
    DROP FUNCTION wa_plan_off();
    DROP INDEX wa_outbox_plan_lookup;
  `)
}
