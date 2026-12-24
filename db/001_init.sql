-- LeadFinder 1.1: önálló, egyetlen adminisztrátori munkatér.
-- Nem törli vagy módosítja más projektek tábláit.
CREATE TABLE IF NOT EXISTS leadfinder_leads (
  id text PRIMARY KEY CHECK (char_length(id) BETWEEN 1 AND 160),
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS leadfinder_leads_updated_idx ON leadfinder_leads(updated_at DESC);
CREATE TABLE IF NOT EXISTS leadfinder_login_attempts (
  key_hash text PRIMARY KEY,
  attempt_count integer NOT NULL CHECK (attempt_count >= 0),
  window_start timestamptz NOT NULL DEFAULT now()
);
