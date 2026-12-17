<script setup lang="ts">
import { ref, reactive, watch, onMounted, onUnmounted, computed } from 'vue';
import {
  Users, Send, CheckCircle2, Clock, Award, Search,
  FileText, X, CheckSquare, Trash2,
  User, XCircle, ChevronDown, AlertTriangle
} from 'lucide-vue-next';

import mmaLogo from '../assets/logo.png';
import { studentService } from '../services/studentService';
import { recommendationService } from '../services/recommendationService';
import { candidateService } from '../services/candidateService';
import { notificationService } from '../services/notificationService';
import { emailService } from '../services/emailService';
import { electionService } from '../services/electionService';
import { infoRequestService } from '../services/infoRequestService';
import BaseModal from './common/BaseModal.vue';

interface Student {
  id: string;
  studentId: string;
  fullName: string;
  email: string;
  gradeLevel: string;
  section: string;
  previousSection?: string;
  currentSection: string;
  gwa?: number;
  religion?: string;
  status: 'active' | 'inactive';
  isTransferee?: boolean;
  behaviorGrade?: 'A' | 'B' | 'C' | 'D';
}

interface TeacherConnection {
  id: string;
  teacherEmail: string;
  studentId: string;
  connectionType: 'previous' | 'current';
  createdAt: string;
}

interface TeacherRecommendation {
  id: string;
  teacherName: string;
  teacherEmail: string;
  studentId: string;
  studentName: string;
  remarks: string;
  dateSubmitted: string;
  status: 'submitted' | 'counted';
}

interface CandidacyApplication {
  studentId: string;
  status: 'pending' | 'approved' | 'rejected';
}

interface Props {
  teacherName: string;
  teacherEmail: string;
  teacherGradeLevel?: string;
  teacherSection?: string;
}

const props = defineProps<Props>();

const students = ref<Student[]>([]);
const connectedStudents = ref<Student[]>([]);
const previousStudents = ref<Student[]>([]);
const currentStudents = ref<Student[]>([]);
const otherStudents = ref<Student[]>([]);
const recommendableStudents = ref<Student[]>([]);
const pendingRequestStudentIds = ref<Set<string>>(new Set());
const recommendations = ref<TeacherRecommendation[]>([]);
const selectedStudents = ref<Student[]>([]);
const remarks = ref('');
const searchTerm = ref('');
const showStudentList = ref(false);

const showGWAUpload = ref(false);
const selectedStudentForGWA = ref<Student | null>(null);
const gwaValue = ref('');
const behaviorGrade = ref<'A' | 'B' | 'C' | 'D'>('C');

const notifications = ref<any[]>([]);
const showNotifications = ref(false);
const submitFormRef = ref<HTMLElement | null>(null);
const isSubmitting = ref(false);
const showViewModal = ref(false);
const activeViewRec = ref<TeacherRecommendation | null>(null);
const showDeleteConfirm = ref(false);
const pendingDeleteRec = ref<TeacherRecommendation | null>(null);

const showCurrentStudents = ref(false);
const showPreviousStudents = ref(false);
const currentStudentSearch = ref('');
const previousStudentSearch = ref('');
const currentPhase = ref<'pre-election' | 'voting' | 'post-election' | 'none'>('none');

const getGradeNumber = (gradeLevel: string): number => {
  const match = (gradeLevel || '').match(/\d+/);
  return match ? parseInt(match[0]) : 0;
};

const filteredCurrentStudents = computed(() => {
  const q = currentStudentSearch.value.trim().toLowerCase();
  let list = currentStudents.value;
  if (q) {
    list = list.filter(s =>
      s.fullName.toLowerCase().includes(q) || s.studentId.toLowerCase().includes(q)
    );
  }
  return [...list].sort((a, b) => {
    const secA = (a.currentSection || a.section || '').trim();
    const secB = (b.currentSection || b.section || '').trim();
    const secDiff = secA.localeCompare(secB, undefined, { numeric: true, sensitivity: 'base' });
    if (secDiff !== 0) return secDiff;
    return (a.fullName || '').localeCompare(b.fullName || '');
  });
});

const filteredPreviousStudents = computed(() => {
  const q = previousStudentSearch.value.trim().toLowerCase();
  let list = previousStudents.value;
  if (q) {
    list = list.filter(s =>
      s.fullName.toLowerCase().includes(q) || s.studentId.toLowerCase().includes(q)
    );
  }
  return [...list].sort((a, b) => {
    const gradeA = getGradeNumber(a.gradeLevel);
    const gradeB = getGradeNumber(b.gradeLevel);
    if (gradeA !== gradeB) return gradeA - gradeB;
    const secA = (a.currentSection || a.section || '').trim();
    const secB = (b.currentSection || b.section || '').trim();
    const secDiff = secA.localeCompare(secB, undefined, { numeric: true, sensitivity: 'base' });
    if (secDiff !== 0) return secDiff;
    return (a.fullName || '').localeCompare(b.fullName || '');
  });
});

// ── Registrar-style Grouped Student List state ──
const GRADE_ORDER = ['Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'];
const allStudentsSearch = ref('');
const gradeSearchTerms = reactive<Record<string, string>>({
  'Grade 7': '',
  'Grade 8': '',
  'Grade 9': '',
  'Grade 10': '',
  'Grade 11': '',
  'Grade 12': '',
});

const expandedGrades = ref<Set<string>>(new Set());
const expandedSections = ref<Set<string>>(new Set());

const toggleGrade = (g: string) => {
  if (expandedGrades.value.has(g)) {
    expandedGrades.value.delete(g);
  } else {
    expandedGrades.value.add(g);
  }
  expandedGrades.value = new Set(expandedGrades.value);
};

const toggleSection = (k: string) => {
  if (expandedSections.value.has(k)) {
    expandedSections.value.delete(k);
  } else {
    expandedSections.value.add(k);
  }
  expandedSections.value = new Set(expandedSections.value);
};

const handleGradeSearch = (grade: string, value: string) => {
  gradeSearchTerms[grade] = value;
  if (value.trim()) {
    expandedGrades.value.add(grade);
    expandedGrades.value = new Set(expandedGrades.value);
    const gradeEntry = groupedStudents.value.find(g => g.grade === grade);
    if (gradeEntry) {
      const newSections = new Set(expandedSections.value);
      gradeEntry.sections.forEach(sec => newSections.add(`${grade}|${sec.name}`));
      expandedSections.value = newSections;
    }
  }
};

const groupedStudents = computed(() => {
  const map: Record<string, Record<string, Student[]>> = {};
  for (const s of students.value) {
    const g = s.gradeLevel || 'Unknown Grade';
    const sec = s.currentSection || s.section || 'Unknown Section';
    if (!map[g]) map[g] = {};
    if (!map[g][sec]) map[g][sec] = [];
    map[g][sec].push(s);
  }

  const grades = Object.keys(map).sort((a, b) => {
    const ia = GRADE_ORDER.indexOf(a);
    const ib = GRADE_ORDER.indexOf(b);
    if (ia === -1 && ib === -1) return (getGradeNumber(a) - getGradeNumber(b)) || a.localeCompare(b);
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });

  const globalTerm = allStudentsSearch.value.toLowerCase().trim();
  return grades.map(grade => {
    const term = globalTerm || (gradeSearchTerms[grade] || '').toLowerCase().trim();
    return {
      grade,
      sections: Object.keys(map[grade]).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })).map(sec => {
        const list = map[grade][sec];
        const filtered = term
          ? list.filter(s =>
              s.fullName.toLowerCase().includes(term) ||
              s.studentId.toLowerCase().includes(term) ||
              (s.email && s.email.toLowerCase().includes(term))
            )
          : list;
        return {
          name: sec,
          students: [...filtered].sort((a, b) => (a.fullName || '').localeCompare(b.fullName || ''))
        };
      }).filter(sg => sg.students.length > 0)
    };
  }).filter(g => g.sections.length > 0);
});

const totalFilteredStudentsCount = computed(() => {
  return groupedStudents.value.reduce((total, g) => {
    return total + g.sections.reduce((secTotal, s) => secTotal + s.students.length, 0);
  }, 0);
});

const allStudentsFiltered = computed(() => {
  return groupedStudents.value.flatMap(g => g.sections.flatMap(s => s.students));
});

// Auto-expand all grade/section accordions when global search is active
watch(allStudentsSearch, (val) => {
  if (val.trim()) {
    expandedGrades.value = new Set(GRADE_ORDER);
    const secs = new Set<string>();
    groupedStudents.value.forEach(g =>
      g.sections.forEach(s => secs.add(`${g.grade}|${s.name}`))
    );
    expandedSections.value = secs;
  }
});

type DashboardTab = 'students' | 'recommend' | 'history';
const activeTab = ref<DashboardTab>('recommend');

const showErrorModal = ref(false);
const csvErrors = ref<string[]>([]);
const csvSuccessCount = ref(0);

// Sort students by behavior grade: A (best) → B → C → D → unset (worst)
const behaviorOrder: Record<string, number> = { A: 1, B: 2, C: 3, D: 4 };
const sortByBehavior = (arr: any[]): any[] =>
  [...arr].sort((a, b) => {
    const aRank = a.behaviorGrade ? (behaviorOrder[a.behaviorGrade] ?? 5) : 5;
    const bRank = b.behaviorGrade ? (behaviorOrder[b.behaviorGrade] ?? 5) : 5;
    return aRank - bRank;
  });

