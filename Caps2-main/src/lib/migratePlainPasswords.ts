/**
 * migratePlainPasswords.ts
 *
 * One-time migration that re-hashes all plain-text passwords stored in Supabase.
 * Called once per browser session (guarded by localStorage flag), silently in the
 * background after a successful CeSA Admin login.
 *
 * Safe to run repeatedly — already-hashed passwords are detected and skipped.
 */
import { supabase } from './supabase';
import { hashPassword, isBcryptHash } from './hash';

const MIGRATION_KEY = 'pw_migration_v1_done';

export async function runPasswordMigration(): Promise<void> {
  // Skip if already run this session
  if (localStorage.getItem(MIGRATION_KEY) === 'true') return;

  try {
    await migrateAdminAccounts();
    await migrateSubAdmins();
    await migrateStudents();
    localStorage.setItem(MIGRATION_KEY, 'true');
    console.info('[Migration] Password hashing migration complete.');
  } catch (err) {
    // Non-fatal: log and move on. Will retry next session.
    console.warn('[Migration] Password migration encountered an error:', err);
  }
}

async function migrateAdminAccounts(): Promise<void> {
  const { data, error } = await supabase.from('admin_accounts').select('id, email, password');
  if (error || !data) return;

  for (const row of data) {
    if (!row.password || isBcryptHash(row.password)) continue;
    const hashed = await hashPassword(row.password);
    await supabase.from('admin_accounts').update({ password: hashed }).eq('id', row.id);
  }
}

async function migrateSubAdmins(): Promise<void> {
  const { data, error } = await supabase.from('sub_admins').select('id, password');
  if (error || !data) return;

  for (const row of data) {
    if (!row.password || isBcryptHash(row.password)) continue;
    const hashed = await hashPassword(row.password);
    await supabase.from('sub_admins').update({ password: hashed }).eq('id', row.id);
  }
}

async function migrateStudents(): Promise<void> {
  // Only migrate students that have an explicitly set custom password (non-null)
  // Students whose password IS NULL use their studentId as default — no DB entry to migrate
  const { data, error } = await supabase
    .from('students')
    .select('id, student_id, password')
    .not('password', 'is', null);
  if (error || !data) return;

  for (const row of data) {
    if (!row.password || isBcryptHash(row.password)) continue;
    const hashed = await hashPassword(row.password);
    await supabase.from('students').update({ password: hashed }).eq('id', row.id);
  }
}
