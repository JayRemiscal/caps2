import { supabase } from '../lib/supabase';

export interface InfoRequest {
  id: string;
  studentId: string;
  studentName: string;
  gradeLevel?: string;
  section?: string;
  status: 'pending' | 'fulfilled';
  gwa?: number;
  behaviorGrade?: string;
  religion?: string;
  isBaptized?: boolean;
  isTransferee?: boolean;
  notes?: string;
  createdAt: string;
  fulfilledAt?: string;
}

export const infoRequestService = {
  async create(request: { studentId: string; studentName: string; gradeLevel?: string; section?: string; notes?: string }): Promise<InfoRequest> {
    const { data, error } = await supabase
      .from('student_info_requests')
      .insert({
        student_id: request.studentId,
        student_name: request.studentName,
        grade_level: request.gradeLevel ?? null,
        section: request.section ?? null,
        status: 'pending',
        notes: request.notes ?? null,
      })
      .select()
      .single();
    if (error) throw error;
    return mapRow(data);
  },

  async getPending(): Promise<InfoRequest[]> {
    const { data, error } = await supabase
      .from('student_info_requests')
      .select('*')
      .eq('status', 'pending')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(mapRow);
  },

  async getAll(): Promise<InfoRequest[]> {
    const { data, error } = await supabase
      .from('student_info_requests')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(mapRow);
  },

  async getByStudentId(studentId: string): Promise<InfoRequest[]> {
    const { data, error } = await supabase
      .from('student_info_requests')
      .select('*')
      .eq('student_id', studentId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(mapRow);
  },

  async fulfill(id: string, fillData: {
    gwa?: number | null;
    behaviorGrade?: string | null;
    religion?: string | null;
    isBaptized?: boolean;
    isTransferee?: boolean;
    transferDate?: string | null;
  }): Promise<void> {
    const { error } = await supabase
      .from('student_info_requests')
      .update({
        status: 'fulfilled',
        fulfilled_at: new Date().toISOString(),
        gwa: fillData.gwa ?? null,
        behavior_grade: fillData.behaviorGrade ?? null,
        religion: fillData.religion ?? null,
        is_baptized: fillData.isBaptized ?? null,
        is_transferee: fillData.isTransferee ?? null,
      })
      .eq('id', id);
    if (error) throw error;
  },

  /** Update a fulfilled request — keeps status 'fulfilled' but overwrites the data fields. */
  async updateFulfilled(id: string, fillData: {
    gwa?: number | null;
    behaviorGrade?: string | null;
    religion?: string | null;
    isBaptized?: boolean;
    isTransferee?: boolean;
    transferDate?: string | null;
  }): Promise<void> {
    const { error } = await supabase
      .from('student_info_requests')
      .update({
        gwa: fillData.gwa ?? null,
        behavior_grade: fillData.behaviorGrade ?? null,
        religion: fillData.religion ?? null,
        is_baptized: fillData.isBaptized ?? null,
        is_transferee: fillData.isTransferee ?? null,
      })
      .eq('id', id);
    if (error) throw error;
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase
      .from('student_info_requests')
      .delete()
      .eq('id', id);
    if (error) throw error;
  },

  async getPendingCount(): Promise<number> {
    const { count, error } = await supabase
      .from('student_info_requests')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'pending');
    if (error) return 0;
    return count ?? 0;
  },
};

function mapRow(r: any): InfoRequest {
  return {
    id: r.id,
    studentId: r.student_id,
    studentName: r.student_name,
    gradeLevel: r.grade_level,
    section: r.section,
    status: r.status,
    gwa: r.gwa,
    behaviorGrade: r.behavior_grade,
    religion: r.religion,
    isBaptized: r.is_baptized,
    isTransferee: r.is_transferee,
    notes: r.notes,
    createdAt: r.created_at,
    fulfilledAt: r.fulfilled_at,
  };
}