const loadStudents = async () => {
  try {
    const allStudents = await studentService.getAll();
    const infoRequests = await infoRequestService.getAll();

    // Map of studentId -> latest fulfilled request
    const latestFulfilledRequests = new Map<string, any>();
    // Set of studentIds with a pending (unfulfilled) request
    const pendingIds = new Set<string>();
    infoRequests.forEach(req => {
      if (req.status === 'fulfilled') {
        if (!latestFulfilledRequests.has(req.studentId)) {
          latestFulfilledRequests.set(req.studentId, req);
        }
      } else if (req.status === 'pending') {
        pendingIds.add(req.studentId);
      }
    });
    pendingRequestStudentIds.value = pendingIds;

    const activeStudents = allStudents.filter(s => s.status === 'active').map(student => {
      const fulfilledReq = latestFulfilledRequests.get(student.studentId);
      return {
        ...student,
        gwa: fulfilledReq?.gwa ?? undefined,
        behaviorGrade: fulfilledReq?.behaviorGrade ?? undefined
      };
    });
    students.value = activeStudents as any[];

    if (props.teacherGradeLevel && props.teacherSection) {
      // ── Adviser: match by grade AND section ──
      const teacherSec      = props.teacherSection.trim().toLowerCase();
      const teacherGradeNum = getGradeNumber(props.teacherGradeLevel);

      // Current students:
      //   student.gradeLevel == teacher.gradeLevel
      //   AND student.currentSection == teacher.section
      const currStudents = activeStudents.filter(s =>
        getGradeNumber(s.gradeLevel) === teacherGradeNum &&
        (s.currentSection || s.section).trim().toLowerCase() === teacherSec
      ) as any[];

      // Previous students:
      //   student.previousSection == teacher.section
      //   AND student.gradeLevel - 1 == teacher.gradeLevel
      //   (student was promoted exactly one grade above the teacher's class)
      const prevStudents = activeStudents.filter(s =>
        getGradeNumber(s.gradeLevel) === teacherGradeNum + 1 &&
        (s.previousSection || '').trim().toLowerCase() === teacherSec
      ) as any[];

      // All students visible in the "Student List" card
      const myStudentIds = new Set([
        ...currStudents.map(s => s.studentId),
        ...prevStudents.map(s => s.studentId),
      ]);

      // Others: students NOT already in my groups but in a higher grade
      const otherStud = activeStudents.filter(s =>
        !myStudentIds.has(s.studentId) &&
        getGradeNumber(s.gradeLevel) > teacherGradeNum
      ) as any[];

      currentStudents.value   = sortByBehavior(currStudents);
      previousStudents.value  = sortByBehavior(prevStudents);
      otherStudents.value     = sortByBehavior(otherStud);
      connectedStudents.value = sortByBehavior([...currStudents, ...prevStudents]) as any[];
      
      // All teachers can recommend any student who meets grade requirements
      recommendableStudents.value = sortByBehavior(activeStudents as any[]);

    } else if (props.teacherGradeLevel && !props.teacherSection) {
      // ── Subject Teacher with a grade level: match by grade only ──
      const teacherGrade = props.teacherGradeLevel.trim().toLowerCase();
      const teacherGradeNum = getGradeNumber(props.teacherGradeLevel);

      const myStudents = activeStudents.filter(s =>
        s.gradeLevel.trim().toLowerCase() === teacherGrade
      ) as any[];

      const otherStud = activeStudents.filter(s =>
        s.gradeLevel.trim().toLowerCase() !== teacherGrade
      ) as any[];

      // All teachers can recommend any student who meets grade requirements
      currentStudents.value   = sortByBehavior(myStudents);
      previousStudents.value  = [];
      otherStudents.value     = sortByBehavior(otherStud);
      connectedStudents.value = sortByBehavior(myStudents);
      recommendableStudents.value = sortByBehavior(activeStudents as any[]);

    } else {
      // ── Subject Teacher without grade/section: can recommend anyone ──
      previousStudents.value  = [];
      currentStudents.value   = [];
      otherStudents.value     = sortByBehavior(activeStudents as any[]);
      connectedStudents.value = [];
      recommendableStudents.value = sortByBehavior(activeStudents as any[]);
    }
  } catch (error) {
    console.error('Failed to load students:', error);
  }
};

const loadRecommendations = async () => {
  try {
    recommendations.value = await recommendationService.getByTeacher(props.teacherEmail, props.teacherName);
  } catch (error) {
    console.error('Failed to load recommendations:', error);
  }
};

const loadNotifications = async () => {
  try {
    const all = await notificationService.getByRecipient(props.teacherEmail, 'teacher');
    notifications.value = all;
  } catch (e) {
    console.error('Failed to load notifications:', e);
  }
};

const handleMarkNotificationAsRead = async (notificationId: string) => {
  try {
    await notificationService.markAsRead(notificationId);
    await loadNotifications();
  } catch (e) {
    console.error('Failed to mark notification as read:', e);
  }
};

const handleDismissNotification = async (notificationId: string) => {
  try {
    await notificationService.delete(notificationId);
    await loadNotifications();
    alert('Notification dismissed');
  } catch (e) {
    alert('Failed to dismiss notification');
  }
};

const handleSubmitRecommendation = async () => {
  if (isSubmitting.value) return; // prevent duplicate submissions
  if (currentPhase.value !== 'pre-election') {
    alert('Recommendations can only be submitted during the Filing of Candidacy phase.');
    return;
  }
  if (selectedStudents.value.length === 0) {
    alert('Please select at least one student'); return;
  }
  if (!remarks.value.trim()) {
    alert('Please provide remarks for your recommendation'); return;
  }
  const alreadyRecommended = selectedStudents.value.filter(student =>
    recommendations.value.some(r => r.studentId === student.studentId)
  );
  if (alreadyRecommended.length > 0) {
    alert(`You have already recommended: ${alreadyRecommended.map(s => s.fullName).join(', ')}`);
    return;
  }
  const newRecs: TeacherRecommendation[] = selectedStudents.value.map((student, i) => ({
    id: `rec_${Date.now()}_${i}`,
    teacherName: props.teacherName,
    teacherEmail: props.teacherEmail,
    studentId: student.studentId,
    studentName: student.fullName,
    remarks: remarks.value.trim(),
    dateSubmitted: new Date().toISOString(),
    status: 'submitted',
  }));
  isSubmitting.value = true;
  try {
    for (const rec of newRecs) {
      await recommendationService.create(rec);
      // Notify the student
      try {
        await notificationService.create({
          id: `notif_${rec.id}`,
          recipientType: 'student',
          recipientId: rec.studentId,
          title: 'New Teacher Recommendation',
          message: `${rec.teacherName} has submitted a recommendation for you. Check your profile to view the details.`,
          isRead: false,
          notificationType: 'recommendation',
          relatedId: rec.id,
        });
      } catch (notifErr) {
        console.warn('Failed to send recommendation notification:', notifErr);
      }

      // Send email alert to student via Amazon SES
      const studentObj = selectedStudents.value.find(s => s.studentId === rec.studentId);
      if (studentObj?.email) {
        emailService.sendTeacherRecommendationAlert(
          studentObj.email,
          studentObj.fullName,
          rec.teacherName,
          rec.remarks
        ).catch(err => console.error('Failed to send teacher recommendation email:', err));
      }
    }
    await loadRecommendations(); // reload from DB — avoids duplicate from local push
    window.dispatchEvent(new Event('recommendationsUpdated'));
    window.dispatchEvent(new Event('notificationsUpdated'));
    selectedStudents.value = [];
    remarks.value = '';
    searchTerm.value = '';
    showStudentList.value = false;
    alert(`${newRecs.length} recommendation(s) submitted successfully`);
  } catch (error) {
    console.error('Failed to submit recommendation:', error);
    alert('Failed to submit recommendations. Please try again.');
  } finally {
    isSubmitting.value = false;
  }
};

