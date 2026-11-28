<script setup lang="ts">
import { ref, reactive, watch, onMounted, onUnmounted, computed } from 'vue';
import {
  Users, Send, CheckCircle2, Clock, Award, Search, UserPlus,
  FileText, X, CheckSquare, Square, Trash2, Bell, Upload,
  Download, User, Mail, GraduationCap, BookOpen, XCircle, ChevronDown
} from 'lucide-vue-next';

import PageContainer from './ui/page-container.vue';
import PageHeader from './ui/page-header.vue';
import { Card } from './ui/card';
import ActionButton from './ui/action-button.vue';
import FormInput from './ui/form-input.vue';
import StatsCard from './ui/stats-card.vue';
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
  <PageContainer>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
      <StatsCard title="Enrolled Students" :value="recommendableStudents.length" subtitle="Grades may vary" color="green" :icon="Users" />
      <StatsCard title="Recommendations Made" :value="submittedCount" subtitle="Total submitted" color="purple" :icon="Send" />
    </div>

    <!-- Recommendation Rules -->
    <div class="mb-8 rounded-xl border-2 border-[#003399]/20 overflow-hidden shadow-sm">
      <div class="bg-gradient-to-r from-[#003399] to-[#0055CC] px-6 py-4 flex items-center gap-3">
        <div class="bg-white/20 p-2 rounded-lg">
          <Award class="w-5 h-5 text-white" />
        </div>
        <div>
          <h3 class="text-white font-bold">Recommendation Rules</h3>
          <p class="text-white/80 text-xs">Criteria used to evaluate student eligibility and overall recommendation status</p>
        </div>
      </div>
      <div class="bg-white p-6 grid grid-cols-1 md:grid-cols-3 gap-6">
        <!-- GWA Rules -->
        <div>
          <h4 class="text-[#003399] font-bold text-sm mb-3 flex items-center gap-2">
            <span class="w-5 h-5 bg-[#003399] text-white rounded-full flex items-center justify-center text-xs font-bold">G</span>
            GWA
          </h4>
          <div class="space-y-2">
            <div class="flex items-center gap-2 px-3 py-1.5 h-12 bg-purple-50 border border-purple-200 rounded-lg">
              <span class="inline-flex items-center gap-1 px-2 py-0.5 bg-purple-100 text-purple-800 rounded-full text-[11px] font-semibold">≥ 90%</span>
              <span class="text-xs font-semibold text-gray-700">Highly Recommended</span>
            </div>
            <div class="flex items-center gap-2 px-3 py-1.5 h-12 bg-green-50 border border-green-200 rounded-lg">
              <span class="inline-flex items-center gap-1 px-2 py-0.5 bg-green-100 text-green-800 rounded-full text-[11px] font-semibold">≥ 80%</span>
              <span class="text-xs font-semibold text-gray-700">Recommended</span>
            </div>
            <div class="flex items-center gap-2 px-3 py-1.5 h-12 bg-red-50 border border-red-200 rounded-lg">
              <span class="inline-flex items-center gap-1 px-2 py-0.5 bg-red-100 text-red-700 rounded-full text-[11px] font-semibold">< 80%</span>
              <span class="text-xs font-semibold text-gray-700">Needs Improvement</span>
            </div>
          </div>
        </div>
        <!-- Behavior Rules -->
        <div>
          <h4 class="text-[#003399] font-bold text-sm mb-3 flex items-center gap-2">
            <span class="w-5 h-5 bg-[#003399] text-white rounded-full flex items-center justify-center text-xs font-bold">B</span>
            Behavior Grade
          </h4>
          <div class="space-y-2">
            <div class="flex items-center gap-2 px-3 py-1.5 h-12 bg-purple-50 border border-purple-200 rounded-lg">
              <span class="inline-flex items-center gap-1 px-2 py-0.5 bg-purple-100 text-purple-800 rounded-full text-[11px] font-semibold">A</span>
              <span class="text-xs font-semibold text-gray-700">Highly Recommended</span>
            </div>
            <div class="flex items-center gap-2 px-3 py-1.5 h-12 bg-green-50 border border-green-200 rounded-lg">
              <span class="inline-flex items-center gap-1 px-2 py-0.5 bg-green-100 text-green-800 rounded-full text-[11px] font-semibold">B</span>
              <span class="text-xs font-semibold text-gray-700">Recommended</span>
            </div>
            <div class="flex items-center gap-2 px-3 py-1.5 h-12 bg-red-50 border border-red-200 rounded-lg">
              <span class="inline-flex items-center gap-1 px-2 py-0.5 bg-red-100 text-red-700 rounded-full text-[11px] font-semibold">C / D</span>
              <span class="text-xs font-semibold text-gray-700">Needs Improvement</span>
            </div>
          </div>
        </div>
        <!-- Combined Rec Status Rules -->
        <div>
          <h4 class="text-[#003399] font-bold text-sm mb-3 flex items-center gap-2">
            <span class="w-5 h-5 bg-[#003399] text-white rounded-full flex items-center justify-center text-xs font-bold">R</span>
            Overall Record Status
          </h4>
          <div class="space-y-2">
            <div class="flex flex-col justify-center px-3 py-1 h-12 bg-purple-50 border border-purple-200 rounded-lg overflow-hidden">
              <p class="text-xs font-semibold text-purple-800 leading-tight mb-0.5">Highly Recommended</p>
              <p class="text-[11px] text-gray-600 leading-tight truncate">Highly + Highly <strong>or</strong> Highly + Recommended</p>
            </div>
            <div class="flex flex-col justify-center px-3 py-1 h-12 bg-green-50 border border-green-200 rounded-lg overflow-hidden">
              <p class="text-xs font-semibold text-green-800 leading-tight mb-0.5">Recommended</p>
              <p class="text-[11px] text-gray-600 leading-tight truncate">Recommended + Recommended</p>
            </div>
            <div class="flex flex-col justify-center px-3 py-1 h-12 bg-red-50 border border-red-200 rounded-lg overflow-hidden">
              <p class="text-xs font-semibold text-red-700 leading-tight mb-0.5">Not Eligible</p>
              <p class="text-[11px] text-gray-600 leading-tight truncate">Any grade rated Needs Improvement</p>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Tab Navigation -->
    <div class="flex gap-2 mb-6 border-b-2 border-gray-200">
      <button
        @click="activeTab = 'students'"
        :class="[
          'flex items-center gap-2 px-5 py-3 font-semibold text-sm transition-all -mb-[2px] border-b-2',
          activeTab === 'students'
            ? 'text-[#003399] border-[#003399] bg-blue-50'
            : 'text-gray-500 border-transparent hover:text-[#003399] hover:bg-gray-50'
        ]"
      >
        <Users class="w-4 h-4" />
       Student List
      </button>
      <button
        @click="activeTab = 'recommend'"
        :class="[
          'flex items-center gap-2 px-5 py-3 font-semibold text-sm transition-all -mb-[2px] border-b-2',
          activeTab === 'recommend'
            ? 'text-[#FFAA00] border-[#FFAA00] bg-yellow-50'
            : 'text-gray-500 border-transparent hover:text-[#FFAA00] hover:bg-gray-50'
        ]"
      >
        <CheckSquare class="w-4 h-4" />
        Recommend Students
        <span v-if="selectedStudents.length > 0" class="ml-1 px-1.5 py-0.5 bg-[#FFAA00] text-white text-xs font-bold rounded-full">
          {{ selectedStudents.length }}
        </span>
      </button>
      <button
        @click="activeTab = 'history'"
        :class="[
          'flex items-center gap-2 px-5 py-3 font-semibold text-sm transition-all -mb-[2px] border-b-2',
          activeTab === 'history'
            ? 'text-[#003399] border-[#003399] bg-blue-50'
            : 'text-gray-500 border-transparent hover:text-[#003399] hover:bg-gray-50'
        ]"
      >
        <FileText class="w-4 h-4" />
        My Recommendations
        <span v-if="recommendations.length > 0" class="ml-1 w-5 h-5 flex items-center justify-center bg-[#003399] text-white text-xs font-bold rounded-full">
          {{ recommendations.length }}
        </span>
      </button>
    </div>

    <!-- Student List Section -->
    <Card v-if="activeTab === 'students'" class="mb-8">
      <div class="bg-gradient-to-r from-[#66CCFF] to-[#003399] p-6 rounded-t-lg">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="bg-white/20 p-3 rounded-lg backdrop-blur-sm">
              <Users class="w-6 h-6 text-white" />
            </div>
            <div>
              <h2 class="text-white text-xl font-bold">Student List</h2>
              <p class="text-white/90 text-sm">All {{ students.length }} active students</p>
            </div>
          </div>
          <span class="bg-white/20 text-white text-sm font-bold px-4 py-1.5 rounded-full backdrop-blur-sm">
            {{ totalFilteredStudentsCount }} shown
          </span>
        </div>
      </div>

      <div class="p-6">
        <!-- Global Search -->
        <div class="relative mb-4">
          <Search class="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
          <input
            type="text"
            v-model="allStudentsSearch"
            placeholder="Search all students..."
            autocomplete="off"
            class="w-full pl-11 pr-9 py-2.5 border-2 border-[#66CCFF] rounded-xl focus:outline-none focus:border-[#003399] text-sm transition-colors"
          />
          <button v-if="allStudentsSearch" @click="allStudentsSearch = ''" class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
            <X class="w-4 h-4" />
          </button>
        </div>
        <p v-if="allStudentsSearch" class="text-xs text-gray-500 mb-3">
          {{ totalFilteredStudentsCount }} result(s) for "{{ allStudentsSearch }}"
        </p>

        <!-- Empty state -->
        <div v-if="groupedStudents.length === 0" class="text-center py-12 text-gray-500">
          <Users class="w-16 h-16 mx-auto mb-4 opacity-30" />
          <p class="font-semibold text-gray-500 mb-1">No students found</p>
          <p class="text-sm text-gray-400">Try a different search term.</p>
        </div>

        <div v-else class="space-y-3">
          <!-- Grade Level Group -->
          <div v-for="gradeGroup in groupedStudents" :key="gradeGroup.grade" class="border-2 border-[#003399]/20 rounded-xl overflow-hidden">

            <!-- Grade Header -->
            <button
              @click="toggleGrade(gradeGroup.grade)"
              class="w-full flex items-center justify-between px-5 py-3 bg-gradient-to-r from-[#003399] to-[#0044CC] text-white hover:from-[#002266] hover:to-[#003399] transition-all"
            >
              <div class="flex items-center gap-3">
                <div class="w-7 h-7 bg-white/20 rounded-lg flex items-center justify-center">
                  <Users class="w-4 h-4" />
                </div>
                <div class="text-left">
                  <p class="font-bold text-sm sm:text-base leading-tight">{{ gradeGroup.grade }}</p>
                  <p class="text-white/80 text-xs font-medium mt-0.5 leading-snug">
                    {{ gradeGroup.sections.reduce((a, s) => a + s.students.length, 0) }} students &middot; {{ gradeGroup.sections.length }} section(s)
                  </p>
                </div>
              </div>
              <ChevronDown
                class="w-5 h-5 transition-all duration-300"
                :style="{ transform: expandedGrades.has(gradeGroup.grade) ? 'rotate(180deg)' : 'none' }"
              />
            </button>

            <!-- Grade Expanded Content -->
            <div
              class="grid transition-all duration-500 ease-in-out bg-white"
              :style="{ gridTemplateRows: expandedGrades.has(gradeGroup.grade) ? '1fr' : '0fr', opacity: expandedGrades.has(gradeGroup.grade) ? 1 : 0 }"
            >
              <div class="overflow-hidden min-h-0 min-w-0">
                <div class="max-h-[60vh] overflow-y-auto">
                  <!-- Per-grade search -->
                  <div class="px-5 py-3 border-b border-[#66CCFF]/30">
                    <div class="relative">
                      <Search class="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                      <input
                        :value="gradeSearchTerms[gradeGroup.grade]"
                        @input="handleGradeSearch(gradeGroup.grade, ($event.target as HTMLInputElement).value)"
                        :placeholder="`Search in ${gradeGroup.grade}...`"
                        class="w-full pl-11 pr-3 py-2 text-sm border-2 border-[#66CCFF]/60 rounded-lg focus:outline-none focus:border-[#003399]"
                      />
                    </div>
                  </div>

                  <!-- Sections -->
                  <div class="divide-y divide-gray-100">
                    <div v-for="sectionGroup in gradeGroup.sections" :key="sectionGroup.name">

                      <!-- Section Header -->
                      <button
                        @click="toggleSection(`${gradeGroup.grade}|${sectionGroup.name}`)"
                        class="w-full flex items-center justify-between px-5 py-2.5 bg-[#F0F8FF] hover:bg-[#E0F0FF] transition-colors"
                      >
                        <div class="flex items-center gap-3">
                          <div class="w-6 h-6 bg-[#003399]/10 rounded-md flex items-center justify-center">
                            <Users class="w-3 h-3 text-[#003399]" />
                          </div>
                          <div class="text-left">
                            <p class="font-semibold text-[#003399] text-sm">Section {{ sectionGroup.name }}</p>
                            <p class="text-gray-500 text-xs">
                              {{ sectionGroup.students.length }} student(s)
                            </p>
                          </div>
                        </div>
                        <ChevronDown
                          class="w-4 h-4 text-[#003399] transition-all duration-300"
                          :style="{ transform: expandedSections.has(`${gradeGroup.grade}|${sectionGroup.name}`) ? 'rotate(180deg)' : 'none' }"
                        />
                      </button>

                      <!-- Student Table -->
                      <div
                        class="grid transition-all duration-500 ease-in-out"
                        :style="{ gridTemplateRows: expandedSections.has(`${gradeGroup.grade}|${sectionGroup.name}`) ? '1fr' : '0fr', opacity: expandedSections.has(`${gradeGroup.grade}|${sectionGroup.name}`) ? 1 : 0 }"
                      >
                        <div class="overflow-hidden min-h-0 min-w-0">
                          <!-- Desktop Table (hidden on mobile) -->
                          <div class="hidden sm:block overflow-x-auto" v-if="expandedSections.has(`${gradeGroup.grade}|${sectionGroup.name}`)">
                            <table class="w-full">
                              <thead>
                                <tr class="bg-gray-50 border-b border-gray-200">
                                  <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Student ID</th>
                                  <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Full Name</th>
                                  <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Email</th>
                                  <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">GWA</th>
                                  <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Behavior</th>
                                  <th class="text-center py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Status</th>
                                </tr>
                              </thead>
                              <tbody class="divide-y divide-gray-100">
                                <tr
                                  v-for="(student, idx) in sectionGroup.students"
                                  :key="student.studentId"
                                  :class="['border-b border-gray-100 hover:bg-[#F0F8FF] transition-colors', idx % 2 === 0 ? 'bg-white' : 'bg-gray-50/40']"
                                >
                                  <td class="py-3 px-4 text-gray-800 font-mono text-sm whitespace-nowrap">{{ student.studentId }}</td>
                                  <td class="py-3 px-4 font-semibold text-gray-900 text-sm whitespace-nowrap">{{ student.fullName }}</td>
                                  <td class="py-3 px-4 text-gray-600 text-sm whitespace-nowrap">{{ student.email }}</td>
                                  <td class="py-3 px-4 text-sm whitespace-nowrap">
                                    <span v-if="student.gwa" class="inline-flex items-center gap-1 px-2.5 py-1 bg-green-100 text-green-800 rounded-full text-xs font-semibold">{{ student.gwa.toFixed(2) }}%</span>
                                    <span v-else class="text-gray-400 italic text-xs">Not set</span>
                                  </td>
                                  <td class="py-3 px-4 text-sm whitespace-nowrap">
                                    <span v-if="student.behaviorGrade" :class="`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium border ${getBehaviorBadge(student.behaviorGrade).color}`">{{ getBehaviorBadge(student.behaviorGrade).label }}</span>
                                    <span v-else class="text-gray-400 italic text-xs">Not set</span>
                                  </td>
                                  <td class="py-3 px-4 text-center whitespace-nowrap">
                                    <span v-if="recommendations.some(r => r.studentId === student.studentId)"
                                      class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-gray-200 text-gray-600">
                                      <CheckCircle2 class="w-3.5 h-3.5" /> Recommended
                                    </span>
                                    <span v-else-if="getStudentRecStatus(student) === 'Highly Recommended' || getStudentRecStatus(student) === 'Recommended'"
                                      class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">
                                      <CheckCircle2 class="w-3.5 h-3.5" /> Can Recommend
                                    </span>
                                    <span v-else-if="getStudentRecStatus(student) === 'Not Yet Requested'"
                                      class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-700">
                                      <Clock class="w-3.5 h-3.5" /> Not Yet Requested
                                    </span>
                                    <span v-else-if="getStudentRecStatus(student) === 'Pending Request'"
                                      class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700">
                                      <Clock class="w-3.5 h-3.5" /> Pending Request
                                    </span>
                                    <span v-else
                                      class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-red-100 text-red-600">
                                      <XCircle class="w-3.5 h-3.5" /> Not Eligible
                                    </span>
                                  </td>
                                </tr>
                              </tbody>
                            </table>
                          </div>

                          <!-- Mobile Card View (sm:hidden) -->
                          <div class="sm:hidden space-y-2.5 p-3 bg-white" v-if="expandedSections.has(`${gradeGroup.grade}|${sectionGroup.name}`)">
                            <div
                              v-for="student in sectionGroup.students"
                              :key="student.studentId"
                              class="border border-slate-200 rounded-xl p-3 bg-white hover:bg-slate-50 transition-colors shadow-2xs space-y-2"
                            >
                              <div class="flex items-start justify-between gap-2">
                                <div class="min-w-0 flex-1">
                                  <div class="flex items-center justify-between gap-2">
                                    <span class="text-[#003399] font-bold text-sm leading-tight truncate">{{ student.fullName }}</span>
                                    <span class="font-mono font-bold text-xs bg-blue-50 text-[#003399] px-2 py-0.5 rounded border border-blue-100 flex-shrink-0">{{ student.studentId }}</span>
                                  </div>
                                  <p class="text-gray-500 text-xs mt-0.5 leading-snug truncate">{{ student.email }}</p>
                                </div>
                              </div>
                              <div class="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 text-xs">
                                <div class="flex items-center gap-1.5 flex-wrap">
                                  <span v-if="student.gwa" class="inline-flex items-center px-2 py-0.5 bg-green-100 text-green-800 rounded-full font-semibold text-[11px]">{{ student.gwa.toFixed(2) }}%</span>
                                  <span v-else class="text-gray-400 italic text-[11px]">GWA: N/A</span>
                                  <span v-if="student.behaviorGrade" :class="`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${getBehaviorBadge(student.behaviorGrade).color}`">{{ getBehaviorBadge(student.behaviorGrade).label }}</span>
                                </div>
                                <div class="flex-shrink-0">
                                  <span v-if="recommendations.some(r => r.studentId === student.studentId)"
                                    class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-gray-200 text-gray-600">
                                    <CheckCircle2 class="w-3 h-3" /> Recommended
                                  </span>
                                  <span v-else-if="getStudentRecStatus(student) === 'Highly Recommended' || getStudentRecStatus(student) === 'Recommended'"
                                    class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-green-100 text-green-700">
                                    <CheckCircle2 class="w-3 h-3" /> Can Recommend
                                  </span>
                                  <span v-else-if="getStudentRecStatus(student) === 'Not Yet Requested'"
                                    class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-100 text-amber-700">
                                    <Clock class="w-3 h-3" /> Not Requested
                                  </span>
                                  <span v-else-if="getStudentRecStatus(student) === 'Pending Request'"
                                    class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-blue-100 text-blue-700">
                                    <Clock class="w-3 h-3" /> Pending
                                  </span>
                                  <span v-else
                                    class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-red-100 text-red-600">
                                    <XCircle class="w-3 h-3" /> Not Eligible
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                    </div>
                  </div>

                </div>
              </div>
            </div>

          </div>
        </div>
      </div>
    </Card>

    <Card v-if="activeTab === 'recommend'" class="mb-8">
      <div class="bg-gradient-to-r from-[#FFCC33] to-[#FFAA00] p-6 rounded-t-lg">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="bg-white/20 p-3 rounded-lg backdrop-blur-sm">
              <CheckSquare class="w-6 h-6 text-white" />
            </div>
            <div>
              <h2 class="text-white text-xl font-bold">Students You Can Recommend</h2>
              <p class="text-white/90 text-sm">Click a student row to select them for recommendation</p>
            </div>
          </div>
          <div v-if="selectedStudents.length > 0" class="bg-white/20 backdrop-blur-sm px-4 py-2 rounded-lg">
            <p class="text-white font-bold text-sm">
              {{ selectedStudents.length }} Selected
            </p>
          </div>
        </div>
      </div>

      <div class="p-6">
        <!-- Phase restriction banner -->
        <div v-if="currentPhase !== 'pre-election'" class="mb-6 rounded-xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 to-orange-50 p-6 flex items-start gap-4">
          <div class="flex-shrink-0 w-12 h-12 rounded-full bg-amber-100 border-2 border-amber-300 flex items-center justify-center">
            <svg class="w-6 h-6 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" /></svg>
          </div>
          <div class="flex-1">
            <h4 class="text-amber-800 font-bold text-base mb-1">Recommendations Closed</h4>
            <p class="text-amber-700 text-sm leading-relaxed">
              Teacher recommendations can only be submitted during the
              <strong>Filing of Candidacy</strong> phase (pre-election period).
              <span v-if="currentPhase === 'voting'" class="block mt-1">The election is currently in the <strong>Voting Phase</strong>.</span>
              <span v-else-if="currentPhase === 'post-election'" class="block mt-1">The election has already concluded (<strong>Post-Election</strong>).</span>
              <span v-else class="block mt-1">No active election period is currently configured.</span>
            </p>
            <p class="text-amber-600 text-xs mt-2">Please check back when the Filing of Candidacy phase opens to submit new recommendations.</p>
          </div>
        </div>

        <div v-if="recommendableStudents.length === 0 && currentPhase === 'pre-election'" class="text-center py-12">
          <div class="bg-gray-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
            <Users class="w-8 h-8 text-gray-400" />
          </div>
          <p class="text-gray-500 font-semibold mb-2">No students available for recommendation</p>
          <p class="text-sm text-gray-400">
            {{ teacherGradeLevel ? `As a Grade ${getGradeNumber(teacherGradeLevel)} adviser, you can only recommend students in Grade ${getGradeNumber(teacherGradeLevel) + 1} and above.` : 'No students found in the system.' }}
          </p>
        </div>
        <template v-else-if="currentPhase === 'pre-election'">
          <div class="flex items-center justify-between mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
            <p class="text-sm text-blue-700 font-medium">
              {{ recommendableStudents.filter(s => !recommendations.some(r => r.studentId === s.studentId) && isEligibleForRecommendation(s)).length }} eligible student(s) — click a row to select
            </p>
            <button
              v-if="selectedStudents.length > 0"
              @click="selectedStudents = []"
              class="text-sm text-red-600 hover:text-red-800 font-medium flex items-center gap-1"
            >
              <X class="w-4 h-4" /> Clear ({{ selectedStudents.length }})
            </button>
          </div>

          <div class="mb-4">
            <div class="relative">
              <Search class="absolute left-4 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Search by name or student ID..."
                v-model="searchTerm"
                class="w-full pl-11 pr-4 py-3 border-2 border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003399] focus:border-transparent"
              />
            </div>
          </div>

          <!-- Desktop Table (hidden on mobile) -->
          <div class="hidden sm:block overflow-x-auto border border-gray-200 rounded-lg">
            <table class="w-full">
              <thead class="bg-gradient-to-r from-[#003399] to-[#0055CC]">
                <tr>
                  <th class="px-4 py-3 text-left text-sm font-semibold text-white">Student ID</th>
                  <th class="px-4 py-3 text-left text-sm font-semibold text-white">Full Name</th>
                  <th class="px-4 py-3 text-left text-sm font-semibold text-white">Grade Level</th>
                  <th class="px-4 py-3 text-left text-sm font-semibold text-white">Section</th>
                  <th class="px-4 py-3 text-left text-sm font-semibold text-white">GWA</th>
                  <th class="px-4 py-3 text-left text-sm font-semibold text-white">Behavior Grade</th>
                  <th class="px-4 py-3 text-left text-sm font-semibold text-white">Record Status</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-200">
                <tr v-if="filteredRecommendableStudents.length === 0">
                  <td colspan="7" class="px-4 py-8 text-center text-gray-500">
                    No students found matching your search.
                  </td>
                </tr>
                <tr
                  v-for="student in filteredRecommendableStudents"
                  :key="student.studentId"
                  @click="handleToggleStudent(student)"
                  :class="[
                    'transition-colors',
                    recommendations.some(r => r.studentId === student.studentId)
                      ? 'opacity-50 bg-gray-50'
                      : !isEligibleForRecommendation(student)
                        ? 'bg-red-50/60 cursor-not-allowed'
                        : selectedStudents.some(s => s.studentId === student.studentId)
                          ? 'bg-yellow-100 cursor-pointer ring-2 ring-inset ring-yellow-400'
                          : 'hover:bg-yellow-50 cursor-pointer'
                  ]"
                >
                  <td class="px-4 py-4 text-sm text-gray-900 font-medium">{{ student.studentId }}</td>
                  <td class="px-4 py-4 text-sm text-gray-900 font-semibold">{{ student.fullName }}</td>
                  <td class="px-4 py-4 text-sm text-gray-600">{{ student.gradeLevel }}</td>
                  <td class="px-4 py-4 text-sm">
                    <span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                      {{ student.currentSection || student.section }}
                    </span>
                  </td>
                  <!-- GWA — rating label + value -->
                  <td class="px-4 py-4 text-sm">
                    <template v-if="student.gwa !== undefined">
                      <span
                        :class="[
                          'inline-flex flex-col items-start px-3 py-1 rounded-lg font-semibold text-xs',
                          student.gwa >= 90 ? 'bg-purple-100 text-purple-800' :
                          student.gwa >= 80 ? 'bg-green-100 text-green-800' :
                          'bg-red-100 text-red-700'
                        ]"
                      >
                        <span>{{ student.gwa >= 90 ? 'Highly Recommended' : student.gwa >= 80 ? 'Recommended' : 'Needs Improvement' }}</span>
                        <span class="font-normal opacity-70">{{ student.gwa.toFixed(2) }}%</span>
                      </span>
                    </template>
                    <span v-else class="text-gray-400 italic">Not set</span>
                  </td>
                  <!-- Behavior -- rating label -->
                  <td class="px-4 py-4 text-sm">
                    <span
                      v-if="student.behaviorGrade"
                      :class="[
                        'inline-flex items-center px-2 py-1 rounded-full text-xs font-medium border',
                        student.behaviorGrade === 'A' ? 'bg-purple-100 text-purple-800 border-purple-300' :
                        student.behaviorGrade === 'B' ? 'bg-green-100 text-green-800 border-green-300' :
                        'bg-red-100 text-red-700 border-red-300'
                      ]"
                    >
                      {{ getBehaviorBadge(student.behaviorGrade).label }}
                    </span>
                    <span v-else class="text-gray-400 italic">Not set</span>
                  </td>
                  <!-- Rec Status using combined rating -->
                  <td class="px-4 py-4 text-sm">
                    <template v-if="recommendations.some(r => r.studentId === student.studentId)">
                      <span class="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-gray-200 text-gray-700">
                        <CheckCircle2 class="w-3 h-3" /> Already Recommended
                      </span>
                    </template>
                    <template v-else>
                        <span
                          :class="[
                            'inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium',
                            getStudentRecStatus(student) === 'Highly Recommended' ? 'bg-purple-100 text-purple-800' :
                            getStudentRecStatus(student) === 'Recommended'         ? 'bg-green-100 text-green-700' :
                            getStudentRecStatus(student) === 'Not Yet Requested'   ? 'bg-amber-100 text-amber-700' :
                            getStudentRecStatus(student) === 'Pending Request'     ? 'bg-blue-100 text-blue-700' :
                            'bg-red-100 text-red-700'
                          ]"
                        >
                          <CheckCircle2 v-if="getStudentRecStatus(student) === 'Recommended' || getStudentRecStatus(student) === 'Highly Recommended'" class="w-3 h-3" />
                          <Clock v-else-if="getStudentRecStatus(student) === 'Not Yet Requested' || getStudentRecStatus(student) === 'Pending Request'" class="w-3 h-3" />
                          <XCircle v-else class="w-3 h-3" />
                          {{ getStudentRecStatus(student) }}
                        </span>
                    </template>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Mobile Cards for Recommend Students (sm:hidden) -->
          <div class="sm:hidden space-y-2.5">
            <div v-if="filteredRecommendableStudents.length === 0" class="p-6 text-center text-gray-500 bg-white rounded-xl border border-gray-200">
              No students found matching your search.
            </div>
            <div
              v-for="student in filteredRecommendableStudents"
              :key="student.studentId"
              @click="handleToggleStudent(student)"
              :class="[
                'p-3.5 rounded-xl border transition-all space-y-2',
                recommendations.some(r => r.studentId === student.studentId)
                  ? 'opacity-50 bg-gray-50 border-gray-200 cursor-not-allowed'
                  : !isEligibleForRecommendation(student)
                    ? 'bg-red-50/60 border-red-200 cursor-not-allowed'
                    : selectedStudents.some(s => s.studentId === student.studentId)
                      ? 'bg-amber-50/80 border-amber-400 ring-2 ring-amber-400 cursor-pointer shadow-xs'
                      : 'bg-white hover:bg-slate-50 border-slate-200 cursor-pointer shadow-2xs'
              ]"
            >
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0 flex-1">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-[#003399] font-bold text-sm leading-tight truncate">{{ student.fullName }}</span>
                    <span class="font-mono font-bold text-xs bg-blue-50 text-[#003399] px-2 py-0.5 rounded border border-blue-100 flex-shrink-0">{{ student.studentId }}</span>
                  </div>
                  <p class="text-gray-500 text-xs mt-0.5 leading-snug">
                    {{ student.gradeLevel }} &middot; Section {{ student.currentSection || student.section }}
                  </p>
                </div>
              </div>
              <div class="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 text-xs">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span v-if="student.gwa !== undefined"
                    :class="[
                      'inline-flex items-center px-2 py-0.5 rounded-full font-semibold text-[11px]',
                      student.gwa >= 90 ? 'bg-purple-100 text-purple-800' :
                      student.gwa >= 80 ? 'bg-green-100 text-green-800' :
                      'bg-red-100 text-red-700'
                    ]"
                  >
                    {{ student.gwa.toFixed(2) }}%
                  </span>
                  <span v-if="student.behaviorGrade"
                    :class="[
                      'inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border',
                      student.behaviorGrade === 'A' ? 'bg-purple-100 text-purple-800 border-purple-300' :
                      student.behaviorGrade === 'B' ? 'bg-green-100 text-green-800 border-green-300' :
                      'bg-red-100 text-red-700 border-red-300'
                    ]"
                  >
                    {{ getBehaviorBadge(student.behaviorGrade).label }}
                  </span>
                </div>
                <div class="flex-shrink-0">
                  <template v-if="recommendations.some(r => r.studentId === student.studentId)">
                    <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-gray-200 text-gray-700">
                      <CheckCircle2 class="w-3 h-3" /> Recommended
                    </span>
                  </template>
                  <template v-else>
                    <span
                      :class="[
                        'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium',
                        getStudentRecStatus(student) === 'Highly Recommended' ? 'bg-purple-100 text-purple-800' :
                        getStudentRecStatus(student) === 'Recommended'         ? 'bg-green-100 text-green-700' :
                        getStudentRecStatus(student) === 'Not Yet Requested'   ? 'bg-amber-100 text-amber-700' :
                        getStudentRecStatus(student) === 'Pending Request'     ? 'bg-blue-100 text-blue-700' :
                        'bg-red-100 text-red-700'
                      ]"
                    >
                      {{ getStudentRecStatus(student) }}
                    </span>
                  </template>
                </div>
              </div>
            </div>
          </div>

          <div ref="submitFormRef" v-if="selectedStudents.length > 0" class="mt-6 border-2 border-blue-200 rounded-xl overflow-hidden">
            <div class="bg-gradient-to-r from-[#003399] to-[#0055CC] px-6 py-4 flex items-center justify-between">
              <h3 class="text-white font-bold text-lg flex items-center gap-2">
                <Send class="w-5 h-5" />
                Submit Recommendation{{ selectedStudents.length > 1 ? 's' : '' }} for {{ selectedStudents.length }} Student{{ selectedStudents.length > 1 ? 's' : '' }}
              </h3>
              <button @click="selectedStudents = []; remarks = ''" class="text-white/80 hover:text-white">
                <X class="w-5 h-5" />
              </button>
            </div>

            <div class="p-6 bg-white">
              <!-- Qualification sentence per student -->
              <div class="mb-5 space-y-2">
                <div
                  v-for="student in selectedStudents"
                  :key="student.studentId"
                  class="flex items-start gap-3 p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-[#003399]"
                >
                  <CheckCircle2 class="w-4 h-4 mt-0.5 text-blue-500 flex-shrink-0" />
                  <span>
                    <strong>{{ student.fullName }}</strong> is qualified to be recommended because
                    {{ student.fullName.split(' ')[0] }} has a GWA of
                    <strong>{{ student.gwa !== undefined ? student.gwa.toFixed(2) + '%' : 'N/A' }}</strong>
                    and a Behavior Grade of
                    <strong>{{ student.behaviorGrade ? getBehaviorBadge(student.behaviorGrade).label : 'N/A' }}</strong>,
                    which meets the recommendation criteria.
                    <button @click.stop="handleRemoveStudent(student.studentId)" class="ml-2 text-red-500 hover:text-red-700 underline text-xs">Remove</button>
                  </span>
                </div>
              </div>

              <div class="mb-4">
                <label class="block text-sm font-medium text-gray-700 mb-2">Recommendation Remarks</label>
                <textarea
                  v-model="remarks"
                  placeholder="Write your recommendation remarks for this student..."
                  rows="4"
                  class="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003399] focus:border-transparent resize-none"
                />
              </div>

              <div class="flex items-center gap-3">
                <button
                  @click="handleSubmitRecommendation"
                  :disabled="isSubmitting"
                  :class="[
                    'flex-1 flex items-center justify-center gap-2 px-6 py-3 font-bold rounded-lg transition-colors',
                    isSubmitting
                      ? 'bg-gray-400 cursor-not-allowed text-white'
                      : 'bg-[#003399] hover:bg-[#002266] text-white'
                  ]"
                >
                  <Send class="w-5 h-5" />
                  {{ isSubmitting ? 'Submitting...' : 'Submit Recommendation' }}
                </button>
                <button
                  @click="selectedStudents = []; remarks = ''"
                  class="px-6 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-lg transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </template>
      </div>
    </Card>

    <Card v-if="activeTab === 'history'">
      <div class="bg-gradient-to-r from-[#003399] to-[#66CCFF] p-6 rounded-t-lg">
        <div class="flex items-center gap-3">
          <div class="bg-white/20 p-3 rounded-lg backdrop-blur-sm">
            <FileText class="w-6 h-6 text-white" />
          </div>
          <div>
            <h2 class="text-white text-xl">My Recommendations</h2>
            <p class="text-white/80 text-sm">View all recommendations you have submitted</p>
          </div>
        </div>
      </div>

      <div class="p-6">
        <div v-if="recommendations.length === 0" class="text-center py-12">
          <div class="bg-gray-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
            <FileText class="w-8 h-8 text-gray-400" />
          </div>
          <p class="text-gray-500">No recommendations submitted yet</p>
          <p class="text-sm text-gray-400 mt-1">Use the form above to recommend a student</p>
        </div>
        <div v-else>
          <!-- Desktop Table (hidden on mobile) -->
          <div class="hidden sm:block overflow-x-auto">
            <table class="w-full">
              <thead class="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th class="px-4 py-3 text-left text-sm font-medium text-gray-600">Student</th>
                  <th class="px-4 py-3 text-left text-sm font-medium text-gray-600">Date Submitted</th>
                  <th class="px-4 py-3 text-left text-sm font-medium text-gray-600">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-200">
                <tr v-for="rec in sortedRecommendations" :key="rec.id" class="hover:bg-gray-50">
                  <td class="px-4 py-4">
                    <div>
                      <p class="font-medium text-gray-900">{{ rec.studentName }}</p>
                      <p class="text-sm text-gray-500 font-mono">{{ rec.studentId }}</p>
                    </div>
                  </td>

                  <td class="px-4 py-4">
                    <p class="text-sm text-gray-600">
                      {{ new Date(rec.dateSubmitted).toLocaleDateString('en-US', {
                        year: 'numeric', month: 'short', day: 'numeric',
                      }) }}
                    </p>
                  </td>

                  <td class="px-4 py-4">
                    <div class="flex items-center gap-2">
                      <button
                        @click="activeViewRec = rec; showViewModal = true"
                        class="flex items-center gap-2 px-4 py-2 bg-blue-50 hover:bg-blue-100 text-[#003399] rounded-lg transition-colors text-xs font-bold"
                      >
                        <FileText class="w-4 h-4" /> View
                      </button>
                      <button
                        v-if="false"
                        disabled
                        class="flex items-center gap-2 px-4 py-2 bg-gray-200 text-gray-400 rounded-lg cursor-not-allowed text-xs font-bold"
                        title="Cannot delete - candidate has been approved"
                      >
                        <Trash2 class="w-4 h-4" /> Delete
                      </button>
                      <button
                        v-else
                        @click="handleDeleteRecommendation(rec)"
                        class="flex items-center gap-2 px-4 py-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg transition-colors text-xs font-bold"
                      >
                        <Trash2 class="w-4 h-4" /> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Mobile Cards for My Recommendations (sm:hidden) -->
          <div class="sm:hidden space-y-2.5">
            <div
              v-for="rec in sortedRecommendations"
              :key="rec.id"
              class="border border-slate-200 rounded-xl p-3.5 bg-white shadow-2xs space-y-2.5"
            >
              <div class="flex items-start justify-between gap-2">
                <div>
                  <p class="font-bold text-[#003399] text-sm leading-tight">{{ rec.studentName }}</p>
                  <p class="font-mono text-xs text-gray-500 mt-0.5">ID: #{{ rec.studentId }}</p>
                </div>
                <span class="text-xs text-gray-400">
                  {{ new Date(rec.dateSubmitted).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) }}
                </span>
              </div>
              <div class="flex items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  @click="activeViewRec = rec; showViewModal = true"
                  class="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 bg-blue-50 hover:bg-blue-100 text-[#003399] rounded-lg text-xs font-bold transition-colors"
                >
                  <FileText class="w-3.5 h-3.5" /> View
                </button>
                <button
                  @click="handleDeleteRecommendation(rec)"
                  class="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg text-xs font-bold transition-colors"
                >
                  <Trash2 class="w-3.5 h-3.5" /> Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Card>
    <!-- View Recommendation Modal -->
    <BaseModal :open="showViewModal && !!activeViewRec" @update:open="!$event && (showViewModal = false)" maxWidth="md" contentClass="flex flex-col">
        <!-- Header -->
        <div class="bg-gradient-to-r from-[#003399] to-[#0055CC] px-6 py-4 relative overflow-hidden">
          <div class="absolute top-0 right-0 -mr-6 -mt-6 w-24 h-24 rounded-full border-4 border-white/10 opacity-50"></div>
          
          <div class="relative flex items-center justify-between">
            <div class="flex items-center gap-3">
              <div class="bg-white/20 p-2 rounded-lg backdrop-blur-md shadow-sm">
                <FileText class="w-5 h-5 text-white" />
              </div>
              <h3 class="text-white font-bold tracking-tight">Recommendation Details</h3>
            </div>
            <button @click="showViewModal = false" class="p-1.5 bg-white/10 hover:bg-white/20 rounded-full text-white/90 hover:text-white transition-colors">
              <X class="w-4 h-4" />
            </button>
          </div>
        </div>

        <!-- Content -->
        <div class="p-6 space-y-5 flex-1 overflow-y-auto" v-if="activeViewRec">
          
          <!-- Student Info -->
          <div class="flex items-start gap-4 p-4 bg-[#F0F8FF] border border-[#CCEEFF] rounded-xl shadow-sm">
            <div class="w-10 h-10 bg-white border border-[#99DDFF] rounded-full flex items-center justify-center shadow-sm shrink-0">
              <User class="w-5 h-5 text-[#003399]" />
            </div>
            <div>
              <p class="text-[10px] font-bold text-[#003399] uppercase tracking-wider mb-0.5">Student</p>
              <h4 class="text-base font-bold text-gray-900 leading-tight">{{ activeViewRec.studentName }}</h4>
              <p class="text-xs font-medium text-gray-600">ID: {{ activeViewRec.studentId }}</p>
            </div>
          </div>

          <!-- Meta Grid -->
          <div class="grid grid-cols-2 gap-3">
            <div class="p-3 bg-white border border-gray-100 rounded-xl shadow-sm">
              <p class="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">Recommended By</p>
              <p class="text-sm text-gray-900 font-semibold truncate" :title="activeViewRec.teacherName">{{ activeViewRec.teacherName }}</p>
            </div>
            <div class="p-3 bg-white border border-gray-100 rounded-xl shadow-sm">
              <p class="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">Date Submitted</p>
              <p class="text-sm text-gray-900 font-semibold">{{ new Date(activeViewRec.dateSubmitted).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) }}</p>
            </div>
          </div>

          <!-- Remarks -->
          <div>
            <h4 class="text-xs font-bold text-gray-500 mb-2 uppercase tracking-wide">Remarks</h4>
            <div class="bg-gray-50 border border-gray-200 rounded-xl p-4">
              <p class="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap break-words italic">{{ activeViewRec.remarks || 'No additional remarks provided.' }}</p>
            </div>
          </div>

        </div>

        <!-- Footer -->
        <div class="px-6 py-4 bg-gray-50 border-t border-gray-100 flex justify-end">
          <button @click="showViewModal = false" class="px-5 py-2 bg-[#003399] hover:bg-[#002266] text-white text-sm font-bold rounded-lg transition-colors shadow-sm">
            Close
          </button>
        </div>
    </BaseModal>

    <!-- Delete Confirmation Modal -->
    <BaseModal :open="showDeleteConfirm && !!pendingDeleteRec" @update:open="!$event && (showDeleteConfirm = false, pendingDeleteRec = null)" maxWidth="sm">
        <div class="p-5 text-center">
          <div class="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-3">
            <Trash2 class="w-6 h-6 text-red-600" />
          </div>
          <h3 class="text-gray-900 font-bold text-base mb-1">Delete Recommendation?</h3>
          <p class="text-gray-500 text-sm">You are about to delete the recommendation for</p>
          <p class="text-[#003399] font-semibold text-sm mt-1 mb-3">{{ pendingDeleteRec?.studentName }}</p>
          <p class="text-gray-400 text-xs mb-4">This action cannot be undone.</p>
          <div class="flex gap-2">
            <button
              @click="showDeleteConfirm = false; pendingDeleteRec = null"
              class="flex-1 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold text-sm rounded-lg transition-colors"
            >Cancel</button>
            <button
              @click="confirmDelete"
              class="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-semibold text-sm rounded-lg transition-colors"
            >Delete</button>
          </div>
        </div>
    </BaseModal>
  </PageContainer>
</template>
