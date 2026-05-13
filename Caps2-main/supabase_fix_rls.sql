-- ============================================================
-- FIX: Disable RLS on ALL election system tables
-- Run this in Supabase Dashboard → SQL Editor
-- ============================================================

ALTER TABLE admin_accounts          DISABLE ROW LEVEL SECURITY;
ALTER TABLE sub_admins              DISABLE ROW LEVEL SECURITY;
ALTER TABLE students                DISABLE ROW LEVEL SECURITY;
ALTER TABLE election_config         DISABLE ROW LEVEL SECURITY;
ALTER TABLE positions               DISABLE ROW LEVEL SECURITY;
ALTER TABLE candidacy_applications  DISABLE ROW LEVEL SECURITY;
ALTER TABLE candidates              DISABLE ROW LEVEL SECURITY;
ALTER TABLE parties                 DISABLE ROW LEVEL SECURITY;
ALTER TABLE party_members           DISABLE ROW LEVEL SECURITY;
ALTER TABLE teacher_recommendations DISABLE ROW LEVEL SECURITY;
ALTER TABLE incident_records        DISABLE ROW LEVEL SECURITY;
ALTER TABLE notifications           DISABLE ROW LEVEL SECURITY;
ALTER TABLE votes                   DISABLE ROW LEVEL SECURITY;
ALTER TABLE vote_choices            DISABLE ROW LEVEL SECURITY;

-- ============================================================
-- Add missing student columns (safe to run even if already exist)
-- ============================================================
ALTER TABLE students ADD COLUMN IF NOT EXISTS age            INTEGER;
ALTER TABLE students ADD COLUMN IF NOT EXISTS gender         TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS lrn            TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS contact_number TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS home_address   TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS is_baptized    BOOLEAN;
ALTER TABLE students ADD COLUMN IF NOT EXISTS password       TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS behavior_grade TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS profile_photo  TEXT;  -- base64 data URL for student profile picture

-- ============================================================
-- Add full_name column to admin_accounts (for editable display name)
-- ============================================================
ALTER TABLE admin_accounts ADD COLUMN IF NOT EXISTS full_name TEXT;

-- ============================================================
-- Insert the default admin account
-- ============================================================
INSERT INTO admin_accounts (email, password, full_name)
VALUES ('admin@mma.edu', 'admin123', 'CeSA Admin')
ON CONFLICT (email) DO UPDATE SET full_name = COALESCE(admin_accounts.full_name, 'CeSA Admin');

-- ============================================================
-- DONE. You can now:
-- 1. Log in as admin:  admin@mma.edu / admin123
-- 2. Create sub-admin accounts from the admin dashboard
-- 3. All student fields (age, gender, LRN, etc.) will save correctly
-- 4. Admins and sub-admins can edit their name/password in Account Settings
-- ============================================================

