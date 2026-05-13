import { supabase } from '../lib/supabase';

export interface Student {
  id: string;
  studentId: string;
  fullName: string;
  email: string;
  gradeLevel: string;
  section: string;
  currentSection?: string;
  previousSection?: string;
  gwa?: number;
  religion?: string;
  status: 'active' | 'inactive';
  isTransferee?: boolean;
  hasVoted: boolean;
  isCandidate: boolean;
  // Extended fields
  age?: number;
  gender?: string;
  lrn?: string;
  contactNumber?: string;
  homeAddress?: string;
  isBaptized?: boolean;
  password?: string;
  behaviorGrade?: 'A' | 'B' | 'C' | 'D';
  profilePhoto?: string;  // base64 data URL
}

// Map Supabase snake_case → app camelCase
function toStudent(row: any): Student {
  return {
    id: row.id,
    studentId: row.student_id,
    fullName: row.full_name,
    email: row.email ?? '',
    gradeLevel: row.grade_level,
    section: row.section,
    currentSection: row.current_section ?? undefined,
    previousSection: row.previous_section ?? undefined,
    gwa: row.gwa ?? undefined,
    religion: row.religion ?? undefined,
    status: row.status,
    isTransferee: row.is_transferee ?? false,
    hasVoted: row.has_voted ?? false,
    isCandidate: row.is_candidate ?? false,
    // Extended fields
    age: row.age ?? undefined,
    gender: row.gender ?? undefined,
    lrn: row.lrn ?? undefined,
    contactNumber: row.contact_number ?? undefined,
    homeAddress: row.home_address ?? undefined,
    isBaptized: row.is_baptized ?? undefined,
    password: row.password ?? undefined,
    behaviorGrade: row.behavior_grade ?? undefined,
    profilePhoto: row.profile_photo ?? undefined,
  };
}

function toRow(s: Partial<Student> & { id: string; studentId: string }) {
  return {
    id: s.id,
    student_id: s.studentId,
    full_name: s.fullName,
    email: s.email ?? null,
    grade_level: s.gradeLevel,
    section: s.section,
    current_section: s.currentSection ?? null,
    previous_section: s.previousSection ?? null,
    gwa: s.gwa ?? null,
    religion: s.religion ?? null,
    status: s.status ?? 'active',
    is_transferee: s.isTransferee ?? false,
    has_voted: s.hasVoted ?? false,
    is_candidate: s.isCandidate ?? false,
    // Extended fields
    age: s.age ?? null,
    gender: s.gender ?? null,
    lrn: s.lrn ?? null,
    contact_number: s.contactNumber ?? null,
    home_address: s.homeAddress ?? null,
    is_baptized: s.isBaptized ?? null,
    password: s.password ?? null,
    behavior_grade: s.behaviorGrade ?? null,
  };
}

export const studentService = {
  async getAll(): Promise<Student[]> {
    const { data, error } = await supabase.from('students').select('*').order('full_name');
    if (error) throw error;
    return (data ?? []).map(toStudent);
  },

  async getById(studentId: string): Promise<Student | null> {
    const { data, error } = await supabase
      .from('students').select('*').eq('student_id', studentId).maybeSingle();
    if (error) return null;
    return data ? toStudent(data) : null;
  },

  async getByEmail(email: string): Promise<Student | null> {
    const { data, error } = await supabase
      .from('students').select('*').eq('email', email).maybeSingle();
    if (error) return null;
    return data ? toStudent(data) : null;
  },

  async create(student: Student): Promise<void> {
    const { error } = await supabase.from('students').insert(toRow(student));
    if (error) throw error;
  },

  async update(id: string, updates: Partial<Student>): Promise<void> {
    const row: any = {};
    if (updates.fullName !== undefined) row.full_name = updates.fullName;
    if (updates.email !== undefined) row.email = updates.email;
    if (updates.gradeLevel !== undefined) row.grade_level = updates.gradeLevel;
    if (updates.section !== undefined) row.section = updates.section;
    if (updates.currentSection !== undefined) row.current_section = updates.currentSection;
    if (updates.previousSection !== undefined) row.previous_section = updates.previousSection;
    if (updates.gwa !== undefined) row.gwa = updates.gwa;
    if (updates.religion !== undefined) row.religion = updates.religion;
    if (updates.status !== undefined) row.status = updates.status;
    if (updates.isTransferee !== undefined) row.is_transferee = updates.isTransferee;
    if (updates.hasVoted !== undefined) row.has_voted = updates.hasVoted;
    if (updates.isCandidate !== undefined) row.is_candidate = updates.isCandidate;
    // Extended fields
    if (updates.age !== undefined) row.age = updates.age;
    if (updates.gender !== undefined) row.gender = updates.gender;
    if (updates.lrn !== undefined) row.lrn = updates.lrn;
    if (updates.contactNumber !== undefined) row.contact_number = updates.contactNumber;
    if (updates.homeAddress !== undefined) row.home_address = updates.homeAddress;
    if (updates.isBaptized !== undefined) row.is_baptized = updates.isBaptized;
    if (updates.password !== undefined) row.password = updates.password;
    if (updates.behaviorGrade !== undefined) row.behavior_grade = updates.behaviorGrade;
    if (updates.profilePhoto !== undefined) row.profile_photo = updates.profilePhoto;
    const { error } = await supabase.from('students').update(row).eq('id', id);
    if (error) throw error;
  },

  async bulkUpsert(students: Student[]): Promise<void> {
    const rows = students.map(toRow);
    const { error } = await supabase.from('students').upsert(rows, { onConflict: 'student_id' });
    if (error) throw error;
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('students').delete().eq('id', id);
    if (error) throw error;
  },

  async markVoted(studentId: string): Promise<void> {
    const { error } = await supabase
      .from('students').update({ has_voted: true }).eq('student_id', studentId);
    if (error) throw error;
  },
};
