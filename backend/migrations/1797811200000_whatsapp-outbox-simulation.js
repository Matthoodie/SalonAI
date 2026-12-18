export async function up(pgm) {
  await pgm.sql(`
    CREATE TABLE whatsapp_outbox_simulations (
      outbox_id bigint PRIMARY KEY REFERENCES whatsapp_outbox(id) ON DELETE RESTRICT,
      state text NOT NULL CHECK (state IN ('processing','retry','simulated','failed','cancelled')),
      attempts smallint NOT NULL CHECK (attempts BETWEEN 1 AND 3),
      lease_token uuid,
      lease_until timestamptz CHECK (isfinite(lease_until)),
      next_attempt_at timestamptz CHECK (isfinite(next_attempt_at)),
      finished_at timestamptz CHECK (isfinite(finished_at)),
      last_error text CHECK (last_error IN ('transient','permanent','expired')),
      CHECK ((state='processing') = (lease_token IS NOT NULL)),
      CHECK ((state='processing') = (lease_until IS NOT NULL)),
      CHECK ((state='retry') = (next_attempt_at IS NOT NULL)),
      CHECK ((state IN ('simulated','failed','cancelled')) = (finished_at IS NOT NULL)),
      CHECK ((state IN ('retry','failed')) = (last_error IS NOT NULL)),
      CHECK (state<>'retry' OR (attempts<3 AND last_error='transient')),
      CHECK (state<>'failed' OR attempts=3 OR last_error='permanent')
    );
    CREATE INDEX wa_sim_retry ON whatsapp_outbox_simulations(next_attempt_at,outbox_id) WHERE state='retry';
    CREATE INDEX wa_sim_expired ON whatsapp_outbox_simulations(lease_until,outbox_id) WHERE state='processing';
    CREATE FUNCTION wa_cancel_simulation() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
    BEGIN
      UPDATE whatsapp_outbox_simulations SET state='cancelled',finished_at=clock_timestamp(),
        lease_token=NULL,lease_until=NULL,next_attempt_at=NULL,last_error=NULL
        WHERE outbox_id=NEW.id AND state IN ('processing','retry');
      RETURN NEW;
    END $$;
    CREATE TRIGGER wa_sim_cancel AFTER UPDATE OF state ON whatsapp_outbox
      FOR EACH ROW WHEN (NEW.state='cancelled') EXECUTE FUNCTION wa_cancel_simulation();
  `)
}
export async function down(pgm) {
  await pgm.sql(`
    LOCK TABLE whatsapp_outbox,whatsapp_outbox_simulations IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM whatsapp_outbox_simulations) THEN RAISE EXCEPTION 'WA_SIM_NOT_EMPTY'; END IF;
    END $$;
    DROP TRIGGER wa_sim_cancel ON whatsapp_outbox;
    DROP FUNCTION wa_cancel_simulation();
    DROP TABLE whatsapp_outbox_simulations;
  `)
}
