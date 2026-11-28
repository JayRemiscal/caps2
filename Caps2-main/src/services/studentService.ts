import { supabase } from '../lib/supabase';

export interface Student {
  id: string;
  studentId: string;
  // Separate name fields (stored combined in DB as full_name)
  firstName: string;
  middleName: string;
  lastName: string;
  /** Computed display name: "LastName, FirstName MiddleName" */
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
  transferDate?: string;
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
  createdAt?: string;
}

function generateUUID() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    var r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

/** Parse "LastName, FirstName MiddleName" → { lastName, firstName, middleName }
 * Handles:
 * - Explicit separator `\u200B` when stored with middle name/initial
 * - Middle initials ending in "." (e.g. "S.") or 1 letter (e.g. "M")
 * - Compound first names (e.g. "jay jay", "Mary Jane", "James Patrick") without middle names
 */
export function parseName(fullName: string): { lastName: string; firstName: string; middleName: string } {
  if (!fullName) return { lastName: '', firstName: '', middleName: '' };

  const raw = fullName.trim();

  // 1. If explicit zero-width space separator \u200B is present (unambiguous marker for middleName)
  if (raw.includes('\u200B')) {
    const parts = raw.split('\u200B');
    const beforeMid = parts[0].trim();
    const mid = parts.slice(1).join('').trim();
    if (beforeMid.includes(', ')) {
      const commaIdx = beforeMid.indexOf(', ');
      return {
        lastName: beforeMid.slice(0, commaIdx).trim(),
        firstName: beforeMid.slice(commaIdx + 2).trim(),
        middleName: mid
      };
    } else {
      return {
        lastName: '',
        firstName: beforeMid,
        middleName: mid
      };
    }
  }

  // 2. Standard "LastName, FirstName" or "LastName, FirstName MiddleName"
  if (raw.includes(', ')) {
    const commaIdx = raw.indexOf(', ');
    const last = raw.slice(0, commaIdx).trim();
    const rest = raw.slice(commaIdx + 2).trim();

    const words = rest.split(/\s+/).filter(Boolean);
    if (words.length <= 1) {
      // Only one word after comma — it's the first name, no middle name
      return { lastName: last, firstName: rest, middleName: '' };
    }

    const lastWord = words[words.length - 1];

    // Check if the last word is an initial (e.g. "M.", "S.", "M", "S")
    const isInitial = lastWord.length === 1 || (lastWord.length <= 3 && lastWord.endsWith('.'));

    // Check if the words are repeated first names, e.g. "jay jay"
    const isRepeatedFirstName = words.length === 2 && words[0].toLowerCase() === words[1].toLowerCase();

    // If it is an initial and NOT a repeated word, treat as middle initial
    if (isInitial && !isRepeatedFirstName) {
      const first = words.slice(0, -1).join(' ').trim();
      return { lastName: last, firstName: first, middleName: lastWord };
    }

    // If 3 or more words (e.g. "Sacay, Pya Monteza" or "Juan Carlos Santos"), last word is likely middle name
    if (words.length >= 3 && !isRepeatedFirstName) {
      const first = words.slice(0, -1).join(' ').trim();
      return { lastName: last, firstName: first, middleName: lastWord };
    }

    // Default for 2 words with no initial (e.g. "jay jay", "James Patrick", "Mary Jane"):
    // It is a compound first name with NO middle name!
    return { lastName: last, firstName: rest, middleName: '' };
  }

  // Fallback: no comma — treat whole string as firstName
  return { lastName: '', firstName: raw.replace(/\u200B/g, '').trim(), middleName: '' };
}

/** Build combined full_name from parts */
export function buildFullName(lastName?: string, firstName?: string, middleName?: string): string {
  const last = lastName?.trim() || '';
  const first = firstName?.trim() || '';
  const mid = middleName?.trim() || '';
  if (last) {
    return mid ? `${last}, ${first}\u200B ${mid}` : `${last}, ${first}`;
  }
  return mid ? `${first}\u200B ${mid}` : first;
}

// Map Supabase snake_case → app camelCase
function toStudent(row: any): Student {
  const rawFullName = row.full_name ?? '';
  const { lastName, firstName, middleName } = parseName(rawFullName);
  const fullName = rawFullName.replace(/\u200B/g, '').trim();
  return {
    id: row.id,
    studentId: row.student_id,
    lastName,
    firstName,
    middleName,
    fullName,
    email: row.email ?? '',
    gradeLevel: row.grade_level,
    section: row.section,
    currentSection: row.current_section ?? undefined,
    previousSection: row.previous_section ?? undefined,
    gwa: row.gwa ?? undefined,
    religion: row.religion ?? undefined,
    status: row.status,
    isTransferee: row.is_transferee ?? false,
    transferDate: row.transfer_date ?? undefined,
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
    createdAt: row.created_at ?? undefined,
  };
}

