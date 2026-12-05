export const shorthands=undefined
export const up=pgm=>pgm.sql(`
ALTER TABLE legal_document_releases DROP CONSTRAINT legal_document_releases_document_id_check;
ALTER TABLE legal_document_releases ADD CONSTRAINT legal_document_releases_document_id_check
 CHECK (document_id IN ('PROVIDER','PRIVACY','TERMS','DPA','SUBPROCESSORS','COOKIES','SUBSCRIPTION'));
ALTER TABLE legal_acceptance_receipts ADD CONSTRAINT legal_acceptance_document_type_check
 CHECK (document_id IN ('TERMS','DPA'));
CREATE INDEX legal_releases_effective_idx ON legal_document_releases(document_id,language,effective_at DESC);
CREATE TABLE legal_release_publications (
 bundle_sha256 text PRIMARY KEY CHECK(bundle_sha256 ~ '^[a-f0-9]{64}$'),
 review_reference text NOT NULL CHECK(length(review_reference) BETWEEN 1 AND 200),
 provider_name text NOT NULL CHECK(length(provider_name) BETWEEN 1 AND 200),
 release_summary jsonb NOT NULL CHECK(jsonb_typeof(release_summary)='array'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TRIGGER legal_publications_immutable BEFORE UPDATE OR DELETE ON legal_release_publications
 FOR EACH ROW EXECUTE FUNCTION legal_ledger_immutable();
CREATE TRIGGER legal_publications_no_truncate BEFORE TRUNCATE ON legal_release_publications
 FOR EACH STATEMENT EXECUTE FUNCTION legal_ledger_immutable();
`)
export const down=pgm=>pgm.sql(`
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM legal_release_publications)
 OR EXISTS(SELECT 1 FROM legal_document_releases WHERE document_id NOT IN ('TERMS','DPA')) THEN
 RAISE EXCEPTION 'LEGAL_PUBLICATIONS_NOT_EMPTY'; END IF;
END $$;
DROP TABLE legal_release_publications;
DROP INDEX legal_releases_effective_idx;
ALTER TABLE legal_acceptance_receipts DROP CONSTRAINT legal_acceptance_document_type_check;
ALTER TABLE legal_document_releases DROP CONSTRAINT legal_document_releases_document_id_check;
ALTER TABLE legal_document_releases ADD CONSTRAINT legal_document_releases_document_id_check CHECK(document_id IN ('TERMS','DPA'));
`)
