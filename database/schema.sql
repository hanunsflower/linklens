-- LinkLens scan history schema (PostgreSQL)
CREATE TABLE IF NOT EXISTS scans (
  id BIGSERIAL PRIMARY KEY,
  normalized_url TEXT NOT NULL,
  host TEXT NOT NULL,
  risk VARCHAR(16) NOT NULL CHECK (risk IN ('Low', 'Moderate', 'High')),
  score SMALLINT NOT NULL CHECK (score BETWEEN 0 AND 100),
  analysis JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS scans_created_at_idx ON scans (created_at DESC);
