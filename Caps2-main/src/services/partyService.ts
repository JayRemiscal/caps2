import { supabase } from '../lib/supabase';

export interface Party {
  id: string;
  partyName: string;
  creatorStudentId: string;
  description?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewedAt?: string;
  reviewerNote?: string;
}

function toParty(row: any): Party {
  return {
    id: row.id,
    partyName: row.party_name,
    creatorStudentId: row.creator_student_id,
    description: row.description ?? undefined,
    status: row.status,
    reviewedBy: row.reviewed_by ?? undefined,
    reviewedAt: row.reviewed_at ?? undefined,
    reviewerNote: row.reviewer_note ?? undefined,
  };
}

export const partyService = {
  async getAllParties(): Promise<Party[]> {
    const { data, error } = await supabase.from('parties').select('*').order('party_name');
    if (error) throw error;
    return (data ?? []).map(toParty);
  },

  async getPartyByCreator(studentId: string): Promise<Party | null> {
    const { data, error } = await supabase
      .from('parties').select('*').eq('creator_student_id', studentId).maybeSingle();
    if (error) return null;
    return data ? toParty(data) : null;
  },

  async getPartyByName(partyName: string): Promise<Party | null> {
    if (!partyName || !partyName.trim()) return null;
    const { data, error } = await supabase
      .from('parties').select('*').ilike('party_name', partyName.trim()).maybeSingle();
    if (error) return null;
    return data ? toParty(data) : null;
  },

  async upsertParty(party: Party): Promise<void> {
    const { error } = await supabase.from('parties').upsert({
      id: party.id,
      party_name: party.partyName,
      creator_student_id: party.creatorStudentId,
      description: party.description ?? null,
      status: party.status,
      reviewed_by: party.reviewedBy ?? null,
      reviewed_at: party.reviewedAt ?? null,
      reviewer_note: party.reviewerNote ?? null,
    }, { onConflict: 'id' });
    if (error) throw error;
  },

  async updatePartyStatus(id: string, status: 'approved' | 'rejected', reviewedBy: string, reviewerNote?: string): Promise<void> {
    const { error } = await supabase.from('parties').update({
      status, reviewed_by: reviewedBy,
      reviewed_at: new Date().toISOString(),
      reviewer_note: reviewerNote ?? null,
    }).eq('id', id);
    if (error) throw error;
  },

  async deleteParty(id: string): Promise<void> {
    const { error } = await supabase.from('parties').delete().eq('id', id);
    if (error) throw error;
  },

  async getPartyByMember(studentId: string): Promise<any | null> {
    const { data } = await supabase
      .from('party_members').select('party_id').eq('student_id', studentId).maybeSingle();
    if (!data) return null;
    const { data: party } = await supabase
      .from('parties').select('*').eq('id', data.party_id).maybeSingle();
    return party ? { id: party.id, partyName: party.party_name, status: party.status, creatorStudentId: party.creator_student_id } : null;
  },

  async getMembers(partyId: string): Promise<string[]> {
    const { data } = await supabase.from('party_members').select('student_id').eq('party_id', partyId);
    return (data ?? []).map(r => r.student_id);
  },

  async addMember(partyId: string, studentId: string): Promise<void> {
    const { error } = await supabase.from('party_members')
      .upsert({ party_id: partyId, student_id: studentId }, { onConflict: 'party_id,student_id' });
    if (error) throw error;
  },

  async removeMember(partyId: string, studentId: string): Promise<void> {
    const { error } = await supabase.from('party_members')
      .delete().eq('party_id', partyId).eq('student_id', studentId);
    if (error) throw error;
  },
};
