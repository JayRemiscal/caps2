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
  photo?: string;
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
  photo?: string;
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
  const photo = studentPhoto || row.photo_url || undefined;
  return {
    id: row.id,
    studentId: row.student_id,
    fullName: row.full_name,
    email: row.email ?? undefined,
    phone: phone ?? row.contact_number ?? row.phone ?? undefined,
    gradeLevel: row.grade_level,
    position: row.position,
    platform: row.platform ?? undefined,
    photo: photo,
    photoUrl: photo,
    partyAffiliation: row.party_affiliation ?? undefined,
    status: row.status,
    applicationDate: row.application_date,
    voteCount: row.vote_count ?? 0,
  };
}

function toApplication(row: any, studentPhoto?: string): CandidacyApplication {
  const photo = studentPhoto || row.photo_url || undefined;
  return {
    id: row.id,
    studentId: row.student_id,
    fullName: row.full_name,
    email: row.email ?? undefined,
    gradeLevel: row.grade_level,
    positionApplying: row.position_applying,
    platformStatement: row.platform_statement ?? undefined,
    partyAffiliation: row.party_affiliation ?? undefined,
    photo: photo,
    photoUrl: photo,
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

    const studentIds = [...new Set(rows.map((r: any) => String(r.student_id || '').trim()).filter(Boolean))];
    const emails = [...new Set(rows.map((r: any) => String(r.email || '').trim().toLowerCase()).filter(Boolean))];
    let photoMap: Record<string, string> = {};
    let photoByEmail: Record<string, string> = {};

    if (studentIds.length > 0 || emails.length > 0) {
      if (studentIds.length > 0) {
        const { data: studentsById } = await supabase
          .from('students')
          .select('student_id, email, profile_photo')
          .in('student_id', studentIds);
        if (studentsById) {
          for (const s of studentsById) {
            const sid = String(s.student_id || '').trim();
            const semail = String(s.email || '').trim().toLowerCase();
            if (sid && s.profile_photo) photoMap[sid] = s.profile_photo;
            if (semail && s.profile_photo) photoByEmail[semail] = s.profile_photo;
          }
        }
      }
      if (emails.length > 0) {
        const { data: studentsByEmail } = await supabase
          .from('students')
          .select('student_id, email, profile_photo')
          .in('email', emails);
        if (studentsByEmail) {
          for (const s of studentsByEmail) {
            const sid = String(s.student_id || '').trim();
            const semail = String(s.email || '').trim().toLowerCase();
            if (sid && s.profile_photo) photoMap[sid] = s.profile_photo;
            if (semail && s.profile_photo) photoByEmail[semail] = s.profile_photo;
          }
        }
      }
    }

    applicationsCache = rows.map((r: any) => {
      const sid = String(r.student_id || '').trim();
      const semail = String(r.email || '').trim().toLowerCase();
      const livePhoto = photoMap[sid] || photoByEmail[semail] || r.photo_url || undefined;
      return toApplication(r, livePhoto);
    });
    lastApplicationsFetch = Date.now();
    return [...applicationsCache];
  },

  async getApplicationByStudent(studentId: string): Promise<CandidacyApplication | null> {
    const trimmedId = String(studentId || '').trim();
    const { data, error } = await supabase
      .from('candidacy_applications').select('*')
      .eq('student_id', trimmedId)
      .order('submitted_date', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error || !data) return null;

    // Fetch live profile photo from students table
    const { data: student } = await supabase
      .from('students')
      .select('profile_photo')
      .eq('student_id', trimmedId)
      .maybeSingle();

    return toApplication(data, student?.profile_photo || undefined);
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

  async resolveTieBreaker(idOrStudentId: string): Promise<void> {
    const { data: app, error: fetchError } = await supabase
      .from('candidacy_applications')
      .select('id, reviewer_note')
      .or(`id.eq.${idOrStudentId},student_id.eq.${idOrStudentId}`)
      .limit(1)
      .maybeSingle();
      
    if (fetchError || !app) throw fetchError || new Error('Application record not found');
    
    const note = app.reviewer_note || '';
    if (!note.includes('[TIE_BREAKER_WINNER]')) {
      const { error: updateError } = await supabase.from('candidacy_applications').update({
        reviewer_note: note ? `${note} [TIE_BREAKER_WINNER]` : '[TIE_BREAKER_WINNER]'
      }).eq('id', app.id);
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

    // Enrich with contact_number and live profile_photo from students table (by student_id and email)
    const studentIds = [...new Set(rows.map((r: any) => String(r.student_id || '').trim()).filter(Boolean))];
    const emails = [...new Set(rows.map((r: any) => String(r.email || '').trim().toLowerCase()).filter(Boolean))];
    let phoneMap: Record<string, string> = {};
    let photoMap: Record<string, string> = {};
    let photoByEmail: Record<string, string> = {};

    if (studentIds.length > 0 || emails.length > 0) {
      if (studentIds.length > 0) {
        const { data: studentsById } = await supabase
          .from('students')
          .select('student_id, email, contact_number, profile_photo')
          .in('student_id', studentIds);
        if (studentsById) {
          for (const s of studentsById) {
            const sid = String(s.student_id || '').trim();
            const semail = String(s.email || '').trim().toLowerCase();
            if (sid && s.contact_number) phoneMap[sid] = s.contact_number;
            if (sid && s.profile_photo) photoMap[sid] = s.profile_photo;
            if (semail && s.profile_photo) photoByEmail[semail] = s.profile_photo;
          }
        }
      }
      if (emails.length > 0) {
        const { data: studentsByEmail } = await supabase
          .from('students')
          .select('student_id, email, contact_number, profile_photo')
          .in('email', emails);
        if (studentsByEmail) {
          for (const s of studentsByEmail) {
            const sid = String(s.student_id || '').trim();
            const semail = String(s.email || '').trim().toLowerCase();
            if (sid && s.contact_number) phoneMap[sid] = s.contact_number;
            if (sid && s.profile_photo) photoMap[sid] = s.profile_photo;
            if (semail && s.profile_photo) photoByEmail[semail] = s.profile_photo;
          }
        }
      }
    }

    candidatesCache = rows.map((r: any) => {
      const sid = String(r.student_id || '').trim();
      const semail = String(r.email || '').trim().toLowerCase();
      const livePhoto = photoMap[sid] || photoByEmail[semail] || r.photo_url || undefined;
      const phone = phoneMap[sid] || undefined;
      return toCandidate(r, phone, livePhoto);
    });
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