function toRow(s: Partial<Student> & { id?: string; studentId: string }) {
  // Combine separate name parts into full_name for DB storage
  const fullName = buildFullName(s.lastName ?? '', s.firstName ?? '', s.middleName ?? '')
    || s.fullName || '';
  return {
    id: s.id || generateUUID(),
    student_id: s.studentId,
    full_name: fullName,
    email: s.email || null,
    grade_level: s.gradeLevel,
    section: s.section,
    current_section: s.currentSection || null,
    previous_section: s.previousSection || null,
    gwa: s.gwa ?? null,
    religion: s.religion || null,
    status: s.status ?? 'active',
    is_transferee: s.isTransferee ?? false,
    transfer_date: s.transferDate || null,
    has_voted: s.hasVoted ?? false,
    is_candidate: s.isCandidate ?? false,
    // Extended fields
    age: s.age ? Number(s.age) : null,
    gender: s.gender || null,
    lrn: s.lrn || null,
    contact_number: s.contactNumber || null,
    home_address: s.homeAddress || null,
    is_baptized: s.isBaptized ?? null,
    password: s.password || null,
    behavior_grade: s.behaviorGrade || null,
  };
}

let studentCache: Student[] | null = null;
let lastStudentFetch = 0;
const CACHE_TTL = 60000; // 60 seconds

