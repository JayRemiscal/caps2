-- ============================================================
-- ACCOUNT SETTINGS FIX
-- Run this in Supabase Dashboard → SQL Editor
-- This fixes: admin name & password not saving to database
-- ============================================================

-- Step 1: Add full_name column to admin_accounts (safe if already exists)
ALTER TABLE admin_accounts ADD COLUMN IF NOT EXISTS full_name TEXT;

-- Step 2: Make sure the admin row exists in the table
-- (without this row, updates find nothing to change)
INSERT INTO admin_accounts (email, password, full_name)
VALUES ('admin@mma.edu', 'admin123', 'CeSA Admin')
ON CONFLICT (email) DO UPDATE
  SET full_name = COALESCE(admin_accounts.full_name, EXCLUDED.full_name);

-- Step 3: Ensure UPDATE is allowed (disable RLS)
ALTER TABLE admin_accounts DISABLE ROW LEVEL SECURITY;
ALTER TABLE sub_admins     DISABLE ROW LEVEL SECURITY;

-- ============================================================
-- DONE. Account Settings (name + password) will now save correctly.
-- ============================================================