const handleToggleStudent = (student: Student) => {
  const isAlreadySelected = selectedStudents.value.some(s => s.studentId === student.studentId);
  const hasRecommended = recommendations.value.some(r => r.studentId === student.studentId);

  if (hasRecommended) return;

  if (!isEligibleForRecommendation(student)) return;

  if (isAlreadySelected) {
    selectedStudents.value = selectedStudents.value.filter(s => s.studentId !== student.studentId);
  } else {
    selectedStudents.value = [...selectedStudents.value, student];
    // Auto-scroll to submit form
    setTimeout(() => {
      submitFormRef.value?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  }
};

const handleSelectAll = () => {
  const selectableStudents = filteredRecommendableStudents.value.filter(
    student =>
      !recommendations.value.some(r => r.studentId === student.studentId) &&
      isEligibleForRecommendation(student)
  );

  if (selectedStudents.value.length === selectableStudents.length && selectableStudents.length > 0) {
    selectedStudents.value = [];
  } else {
    selectedStudents.value = selectableStudents;
  }
};

const handleRemoveStudent = (studentId: string) => {
  selectedStudents.value = selectedStudents.value.filter(s => s.studentId !== studentId);
};

const isCandidateApproved = async (studentId: string): Promise<boolean> => {
  try {
    const app = await candidateService.getApplicationByStudent(studentId);
    return app?.status === 'approved';
  } catch { return false; }
};

const handleDeleteRecommendation = async (recommendation: TeacherRecommendation) => {
  if (await isCandidateApproved(recommendation.studentId)) {
    alert('Cannot delete recommendation - candidate has been approved');
    return;
  }
  // Show confirmation popup instead of deleting immediately
  pendingDeleteRec.value = recommendation;
  showDeleteConfirm.value = true;
};

const confirmDelete = async () => {
  if (!pendingDeleteRec.value) return;
  try {
    await recommendationService.delete(pendingDeleteRec.value.id);
    recommendations.value = recommendations.value.filter(r => r.id !== pendingDeleteRec.value!.id);
    window.dispatchEvent(new Event('recommendationsUpdated'));
  } catch (error) {
    console.error('Failed to delete recommendation:', error);
    alert('Failed to delete recommendation');
  } finally {
    showDeleteConfirm.value = false;
    pendingDeleteRec.value = null;
  }
};

const filteredRecommendableStudents = computed(() => {
  const filtered = recommendableStudents.value.filter(student =>
    getStudentRecStatus(student) !== 'Not Yet Requested' &&
    getStudentRecStatus(student) !== 'Pending Request' &&
    (student.fullName.toLowerCase().includes(searchTerm.value.toLowerCase()) ||
     student.studentId.toLowerCase().includes(searchTerm.value.toLowerCase()))
  );

  // Combined score: GWA (0-2 pts) + Behavior (0-2 pts) = max 4
  const gwaScore = (s: Student): number => {
    if (s.gwa === undefined) return 0;
    if (s.gwa >= 90) return 2;
    if (s.gwa >= 80) return 1;
    return 0;
  };
  const behaviorScore = (s: Student): number => {
    if (s.behaviorGrade === 'A') return 2;
    if (s.behaviorGrade === 'B') return 1;
    return 0;
  };
  // If GWA < 80 OR behavior C/D → "Needs Improvement" penalty tier
  const hasNeedsImprovement = (s: Student): boolean =>
    (s.gwa !== undefined && s.gwa < 80) ||
    (s.behaviorGrade === 'C' || s.behaviorGrade === 'D');

  return [...filtered].sort((a, b) => {
    // Tier: students with any Needs Improvement always go below those without
    const aNI = hasNeedsImprovement(a) ? 1 : 0;
    const bNI = hasNeedsImprovement(b) ? 1 : 0;
    if (aNI !== bNI) return aNI - bNI;
    // Within tier: highest combined score first
    const scoreDiff = (gwaScore(b) + behaviorScore(b)) - (gwaScore(a) + behaviorScore(a));
    if (scoreDiff !== 0) return scoreDiff;
    // Tiebreaker: highest GWA value
    return (b.gwa ?? -1) - (a.gwa ?? -1);
  });
});


const submittedCount = computed(() => {
  return recommendations.value.filter(r => r.status === 'submitted').length;
});

// GWA rating: ≥90 Highly Recommended, ≥80 Recommended, <80 Needs Improvement
const getGwaRating = (gwa: number | undefined): 'Highly Recommended' | 'Recommended' | 'Needs Improvement' | 'Not Set' => {
  if (gwa === undefined) return 'Not Set';
  if (gwa >= 90) return 'Highly Recommended';
  if (gwa >= 80) return 'Recommended';
  return 'Needs Improvement';
};

// Behavior rating: A → Highly Recommended, B → Recommended, C/D → Needs Improvement
const getBehaviorRating = (grade: string | undefined): 'Highly Recommended' | 'Recommended' | 'Needs Improvement' | 'Not Set' => {
  if (!grade) return 'Not Set';
  if (grade === 'A') return 'Highly Recommended';
  if (grade === 'B') return 'Recommended';
  return 'Needs Improvement'; // C or D
};

// Combined Rec Status:
// Highly + Highly → Highly Recommended
// Highly + Recommended (or vice versa) → Highly Recommended
// Recommended + Recommended → Recommended
// Any Needs Improvement → Not Eligible
// Any Not Set + no pending request → Not Yet Requested
// Any Not Set + has pending request → Pending Request
const getStudentRecStatus = (student: Student): 'Highly Recommended' | 'Recommended' | 'Not Eligible' | 'Not Yet Requested' | 'Pending Request' => {
  const gwaRating = getGwaRating(student.gwa);
  const behaviorRating = getBehaviorRating(student.behaviorGrade);

  if (gwaRating === 'Not Set' || behaviorRating === 'Not Set') {
    return pendingRequestStudentIds.value.has(student.studentId)
      ? 'Pending Request'
      : 'Not Yet Requested';
  }
  if (gwaRating === 'Needs Improvement' || behaviorRating === 'Needs Improvement') return 'Not Eligible';
  if (gwaRating === 'Highly Recommended' && behaviorRating === 'Highly Recommended') return 'Highly Recommended';
  if (gwaRating === 'Highly Recommended' || behaviorRating === 'Highly Recommended') return 'Highly Recommended';
  return 'Recommended';
};

const getBehaviorBadge = (grade: string) => {
  const badges = {
    'A': { color: 'bg-green-100 text-green-800 border-green-300', label: 'A - Highly Recommended' },
    'B': { color: 'bg-blue-100 text-blue-800 border-blue-300', label: 'B - Recommended' },
    'C': { color: 'bg-yellow-100 text-yellow-800 border-yellow-300', label: 'C - Needs Improvement' },
    'D': { color: 'bg-red-100 text-red-800 border-red-300', label: 'D - Needs Improvement' }
  };
  return badges[grade as keyof typeof badges] || badges['C'];
};

// A student is eligible only if their combined rec status is Recommended or Highly Recommended
const isEligibleForRecommendation = (student: Student): boolean => {
  const status = getStudentRecStatus(student);
  return status === 'Recommended' || status === 'Highly Recommended';
};

// Sort recommendations newest-first
const sortedRecommendations = computed(() =>
  [...recommendations.value].sort(
    (a, b) => new Date(b.dateSubmitted).getTime() - new Date(a.dateSubmitted).getTime()
  )
);

const handleStudentsUpdated = () => loadStudents();
const handleNotificationsUpdated = () => loadNotifications();

const loadElectionPhase = async () => {
  try {
    const config = await electionService.getConfig();
    if (!config) { currentPhase.value = 'none'; return; }
    const now = new Date();
    const preStart = new Date(config.preElectionStart);
    const preEnd = new Date(config.preElectionEnd);
    const votingStart = new Date(config.votingStart);
    const votingEnd = new Date(config.votingEnd);
    const postStart = new Date(config.postElectionStart);
    if (now >= preStart && now <= preEnd) {
      currentPhase.value = 'pre-election';
    } else if (now >= votingStart && now <= votingEnd) {
      currentPhase.value = 'voting';
    } else if (now >= postStart) {
      currentPhase.value = 'post-election';
    } else {
      currentPhase.value = 'none';
    }
  } catch (e) {
    console.error('Failed to load election phase:', e);
    currentPhase.value = 'none';
  }
};

onMounted(async () => {
  await loadStudents();
  await loadRecommendations();
  await loadNotifications();
  await loadElectionPhase();
  window.addEventListener('studentsUpdated', handleStudentsUpdated);
  window.addEventListener('notificationsUpdated', handleNotificationsUpdated);

  // Default expand teacher's assigned grade/section, or Grade 7 if not assigned
  if (props.teacherGradeLevel) {
    const formattedGrade = props.teacherGradeLevel.startsWith('Grade')
      ? props.teacherGradeLevel
      : `Grade ${props.teacherGradeLevel}`;
    expandedGrades.value.add(formattedGrade);
    if (props.teacherSection) {
      expandedSections.value.add(`${formattedGrade}|${props.teacherSection}`);
    }
  } else if (GRADE_ORDER.length > 0) {
    expandedGrades.value.add(GRADE_ORDER[0]);
  }
});

onUnmounted(() => {
  window.removeEventListener('studentsUpdated', handleStudentsUpdated);
  window.removeEventListener('notificationsUpdated', handleNotificationsUpdated);
});
</script>

<template>
  <div class="td-root">
    <!-- 30% Opacity School Seal Watermark matching LandingPage -->
    <div class="td-watermark-sticky" aria-hidden="true">
      <div class="td-watermark-frame">
        <img :src="mmaLogo" alt="" />
      </div>
    </div>

    <div class="td-inner">
      <!-- Top Metrics Grid -->
      <section class="td-stats-grid" aria-label="Teacher recommendation metrics">
        <article class="stat-card">
          <div class="stat-top">
            <span class="ico ico--gold" aria-hidden="true"><Users /></span>
            <span class="stat-tag">Active Roster</span>
          </div>
          <div class="stat-body">
            <span class="stat-label">Enrolled Students</span>
            <strong class="stat-value">{{ recommendableStudents.length }}</strong>
            <p class="stat-desc">Grades may vary</p>
          </div>
        </article>

        <article class="stat-card">
          <div class="stat-top">
            <span class="ico ico--blue" aria-hidden="true"><Send /></span>
            <span class="stat-tag stat-tag--green">Submitted</span>
          </div>
          <div class="stat-body">
            <span class="stat-label">Recommendations Made</span>
            <strong class="stat-value">{{ submittedCount }}</strong>
            <p class="stat-desc">Total submitted</p>
          </div>
        </article>
      </section>

      <!-- Recommendation Rules Card -->
      <section class="td-card" aria-labelledby="td-rules-heading">
        <header class="td-card-head">
          <div class="td-head-left">
            <span class="ico ico--gold ico--sm" aria-hidden="true"><Award /></span>
            <div>
              <h2 id="td-rules-heading">Recommendation Rules</h2>
              <p class="td-sub">Criteria used to evaluate student eligibility and overall recommendation status</p>
            </div>
          </div>
        </header>

        <div class="td-rules-grid">
          <!-- GWA Rules -->
          <div class="td-rule-col">
            <h3><span class="td-rule-badge">G</span> GWA</h3>
            <div class="td-rule-items">
              <div class="td-rule-row td-rule-row--purple">
                <span class="td-rule-chip td-rule-chip--purple">≥ 90%</span>
                <span>Highly Recommended</span>
              </div>
              <div class="td-rule-row td-rule-row--green">
                <span class="td-rule-chip td-rule-chip--green">≥ 80%</span>
                <span>Recommended</span>
              </div>
              <div class="td-rule-row td-rule-row--red">
                <span class="td-rule-chip td-rule-chip--red">&lt; 80%</span>
                <span>Needs Improvement</span>
              </div>
            </div>
          </div>

          <!-- Behavior Rules -->
          <div class="td-rule-col">
            <h3><span class="td-rule-badge">B</span> Behavior Grade</h3>
            <div class="td-rule-items">
              <div class="td-rule-row td-rule-row--purple">
                <span class="td-rule-chip td-rule-chip--purple">A</span>
                <span>Highly Recommended</span>
              </div>
              <div class="td-rule-row td-rule-row--green">
                <span class="td-rule-chip td-rule-chip--green">B</span>
                <span>Recommended</span>
              </div>
              <div class="td-rule-row td-rule-row--red">
                <span class="td-rule-chip td-rule-chip--red">C / D</span>
                <span>Needs Improvement</span>
              </div>
            </div>
          </div>

          <!-- Combined Status Rules -->
          <div class="td-rule-col">
            <h3><span class="td-rule-badge">R</span> Overall Record Status</h3>
            <div class="td-rule-items">
              <div class="td-rule-stack td-rule-row--purple">
                <strong class="td-txt-purple">Highly Recommended</strong>
                <span>Highly + Highly or Highly + Recommended</span>
              </div>
              <div class="td-rule-stack td-rule-row--green">
                <strong class="td-txt-green">Recommended</strong>
                <span>Recommended + Recommended</span>
              </div>
              <div class="td-rule-stack td-rule-row--red">
                <strong class="td-txt-red">Not Eligible</strong>
                <span>Any grade rated Needs Improvement</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Tab Switcher -->
      <nav class="td-tabs-wrap" aria-label="Teacher dashboard sections">
        <div class="td-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'students'"
            @click="activeTab = 'students'"
            :class="['td-tab', { 'td-tab--active': activeTab === 'students' }]"
          >
            <Users aria-hidden="true" />
            <span>Student List</span>
          </button>

          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'recommend'"
            @click="activeTab = 'recommend'"
            :class="['td-tab', { 'td-tab--active': activeTab === 'recommend' }]"
          >
            <CheckSquare aria-hidden="true" />
            <span>Recommend Students</span>
            <span v-if="selectedStudents.length > 0" class="td-tab-badge td-tab-badge--gold">
              {{ selectedStudents.length }}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'history'"
            @click="activeTab = 'history'"
            :class="['td-tab', { 'td-tab--active': activeTab === 'history' }]"
          >
            <FileText aria-hidden="true" />
            <span>My Recommendations</span>
            <span v-if="recommendations.length > 0" class="td-tab-badge">
              {{ recommendations.length }}
            </span>
          </button>
        </div>
      </nav>

      <!-- ── TAB 1: STUDENT LIST ── -->
      <section v-if="activeTab === 'students'" class="td-card" aria-labelledby="td-students-heading">
        <header class="td-card-head">
          <div class="td-head-left">
            <span class="ico ico--blue ico--sm" aria-hidden="true"><Users /></span>
            <div>
              <h2 id="td-students-heading">Student List</h2>
              <p class="td-sub">All {{ students.length }} active students</p>
            </div>
          </div>
          <span class="td-count-pill">{{ totalFilteredStudentsCount }} shown</span>
        </header>

        <div class="td-card-body">
          <div class="td-search-wrap">
            <Search class="td-search-ico" aria-hidden="true" />
            <input
              type="text"
              v-model="allStudentsSearch"
              placeholder="Search all students…"
              autocomplete="off"
              class="td-search-input td-search-input--clear"
            />
            <button v-if="allStudentsSearch" type="button" @click="allStudentsSearch = ''" aria-label="Clear search" class="td-search-clear">
              <X aria-hidden="true" />
            </button>
          </div>

          <p v-if="allStudentsSearch" class="td-search-meta">
            {{ totalFilteredStudentsCount }} result(s) for "{{ allStudentsSearch }}"
          </p>

          <div v-if="groupedStudents.length === 0" class="td-empty">
            <div class="td-empty-ico" aria-hidden="true"><Users /></div>
            <h3>No Students Found</h3>
            <p>Try adjusting your search term.</p>
          </div>

          <div v-else class="td-grade-list">
            <article v-for="gradeGroup in groupedStudents" :key="gradeGroup.grade" class="td-grade-card">
              <button type="button" @click="toggleGrade(gradeGroup.grade)" class="td-grade-head">
                <div class="td-head-left">
                  <span class="td-grade-ico" aria-hidden="true"><Users /></span>
                  <div class="text-left">
                    <p class="td-grade-title">{{ gradeGroup.grade }}</p>
                    <p class="td-grade-sub">
                      {{ gradeGroup.sections.reduce((a, s) => a + s.students.length, 0) }} students · {{ gradeGroup.sections.length }} section(s)
                    </p>
                  </div>
                </div>
                <span class="td-chevron-badge" aria-hidden="true">
                  <ChevronDown :class="['td-chevron', { 'td-chevron--rot': expandedGrades.has(gradeGroup.grade) }]" />
                </span>
              </button>

              <div
                class="td-collapse"
                :style="{ gridTemplateRows: expandedGrades.has(gradeGroup.grade) ? '1fr' : '0fr', opacity: expandedGrades.has(gradeGroup.grade) ? 1 : 0 }"
              >
                <div class="td-collapse-inner">
                  <div class="td-grade-scroll">
                    <div class="td-grade-search">
                      <div class="td-search-wrap">
                        <Search class="td-search-ico" aria-hidden="true" />
                        <input
                          :value="gradeSearchTerms[gradeGroup.grade]"
                          @input="handleGradeSearch(gradeGroup.grade, ($event.target as HTMLInputElement).value)"
                          :placeholder="`Search in ${gradeGroup.grade}…`"
                          class="td-search-input td-search-input--sm"
                        />
                      </div>
                    </div>

                    <div class="td-sections">
                      <div v-for="sectionGroup in gradeGroup.sections" :key="sectionGroup.name" class="td-section-block">
                        <button
                          type="button"
                          @click="toggleSection(`${gradeGroup.grade}|${sectionGroup.name}`)"
                          class="td-sec-head"
                        >
                          <div class="td-sec-left">
                            <span class="td-sec-ico" aria-hidden="true"><Users /></span>
                            <div class="text-left">
                              <p class="td-sec-title">Section {{ sectionGroup.name }}</p>
                              <p class="td-sec-sub">{{ sectionGroup.students.length }} student(s)</p>
                            </div>
                          </div>
                          <ChevronDown
                            :class="['td-chevron', { 'td-chevron--rot': expandedSections.has(`${gradeGroup.grade}|${sectionGroup.name}`) }]"
                            aria-hidden="true"
                          />
                        </button>

                        <div
                          class="td-collapse"
                          :style="{ gridTemplateRows: expandedSections.has(`${gradeGroup.grade}|${sectionGroup.name}`) ? '1fr' : '0fr', opacity: expandedSections.has(`${gradeGroup.grade}|${sectionGroup.name}`) ? 1 : 0 }"
                        >
                          <div class="td-collapse-inner">
                            <div v-if="expandedSections.has(`${gradeGroup.grade}|${sectionGroup.name}`)">
                              <!-- Desktop Table -->
                              <div class="td-table-wrap">
                                <table class="td-table">
                                  <thead>
                                    <tr>
                                      <th scope="col">Student ID</th>
                                      <th scope="col">Full Name</th>
                                      <th scope="col">Email</th>
                                      <th scope="col">GWA</th>
                                      <th scope="col">Behavior</th>
                                      <th scope="col" class="th-center">Status</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    <tr v-for="student in sectionGroup.students" :key="student.studentId">
                                      <td><span class="td-id-pill">{{ student.studentId }}</span></td>
                                      <td class="td-name-cell">{{ student.fullName }}</td>
                                      <td class="td-email-cell">{{ student.email }}</td>
                                      <td>
                                        <span v-if="student.gwa" class="td-pill td-pill--green">{{ student.gwa.toFixed(2) }}%</span>
                                        <span v-else class="td-unset">Not set</span>
                                      </td>
                                      <td>
                                        <span
                                          v-if="student.behaviorGrade"
                                          :class="['td-pill', student.behaviorGrade === 'A' ? 'td-pill--green' : student.behaviorGrade === 'B' ? 'td-pill--blue' : student.behaviorGrade === 'C' ? 'td-pill--amber' : 'td-pill--red']"
                                        >
                                          {{ getBehaviorBadge(student.behaviorGrade).label }}
                                        </span>
                                        <span v-else class="td-unset">Not set</span>
                                      </td>
                                      <td class="td-center">
                                        <span v-if="recommendations.some(r => r.studentId === student.studentId)" class="td-pill td-pill--muted">
                                          <CheckCircle2 aria-hidden="true" /> Recommended
                                        </span>
                                        <span v-else-if="getStudentRecStatus(student) === 'Highly Recommended' || getStudentRecStatus(student) === 'Recommended'" class="td-pill td-pill--green">
                                          <CheckCircle2 aria-hidden="true" /> Can Recommend
                                        </span>
                                        <span v-else-if="getStudentRecStatus(student) === 'Not Yet Requested'" class="td-pill td-pill--amber">
                                          <Clock aria-hidden="true" /> Not Yet Requested
                                        </span>
                                        <span v-else-if="getStudentRecStatus(student) === 'Pending Request'" class="td-pill td-pill--blue">
                                          <Clock aria-hidden="true" /> Pending Request
                                        </span>
                                        <span v-else class="td-pill td-pill--red">
                                          <XCircle aria-hidden="true" /> Not Eligible
                                        </span>
                                      </td>
                                    </tr>
                                  </tbody>
                                </table>
                              </div>

                              <!-- Mobile Cards -->
                              <div class="td-mobile-list">
                                <article v-for="student in sectionGroup.students" :key="student.studentId" class="td-mobile-card">
                                  <div class="td-mobile-top">
                                    <span class="td-name-cell">{{ student.fullName }}</span>
                                    <span class="td-id-pill">{{ student.studentId }}</span>
                                  </div>
                                  <p class="td-email-cell">{{ student.email }}</p>
                                  <div class="td-mobile-foot">
                                    <div class="td-chip-row">
                                      <span v-if="student.gwa" class="td-pill td-pill--green">{{ student.gwa.toFixed(2) }}%</span>
                                      <span v-else class="td-unset">GWA: N/A</span>
                                      <span
                                        v-if="student.behaviorGrade"
                                        :class="['td-pill', student.behaviorGrade === 'A' ? 'td-pill--green' : student.behaviorGrade === 'B' ? 'td-pill--blue' : student.behaviorGrade === 'C' ? 'td-pill--amber' : 'td-pill--red']"
                                      >
                                        {{ getBehaviorBadge(student.behaviorGrade).label }}
                                      </span>
                                    </div>
                                    <span v-if="recommendations.some(r => r.studentId === student.studentId)" class="td-pill td-pill--muted">Recommended</span>
                                    <span v-else-if="getStudentRecStatus(student) === 'Highly Recommended' || getStudentRecStatus(student) === 'Recommended'" class="td-pill td-pill--green">Can Recommend</span>
                                    <span v-else-if="getStudentRecStatus(student) === 'Not Yet Requested'" class="td-pill td-pill--amber">Not Requested</span>
                                    <span v-else-if="getStudentRecStatus(student) === 'Pending Request'" class="td-pill td-pill--blue">Pending</span>
                                    <span v-else class="td-pill td-pill--red">Not Eligible</span>
                                  </div>
                                </article>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      <!-- ── TAB 2: RECOMMEND STUDENTS ── -->
      <section v-if="activeTab === 'recommend'" class="td-card" aria-labelledby="td-rec-heading">
        <header class="td-card-head">
          <div class="td-head-left">
            <span class="ico ico--gold ico--sm" aria-hidden="true"><CheckSquare /></span>
            <div>
              <h2 id="td-rec-heading">Students You Can Recommend</h2>
              <p class="td-sub">Click an eligible student row to select them for recommendation</p>
            </div>
          </div>
          <span v-if="selectedStudents.length > 0" class="td-count-pill td-count-pill--gold">
            {{ selectedStudents.length }} Selected
          </span>
        </header>

        <div class="td-card-body">
          <!-- Phase restriction notice -->
          <div v-if="currentPhase !== 'pre-election'" class="td-alert td-alert--amber" role="status">
            <span class="td-alert-ico td-alert-ico--amber" aria-hidden="true"><AlertTriangle /></span>
            <div class="min-w-0">
              <h3>Recommendations Closed</h3>
              <p>
                Teacher recommendations can only be submitted during the <strong>Filing of Candidacy</strong> phase (pre-election period).
                <span v-if="currentPhase === 'voting'" class="block mt-1">The election is currently in the <strong>Voting Phase</strong>.</span>
                <span v-else-if="currentPhase === 'post-election'" class="block mt-1">The election has concluded (<strong>Post-Election</strong>).</span>
                <span v-else class="block mt-1">No active election period is currently configured.</span>
              </p>
              <p class="td-alert-hint">Check back when Filing of Candidacy opens to submit new recommendations.</p>
            </div>
          </div>

          <div v-if="recommendableStudents.length === 0 && currentPhase === 'pre-election'" class="td-empty">
            <div class="td-empty-ico" aria-hidden="true"><Users /></div>
            <h3>No Students Available</h3>
            <p>
              {{ teacherGradeLevel ? `As a Grade ${getGradeNumber(teacherGradeLevel)} adviser, you can recommend eligible students in Grade ${getGradeNumber(teacherGradeLevel) + 1} and above.` : 'No students found in the system.' }}
            </p>
          </div>

          <template v-else-if="currentPhase === 'pre-election'">
            <div class="td-rec-bar">
              <p>
                <strong>{{ recommendableStudents.filter(s => !recommendations.some(r => r.studentId === s.studentId) && isEligibleForRecommendation(s)).length }}</strong>
                eligible student(s) — click a row to select
              </p>
              <button
                v-if="selectedStudents.length > 0"
                type="button"
                @click="selectedStudents = []"
                class="td-clear-btn"
              >
                <X aria-hidden="true" />
                <span>Clear ({{ selectedStudents.length }})</span>
              </button>
            </div>

            <div class="td-search-wrap">
              <Search class="td-search-ico" aria-hidden="true" />
              <input
                type="text"
                placeholder="Search by name or student ID…"
                v-model="searchTerm"
                class="td-search-input"
              />
            </div>

            <!-- Desktop Table -->
            <div class="td-table-wrap td-table-box">
              <table class="td-table">
                <thead>
                  <tr>
                    <th scope="col">Student ID</th>
                    <th scope="col">Full Name</th>
                    <th scope="col">Grade Level</th>
                    <th scope="col">Section</th>
                    <th scope="col">GWA</th>
                    <th scope="col">Behavior Grade</th>
                    <th scope="col">Record Status</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-if="filteredRecommendableStudents.length === 0">
                    <td colspan="7" class="td-table-empty">No students found matching your search.</td>
                  </tr>
                  <tr
                    v-for="student in filteredRecommendableStudents"
                    :key="student.studentId"
                    @click="handleToggleStudent(student)"
                    :class="[
                      recommendations.some(r => r.studentId === student.studentId)
                        ? 'td-row--done'
                        : !isEligibleForRecommendation(student)
                          ? 'td-row--ineligible'
                          : selectedStudents.some(s => s.studentId === student.studentId)
                            ? 'td-row--selected'
                            : 'td-row--pickable'
                    ]"
                  >
                    <td><span class="td-id-pill">{{ student.studentId }}</span></td>
                    <td class="td-name-cell">{{ student.fullName }}</td>
                    <td class="td-email-cell">{{ student.gradeLevel }}</td>
                    <td>
                      <span class="td-pill td-pill--blue">{{ student.currentSection || student.section }}</span>
                    </td>
                    <td>
                      <span
                        v-if="student.gwa !== undefined"
                        :class="['td-pill', student.gwa >= 90 ? 'td-pill--purple' : student.gwa >= 80 ? 'td-pill--green' : 'td-pill--red']"
                      >
                        {{ student.gwa >= 90 ? 'Highly Recommended' : student.gwa >= 80 ? 'Recommended' : 'Needs Improvement' }} ({{ student.gwa.toFixed(2) }}%)
                      </span>
                      <span v-else class="td-unset">Not set</span>
                    </td>
                    <td>
                      <span
                        v-if="student.behaviorGrade"
                        :class="['td-pill', student.behaviorGrade === 'A' ? 'td-pill--purple' : student.behaviorGrade === 'B' ? 'td-pill--green' : 'td-pill--red']"
                      >
                        {{ getBehaviorBadge(student.behaviorGrade).label }}
                      </span>
                      <span v-else class="td-unset">Not set</span>
                    </td>
                    <td>
                      <span v-if="recommendations.some(r => r.studentId === student.studentId)" class="td-pill td-pill--muted">
                        <CheckCircle2 aria-hidden="true" /> Already Recommended
                      </span>
                      <span
                        v-else
                        :class="[
                          'td-pill',
                          getStudentRecStatus(student) === 'Highly Recommended' ? 'td-pill--purple' :
                          getStudentRecStatus(student) === 'Recommended' ? 'td-pill--green' :
                          getStudentRecStatus(student) === 'Not Yet Requested' ? 'td-pill--amber' :
                          getStudentRecStatus(student) === 'Pending Request' ? 'td-pill--blue' :
                          'td-pill--red'
                        ]"
                      >
                        <CheckCircle2 v-if="getStudentRecStatus(student) === 'Recommended' || getStudentRecStatus(student) === 'Highly Recommended'" aria-hidden="true" />
                        <Clock v-else-if="getStudentRecStatus(student) === 'Not Yet Requested' || getStudentRecStatus(student) === 'Pending Request'" aria-hidden="true" />
                        <XCircle v-else aria-hidden="true" />
                        {{ getStudentRecStatus(student) }}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- Mobile Cards -->
            <div class="td-mobile-list">
              <div v-if="filteredRecommendableStudents.length === 0" class="td-table-empty">
                No students found matching your search.
              </div>
              <article
                v-for="student in filteredRecommendableStudents"
                :key="student.studentId"
                @click="handleToggleStudent(student)"
                :class="[
                  'td-mobile-card',
                  recommendations.some(r => r.studentId === student.studentId)
                    ? 'td-row--done'
                    : !isEligibleForRecommendation(student)
                      ? 'td-row--ineligible'
                      : selectedStudents.some(s => s.studentId === student.studentId)
                        ? 'td-row--selected'
                        : 'td-row--pickable'
                ]"
              >
                <div class="td-mobile-top">
                  <span class="td-name-cell">{{ student.fullName }}</span>
                  <span class="td-id-pill">{{ student.studentId }}</span>
                </div>
                <p class="td-email-cell">{{ student.gradeLevel }} · Section {{ student.currentSection || student.section }}</p>
                <div class="td-mobile-foot">
                  <div class="td-chip-row">
                    <span
                      v-if="student.gwa !== undefined"
                      :class="['td-pill', student.gwa >= 90 ? 'td-pill--purple' : student.gwa >= 80 ? 'td-pill--green' : 'td-pill--red']"
                    >
                      {{ student.gwa.toFixed(2) }}%
                    </span>
                    <span
                      v-if="student.behaviorGrade"
                      :class="['td-pill', student.behaviorGrade === 'A' ? 'td-pill--purple' : student.behaviorGrade === 'B' ? 'td-pill--green' : 'td-pill--red']"
                    >
                      {{ getBehaviorBadge(student.behaviorGrade).label }}
                    </span>
                  </div>
                  <span v-if="recommendations.some(r => r.studentId === student.studentId)" class="td-pill td-pill--muted">Recommended</span>
                  <span
                    v-else
                    :class="[
                      'td-pill',
                      getStudentRecStatus(student) === 'Highly Recommended' ? 'td-pill--purple' :
                      getStudentRecStatus(student) === 'Recommended' ? 'td-pill--green' :
                      getStudentRecStatus(student) === 'Not Yet Requested' ? 'td-pill--amber' :
                      getStudentRecStatus(student) === 'Pending Request' ? 'td-pill--blue' :
                      'td-pill--red'
                    ]"
                  >
                    {{ getStudentRecStatus(student) }}
                  </span>
                </div>
              </article>
            </div>

            <!-- Submit Form -->
            <div ref="submitFormRef" v-if="selectedStudents.length > 0" class="td-submit-panel">
              <header class="td-submit-head">
                <div class="td-head-left">
                  <Send class="w-4 h-4" aria-hidden="true" />
                  <h3>
                    Submit Recommendation{{ selectedStudents.length > 1 ? 's' : '' }} for {{ selectedStudents.length }} Student{{ selectedStudents.length > 1 ? 's' : '' }}
                  </h3>
                </div>
                <button type="button" @click="selectedStudents = []; remarks = ''" aria-label="Clear selection" class="td-submit-close">
                  <X aria-hidden="true" />
                </button>
              </header>

              <div class="td-submit-body">
                <div class="td-qual-list">
                  <div v-for="student in selectedStudents" :key="student.studentId" class="td-qual-item">
                    <CheckCircle2 class="td-qual-ico" aria-hidden="true" />
                    <p>
                      <strong>{{ student.fullName }}</strong> is qualified to be recommended with a GWA of
                      <strong>{{ student.gwa !== undefined ? student.gwa.toFixed(2) + '%' : 'N/A' }}</strong>
                      and a Behavior Grade of
                      <strong>{{ student.behaviorGrade ? getBehaviorBadge(student.behaviorGrade).label : 'N/A' }}</strong>.
                      <button type="button" @click.stop="handleRemoveStudent(student.studentId)" class="td-remove-link">Remove</button>
                    </p>
                  </div>
                </div>

                <div class="td-field">
                  <label for="td-remarks-input" class="td-label">Recommendation Remarks</label>
                  <textarea
                    id="td-remarks-input"
                    v-model="remarks"
                    placeholder="Write your recommendation remarks for this student…"
                    rows="4"
                    class="td-textarea"
                  />
                </div>

                <div class="td-submit-actions">
                  <button
                    type="button"
                    @click="selectedStudents = []; remarks = ''"
                    class="td-btn td-btn--ghost"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    @click="handleSubmitRecommendation"
                    :disabled="isSubmitting"
                    class="td-btn td-btn--brand td-btn--grow"
                  >
                    <Send aria-hidden="true" />
                    <span>{{ isSubmitting ? 'Submitting…' : 'Submit Recommendation' }}</span>
                  </button>
                </div>
              </div>
            </div>
          </template>
        </div>
      </section>

      <!-- ── TAB 3: MY RECOMMENDATIONS ── -->
      <section v-if="activeTab === 'history'" class="td-card" aria-labelledby="td-history-heading">
        <header class="td-card-head">
          <div class="td-head-left">
            <span class="ico ico--blue ico--sm" aria-hidden="true"><FileText /></span>
            <div>
              <h2 id="td-history-heading">My Recommendations</h2>
              <p class="td-sub">View all recommendations you have submitted</p>
            </div>
          </div>
          <span class="td-count-pill">{{ recommendations.length }} total</span>
        </header>

        <div class="td-card-body">
          <div v-if="recommendations.length === 0" class="td-empty">
            <div class="td-empty-ico" aria-hidden="true"><FileText /></div>
            <h3>No Recommendations Submitted Yet</h3>
            <p>Select an eligible student in Recommend Students to submit a recommendation.</p>
          </div>

          <div v-else>
            <!-- Desktop Table -->
            <div class="td-table-wrap td-table-box">
              <table class="td-table">
                <thead>
                  <tr>
                    <th scope="col">Student</th>
                    <th scope="col">Date Submitted</th>
                    <th scope="col" class="th-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="rec in sortedRecommendations" :key="rec.id">
                    <td>
                      <p class="td-name-cell">{{ rec.studentName }}</p>
                      <p class="td-rec-id">{{ rec.studentId }}</p>
                    </td>
                    <td class="td-email-cell">
                      {{ new Date(rec.dateSubmitted).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) }}
                    </td>
                    <td class="td-right">
                      <div class="td-row-actions">
                        <button
                          type="button"
                          @click="activeViewRec = rec; showViewModal = true"
                          class="td-act-btn td-act-btn--view"
                        >
                          <FileText aria-hidden="true" />
                          <span>View</span>
                        </button>
                        <button
                          type="button"
                          @click="handleDeleteRecommendation(rec)"
                          class="td-act-btn td-act-btn--del"
                        >
                          <Trash2 aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- Mobile Cards -->
            <div class="td-mobile-list">
              <article v-for="rec in sortedRecommendations" :key="rec.id" class="td-mobile-card">
                <div class="td-mobile-top">
                  <div>
                    <p class="td-name-cell">{{ rec.studentName }}</p>
                    <p class="td-rec-id">ID: #{{ rec.studentId }}</p>
                  </div>
                  <span class="td-email-cell">
                    {{ new Date(rec.dateSubmitted).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) }}
                  </span>
                </div>
                <div class="td-mobile-actions">
                  <button type="button" @click="activeViewRec = rec; showViewModal = true" class="td-act-btn td-act-btn--view td-btn--grow">
                    <FileText aria-hidden="true" />
                    <span>View</span>
                  </button>
                  <button type="button" @click="handleDeleteRecommendation(rec)" class="td-act-btn td-act-btn--del td-btn--grow">
                    <Trash2 aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                </div>
              </article>
            </div>
          </div>
        </div>
      </section>
    </div>

    <!-- View Recommendation Modal -->
    <BaseModal :open="showViewModal && !!activeViewRec" @update:open="!$event && (showViewModal = false)" maxWidth="md">
      <template #header>
        <div class="td-modal-head">
          <div class="td-modal-head-left">
            <span class="td-modal-ico" aria-hidden="true"><FileText /></span>
            <div>
              <h2>Recommendation Details</h2>
              <p v-if="activeViewRec">{{ activeViewRec.studentName }}</p>
            </div>
          </div>
          <button type="button" @click="showViewModal = false" aria-label="Close modal" class="td-modal-close">
            <X aria-hidden="true" />
          </button>
        </div>
      </template>

      <template #default>
        <div class="td-modal-body" v-if="activeViewRec">
          <div class="td-modal-hero">
            <span class="td-modal-avatar" aria-hidden="true"><User /></span>
            <div>
              <p class="td-modal-kicker">Student</p>
              <h3>{{ activeViewRec.studentName }}</h3>
              <p class="td-modal-id">ID: {{ activeViewRec.studentId }}</p>
            </div>
          </div>

          <div class="td-modal-kv-grid">
            <div class="td-modal-kv">
              <span>Recommended By</span>
              <b>{{ activeViewRec.teacherName }}</b>
            </div>
            <div class="td-modal-kv">
              <span>Date Submitted</span>
              <b>{{ new Date(activeViewRec.dateSubmitted).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) }}</b>
            </div>
          </div>

          <div class="td-modal-remarks">
            <h4>Remarks</h4>
            <blockquote>{{ activeViewRec.remarks || 'No additional remarks provided.' }}</blockquote>
          </div>
        </div>
      </template>

      <template #footer>
        <div class="td-modal-foot">
          <button type="button" @click="showViewModal = false" class="td-modal-btn td-modal-btn--brand">
            Close
          </button>
        </div>
      </template>
    </BaseModal>

    <!-- Delete Confirmation Modal -->
    <BaseModal :open="showDeleteConfirm && !!pendingDeleteRec" @update:open="!$event && (showDeleteConfirm = false, pendingDeleteRec = null)" maxWidth="sm">
      <template #header>
        <div class="td-modal-head td-modal-head--red">
          <div class="td-modal-head-left">
            <span class="td-modal-ico td-modal-ico--red" aria-hidden="true"><Trash2 /></span>
            <div>
              <h2>Delete Recommendation</h2>
              <p>Permanent action</p>
            </div>
          </div>
          <button type="button" @click="showDeleteConfirm = false; pendingDeleteRec = null" aria-label="Close modal" class="td-modal-close">
            <X aria-hidden="true" />
          </button>
        </div>
      </template>

      <template #default>
        <div class="td-modal-body td-modal-center">
          <p class="td-modal-copy">
            You are about to delete your recommendation for <strong>{{ pendingDeleteRec?.studentName }}</strong>. This action cannot be undone.
          </p>
        </div>
      </template>

      <template #footer>
        <div class="td-modal-foot">
          <button type="button" @click="showDeleteConfirm = false; pendingDeleteRec = null" class="td-modal-btn td-modal-btn--ghost">
            Cancel
          </button>
          <button type="button" @click="confirmDelete" class="td-modal-btn td-modal-btn--danger">
            Delete
          </button>
        </div>
      </template>
    </BaseModal>
  </div>
