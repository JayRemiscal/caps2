-- ============================================================
-- ELECTION ARCHIVES TABLE SETUP
-- Run this in Supabase Dashboard → SQL Editor
-- This creates the election_archives table needed for archiving
-- ============================================================

-- Step 1: Create the election_archives table if it doesn't exist
CREATE TABLE IF NOT EXISTS election_archives (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title       TEXT NOT NULL,
  date        TEXT NOT NULL,
  academic_year TEXT NOT NULL DEFAULT '2024-2025',
  total_votes INTEGER NOT NULL DEFAULT 0,
  valid_votes INTEGER NOT NULL DEFAULT 0,
  invalid_votes INTEGER NOT NULL DEFAULT 0,
  turnout_rate TEXT NOT NULL DEFAULT '0.0%',
  results     JSONB NOT NULL DEFAULT '[]',
  audit_logs  JSONB NOT NULL DEFAULT '[]',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Add audit_logs column for existing deployments
ALTER TABLE election_archives ADD COLUMN IF NOT EXISTS audit_logs JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Step 2: Disable RLS so the app can read/write freely
ALTER TABLE election_archives DISABLE ROW LEVEL SECURITY;
ALTER TABLE activity_logs DISABLE ROW LEVEL SECURITY;

-- ============================================================
-- DONE. The election archives feature will now work correctly.
-- ============================================================
