import { supabase } from '../lib/supabase';

export const incidentService = {
  async getAll(): Promise<any[]> {
    const { data, error } = await supabase
      .from('incident_records').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(r => ({
      id: r.id, studentId: r.student_id, studentName: r.student_name,
      reason: r.reason, recordType: r.record_type,
      createdBy: r.created_by, createdAt: r.created_at,
    }));
  },

  async getByStudent(studentId: string): Promise<any[]> {
    const { data, error } = await supabase
      .from('incident_records').select('*').eq('student_id', studentId);
    if (error) throw error;
    return (data ?? []).map(r => ({
      id: r.id, studentId: r.student_id, studentName: r.student_name,
      reason: r.reason, recordType: r.record_type,
      createdBy: r.created_by, createdAt: r.created_at,
    }));
  },

  async create(record: { id: string; studentId: string; studentName: string; reason: string; recordType?: 'incident' | 'behavior'; createdBy: string }): Promise<void> {
    const { error } = await supabase.from('incident_records').insert({
      id: record.id, student_id: record.studentId, student_name: record.studentName,
      reason: record.reason, record_type: record.recordType ?? 'incident',
      created_by: record.createdBy,
    });
    if (error) throw error;
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('incident_records').delete().eq('id', id);
    if (error) throw error;
  },

  async deleteAll(): Promise<void> {
    const { error } = await supabase.from('incident_records').delete().neq('id', '');
    if (error) throw error;
  },

  async deleteAllByType(recordType: 'incident' | 'behavior'): Promise<void> {
    const { error } = await supabase
      .from('incident_records').delete().eq('record_type', recordType);
    if (error) throw error;
  },

  async bulkInsert(records: any[]): Promise<void> {
    const rows = records.map(r => ({
      id: r.id, student_id: r.studentId, student_name: r.studentName,
      reason: r.reason, record_type: r.recordType ?? 'incident',
      created_by: r.createdBy,
    }));
    const { error } = await supabase.from('incident_records').insert(rows);
    if (error) throw error;
  },
};