export const studentService = {
  buildFullName,
  parseName,
  async getAll(forceRefresh = false): Promise<Student[]> {
    if (!forceRefresh && studentCache && (Date.now() - lastStudentFetch < CACHE_TTL)) {
      return [...studentCache];
    }

    const PAGE_SIZE = 1000;
    const all: any[] = [];
    let from = 0;

    // Supabase caps results at 1000 rows by default.
    // Loop in pages until we get fewer rows than the page size.
    while (true) {
      const { data, error } = await supabase
        .from('students')
        .select('id, student_id, full_name, email, grade_level, section, current_section, previous_section, gwa, religion, status, is_transferee, transfer_date, has_voted, is_candidate, age, gender, lrn, contact_number, home_address, is_baptized, behavior_grade, profile_photo')
        .order('full_name')
        .range(from, from + PAGE_SIZE - 1);

      if (error) throw error;
      if (!data || data.length === 0) break;

      all.push(...data);

      if (data.length < PAGE_SIZE) break; // last page
      from += PAGE_SIZE;
    }

    studentCache = all.map(toStudent);
    lastStudentFetch = Date.now();
    return [...studentCache];
  },

  async getById(studentId: string): Promise<Student | null> {
    const { data, error } = await supabase
      .from('students')
      .select('id, student_id, full_name, email, grade_level, section, current_section, previous_section, gwa, religion, status, is_transferee, transfer_date, has_voted, is_candidate, age, gender, lrn, contact_number, home_address, is_baptized, behavior_grade, profile_photo')
      .eq('student_id', studentId)
      .maybeSingle();
    if (error) return null;
    return data ? toStudent(data) : null;
  },

  async getByEmail(email: string): Promise<Student | null> {
    const { data, error } = await supabase
      .from('students')
      .select('id, student_id, full_name, email, grade_level, section, current_section, previous_section, gwa, religion, status, is_transferee, transfer_date, has_voted, is_candidate, age, gender, lrn, contact_number, home_address, is_baptized, behavior_grade, profile_photo')
      .eq('email', email)
      .maybeSingle();
    if (error) return null;
    return data ? toStudent(data) : null;
  },

  async create(student: Student): Promise<void> {
    const { error } = await supabase.from('students').insert(toRow(student));
    if (error) throw error;
    studentCache = null;
  },

  async update(id: string, updates: Partial<Student>): Promise<void> {
    const row: any = {};
    if (updates.fullName !== undefined) {
      row.full_name = updates.fullName;
    } else if (updates.lastName !== undefined || updates.firstName !== undefined || updates.middleName !== undefined) {
      row.full_name = buildFullName(updates.lastName, updates.firstName, updates.middleName);
    }
    if (updates.email !== undefined) row.email = updates.email;
    if (updates.gradeLevel !== undefined) row.grade_level = updates.gradeLevel;
    if (updates.section !== undefined) row.section = updates.section;
    if (updates.currentSection !== undefined) row.current_section = updates.currentSection;
    if (updates.previousSection !== undefined) row.previous_section = updates.previousSection;
    if (updates.gwa !== undefined) row.gwa = updates.gwa ?? null;
    if (updates.religion !== undefined) row.religion = updates.religion || null;
    if (updates.status !== undefined) row.status = updates.status;
    if (updates.isTransferee !== undefined) row.is_transferee = updates.isTransferee ?? false;
    if (updates.transferDate !== undefined) row.transfer_date = updates.transferDate || null;
    if (updates.hasVoted !== undefined) row.has_voted = updates.hasVoted;
    if (updates.isCandidate !== undefined) row.is_candidate = updates.isCandidate;
    // Extended fields
    if (updates.age !== undefined) row.age = updates.age ? Number(updates.age) : null;
    if (updates.gender !== undefined) row.gender = updates.gender || null;
    if (updates.lrn !== undefined) row.lrn = updates.lrn || null;
    if (updates.contactNumber !== undefined) row.contact_number = updates.contactNumber || null;
    if (updates.homeAddress !== undefined) row.home_address = updates.homeAddress || null;
    if (updates.isBaptized !== undefined) row.is_baptized = updates.isBaptized ?? null;
    if (updates.password !== undefined) row.password = updates.password || null;
    if (updates.behaviorGrade !== undefined) row.behavior_grade = updates.behaviorGrade || null;
    if (updates.profilePhoto !== undefined) {
      row.profile_photo = updates.profilePhoto;
      // Auto-sync to candidate and candidacy_applications tables so changes immediately update candidacy profile
      try {
        const { data: sData } = await supabase
          .from('students')
          .select('student_id, email')
          .eq('id', id)
          .maybeSingle();
        if (sData) {
          const photoVal = updates.profilePhoto || null;
          const sid = sData.student_id ? String(sData.student_id).trim() : null;
          const semail = sData.email ? String(sData.email).trim() : null;

          const syncPromises: PromiseLike<any>[] = [];
          if (sid) {
            syncPromises.push(
              supabase.from('candidates').update({ photo_url: photoVal }).eq('student_id', sid),
              supabase.from('candidacy_applications').update({ photo_url: photoVal }).eq('student_id', sid)
            );
          }
          if (semail) {
            syncPromises.push(
              supabase.from('candidates').update({ photo_url: photoVal }).eq('email', semail),
              supabase.from('candidacy_applications').update({ photo_url: photoVal }).eq('email', semail)
            );
          }
          await Promise.all(syncPromises);
        }
      } catch (syncErr) {
        console.warn('Auto-sync candidate photo warning:', syncErr);
      }
    }
    const { error } = await supabase.from('students').update(row).eq('id', id);
    if (error) throw error;
    studentCache = null;
  },

  async bulkUpsert(
    students: Student[],
    onProgress?: (done: number, total: number) => void
  ): Promise<{ inserted: number; skipped: number }> {
    // Replace fake placeholder IDs with real UUIDs.
    const rows = students.map(s => {
      const row = toRow(s);
      if (!row.id || /^\d+$/.test(row.id) || /^student_/.test(row.id)) {
        row.id = generateUUID();
      }
      return row;
    });

    // Deduplicate by email within this batch (keep first occurrence).
    const seen = new Set<string>();
    const deduped = rows.filter(r => {
      if (!r.email) return true;
      if (seen.has(r.email)) return false;
      seen.add(r.email);
      return true;
    });

    // Insert in batches of 200 so we can report progress and avoid request size limits.
    const BATCH = 200;
    let inserted = 0;
    for (let i = 0; i < deduped.length; i += BATCH) {
      const chunk = deduped.slice(i, i + BATCH);
      const { error } = await supabase
        .from('students')
        .upsert(chunk, { onConflict: 'student_id', ignoreDuplicates: true });
      if (error) throw error;
      inserted += chunk.length;
      onProgress?.(inserted, deduped.length);
    }
    studentCache = null;

    return { inserted, skipped: rows.length - deduped.length };
  },

  async delete(id: string): Promise<void> {
    // Retrieve student_id first for cascading deletes
    const { data: student } = await supabase.from('students').select('student_id').eq('id', id).maybeSingle();
    
    if (student?.student_id) {
      const studentId = student.student_id;
      
      // Cascade delete related records
      await Promise.allSettled([
        supabase.from('candidacy_applications').delete().eq('student_id', studentId),
        supabase.from('candidates').delete().eq('student_id', studentId),
        supabase.from('party_members').delete().eq('student_id', studentId),
        supabase.from('parties').delete().eq('creator_student_id', studentId),
        supabase.from('teacher_student_connections').delete().eq('student_id', studentId),
        supabase.from('teacher_recommendations').delete().eq('student_id', studentId),
        supabase.from('votes').delete().eq('voter_id', studentId),
        supabase.from('incident_records').delete().eq('student_id', studentId),
        supabase.from('student_info_requests').delete().eq('student_id', studentId),
        // Cascade delete all notifications related to this student
        supabase.from('notifications').delete().or(`recipient_id.eq.${studentId},related_student_id.eq.${studentId},related_id.eq.${studentId}`),
      ]);
    }

    const { error } = await supabase.from('students').delete().eq('id', id);
    if (error) throw error;
    studentCache = null;
  },

  async markVoted(studentId: string): Promise<void> {
    const { error } = await supabase
      .from('students').update({ has_voted: true }).eq('student_id', studentId);
    if (error) throw error;
    studentCache = null;
  },
};
