import { supabase } from '../lib/supabase';
import { hashPassword, verifyPassword } from '../lib/hash';
import { runPasswordMigration } from '../lib/migratePlainPasswords';

export interface SubAdmin {
  id: string;
  fullName: string;
  email: string;
  // NOTE: password is intentionally NOT included in the public interface.
  // It is never returned to callers — only stored/verified internally.
  role: 'principal' | 'teacher' | 'registrar' | 'studentaffair';
  teacherType?: 'adviser' | 'subject';
  gradeLevel?: string;
  section?: string;
  subjectField?: string;
  createdAt: string;
  createdBy: string;
}

/** Map a DB row to a SubAdmin — deliberately excludes the password column. */
function toSubAdmin(row: any): SubAdmin {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    // password intentionally omitted
    role: row.role,
    teacherType: row.teacher_type ?? undefined,
    gradeLevel: row.grade_level ?? undefined,
    section: row.section ?? undefined,
    subjectField: row.subject_field ?? undefined,
    createdAt: row.created_at,
    createdBy: row.created_by,
  };
}

let subAdminCache: SubAdmin[] | null = null;
let lastSubAdminFetch = 0;

export const authService = {
  // ─── CeSA Admin ──────────────────────────────────────────────────────────

  /** Login as admin — returns display name or null if credentials invalid. */
  async loginAdmin(email: string, password: string): Promise<string | null> {
    const DEFAULT_ADMIN = { email: 'admin@mma.edu', password: 'admin123' };
    const cleanEmail = email.trim().toLowerCase();

    try {
      // Query by email ONLY — never send the password as a query filter
      const { data, error } = await supabase
        .from('admin_accounts')
        .select('email, password, full_name')
        .ilike('email', cleanEmail)
        .maybeSingle();

      if (!error && data) {
        const valid = await verifyPassword(password, data.password ?? '');
        if (valid) {
          // Kick off background migration (re-hash any remaining plain-text passwords)
          runPasswordMigration().catch(() => {});
          return data.full_name?.trim() || 'CeSA Admin';
        }
        return null;
      }
    } catch (_) {
      // Supabase unreachable — fall through to hardcoded check
    }

    // Hardcoded fallback for first-run / connection issues
    if (cleanEmail === DEFAULT_ADMIN.email && password === DEFAULT_ADMIN.password) {
      return 'CeSA Admin';
    }
    return null;
  },

  /** Verify current admin password. */
  async verifyAdminPassword(email: string, password: string): Promise<boolean> {
    const DEFAULT_ADMIN = { email: 'admin@mma.edu', password: 'admin123' };
    const cleanEmail = email.trim().toLowerCase();
    try {
      const { data, error } = await supabase
        .from('admin_accounts')
        .select('email, password')
        .ilike('email', cleanEmail)
        .maybeSingle();
      if (!error && data) {
        return verifyPassword(password, data.password ?? '');
      }
    } catch {
      // Fall through to hardcoded check
    }
    return cleanEmail === DEFAULT_ADMIN.email && password === DEFAULT_ADMIN.password;
  },

  /** Update admin display name. */
  async updateAdminName(email: string, newName: string): Promise<void> {
    const cleanEmail = email.trim().toLowerCase();
    const { data, error: updateError } = await supabase
      .from('admin_accounts')
      .update({ full_name: newName.trim() })
      .ilike('email', cleanEmail)
      .select();

    if (updateError) throw new Error(`Failed to update name: ${updateError.message}`);

    if (!data || data.length === 0) {
      const { data: existing } = await supabase
        .from('admin_accounts').select('password').ilike('email', cleanEmail).maybeSingle();
      const { error: upsertError } = await supabase
        .from('admin_accounts')
        .upsert({ email: cleanEmail, full_name: newName.trim(), password: existing?.password ?? 'admin123' }, { onConflict: 'email' });
      if (upsertError) throw new Error(`Failed to save name: ${upsertError.message}`);
    }
  },

  /** Update admin password — hashes the new password before saving. */
  async updateAdminPassword(email: string, currentPassword: string, newPassword: string): Promise<void> {
    const cleanEmail = email.trim().toLowerCase();
    const valid = await this.verifyAdminPassword(cleanEmail, currentPassword);
    if (!valid) throw new Error('Current password is incorrect.');

    const hashed = await hashPassword(newPassword);

    const { data, error: updateError } = await supabase
      .from('admin_accounts')
      .update({ password: hashed })
      .ilike('email', cleanEmail)
      .select();

    if (updateError) throw new Error(`Failed to update password: ${updateError.message}`);

    if (!data || data.length === 0) {
      const { error: upsertError } = await supabase
        .from('admin_accounts')
        .upsert({ email: cleanEmail, password: hashed, full_name: 'CeSA Admin' }, { onConflict: 'email' });
      if (upsertError) throw new Error(`Failed to save password: ${upsertError.message}`);
    }
  },

  // ─── Sub-Admins ──────────────────────────────────────────────────────────

  /** Verify current sub-admin password. */
  async verifySubAdminPassword(id: string, password: string): Promise<boolean> {
    const { data, error } = await supabase
      .from('sub_admins')
      .select('id, password')
      .eq('id', id)
      .maybeSingle();
    if (error || !data) return false;
    return verifyPassword(password, data.password ?? '');
  },

  /** Update sub-admin display name. */
  async updateSubAdminName(id: string, newName: string): Promise<void> {
    const { error } = await supabase
      .from('sub_admins')
      .update({ full_name: newName })
      .eq('id', id);
    if (error) throw error;
  },

  /** Update sub-admin password — hashes the new password before saving. */
  async updateSubAdminPassword(id: string, currentPassword: string, newPassword: string): Promise<void> {
    const valid = await this.verifySubAdminPassword(id, currentPassword);
    if (!valid) throw new Error('Current password is incorrect.');
    const hashed = await hashPassword(newPassword);
    const { error } = await supabase
      .from('sub_admins')
      .update({ password: hashed })
      .eq('id', id);
    if (error) throw error;
  },

  /**
   * Login as sub-admin.
   * Queries by EMAIL ONLY (never sends password as query filter),
   * then verifies with bcrypt client-side.
   */
  async loginSubAdmin(email: string, password: string): Promise<SubAdmin | null> {
    const cleanEmail = email.trim().toLowerCase();
    const { data, error } = await supabase
      .from('sub_admins')
      .select('*')
      .ilike('email', cleanEmail)
      .maybeSingle();
    if (error || !data) return null;

    const valid = await verifyPassword(password, data.password ?? '');
    if (!valid) return null;

    return toSubAdmin(data);
  },

  // ─── Students ────────────────────────────────────────────────────────────

  /**
   * Login as student.
   * Default password = studentId (when no custom password is set in DB).
   */
  async loginStudent(studentId: string, password: string): Promise<boolean> {
    const cleanId = studentId.trim();
    const cleanPw = password.trim();

    const { data, error } = await supabase
      .from('students')
      .select('student_id, password, status')
      .eq('student_id', cleanId)
      .eq('status', 'active')
      .maybeSingle();
    if (error || !data) return false;

    const stored = data.password ?? null;
    if (stored) {
      // Custom password set — verify with bcrypt (handles both legacy plain and hashed)
      return verifyPassword(cleanPw, stored);
    }
    // No custom password — default is the student ID itself
    return cleanPw === (data.student_id ?? '').trim();
  },

  /** Update student password — verifies current, then hashes and saves new. */
  async updateStudentPassword(studentId: string, currentPassword: string, newPassword: string): Promise<void> {
    const cleanId = studentId.trim();
    const { data, error } = await supabase
      .from('students')
      .select('id, student_id, password')
      .eq('student_id', cleanId)
      .eq('status', 'active')
      .maybeSingle();
    if (error || !data) throw new Error('Student not found.');

    const stored = (data.password ?? '').trim();
    const defaultPw = (data.student_id ?? '').trim();
    const entered = currentPassword.trim();

    let valid: boolean;
    if (stored.length > 0) {
      valid = await verifyPassword(entered, stored);
    } else {
      valid = entered === defaultPw;
    }
    if (!valid) throw new Error('Current password is incorrect.');

    const hashed = await hashPassword(newPassword.trim());
    const { error: updateError } = await supabase
      .from('students')
      .update({ password: hashed })
      .eq('id', data.id);
    if (updateError) throw new Error(`Failed to update password: ${updateError.message}`);
  },

  // ─── Sub-Admin Management ─────────────────────────────────────────────────

  /**
   * Get all sub-admins.
   * Selects all columns but strips the password before returning to callers.
   */
  async getAllSubAdmins(forceRefresh = false): Promise<SubAdmin[]> {
    if (!forceRefresh && subAdminCache && (Date.now() - lastSubAdminFetch < 60000)) {
      return [...subAdminCache];
    }
    const { data, error } = await supabase
      .from('sub_admins')
      .select('id, full_name, email, role, teacher_type, grade_level, section, subject_field, created_at, created_by')
      .order('created_at', { ascending: false });
    if (error) throw error;
    subAdminCache = (data ?? []).map(toSubAdmin);
    lastSubAdminFetch = Date.now();
    return [...subAdminCache];
  },

  /** Create a new sub-admin — hashes the password before inserting. */
  async createSubAdmin(admin: SubAdmin & { password: string }): Promise<void> {
    const hashed = await hashPassword(admin.password);
    const { error } = await supabase.from('sub_admins').insert({
      id: admin.id,
      full_name: admin.fullName,
      email: admin.email,
      password: hashed,
      role: admin.role,
      teacher_type: admin.teacherType ?? null,
      grade_level: admin.gradeLevel ?? null,
      section: admin.section ?? null,
      subject_field: admin.subjectField ?? null,
      created_by: admin.createdBy,
    });
    if (error) throw error;
    subAdminCache = null;
  },

  async deleteSubAdmin(id: string): Promise<void> {
    const { error } = await supabase.from('sub_admins').delete().eq('id', id);
    if (error) throw error;
    subAdminCache = null;
  },

  /** Update sub-admin details — hashes the password if provided. */
  async updateSubAdmin(id: string, admin: SubAdmin & { password?: string }): Promise<void> {
    const updatePayload: any = {
      full_name: admin.fullName,
      role: admin.role,
      teacher_type: admin.teacherType ?? null,
      grade_level: admin.gradeLevel ?? null,
      section: admin.section ?? null,
      subject_field: admin.subjectField ?? null,
    };
    // Only hash and update the password if a non-empty new password was provided
    if (admin.password && admin.password.trim().length > 0) {
      updatePayload.password = await hashPassword(admin.password);
    }
    const { error } = await supabase.from('sub_admins').update(updatePayload).eq('id', id);
    if (error) throw error;
    subAdminCache = null;
  },

  /** Bulk upsert sub-admins — hashes passwords before saving. */
  async bulkUpsertSubAdmins(admins: (SubAdmin & { password: string })[]): Promise<void> {
    const rows = await Promise.all(admins.map(async a => ({
      id: a.id,
      full_name: a.fullName,
      email: a.email,
      password: await hashPassword(a.password),
      role: a.role,
      teacher_type: a.teacherType ?? null,
      grade_level: a.gradeLevel ?? null,
      section: a.section ?? null,
      subject_field: a.subjectField ?? null,
      created_by: a.createdBy,
    })));
    const { error } = await supabase.from('sub_admins').upsert(rows, { onConflict: 'email' });
    if (error) throw error;
    subAdminCache = null;
  },
  /** Force-reset a sub-admin's password (admin only, no current password needed). */
  async forceResetSubAdminPassword(id: string, newPassword: string): Promise<void> {
    const hashed = await hashPassword(newPassword);
    const { error } = await supabase.from('sub_admins').update({ password: hashed }).eq('id', id);
    if (error) throw new Error(`Failed to reset sub-admin password: ${error.message}`);
    subAdminCache = null;
  },

  /** Force-reset a student's password (registrar only, no current password needed). */
  async forceResetStudentPassword(studentId: string, newPassword: string): Promise<void> {
    const hashed = await hashPassword(newPassword);
    const { error } = await supabase
      .from('students')
      .update({ password: hashed })
      .eq('student_id', studentId);
    if (error) throw new Error(`Failed to reset student password: ${error.message}`);
  },
};
