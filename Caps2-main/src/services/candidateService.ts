import { supabase } from '../lib/supabase';

export interface Candidate {
  id: string;
  studentId: string;
  fullName: string;
  email?: string;
  phone?: string;
  gradeLevel: string;
  position: string;
  platform?: string;
  photoUrl?: string;
  partyAffiliation?: string;
  status: 'pending' | 'submitted' | 'approved' | 'rejected' | 'pending_president_approval';
  applicationDate: string;
  voteCount?: number;
}

export interface CandidacyApplication {
  id: string;
  studentId: string;
  fullName: string;
  email?: string;
  gradeLevel: string;
  positionApplying: string;
  platformStatement?: string;
  partyAffiliation?: string;
  photoUrl?: string;
  reasonForJoining?: string;
  status: 'draft' | 'submitted' | 'approved' | 'rejected' | 'pending';
  submittedDate?: string;
  reviewedBy?: string;
  reviewedDate?: string;
  reviewerNote?: string;
  isDraft?: boolean;
}

function toCandidate(row: any, phone?: string, studentPhoto?: string): Candidate {
  return {
    id: row.id,
    studentId: row.student_id,
    fullName: row.full_name,
    email: row.email ?? undefined,
    phone: phone ?? row.contact_number ?? row.phone ?? undefined,
    gradeLevel: row.grade_level,
    position: row.position,
    platform: row.platform ?? undefined,
    photoUrl: studentPhoto || row.photo_url || undefined,
    partyAffiliation: row.party_affiliation ?? undefined,
    status: row.status,
    applicationDate: row.application_date,
    voteCount: row.vote_count ?? 0,
  };
}

function toApplication(row: any, studentPhoto?: string): CandidacyApplication {
  return {
    id: row.id,
    studentId: row.student_id,
    fullName: row.full_name,
    email: row.email ?? undefined,
    gradeLevel: row.grade_level,
    positionApplying: row.position_applying,
    platformStatement: row.platform_statement ?? undefined,
    partyAffiliation: row.party_affiliation ?? undefined,
    photoUrl: studentPhoto || row.photo_url || undefined,
    reasonForJoining: row.reason_for_joining ?? undefined,
    status: row.status,
    submittedDate: row.submitted_date ?? undefined,
    reviewedBy: row.reviewed_by ?? undefined,
    reviewedDate: row.reviewed_date ?? undefined,
    reviewerNote: row.reviewer_note ?? undefined,
    isDraft: row.is_draft ?? true,
  };
}

let applicationsCache: CandidacyApplication[] | null = null;
let lastApplicationsFetch = 0;

let candidatesCache: Candidate[] | null = null;
let lastCandidatesFetch = 0;

