import { supabase } from '../lib/supabase';

export interface SubAdmin {
  id: string;
  fullName: string;
  email: string;
  password: string;
  role: 'principal' | 'teacher' | 'registrar' | 'studentaffair';
  teacherType?: 'adviser' | 'subject';
  gradeLevel?: string;
  section?: string;
  subjectField?: string;
  createdAt: string;
  createdBy: string;
}

function toSubAdmin(row: any): SubAdmin {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    password: row.password,
    role: row.role,
    teacherType: row.teacher_type ?? undefined,
    gradeLevel: row.grade_level ?? undefined,
    section: row.section ?? undefined,
    subjectField: row.subject_field ?? undefined,
    createdAt: row.created_at,
    createdBy: row.created_by,
  };
}

export const authService = {
  /** Login as admin — returns display name or null if credentials invalid */
  async loginAdmin(email: string, password: string): Promise<string | null> {
    const DEFAULT_ADMIN = { email: 'admin@mma.edu', password: 'admin123' };

    try {
      // Query by email ONLY — compare password client-side so full_name is always read from DB
      const { data, error } = await supabase
        .from('admin_accounts')
        .select('email, password, full_name')
        .eq('email', email)
        .maybeSingle();

      if (!error && data) {
        // Row found — verify password matches
        if (data.password === password) {
          // Return DB name, falling back to default only if column is null/empty
          return data.full_name?.trim() || 'CeSA Admin';
        }
        // Wrong password
        return null;
      }
    } catch (_) {
      // Supabase unreachable — fall through to hardcoded check
    }

    // No DB row found — use hardcoded default credentials as last resort
    if (email === DEFAULT_ADMIN.email && password === DEFAULT_ADMIN.password) {
      return 'CeSA Admin';
    }
    return null;
  },

  /** Verify current admin password — checks DB first, falls back to hardcoded default */
  async verifyAdminPassword(email: string, password: string): Promise<boolean> {
    const DEFAULT_ADMIN = { email: 'admin@mma.edu', password: 'admin123' };
    try {
      const { data, error } = await supabase
        .from('admin_accounts')
        .select('email, password')
        .eq('email', email)
        .maybeSingle();
      if (!error && data) {
        // Row found — compare stored password
        return data.password === password;
      }
    } catch {
      // Fall through to hardcoded check
    }
    // Fallback: allow default credential
    return email === DEFAULT_ADMIN.email && password === DEFAULT_ADMIN.password;
  },

  /** Update admin display name — uses upsert so it works even if row is new */
  async updateAdminName(email: string, newName: string): Promise<void> {
    // Update by email — returns updated rows in data
    const { data, error: updateError } = await supabase
      .from('admin_accounts')
      .update({ full_name: newName })
      .eq('email', email)
      .select();

    if (updateError) {
      throw new Error(`Failed to update name: ${updateError.message}`);
    }

    // If 0 rows were updated, the row doesn't exist yet — upsert it
    if (!data || data.length === 0) {
      // Fetch existing password first so we don't overwrite it with null
      const { data: existing } = await supabase
        .from('admin_accounts').select('password').eq('email', email).maybeSingle();
      const { error: upsertError } = await supabase
        .from('admin_accounts')
        .upsert({ email, full_name: newName, password: existing?.password ?? 'admin123' }, { onConflict: 'email' });
      if (upsertError) throw new Error(`Failed to save name: ${upsertError.message}`);
    }
  },

  /** Update admin password */
  async updateAdminPassword(email: string, currentPassword: string, newPassword: string): Promise<void> {
    // Verify current password (with hardcoded fallback)
    const valid = await this.verifyAdminPassword(email, currentPassword);
    if (!valid) throw new Error('Current password is incorrect.');

    // Try UPDATE first — returns updated rows in data
    const { data, error: updateError } = await supabase
      .from('admin_accounts')
      .update({ password: newPassword })
      .eq('email', email)
      .select();

    if (updateError) throw new Error(`Failed to update password: ${updateError.message}`);

    // If 0 rows matched, the row doesn't exist yet — upsert it
    if (!data || data.length === 0) {
      const { error: upsertError } = await supabase
        .from('admin_accounts')
        .upsert({ email, password: newPassword, full_name: 'CeSA Admin' }, { onConflict: 'email' });
      if (upsertError) throw new Error(`Failed to save password: ${upsertError.message}`);
    }
  },

  /** Verify current sub-admin password */
  async verifySubAdminPassword(id: string, password: string): Promise<boolean> {
    const { data, error } = await supabase
      .from('sub_admins')
      .select('id, password')
      .eq('id', id)
      .maybeSingle();
    if (error || !data) return false;
    return data.password === password;
  },

  /** Update sub-admin display name */
  async updateSubAdminName(id: string, newName: string): Promise<void> {
    const { error } = await supabase
      .from('sub_admins')
      .update({ full_name: newName })
      .eq('id', id);
    if (error) throw error;
  },

  /** Update sub-admin password */
  async updateSubAdminPassword(id: string, currentPassword: string, newPassword: string): Promise<void> {
    const valid = await this.verifySubAdminPassword(id, currentPassword);
    if (!valid) throw new Error('Current password is incorrect.');
    const { error } = await supabase
      .from('sub_admins')
      .update({ password: newPassword })
      .eq('id', id);
    if (error) throw error;
  },

  /** Login as sub-admin — returns role or null */
  async loginSubAdmin(email: string, password: string): Promise<SubAdmin | null> {
    const { data, error } = await supabase
      .from('sub_admins')
      .select('*')
      .eq('email', email)
      .eq('password', password)
      .maybeSingle();
    if (error || !data) return null;
    return toSubAdmin(data);
  },

  /** Login as student — password defaults to studentId, respects custom password if set */
  async loginStudent(studentId: string, password: string): Promise<boolean> {
    const { data, error } = await supabase
      .from('students')
      .select('student_id, password, status')
      .eq('student_id', studentId)
      .eq('status', 'active')
      .maybeSingle();
    if (error || !data) return false;
    // If a custom password has been saved, require it; otherwise default is the student ID
    const stored = data.password ?? null;
    return stored ? password === stored : password === data.student_id;
  },

  /** Update student password — verifies current password first */
  async updateStudentPassword(studentId: string, currentPassword: string, newPassword: string): Promise<void> {
    const { data, error } = await supabase
      .from('students')
      .select('id, student_id, password')
      .eq('student_id', studentId)
      .eq('status', 'active')
      .maybeSingle();
    if (error || !data) throw new Error('Student not found.');

    // Verify current password with trimming for safety.
    // If a custom password is stored, require it — the student ID is only accepted
    // when no custom password has been set yet (first-time default).
    const stored = (data.password ?? '').trim();
    const defaultPw = data.student_id.trim();
    const entered = currentPassword.trim();
    const valid = stored.length > 0 ? entered === stored : entered === defaultPw;
    if (!valid) throw new Error('Current password is incorrect.');

    const { error: updateError } = await supabase
      .from('students')
      .update({ password: newPassword })
      .eq('id', data.id);
    if (updateError) throw new Error(`Failed to update password: ${updateError.message}`);
  },

  /** Sub-admin management */
  async getAllSubAdmins(): Promise<SubAdmin[]> {
    const { data, error } = await supabase.from('sub_admins').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(toSubAdmin);
  },

  async createSubAdmin(admin: SubAdmin): Promise<void> {
    const { error } = await supabase.from('sub_admins').insert({
      id: admin.id,
      full_name: admin.fullName,
      email: admin.email,
      password: admin.password,
      role: admin.role,
      teacher_type: admin.teacherType ?? null,
      grade_level: admin.gradeLevel ?? null,
      section: admin.section ?? null,
      subject_field: admin.subjectField ?? null,
      created_by: admin.createdBy,
    });
    if (error) throw error;
  },

  async deleteSubAdmin(id: string): Promise<void> {
    const { error } = await supabase.from('sub_admins').delete().eq('id', id);
    if (error) throw error;
  },

  async updateSubAdmin(id: string, admin: SubAdmin): Promise<void> {
    const { error } = await supabase.from('sub_admins').update({
      full_name: admin.fullName,
      password: admin.password,
      role: admin.role,
      teacher_type: admin.teacherType ?? null,
      grade_level: admin.gradeLevel ?? null,
      section: admin.section ?? null,
      subject_field: admin.subjectField ?? null,
    }).eq('id', id);
    if (error) throw error;
  },

  async bulkUpsertSubAdmins(admins: SubAdmin[]): Promise<void> {
    const rows = admins.map(a => ({
      id: a.id,
      full_name: a.fullName,
      email: a.email,
      password: a.password,
      role: a.role,
      teacher_type: a.teacherType ?? null,
      grade_level: a.gradeLevel ?? null,
      section: a.section ?? null,
      subject_field: a.subjectField ?? null,
      created_by: a.createdBy,
    }));
    const { error } = await supabase.from('sub_admins').upsert(rows, { onConflict: 'email' });
    if (error) throw error;
  },
};
