export async function up(pgm){
  await pgm.sql(`
    CREATE TABLE wa_dispatch_policy (
      salon_id bigint PRIMARY KEY,
      binding_id bigint NOT NULL,
      enabled boolean NOT NULL DEFAULT false,
      max_24h integer NOT NULL CHECK(max_24h BETWEEN 1 AND 10000),
      budget_30d_micros bigint NOT NULL CHECK(budget_30d_micros BETWEEN 1 AND 10000000000),
      reserve_micros integer NOT NULL CHECK(reserve_micros BETWEEN 1 AND 10000000),
      CHECK(reserve_micros<=budget_30d_micros),
      FOREIGN KEY(binding_id,salon_id) REFERENCES whatsapp_inbox_bindings(id,salon_id) ON DELETE RESTRICT
    );
    CREATE TABLE wa_template_approvals (
      salon_id bigint NOT NULL,
      binding_id bigint NOT NULL,
      template_name text NOT NULL CHECK(template_name ~ '^[a-z0-9_]{1,128}$'),
      language_code text NOT NULL CHECK(language_code IN ('hr','en_US')),
      fingerprint text NOT NULL CHECK(fingerprint ~ '^[a-f0-9]{64}$'),
      approved boolean NOT NULL DEFAULT false,
      valid_until timestamptz NOT NULL CHECK(isfinite(valid_until)),
      PRIMARY KEY(binding_id,template_name,language_code),
      FOREIGN KEY(binding_id,salon_id) REFERENCES whatsapp_inbox_bindings(id,salon_id) ON DELETE RESTRICT
    );
    CREATE UNIQUE INDEX wa_dispatch_parent ON whatsapp_outbox(id,salon_id,binding_id);
    CREATE TABLE wa_dispatch_attempts (
      outbox_id bigint PRIMARY KEY,
      salon_id bigint NOT NULL,
      binding_id bigint NOT NULL,
      reserved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      reserve_micros integer NOT NULL CHECK(reserve_micros>0),
      fingerprint text NOT NULL CHECK(fingerprint ~ '^[a-f0-9]{64}$'),
      recipient_key bytea NOT NULL CHECK(octet_length(recipient_key)=32),
      state text NOT NULL DEFAULT 'unknown' CHECK(state IN ('unknown','accepted','rejected','blocked')),
      provider_id text CHECK(length(provider_id) BETWEEN 7 AND 512),
      finished_at timestamptz,
      CHECK((state='accepted')=(provider_id IS NOT NULL)),
      CHECK(state='unknown' OR finished_at IS NOT NULL),
      UNIQUE(binding_id,provider_id),
      FOREIGN KEY(outbox_id,salon_id,binding_id) REFERENCES whatsapp_outbox(id,salon_id,binding_id) ON DELETE RESTRICT
    );
    CREATE INDEX wa_dispatch_budget ON wa_dispatch_attempts(salon_id,reserved_at);
    CREATE INDEX wa_dispatch_status ON whatsapp_inbox_events(binding_id,provider_id) WHERE kind='status';
    CREATE VIEW wa_dispatch_outcomes AS
      SELECT d.outbox_id,d.salon_id,d.binding_id,d.reserved_at,d.reserve_micros,
        CASE WHEN bool_or(e.payload->>'status'='read') THEN 'read'
             WHEN bool_or(e.payload->>'status'='delivered') THEN 'delivered'
             WHEN bool_or(e.payload->>'status'='failed') THEN 'failed'
             WHEN bool_or(e.payload->>'status'='sent') THEN 'sent'
             ELSE d.state END AS outcome
      FROM wa_dispatch_attempts d LEFT JOIN whatsapp_inbox_events e
        ON e.binding_id=d.binding_id AND e.salon_id=d.salon_id AND e.kind='status'
        AND e.provider_id=d.provider_id
        AND wa_recipient_key(e.salon_id,e.payload->>'recipient_id')=d.recipient_key
      GROUP BY d.outbox_id;
  `)
}
export async function down(pgm){
  await pgm.sql(`
    LOCK TABLE wa_dispatch_policy,wa_template_approvals,wa_dispatch_attempts IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN
      IF EXISTS(SELECT 1 FROM wa_dispatch_attempts) OR EXISTS(SELECT 1 FROM wa_dispatch_policy)
        OR EXISTS(SELECT 1 FROM wa_template_approvals) THEN RAISE EXCEPTION 'WA_DISPATCH_DOWN_DENIED'; END IF;
    END $$;
    DROP VIEW wa_dispatch_outcomes;
    DROP TABLE wa_dispatch_attempts,wa_template_approvals,wa_dispatch_policy;
    DROP INDEX wa_dispatch_parent;
    DROP INDEX wa_dispatch_status;
  `)
}