</template>

<style scoped>
.td-root {
  --bg: #ffffff;
  --soft: #eef4ff;
  --fg: #0f1b3d;
  --muted: #475569;
  --line: #d5deee;
  --brand: #1d4ed8;
  --brand-h: #1741b8;
  --gold: #f5b700;
  --head: "Outfit", "Segoe UI", system-ui, sans-serif;
  --body: "Work Sans", "Segoe UI", system-ui, sans-serif;
  position: relative;
  min-height: 100%;
  font-family: var(--body);
  color: var(--fg);
  background: radial-gradient(900px 420px at 88% 0%, rgba(214, 230, 255, 0.72) 0%, transparent 65%),
    linear-gradient(180deg, rgba(238, 244, 255, 0.78), rgba(255, 255, 255, 0.65));
}

.td-watermark-sticky {
  position: sticky;
  top: 0;
  height: 0;
  z-index: 0;
  pointer-events: none;
  overflow: visible;
}

.td-watermark-frame {
  height: calc(100vh - 80px);
  display: grid;
  place-items: center;
  overflow: hidden;
}

.td-watermark-frame img {
  width: min(56vw, 460px);
  height: min(56vw, 460px);
  max-width: none;
  object-fit: contain;
  opacity: 0.3;
}

.td-inner {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: none;
  margin: 0;
  padding: 20px 16px 36px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

/* Stats Grid */
.td-stats-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
}

