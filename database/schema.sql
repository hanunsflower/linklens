-- LinkLens full-stack PostgreSQL schema
CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  email VARCHAR(254) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS scans (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  normalized_url TEXT NOT NULL,
  host TEXT NOT NULL,
  risk VARCHAR(16) NOT NULL CHECK (risk IN ('Low', 'Moderate', 'High')),
  score SMALLINT NOT NULL CHECK (score BETWEEN 0 AND 100),
  analysis JSONB NOT NULL,
  ai_explanation TEXT,
  ai_model VARCHAR(100),
  ai_generated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS scans_user_created_idx ON scans (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS scans_host_idx ON scans (host);
