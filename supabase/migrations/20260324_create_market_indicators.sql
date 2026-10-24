-- Migration: Create market_indicators table for evidence data lake in Supabase
-- Replaces local DuckDB with cloud-hosted PostgreSQL in Supabase

CREATE TABLE IF NOT EXISTS market_indicators (
  id              BIGSERIAL PRIMARY KEY,
  evidence_id     TEXT UNIQUE NOT NULL,
  indicator_code  TEXT NOT NULL,
  indicator_name  TEXT NOT NULL,
  country_code    TEXT NOT NULL,
  period          TEXT NOT NULL,
  value           DOUBLE PRECISION,
  unit            TEXT DEFAULT 'standard',
  quality_status  TEXT DEFAULT 'verified',
  source_name     TEXT NOT NULL,
  source_url      TEXT NOT NULL,
  fetched_at      TIMESTAMPTZ DEFAULT NOW(),
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Compound index for ultra-fast latest value lookups
CREATE INDEX IF NOT EXISTS idx_market_indicators_lookup
  ON market_indicators (country_code, indicator_code, period DESC);

-- Enable Row Level Security (RLS)
ALTER TABLE market_indicators ENABLE ROW LEVEL SECURITY;

-- Allow anyone (public & authenticated) to read verified market indicators
DROP POLICY IF EXISTS "Allow public read on market indicators" ON market_indicators;
CREATE POLICY "Allow public read on market indicators"
  ON market_indicators
  FOR SELECT
  USING (true);

-- Allow inserting market indicators
DROP POLICY IF EXISTS "Allow write market indicators" ON market_indicators;
CREATE POLICY "Allow write market indicators"
  ON market_indicators
  FOR ALL
  USING (true)
  WITH CHECK (true);