.stat-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 20px;
  padding: 18px 20px;
  box-shadow: 0 12px 28px rgba(15, 27, 61, 0.05);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.stat-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.ico {
  width: 44px;
  height: 44px;
  border-radius: 13px;
  display: grid;
  place-items: center;
  flex: none;
}

.ico--sm {
  width: 40px;
  height: 40px;
  border-radius: 12px;
}

.ico svg {
  width: 21px;
  height: 21px;
}

.ico--gold {
  background: var(--gold);
  color: #1a1300;
}

.ico--blue {
  background: #ffffff;
  border: 1px solid var(--line);
  color: var(--brand);
}

.stat-tag {
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--soft);
  color: var(--brand);
  font-size: 0.76rem;
  font-weight: 600;
}

.stat-tag--green {
  background: #dcfce7;
  color: #15803d;
}

.stat-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.stat-label {
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--muted);
}

.stat-value {
  font-family: var(--head);
  font-size: 1.9rem;
  font-weight: 700;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
  color: var(--fg);
}

.stat-desc {
  margin: 2px 0 0;
  font-size: 0.82rem;
  color: var(--muted);
}

/* Cards */
.td-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 22px;
  box-shadow: 0 14px 32px rgba(15, 27, 61, 0.05);
  overflow: hidden;
}

