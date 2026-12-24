-- Csak a LeadFinder meglévő Neon adatbázisában futtatandó.
-- Kizárólag új technikai táblák; az ügyféladatok és ajánlatok nem változnak.
CREATE TABLE IF NOT EXISTS leadfinder_civis_imports (
  source_id text PRIMARY KEY CHECK (char_length(source_id)=36),
  source_created_at timestamptz NOT NULL,
  imported_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS leadfinder_civis_sync (
  singleton smallint PRIMARY KEY CHECK (singleton=1),
  cursor_at timestamptz,
  cursor_id uuid,
  last_sync timestamptz NOT NULL DEFAULT now(),
  CHECK ((cursor_at IS NULL) = (cursor_id IS NULL))
);
