import { supabase } from '../lib/supabase';

export const recommendationService = {
  async getAll(): Promise<any[]> {
    const { data, error } = await supabase
      .from('teacher_recommendations').select('*').order('date_submitted', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(r => ({
      id: r.id, teacherName: r.teacher_name, teacherEmail: r.teacher_email,
      studentId: r.student_id, studentName: r.student_name,
      remarks: r.remarks, dateSubmitted: r.date_submitted, status: r.status,
    }));
  },

  async getByStudent(studentId: string): Promise<any[]> {
    const { data, error } = await supabase
      .from('teacher_recommendations').select('*').eq('student_id', studentId);
    if (error) throw error;
    return (data ?? []).map(r => ({
      id: r.id, teacherName: r.teacher_name, teacherEmail: r.teacher_email,
      studentId: r.student_id, studentName: r.student_name,
      remarks: r.remarks, dateSubmitted: r.date_submitted, status: r.status,
    }));
  },

  async getByTeacher(teacherEmail: string, teacherName?: string): Promise<any[]> {
    let query = supabase.from('teacher_recommendations').select('*');
    if (teacherEmail) {
      query = query.eq('teacher_email', teacherEmail);
    } else if (teacherName) {
      query = query.eq('teacher_name', teacherName);
    } else {
      query = query.eq('teacher_email', teacherEmail);
    }
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []).map(r => ({
      id: r.id, teacherName: r.teacher_name, teacherEmail: r.teacher_email,
      studentId: r.student_id, studentName: r.student_name,
      remarks: r.remarks, dateSubmitted: r.date_submitted, status: r.status,
    }));
  },

  async create(rec: any): Promise<void> {
    const { error } = await supabase.from('teacher_recommendations').insert({
      id: rec.id, teacher_name: rec.teacherName, teacher_email: rec.teacherEmail,
      student_id: rec.studentId, student_name: rec.studentName,
      remarks: rec.remarks, status: rec.status ?? 'submitted',
    });
    if (error) throw error;
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('teacher_recommendations').delete().eq('id', id);
    if (error) throw error;
  },

  async deleteByTeacher(teacherEmail: string): Promise<void> {
    const { error } = await supabase.from('teacher_recommendations').delete().eq('teacher_email', teacherEmail);
    if (error) throw error;
  },

  // Teacher-student connections
  async getConnections(teacherEmail: string): Promise<any[]> {
    const { data, error } = await supabase
      .from('teacher_student_connections').select('*').eq('teacher_email', teacherEmail);
    if (error) throw error;
    return (data ?? []).map(r => ({
      id: r.id, teacherEmail: r.teacher_email,
      studentId: r.student_id, connectionType: r.connection_type, createdAt: r.created_at,
    }));
  },

  async upsertConnection(conn: any): Promise<void> {
    const { error } = await supabase.from('teacher_student_connections').upsert({
      id: conn.id, teacher_email: conn.teacherEmail,
      student_id: conn.studentId, connection_type: conn.connectionType,
    }, { onConflict: 'teacher_email,student_id' });
    if (error) throw error;
  },

  async deleteConnectionsByTeacher(teacherEmail: string): Promise<void> {
    const { error } = await supabase.from('teacher_student_connections').delete().eq('teacher_email', teacherEmail);
    if (error) throw error;
  },

  async deleteConnectionsByStudent(studentId: string): Promise<void> {
    const { error } = await supabase.from('teacher_student_connections').delete().eq('student_id', studentId);
    if (error) throw error;
  },
};