.td-card-head {
  padding: 16px 22px;
  background: var(--soft);
  border-bottom: 1px solid var(--line);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 18px;
}

.td-head-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.td-card-head h2 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.18rem;
  font-weight: 700;
  color: var(--fg);
  line-height: 1.2;
}

.td-sub {
  margin: 2px 0 0;
  font-size: 0.84rem;
  color: var(--muted);
}

.td-count-pill {
  padding: 5px 13px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid var(--line);
  color: var(--brand);
  font-size: 0.8rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.td-count-pill--gold {
  background: var(--gold);
  border-color: var(--gold);
  color: #1a1300;
}

.td-card-body {
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* Recommendation Rules */
.td-rules-grid {
  padding: 20px 22px;
  display: grid;
  grid-template-columns: 1fr;
  gap: 18px;
}

.td-rule-col h3 {
  margin: 0 0 10px;
  font-family: var(--head);
  font-size: 0.92rem;
  font-weight: 700;
  color: var(--fg);
  display: flex;
  align-items: center;
  gap: 8px;
}

.td-rule-badge {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--brand);
  color: #ffffff;
  font-size: 0.72rem;
  font-weight: 700;
  display: grid;
  place-items: center;
}

.td-rule-items {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.td-rule-row,
.td-rule-stack {
  min-height: 46px;
  padding: 8px 12px;
  border-radius: 12px;
  border: 1px solid;
  font-size: 0.78rem;
  font-weight: 600;
}

.td-rule-row {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--fg);
}

.td-rule-stack {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 1px;
}

.td-rule-stack strong {
  font-size: 0.78rem;
}

.td-rule-stack span {
  font-size: 0.72rem;
  font-weight: 500;
  color: var(--muted);
}

.td-rule-row--purple {
  background: #faf5ff;
  border-color: #e9d5ff;
}

.td-rule-row--green {
  background: #f0fdf4;
  border-color: #bbf7d0;
}

.td-rule-row--red {
  background: #fef2f2;
  border-color: #fecaca;
}

.td-rule-chip {
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 0.7rem;
  font-weight: 700;
}

.td-rule-chip--purple {
  background: #f3e8ff;
  color: #6b21a8;
}

.td-rule-chip--green {
  background: #dcfce7;
  color: #15803d;
}

.td-rule-chip--red {
  background: #fee2e2;
  color: #b91c1c;
}

.td-txt-purple { color: #6b21a8; }
.td-txt-green { color: #15803d; }
.td-txt-red { color: #b91c1c; }

/* Pill Tab Bar */
.td-tabs-wrap {
  display: flex;
  align-items: center;
}

.td-tabs {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 5px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid var(--line);
  box-shadow: 0 8px 20px rgba(15, 27, 61, 0.04);
}

.td-tab {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 38px;
  padding: 0 16px;
  border-radius: 999px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-family: var(--body);
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease;
}

.td-tab svg {
  width: 15px;
  height: 15px;
}

.td-tab:hover {
  color: var(--brand);
}

.td-tab--active {
  background: var(--brand);
  color: #ffffff;
}

.td-tab--active:hover {
  color: #ffffff;
}

.td-tab-badge {
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--soft);
  color: var(--brand);
  font-size: 0.72rem;
  font-weight: 700;
  display: inline-grid;
  place-items: center;
}

.td-tab--active .td-tab-badge {
  background: rgba(255, 255, 255, 0.22);
  color: #ffffff;
}

.td-tab-badge--gold {
  background: var(--gold);
  color: #1a1300 !important;
}

/* Search */
.td-search-wrap {
  position: relative;
}

.td-search-ico {
  position: absolute;
  left: 14px;
  top: 50%;
  transform: translateY(-50%);
  width: 16px;
  height: 16px;
  color: var(--muted);
  pointer-events: none;
}

.td-search-input {
  width: 100%;
  min-height: 42px;
  padding: 8px 14px 8px 40px;
  border: 1.5px solid var(--line);
  border-radius: 12px;
  background: #f8fafc;
  color: var(--fg);
  font-family: var(--body);
  font-size: 0.88rem;
  outline: none;
  box-sizing: border-box;
}

.td-search-input--clear {
  padding-right: 38px;
}

.td-search-input--sm {
  min-height: 38px;
  font-size: 0.84rem;
}

.td-search-input:focus {
  border-color: var(--brand);
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
  background: #ffffff;
}

.td-search-clear {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  border: 0;
  background: none;
  color: var(--muted);
  cursor: pointer;
  display: grid;
  place-items: center;
  padding: 4px;
}

.td-search-clear svg {
  width: 15px;
  height: 15px;
}

.td-search-meta {
  margin: -6px 0 0;
  font-size: 0.78rem;
  color: var(--muted);
}

/* Grade & Section Accordions */
.td-grade-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.td-grade-card {
  border: 1px solid var(--line);
  border-radius: 18px;
  background: #ffffff;
  overflow: hidden;
}

.td-grade-head {
  width: 100%;
  padding: 13px 18px;
  background: var(--soft);
  border: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  cursor: pointer;
}

.td-grade-head:hover {
  background: #e4eeff;
}

.td-grade-ico {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: #ffffff;
  border: 1px solid var(--line);
  color: var(--brand);
  display: grid;
  place-items: center;
  flex: none;
}

.td-grade-ico svg {
  width: 16px;
  height: 16px;
}

.td-grade-title {
  margin: 0;
  font-family: var(--head);
  font-weight: 700;
  font-size: 0.98rem;
  color: var(--fg);
}

.td-grade-sub {
  margin: 2px 0 0;
  font-size: 0.76rem;
  color: var(--muted);
}

.td-chevron-badge {
  width: 30px;
  height: 30px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid var(--line);
  color: var(--brand);
  display: grid;
  place-items: center;
}

.td-chevron {
  width: 16px;
  height: 16px;
  transition: transform 0.25s ease;
}

.td-chevron--rot {
  transform: rotate(180deg);
}

.td-collapse {
  display: grid;
  transition: grid-template-rows 0.35s ease, opacity 0.25s ease;
}

.td-collapse-inner {
  overflow: hidden;
  min-height: 0;
  min-width: 0;
}

.td-grade-scroll {
  max-height: 60vh;
  overflow-y: auto;
  border-top: 1px solid var(--line);
}

.td-grade-search {
  padding: 12px 16px;
  border-bottom: 1px solid #e7edf7;
}

.td-sections {
  display: flex;
  flex-direction: column;
}

.td-section-block {
  border-bottom: 1px solid #e7edf7;
}

.td-section-block:last-child {
  border-bottom: 0;
}

.td-sec-head {
  width: 100%;
  padding: 11px 18px;
  background: #f8fafc;
  border: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  cursor: pointer;
}

.td-sec-head:hover {
  background: #f1f5f9;
}

.td-sec-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.td-sec-ico {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: var(--soft);
  color: var(--brand);
  display: grid;
  place-items: center;
}

.td-sec-ico svg {
  width: 14px;
  height: 14px;
}

.td-sec-title {
  margin: 0;
  font-family: var(--head);
  font-weight: 700;
  font-size: 0.88rem;
  color: var(--fg);
}

.td-sec-sub {
  margin: 1px 0 0;
  font-size: 0.74rem;
  color: var(--muted);
}

/* Tables & Mobile Cards */
.td-table-box {
  border: 1px solid var(--line);
  border-radius: 16px;
  overflow: hidden;
}

.td-table-wrap {
  display: none;
  overflow-x: auto;
}

.td-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

.td-table thead tr {
  background: rgba(238, 244, 255, 0.55);
  border-bottom: 1px solid var(--line);
}

.td-table th {
  padding: 11px 14px;
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
  white-space: nowrap;
}

.th-center,
.td-center {
  text-align: center;
}

.th-right,
.td-right {
  text-align: right;
}

.td-table tbody tr {
  border-bottom: 1px solid #e7edf7;
  transition: background-color 0.14s ease;
}

.td-table tbody tr:last-child {
  border-bottom: 0;
}

.td-table td {
  padding: 12px 14px;
  vertical-align: middle;
  font-size: 0.84rem;
}

.td-table-empty {
  padding: 28px 16px;
  text-align: center;
  color: var(--muted);
  font-size: 0.86rem;
}

.td-row--pickable {
  cursor: pointer;
}

.td-row--pickable:hover {
  background: #fffbeb !important;
}

.td-row--selected {
  background: #fffbeb !important;
  box-shadow: inset 0 0 0 2px var(--gold);
  cursor: pointer;
}

.td-row--done {
  opacity: 0.55;
  background: #f8fafc;
}

.td-row--ineligible {
  background: rgba(254, 242, 242, 0.65);
  cursor: not-allowed;
}

.td-id-pill {
  display: inline-block;
  padding: 2px 9px;
  border-radius: 8px;
  background: var(--soft);
  border: 1px solid #c7d9f8;
  color: var(--brand);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.78rem;
  font-weight: 700;
  white-space: nowrap;
}

.td-name-cell {
  margin: 0;
  font-family: var(--head);
  font-weight: 700;
  font-size: 0.9rem;
  color: var(--fg);
}

.td-email-cell,
.td-rec-id {
  margin: 2px 0 0;
  font-size: 0.8rem;
  color: var(--muted);
}

.td-rec-id {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.td-unset {
  font-size: 0.76rem;
  font-style: italic;
  color: var(--muted);
}

.td-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 700;
  border: 1px solid;
  white-space: nowrap;
}

.td-pill svg {
  width: 12px;
  height: 12px;
}

.td-pill--green { background: #dcfce7; border-color: #86efac; color: #15803d; }
.td-pill--blue { background: var(--soft); border-color: #c7d9f8; color: var(--brand); }
.td-pill--amber { background: #fef3c7; border-color: #fde68a; color: #92400e; }
.td-pill--purple { background: #f3e8ff; border-color: #d8b4fe; color: #6b21a8; }
.td-pill--red { background: #fef2f2; border-color: #fecaca; color: #b91c1c; }
.td-pill--muted { background: #f1f5f9; border-color: var(--line); color: var(--muted); }

/* Mobile Cards */
.td-mobile-list {
  padding: 10px 0 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.td-mobile-card {
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid var(--line);
  background: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.td-mobile-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.td-mobile-foot {
  padding-top: 8px;
  border-top: 1px solid #e7edf7;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.td-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

/* Alerts & Rec Bar */
.td-alert {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 16px 18px;
  border-radius: 16px;
  border: 1px solid;
}

.td-alert--amber {
  background: #fffbeb;
  border-color: #fde68a;
  color: #78350f;
}

.td-alert-ico {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  flex: none;
}

.td-alert-ico--amber {
  background: var(--gold);
  color: #1a1300;
}

.td-alert-ico svg {
  width: 19px;
  height: 19px;
}

.td-alert h3 {
  margin: 0 0 4px;
  font-family: var(--head);
  font-size: 0.98rem;
  font-weight: 700;
}

.td-alert p {
  margin: 0;
  font-size: 0.84rem;
  line-height: 1.5;
}

.td-alert-hint {
  margin-top: 6px !important;
  font-size: 0.78rem !important;
  color: #92400e;
}

.td-rec-bar {
  padding: 11px 14px;
  border-radius: 12px;
  background: var(--soft);
  border: 1px solid #c7d9f8;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 0.84rem;
  color: var(--fg);
}

.td-rec-bar p {
  margin: 0;
}

.td-clear-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 0;
  background: none;
  color: #dc2626;
  font-size: 0.8rem;
  font-weight: 700;
  cursor: pointer;
}

.td-clear-btn svg {
  width: 14px;
  height: 14px;
}

/* Submit Recommendation Panel */
.td-submit-panel {
  border: 1.5px solid #93c5fd;
  border-radius: 18px;
  background: #ffffff;
  overflow: hidden;
}

.td-submit-head {
  padding: 14px 20px;
  background: var(--brand);
  color: #ffffff;
  border-bottom: 3px solid var(--gold);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.td-submit-head h3 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.02rem;
  font-weight: 700;
}

.td-submit-close {
  border: 0;
  background: transparent;
  color: #ffffff;
  cursor: pointer;
  padding: 4px;
}

.td-submit-close svg {
  width: 18px;
  height: 18px;
}

.td-submit-body {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.td-qual-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.td-qual-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 12px;
  background: var(--soft);
  border: 1px solid #c7d9f8;
  font-size: 0.84rem;
  color: var(--fg);
  line-height: 1.45;
}

.td-qual-item p {
  margin: 0;
}

.td-qual-ico {
  width: 16px;
  height: 16px;
  color: var(--brand);
  flex: none;
  margin-top: 2px;
}

.td-remove-link {
  margin-left: 8px;
  border: 0;
  background: none;
  padding: 0;
  color: #dc2626;
  font-size: 0.78rem;
  font-weight: 600;
  text-decoration: underline;
  cursor: pointer;
}

.td-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.td-label {
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--fg);
}

.td-textarea {
  width: 100%;
  padding: 12px 14px;
  border: 1.5px solid var(--line);
  border-radius: 14px;
  background: #f8fafc;
  color: var(--fg);
  font-family: var(--body);
  font-size: 0.9rem;
  outline: none;
  resize: none;
  box-sizing: border-box;
}

.td-textarea:focus {
  border-color: var(--brand);
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
  background: #ffffff;
}

.td-submit-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.td-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 42px;
  padding: 0 20px;
  border-radius: 999px;
  font-family: var(--body);
  font-size: 0.86rem;
  font-weight: 600;
  cursor: pointer;
}

.td-btn svg {
  width: 15px;
  height: 15px;
}

.td-btn--grow {
  flex: 1;
}

.td-btn--brand {
  background: var(--brand);
  border: 0;
  color: #ffffff;
}

.td-btn--brand:hover:not(:disabled) {
  background: var(--brand-h);
}

.td-btn--brand:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.td-btn--ghost {
  background: #ffffff;
  border: 1.5px solid var(--line);
  color: var(--fg);
}

.td-row-actions,
.td-mobile-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.td-mobile-actions {
  padding-top: 8px;
  border-top: 1px solid #e7edf7;
}

.td-act-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 32px;
  padding: 0 13px;
  border-radius: 999px;
  font-size: 0.76rem;
  font-weight: 700;
  border: 1px solid;
  cursor: pointer;
}

.td-act-btn svg {
  width: 13px;
  height: 13px;
}

.td-act-btn--view {
  background: var(--soft);
  border-color: #c7d9f8;
  color: var(--brand);
}

.td-act-btn--view:hover {
  background: var(--brand);
  border-color: var(--brand);
  color: #ffffff;
}

.td-act-btn--del {
  background: #fef2f2;
  border-color: #fecaca;
  color: #dc2626;
}

.td-act-btn--del:hover {
  background: #dc2626;
  border-color: #dc2626;
  color: #ffffff;
}

.td-empty {
  padding: 44px 20px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.td-empty-ico {
  width: 54px;
  height: 54px;
  border-radius: 16px;
  background: var(--soft);
  color: var(--brand);
  display: grid;
  place-items: center;
  margin-bottom: 4px;
}

.td-empty-ico svg {
  width: 24px;
  height: 24px;
}

.td-empty h3 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.05rem;
  font-weight: 700;
  color: var(--fg);
}

.td-empty p {
  margin: 0;
  font-size: 0.84rem;
  color: var(--muted);
}

@media (min-width: 640px) {
  .td-inner {
    padding: 22px 24px 40px;
  }
  .td-stats-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .td-table-wrap {
    display: block;
  }
  .td-mobile-list {
    display: none;
  }
}

@media (min-width: 900px) {
  .td-rules-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}

@media (min-width: 960px) {
  .td-inner {
    padding: 24px 28px 44px;
  }
}
</style>

<style>
/* TeacherDashboard Modals (Teleported) */
.td-modal-head {
  background: #1d4ed8;
  color: #ffffff;
  padding: 16px 22px;
  border-bottom: 3px solid #f5b700;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
}

.td-modal-head--red {
  background: #dc2626;
  border-bottom-color: #fca5a5;
}

.td-modal-head-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.td-modal-ico {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  background: #f5b700;
  color: #1a1300;
  display: grid;
  place-items: center;
  flex: none;
}

.td-modal-ico--red {
  background: rgba(255, 255, 255, 0.2);
  color: #ffffff;
}

.td-modal-ico svg {
  width: 19px;
  height: 19px;
}

.td-modal-head h2 {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.08rem;
  font-weight: 700;
  color: #ffffff;
}

.td-modal-head p {
  margin: 2px 0 0;
  font-size: 0.76rem;
  color: #dbeafe;
}

.td-modal-head--red p {
  color: #fee2e2;
}

.td-modal-close {
  width: 34px;
  height: 34px;
  border-radius: 999px;
  border: 0;
  background: transparent;
  color: #ffffff;
  display: grid;
  place-items: center;
  cursor: pointer;
}

.td-modal-close:hover {
  background: rgba(255, 255, 255, 0.16);
}

.td-modal-close svg {
  width: 18px;
  height: 18px;
}

.td-modal-body {
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  color: #0f1b3d;
}

.td-modal-center {
  text-align: center;
}

.td-modal-copy {
  margin: 0;
  font-size: 0.88rem;
  color: #334155;
  line-height: 1.5;
}

.td-modal-hero {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 13px 15px;
  border-radius: 14px;
  background: #eef4ff;
  border: 1px solid #c7d9f8;
}

.td-modal-avatar {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: #1d4ed8;
  color: #ffffff;
  display: grid;
  place-items: center;
  flex: none;
}

.td-modal-avatar svg {
  width: 18px;
  height: 18px;
}

.td-modal-kicker {
  margin: 0;
  font-size: 0.68rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #1d4ed8;
}

.td-modal-hero h3 {
  margin: 1px 0 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 0.98rem;
  font-weight: 700;
  color: #0f1b3d;
}

.td-modal-id {
  margin: 1px 0 0;
  font-size: 0.76rem;
  color: #475569;
}

.td-modal-kv-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.td-modal-kv {
  padding: 11px 13px;
  border-radius: 12px;
  background: #f8fafc;
  border: 1px solid #d5deee;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.td-modal-kv span {
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #64748b;
}

.td-modal-kv b {
  font-size: 0.84rem;
  color: #0f1b3d;
}

.td-modal-remarks h4 {
  margin: 0 0 6px;
  font-size: 0.76rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #475569;
}

.td-modal-remarks blockquote {
  margin: 0;
  padding: 12px 14px;
  border-radius: 12px;
  background: #f8fafc;
  border: 1px solid #d5deee;
  font-size: 0.86rem;
  color: #334155;
  font-style: italic;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.td-modal-foot {
  padding: 14px 22px;
  background: #f8fafc;
  border-top: 1px solid #d5deee;
  display: flex;
  gap: 10px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
}

.td-modal-btn {
  flex: 1;
  min-height: 40px;
  padding: 0 18px;
  border-radius: 999px;
  font-size: 0.86rem;
  font-weight: 600;
  cursor: pointer;
}

.td-modal-btn--brand {
  background: #1d4ed8;
  color: #ffffff;
  border: 0;
}

.td-modal-btn--ghost {
  background: #ffffff;
  color: #0f1b3d;
  border: 1.5px solid #d5deee;
}

.td-modal-btn--danger {
  background: #dc2626;
  color: #ffffff;
  border: 0;
}
</style>
