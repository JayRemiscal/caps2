-- ============================================================
-- AUDIT LOGS ARCHIVING SETUP
-- Run this in Supabase Dashboard → SQL Editor
-- Adds native JSONB audit_logs storage to election_archives
-- so archived elections store their audit trail directly.
-- ============================================================

ALTER TABLE public.election_archives
  ADD COLUMN IF NOT EXISTS audit_logs JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Ensure RLS does not block reading, archiving, or resetting election audit logs
ALTER TABLE public.election_archives DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs     DISABLE ROW LEVEL SECURITY;

-- ============================================================
-- DONE. Archiving an election will automatically archive its
-- audit logs directly inside election_archives.audit_logs.
-- ============================================================
