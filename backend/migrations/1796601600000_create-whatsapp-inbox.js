export async function up(pgm) {
  await pgm.sql(`
    CREATE TABLE whatsapp_inbox_bindings (
      id bigserial PRIMARY KEY,
      salon_id bigint NOT NULL REFERENCES salons(id) ON DELETE RESTRICT,
      account_id text NOT NULL CHECK (account_id ~ '^[1-9][0-9]{4,24}$'),
      phone_id text NOT NULL CHECK (phone_id ~ '^[1-9][0-9]{4,24}$'),
      active boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (account_id, phone_id),
      UNIQUE (id, salon_id)
    );
    CREATE TABLE whatsapp_inbox_events (
      id bigserial PRIMARY KEY,
      binding_id bigint NOT NULL,
      salon_id bigint NOT NULL,
      event_key text NOT NULL CHECK (event_key ~ '^[a-f0-9]{64}$'),
      content_sha256 text NOT NULL CHECK (content_sha256 ~ '^[a-f0-9]{64}$'),
      kind text NOT NULL CHECK (kind IN ('message', 'status')),
      provider_id text NOT NULL CHECK (length(provider_id) BETWEEN 1 AND 512),
      provider_timestamp text NOT NULL CHECK (provider_timestamp ~ '^[0-9]{1,16}$'),
      payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
      state text NOT NULL DEFAULT 'pending' CHECK (state = 'pending'),
      received_at timestamptz NOT NULL DEFAULT now(),
      FOREIGN KEY (binding_id, salon_id) REFERENCES whatsapp_inbox_bindings(id, salon_id) ON DELETE RESTRICT,
      UNIQUE (binding_id, event_key)
    );
    CREATE INDEX whatsapp_inbox_pending ON whatsapp_inbox_events (salon_id, received_at, id);
  `)
}
export async function down(pgm) {
  await pgm.sql(`DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM whatsapp_inbox_events) OR EXISTS (SELECT 1 FROM whatsapp_inbox_bindings)
    THEN RAISE EXCEPTION 'WHATSAPP_INBOX_DOWN_DENIED'; END IF;
  END $$;
  DROP TABLE whatsapp_inbox_events;
  DROP TABLE whatsapp_inbox_bindings;`)
}
