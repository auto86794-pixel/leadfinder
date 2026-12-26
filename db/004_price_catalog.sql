-- Additive, rerunnable; no existing lead data changed. Run on LeadFinder Neon only.
BEGIN;
CREATE TABLE IF NOT EXISTS leadfinder_price_catalog (
 id smallint PRIMARY KEY CHECK (id=1),
 revision integer NOT NULL DEFAULT 0 CHECK (revision>=0),
 draft jsonb CHECK (draft IS NULL OR jsonb_typeof(draft)='object'),
 published jsonb CHECK (published IS NULL OR jsonb_typeof(published)='object'),
 published_at timestamptz,
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((published IS NULL) = (published_at IS NULL))
);
INSERT INTO leadfinder_price_catalog (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
COMMIT;
