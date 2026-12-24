-- LeadFinder 1.3: daily workspace AI-request quota. No prompt or lead data stored.
CREATE TABLE IF NOT EXISTS leadfinder_ai_usage (
  usage_day date PRIMARY KEY,
  request_count integer NOT NULL CHECK (request_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