export const candidateService = {
  // ── Candidacy Applications ──────────────────────────────────────
  invalidateCache(): void {
    candidatesCache = null;
    applicationsCache = null;
    lastCandidatesFetch = 0;
    lastApplicationsFetch = 0;
  },

  async getAllApplications(forceRefresh = false): Promise<CandidacyApplication[]> {
    if (!forceRefresh && applicationsCache && (Date.now() - lastApplicationsFetch < 60000)) {
      return [...applicationsCache];
    }
    const { data, error } = await supabase
      .from('candidacy_applications').select('*').order('submitted_date', { ascending: false });
    if (error) throw error;
    const rows = data ?? [];

    const studentIds = [...new Set(rows.map((r: any) => r.student_id).filter(Boolean))];
    let photoMap: Record<string, string> = {};
    if (studentIds.length > 0) {
      const { data: students } = await supabase
        .from('students')
        .select('student_id, profile_photo')
        .in('student_id', studentIds);
      if (students) {
        for (const s of students) {
          if (s.student_id && s.profile_photo) {
            photoMap[s.student_id] = s.profile_photo;
          }
        }
      }
    }

    applicationsCache = rows.map((r: any) => toApplication(r, photoMap[r.student_id]));
    lastApplicationsFetch = Date.now();
    return [...applicationsCache];
  },

  async getApplicationByStudent(studentId: string): Promise<CandidacyApplication | null> {
    const { data, error } = await supabase
      .from('candidacy_applications').select('*')
      .eq('student_id', studentId)
      .order('submitted_date', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) return null;
    return data ? toApplication(data) : null;
  },

  async upsertApplication(app: CandidacyApplication): Promise<void> {
    const { error } = await supabase.from('candidacy_applications').upsert({
      id: app.id,
      student_id: app.studentId,
      full_name: app.fullName,
      email: app.email ?? null,
      grade_level: app.gradeLevel,
      position_applying: app.positionApplying,
      platform_statement: app.platformStatement ?? null,
      party_affiliation: app.partyAffiliation ?? null,
      photo_url: app.photoUrl ?? null,
      reason_for_joining: app.reasonForJoining ?? null,
      status: app.status,
      submitted_date: app.submittedDate ?? null,
      reviewed_by: app.reviewedBy ?? null,
      reviewed_date: app.reviewedDate ?? null,
      reviewer_note: app.reviewerNote ?? null,
      is_draft: app.isDraft ?? true,
    }, { onConflict: 'id' });
    if (error) throw error;
    applicationsCache = null;
  },

  async updateApplicationStatus(
    id: string,
    status: 'approved' | 'rejected' | 'submitted',
    reviewedBy: string,
    reviewerNote?: string,
  ): Promise<void> {
    const { error } = await supabase.from('candidacy_applications').update({
      status,
      reviewed_by: reviewedBy,
      reviewed_date: new Date().toISOString(),
      reviewer_note: reviewerNote ?? null,
      is_draft: false,
    }).eq('id', id);
    if (error) throw error;
    applicationsCache = null;
  },

  async resolveTieBreaker(applicationId: string): Promise<void> {
    const { data: app, error: fetchError } = await supabase
      .from('candidacy_applications')
      .select('reviewer_note')
      .eq('id', applicationId)
      .single();
      
    if (fetchError) throw fetchError;
    
    const note = app?.reviewer_note || '';
    if (!note.includes('[TIE_BREAKER_WINNER]')) {
      const { error: updateError } = await supabase.from('candidacy_applications').update({
        reviewer_note: note ? `${note} [TIE_BREAKER_WINNER]` : '[TIE_BREAKER_WINNER]'
      }).eq('id', applicationId);
      if (updateError) throw updateError;
      applicationsCache = null;
    }
  },

  // Update by student_id — more reliable for cases where the candidacy_application ID may differ
  async updateApplicationStatusByStudentId(
    studentId: string,
    status: 'approved' | 'rejected' | 'submitted',
    reviewedBy: string,
    reviewerNote?: string,
  ): Promise<void> {
    const { error } = await supabase.from('candidacy_applications').update({
      status,
      reviewed_by: reviewedBy,
      reviewed_date: new Date().toISOString(),
      reviewer_note: reviewerNote ?? null,
      is_draft: false,
    }).eq('student_id', studentId);
    if (error) throw error;
    applicationsCache = null;
  },


  // ── Candidates (ballot) ─────────────────────────────────────────
  async getAllCandidates(forceRefresh = false): Promise<Candidate[]> {
    if (!forceRefresh && candidatesCache && (Date.now() - lastCandidatesFetch < 60000)) {
      return [...candidatesCache];
    }
    const { data, error } = await supabase
      .from('candidates').select('*').order('position');
    if (error) throw error;
    const rows = data ?? [];

    // Enrich with contact_number and profile_photo from students table
    const studentIds = [...new Set(rows.map((r: any) => r.student_id).filter(Boolean))];
    let phoneMap: Record<string, string> = {};
    let photoMap: Record<string, string> = {};
    if (studentIds.length > 0) {
      const { data: students } = await supabase
        .from('students')
        .select('student_id, contact_number, profile_photo')
        .in('student_id', studentIds);
      if (students) {
        for (const s of students) {
          if (s.student_id && s.contact_number) {
            phoneMap[s.student_id] = s.contact_number;
          }
          if (s.student_id && s.profile_photo) {
            photoMap[s.student_id] = s.profile_photo;
          }
        }
      }
    }

    candidatesCache = rows.map((r: any) => toCandidate(r, phoneMap[r.student_id], photoMap[r.student_id]));
    lastCandidatesFetch = Date.now();
    return [...candidatesCache];
  },

  async upsertCandidate(candidate: Candidate): Promise<void> {
    const { error } = await supabase.from('candidates').upsert({
      id: candidate.id,
      student_id: candidate.studentId,
      full_name: candidate.fullName,
      email: candidate.email ?? null,
      grade_level: candidate.gradeLevel,
      position: candidate.position,
      platform: candidate.platform ?? null,
      photo_url: candidate.photoUrl ?? null,
      party_affiliation: candidate.partyAffiliation ?? null,
      status: candidate.status,
      application_date: candidate.applicationDate,
      vote_count: candidate.voteCount ?? 0,
    }, { onConflict: 'id' });
    if (error) throw error;
    candidatesCache = null;
  },

  async updateCandidateStatus(id: string, status: 'approved' | 'pending' | 'rejected' | 'submitted' | 'pending_president_approval'): Promise<void> {
    const { error } = await supabase.from('candidates').update({ status }).eq('id', id);
    if (error) throw error;
    candidatesCache = null;
  },

  async deleteCandidate(id: string): Promise<void> {
    const { error } = await supabase.from('candidates').delete().eq('id', id);
    if (error) throw error;
    candidatesCache = null;
  },

  async withdrawCandidacy(studentId: string, partyAffiliation?: string, isPresident: boolean = false): Promise<void> {
    if (isPresident && partyAffiliation) {
      // Find the party ID to delete its members
      const { data: party } = await supabase
        .from('parties')
        .select('id')
        .eq('party_name', partyAffiliation)
        .maybeSingle();

      if (party) {
        await supabase.from('party_members').delete().eq('party_id', party.id);
        await supabase.from('parties').delete().eq('id', party.id);
      }

      await supabase.from('candidacy_applications').delete().eq('party_affiliation', partyAffiliation);
      await supabase.from('candidates').delete().eq('party_affiliation', partyAffiliation);
    } else {
      await supabase.from('candidacy_applications').delete().eq('student_id', studentId);
      
      // If the student is in a party, also remove them from party_members
      if (partyAffiliation) {
        const { data: party } = await supabase
          .from('parties')
          .select('id')
          .eq('party_name', partyAffiliation)
          .maybeSingle();
        if (party) {
          await supabase.from('party_members').delete().eq('party_id', party.id).eq('student_id', studentId);
        }
      }
      await supabase.from('candidates').delete().eq('student_id', studentId);
    }
    applicationsCache = null;
    candidatesCache = null;
  },
};
