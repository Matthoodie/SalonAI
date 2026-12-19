export async function up(pgm){
  await pgm.sql(`
    CREATE TABLE wa_notification_preferences (
      salon_id bigint PRIMARY KEY REFERENCES salons(id) ON DELETE CASCADE,
      confirmation boolean NOT NULL,
      change boolean NOT NULL,
      cancellation boolean NOT NULL,
      reminder boolean NOT NULL,
      reminder_minutes integer NOT NULL CHECK (reminder_minutes BETWEEN 1 AND 10080),
      version integer NOT NULL CHECK (version>0),
      updated_by bigint NOT NULL CHECK(updated_by>0),
      updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
    );
    -- Preserve the existing planner for salons without saved preferences.
    CREATE OR REPLACE FUNCTION wa_plan_appointment() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
    DECLARE
      plan whatsapp_appointment_plans%ROWTYPE;
      prefs wa_notification_preferences%ROWTYPE;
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
      SELECT * INTO prefs FROM wa_notification_preferences WHERE salon_id=NEW.salon_id;
      IF FOUND THEN
        IF (notice='confirmation' AND NOT prefs.confirmation)
           OR (notice='change' AND NOT prefs.change)
           OR (notice='cancellation' AND NOT prefs.cancellation) THEN notice := NULL; END IF;
        plan.reminder_minutes := prefs.reminder_minutes;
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
          AND x.kind IS NOT NULL AND (x.kind<>'reminder' OR (NEW.status='confirmed' AND COALESCE(prefs.reminder,true) AND due>current_timepoint))
          AND p.decision='granted' AND p.language IN ('hr','en')
          AND p.renewal_scope IS NOT DISTINCT FROM wa_stop_scope(c.salon_id,c.phone_normalized)
          AND NOT EXISTS (SELECT 1 FROM whatsapp_inbound_opt_outs WHERE salon_id=s.id AND recipient_key IS NULL)
        ON CONFLICT (salon_id,appointment_id,kind,appointment_version) DO NOTHING;
      EXCEPTION WHEN raise_exception THEN
        IF SQLERRM<>'WA_OUTBOX_INELIGIBLE' THEN RAISE; END IF;
      END;
      RETURN NEW;
    END $$;
  `)
}
export async function down(){
  throw Error('WA_SETTINGS_DOWN_REQUIRES_REVIEW')
}
