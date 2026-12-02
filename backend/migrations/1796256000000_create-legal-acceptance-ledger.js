// Empty infrastructure only: this migration never publishes or approves a document.
export const shorthands = undefined
export const up = pgm => pgm.sql(`
CREATE TABLE legal_document_releases (
  document_id text NOT NULL CHECK (document_id IN ('TERMS','DPA')),
  version text NOT NULL CHECK (version ~ '^[0-9]+[.][0-9]+([.][0-9]+)?$' AND length(version)<=30),
  language text NOT NULL CHECK (language IN ('hr','en')),
  content_text text NOT NULL CHECK (length(content_text) BETWEEN 1 AND 200000),
  content_sha256 text NOT NULL CHECK (content_sha256 ~ '^[a-f0-9]{64}$'),
  status text NOT NULL CHECK (status='approved'),
  reviewed_at timestamptz NOT NULL,
  effective_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (document_id,version,language),
  UNIQUE (document_id,version,language,content_sha256),
  CHECK (isfinite(reviewed_at) AND isfinite(effective_at) AND reviewed_at<=effective_at),
  CHECK (position(chr(13) in content_text)=0),
  CHECK (content_text !~* '(INTERNAL DRAFT|INTERNI NACRT)'),
  CHECK (content_sha256=encode(sha256(convert_to(content_text,'UTF8')),'hex'))
);
CREATE TABLE legal_acceptance_receipts (
  id bigserial PRIMARY KEY,
  actor_user_id bigint NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  salon_id bigint NOT NULL REFERENCES salons(id) ON DELETE RESTRICT,
  request_id uuid NOT NULL,
  document_id text NOT NULL,
  version text NOT NULL,
  language text NOT NULL,
  content_sha256 text NOT NULL,
  actor_role text NOT NULL CHECK (actor_role='owner'),
  method text NOT NULL CHECK (method='explicit_checkbox'),
  accepted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY (document_id,version,language,content_sha256)
    REFERENCES legal_document_releases(document_id,version,language,content_sha256) ON DELETE RESTRICT,
  UNIQUE (actor_user_id,salon_id,request_id),
  UNIQUE (actor_user_id,salon_id,document_id,version)
);
CREATE INDEX legal_acceptance_salon_actor_idx ON legal_acceptance_receipts(salon_id,actor_user_id,id DESC);
CREATE FUNCTION legal_ledger_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'LEGAL_LEDGER_IMMUTABLE' USING ERRCODE='23514'; END;
$$;
CREATE TRIGGER legal_releases_immutable BEFORE UPDATE OR DELETE ON legal_document_releases
FOR EACH ROW EXECUTE FUNCTION legal_ledger_immutable();
CREATE TRIGGER legal_receipts_immutable BEFORE UPDATE OR DELETE ON legal_acceptance_receipts
FOR EACH ROW EXECUTE FUNCTION legal_ledger_immutable();
CREATE TRIGGER legal_releases_no_truncate BEFORE TRUNCATE ON legal_document_releases
FOR EACH STATEMENT EXECUTE FUNCTION legal_ledger_immutable();
CREATE TRIGGER legal_receipts_no_truncate BEFORE TRUNCATE ON legal_acceptance_receipts
FOR EACH STATEMENT EXECUTE FUNCTION legal_ledger_immutable();
CREATE FUNCTION legal_receipt_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE user_active boolean; salon_active boolean; member_active boolean; member_role text;
BEGIN
  -- Same lock order as the service. Changes to active/role wait until this transaction ends.
  SELECT active INTO user_active FROM users WHERE id=NEW.actor_user_id FOR UPDATE;
  SELECT active INTO salon_active FROM salons WHERE id=NEW.salon_id FOR SHARE;
  SELECT active,role INTO member_active,member_role FROM salon_memberships
    WHERE user_id=NEW.actor_user_id AND salon_id=NEW.salon_id FOR SHARE;
  IF user_active IS DISTINCT FROM true OR salon_active IS DISTINCT FROM true
    OR member_active IS DISTINCT FROM true OR member_role IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'LEGAL_ACCEPTANCE_FORBIDDEN' USING ERRCODE='23514';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM legal_document_releases r
    JOIN legal_document_releases other ON other.document_id=r.document_id AND other.version=r.version AND other.language<>r.language
    WHERE r.document_id=NEW.document_id AND r.version=NEW.version AND r.language=NEW.language
      AND r.content_sha256=NEW.content_sha256 AND r.status='approved' AND other.status='approved'
      AND r.effective_at<=clock_timestamp() AND other.effective_at<=clock_timestamp()
      AND r.effective_at=other.effective_at) THEN
    RAISE EXCEPTION 'LEGAL_RELEASE_UNAVAILABLE' USING ERRCODE='23514';
  END IF;
  NEW.accepted_at := clock_timestamp();
  NEW.actor_role := member_role;
  NEW.method := 'explicit_checkbox';
  RETURN NEW;
END;
$$;
CREATE TRIGGER legal_receipts_guard BEFORE INSERT ON legal_acceptance_receipts
FOR EACH ROW EXECUTE FUNCTION legal_receipt_guard();
`)
export const down = pgm => pgm.sql(`
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM legal_acceptance_receipts) OR EXISTS (SELECT 1 FROM legal_document_releases) THEN
   RAISE EXCEPTION 'LEGAL_LEDGER_NOT_EMPTY';
 END IF;
END $$;
DROP TABLE legal_acceptance_receipts;
DROP TABLE legal_document_releases;
DROP FUNCTION legal_receipt_guard();
DROP FUNCTION legal_ledger_immutable();
`)
