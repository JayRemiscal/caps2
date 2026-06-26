<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';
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
const showProfile = ref(false);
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

const filteredCurrentStudents = computed(() => {
  const q = currentStudentSearch.value.trim().toLowerCase();
  if (!q) return currentStudents.value;
  return currentStudents.value.filter(s =>
    s.fullName.toLowerCase().includes(q) || s.studentId.toLowerCase().includes(q)
  );
});

const filteredPreviousStudents = computed(() => {
  const q = previousStudentSearch.value.trim().toLowerCase();
  if (!q) return previousStudents.value;
  return previousStudents.value.filter(s =>
    s.fullName.toLowerCase().includes(q) || s.studentId.toLowerCase().includes(q)
  );
});

// ── Subject Teacher: grouped My Students state ──
const subjectStudentSearch = ref('');
const expandedGrades = ref<Record<string, boolean>>({});
const expandedSections = ref<Record<string, boolean>>({});

// Students pool for "My Students" tab when teacher is a subject teacher
// (uses otherStudents which holds all students for no-grade, or currentStudents for grade-only)
const subjectTeacherStudents = computed(() => {
  // grade-only subject teacher uses currentStudents; no-grade uses otherStudents
  return props.teacherGradeLevel && !props.teacherSection
    ? currentStudents.value
    : otherStudents.value;
});

// Filter by search term, then group by grade → section
const subjectStudentsByGradeSection = computed(() => {
  const q = subjectStudentSearch.value.trim().toLowerCase();
  const pool = subjectTeacherStudents.value.filter(s =>
    !q ||
    s.fullName.toLowerCase().includes(q) ||
    s.studentId.toLowerCase().includes(q) ||
    s.gradeLevel.toLowerCase().includes(q) ||
    (s.currentSection || s.section || '').toLowerCase().includes(q)
  );

  // Build a Map: gradeLabel → Map<sectionLabel, students[]>
  const gradeMap = new Map<string, Map<string, Student[]>>();
  for (const s of pool) {
    const grade = s.gradeLevel || 'Unknown Grade';
    const section = s.currentSection || s.section || 'Unknown Section';
    if (!gradeMap.has(grade)) gradeMap.set(grade, new Map());
    const secMap = gradeMap.get(grade)!;
    if (!secMap.has(section)) secMap.set(section, []);
    secMap.get(section)!.push(s);
  }

  // Convert to sorted array structure
  const result: { grade: string; sections: { section: string; students: Student[] }[] }[] = [];
  const sortedGrades = [...gradeMap.keys()].sort((a, b) => getGradeNumber(a) - getGradeNumber(b));
  for (const grade of sortedGrades) {
    const secMap = gradeMap.get(grade)!;
    const sections = [...secMap.keys()].sort().map(section => ({
      section,
      students: secMap.get(section)!,
    }));
    result.push({ grade, sections });
  }
  return result;
});

const toggleGrade = (grade: string) => {
  expandedGrades.value[grade] = !expandedGrades.value[grade];
};
const isGradeExpanded = (grade: string) => !!expandedGrades.value[grade];

const sectionKey = (grade: string, section: string) => `${grade}__${section}`;
const toggleSection = (grade: string, section: string) => {
  const key = sectionKey(grade, section);
  expandedSections.value[key] = !expandedSections.value[key];
};
const isSectionExpanded = (grade: string, section: string) => !!expandedSections.value[sectionKey(grade, section)];

type DashboardTab = 'students' | 'recommend' | 'history';
const activeTab = ref<DashboardTab>('recommend');

const showErrorModal = ref(false);
const csvErrors = ref<string[]>([]);
const csvSuccessCount = ref(0);

const getGradeNumber = (gradeLevel: string): number => {
  const match = gradeLevel.match(/\d+/);
  return match ? parseInt(match[0]) : 0;
};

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

      // All students visible in the "My Students" card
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
    recommendations.value = await recommendationService.getByTeacher(props.teacherEmail);
  } catch (error) {
    console.error('Failed to load recommendations:', error);
  }
};

const loadNotifications = async () => {
  try {
    const all = await notificationService.getByRecipient(props.teacherEmail);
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
});

onUnmounted(() => {
  window.removeEventListener('studentsUpdated', handleStudentsUpdated);
  window.removeEventListener('notificationsUpdated', handleNotificationsUpdated);
});
</script>

<template>
  <PageContainer>
    <div class="relative">
      <PageHeader
        title="Teacher Dashboard"
        subtitle="Recommend students for Student Council positions"
      />
      
      <!-- Top Right Action Buttons -->
      <div class="absolute top-0 right-0 z-10 flex items-center gap-2">
        <button
          @click="showProfile = !showProfile"
          class="relative p-3 hover:bg-gray-100 rounded-full transition-colors"
          title="Account Settings"
        >
          <User class="w-6 h-6 text-[#003399]" />
        </button>
        

        
        <div v-if="showProfile">
          <div class="fixed inset-0 z-20" @click="showProfile = false" />
          
          <div class="absolute right-0 top-16 w-96 bg-white rounded-xl shadow-2xl border-2 border-[#003399]/20 z-30 overflow-hidden">
            <div class="bg-gradient-to-r from-[#003399] to-[#0055CC] p-6">
              <div class="flex items-center gap-4">
                <div class="w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-lg">
                  <User class="w-8 h-8 text-[#003399]" />
                </div>
                <div class="flex-1">
                  <h3 class="text-white text-xl font-bold">{{ teacherName }}</h3>
                  <p class="text-white/80 text-sm">{{ teacherGradeLevel ? 'Adviser' : 'Subject Teacher' }}</p>
                </div>
              </div>
            </div>
            
            <div class="p-6 space-y-4">
              <div>
                <h4 class="text-[#003399] font-bold text-sm mb-4 flex items-center gap-2">
                  <Award class="w-4 h-4" />
                  Account Information
                </h4>
                
                <div class="space-y-3">
                  <div class="flex items-start gap-3 p-3 bg-blue-50 rounded-lg border border-blue-100">
                    <User class="w-5 h-5 text-[#003399] mt-0.5" />
                    <div class="flex-1">
                      <p class="text-xs text-gray-500 font-medium">Full Name</p>
                      <p class="text-gray-900 font-semibold">{{ teacherName }}</p>
                    </div>
                  </div>
                  
                  <div class="flex items-start gap-3 p-3 bg-blue-50 rounded-lg border border-blue-100">
                    <Mail class="w-5 h-5 text-[#003399] mt-0.5" />
                    <div class="flex-1">
                      <p class="text-xs text-gray-500 font-medium">Email Address</p>
                      <p class="text-gray-900 font-semibold break-all">{{ teacherEmail }}</p>
                    </div>
                  </div>
                  
                  <div v-if="teacherGradeLevel" class="flex items-start gap-3 p-3 bg-blue-50 rounded-lg border border-blue-100">
                    <GraduationCap class="w-5 h-5 text-[#003399] mt-0.5" />
                    <div class="flex-1">
                      <p class="text-xs text-gray-500 font-medium">Grade Level</p>
                      <p class="text-gray-900 font-semibold">{{ teacherGradeLevel }}</p>
                    </div>
                  </div>
                  
                  <div v-if="teacherSection" class="flex items-start gap-3 p-3 bg-blue-50 rounded-lg border border-blue-100">
                    <BookOpen class="w-5 h-5 text-[#003399] mt-0.5" />
                    <div class="flex-1">
                      <p class="text-xs text-gray-500 font-medium">Section</p>
                      <p class="text-gray-900 font-semibold">{{ teacherSection }}</p>
                    </div>
                  </div>
                  
                  <div class="flex items-start gap-3 p-3 bg-blue-50 rounded-lg border border-blue-100">
                    <Award class="w-5 h-5 text-[#003399] mt-0.5" />
                    <div class="flex-1">
                      <p class="text-xs text-gray-500 font-medium">Role</p>
                      <p class="text-gray-900 font-semibold">{{ teacherGradeLevel ? 'Adviser' : 'Subject Teacher' }}</p>
                    </div>
                  </div>
                  
                  <div class="flex items-start gap-3 p-3 bg-green-50 rounded-lg border border-green-100">
                    <BookOpen class="w-5 h-5 text-green-600 mt-0.5" />
                    <div class="flex-1">
                      <p class="text-xs text-green-700 font-medium">
                        ✨ You can recommend ANY student who meets the GWA and Behavior grade requirements.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              
              <div class="pt-4 border-t border-gray-200">
                <h4 class="text-[#003399] font-bold text-sm mb-3">Quick Statistics</h4>
                
                <!-- Adviser Statistics -->
                <div v-if="teacherGradeLevel" class="space-y-2">
                  <div class="grid grid-cols-2 gap-2 mb-2">
                    <div class="text-center p-3 bg-green-50 rounded-lg border border-green-200">
                      <p class="text-2xl font-bold text-green-700">{{ previousStudents.length }}</p>
                      <p class="text-xs text-green-600 font-medium">Previous</p>
                    </div>
                    <div class="text-center p-3 bg-blue-50 rounded-lg border border-blue-200">
                      <p class="text-2xl font-bold text-blue-700">{{ currentStudents.length }}</p>
                      <p class="text-xs text-blue-600 font-medium">Current</p>
                    </div>
                  </div>
                  <div class="grid grid-cols-2 gap-2">
                    <div class="text-center p-3 bg-yellow-50 rounded-lg border border-yellow-200">
                      <p class="text-2xl font-bold text-yellow-700">{{ otherStudents.length }}</p>
                      <p class="text-xs text-yellow-600 font-medium">Other</p>
                    </div>
                    <div class="text-center p-3 bg-purple-50 rounded-lg border border-purple-200">
                      <p class="text-2xl font-bold text-purple-700">{{ submittedCount }}</p>
                      <p class="text-xs text-purple-600 font-medium">Recommended</p>
                    </div>
                  </div>
                </div>

                <!-- Subject Teacher Statistics -->
                <div v-else class="grid grid-cols-2 gap-2">
                  <div class="text-center p-3 bg-green-50 rounded-lg border border-green-200">
                    <p class="text-2xl font-bold text-green-700">{{ recommendableStudents.length }}</p>
                    <p class="text-xs text-green-600 font-medium">Enrolled Students</p>
                  </div>
                  <div class="text-center p-3 bg-purple-50 rounded-lg border border-purple-200">
                    <p class="text-2xl font-bold text-purple-700">{{ submittedCount }}</p>
                    <p class="text-xs text-purple-600 font-medium">Recommended</p>
                  </div>
                </div>
              </div>
              
              <button
                @click="showProfile = false"
                class="w-full px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-lg transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="teacherGradeLevel" class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
      <StatsCard title="My Students" :value="currentStudents.length" subtitle="In your class" color="blue" :icon="Users" />
      <StatsCard title="Enrolled Students" :value="recommendableStudents.length" subtitle="Grades may vary" color="green" :icon="CheckCircle2" />
      <StatsCard title="Recommendations Made" :value="submittedCount" subtitle="Total submitted" color="purple" :icon="Send" />
    </div>
    <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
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
          'flex items-center gap-2 px-5 py-3 font-semibold text-sm transition-all rounded-t-lg -mb-[2px] border-b-2',
          activeTab === 'students'
            ? 'text-[#003399] border-[#003399] bg-blue-50'
            : 'text-gray-500 border-transparent hover:text-[#003399] hover:bg-gray-50'
        ]"
      >
        <Users class="w-4 h-4" />
        My Students
      </button>
      <button
        @click="activeTab = 'recommend'"
        :class="[
          'flex items-center gap-2 px-5 py-3 font-semibold text-sm transition-all rounded-t-lg -mb-[2px] border-b-2',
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
          'flex items-center gap-2 px-5 py-3 font-semibold text-sm transition-all rounded-t-lg -mb-[2px] border-b-2',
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

    <!-- Student List Section - Only for Advisers -->
    <Card v-if="activeTab === 'students'" class="mb-8">
      <div class="bg-gradient-to-r from-[#66CCFF] to-[#003399] p-6 rounded-t-lg">
        <div class="flex items-center gap-3">
          <div class="bg-white/20 p-3 rounded-lg backdrop-blur-sm">
            <Users class="w-6 h-6 text-white" />
          </div>
          <div>
            <h2 class="text-white text-xl font-bold">My Students</h2>
            <p class="text-white/90 text-sm">View all your connected students</p>
          </div>
        </div>
      </div>

      <div class="p-6">
        <!-- Adviser: no connected students; Subject Teacher: no students at all -->
        <div v-if="teacherGradeLevel && !teacherSection ? connectedStudents.length === 0 && subjectTeacherStudents.length === 0 : !teacherGradeLevel ? subjectTeacherStudents.length === 0 : connectedStudents.length === 0" class="text-center py-12">
          <div class="bg-gray-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
            <Users class="w-8 h-8 text-gray-400" />
          </div>
          <p class="text-gray-500 font-semibold mb-2">No students found</p>
          <p class="text-sm text-gray-400">
            No students are currently assigned to you.
          </p>
        </div>
        <div v-else class="space-y-6">

          <!-- ── Adviser view: Collapsible Current & Previous dropdowns ── -->
          <template v-if="teacherGradeLevel">

            <!-- Current Students Accordion -->
            <div class="border border-blue-200 rounded-xl overflow-hidden">
              <button
                @click="showCurrentStudents = !showCurrentStudents"
                class="w-full flex items-center justify-between px-5 py-4 bg-gradient-to-r from-blue-50 to-blue-100 hover:from-blue-100 hover:to-blue-200 transition-colors"
              >
                <div class="flex items-center gap-3">
                  <div class="bg-blue-200 p-2 rounded-lg">
                    <BookOpen class="w-5 h-5 text-blue-700" />
                  </div>
                  <div class="text-left">
                    <h3 class="text-[#003399] font-bold">Current Students</h3>
                    <p class="text-xs text-gray-500">{{ currentStudents.length }} student{{ currentStudents.length !== 1 ? 's' : '' }} — cannot recommend (bias rule)</p>
                  </div>
                </div>
                <div class="flex items-center gap-2">
                  <span class="px-2 py-1 bg-blue-200 text-blue-800 text-xs font-bold rounded-full">{{ currentStudents.length }}</span>
                  <svg :style="{ transform: showCurrentStudents ? 'rotate(180deg)' : 'rotate(0deg)' }" class="w-5 h-5 text-blue-600 transition-transform duration-300" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" /></svg>
                </div>
              </button>
              <div class="grid transition-all duration-500 ease-in-out" :style="{ gridTemplateRows: showCurrentStudents ? '1fr' : '0fr', opacity: showCurrentStudents ? 1 : 0 }">
                <div class="overflow-hidden min-h-0">
                  <div class="p-3 border-b border-blue-100">
                  <div class="relative">
                    <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                      type="text"
                      v-model="currentStudentSearch"
                      placeholder="Search by name or ID..."
                      class="w-full pl-10 pr-4 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent"
                    />
                  </div>
                </div>
                <div class="overflow-x-auto" v-if="showCurrentStudents">
                <div v-if="currentStudents.length === 0" class="text-center py-8 text-gray-400">
                  <p class="text-sm">No current students found for your grade & section.</p>
                </div>
                <table v-else class="w-full">
                  <thead class="bg-blue-50 border-b-2 border-blue-200">
                    <tr>
                      <th class="px-4 py-3 text-left text-sm font-semibold text-gray-600">Student ID</th>
                      <th class="px-4 py-3 text-left text-sm font-semibold text-gray-600">Full Name</th>
                      <th class="px-4 py-3 text-left text-sm font-semibold text-gray-600">Grade Level</th>
                      <th class="px-4 py-3 text-left text-sm font-semibold text-gray-600">Section</th>
                      <th class="px-4 py-3 text-left text-sm font-semibold text-gray-600">GWA</th>
                      <th class="px-4 py-3 text-left text-sm font-semibold text-gray-600">Behavior</th>
                      <th class="px-4 py-3 text-left text-sm font-semibold text-gray-600">Status</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-gray-200">
                    <tr v-if="filteredCurrentStudents.length === 0"><td colspan="7" class="px-4 py-6 text-center text-sm text-gray-400">No students match your search.</td></tr>
                    <tr v-for="student in filteredCurrentStudents" :key="student.studentId" class="hover:bg-blue-50/50 transition-colors">
                      <td class="px-4 py-4 text-sm text-gray-900 font-medium">{{ student.studentId }}</td>
                      <td class="px-4 py-4 text-sm text-gray-900 font-semibold">{{ student.fullName }}</td>
                      <td class="px-4 py-4 text-sm text-gray-600">{{ student.gradeLevel }}</td>
                      <td class="px-4 py-4 text-sm">
                        <span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                          {{ student.currentSection || student.section }}
                        </span>
                      </td>
                      <td class="px-4 py-4 text-sm">
                        <span v-if="student.gwa" class="inline-flex items-center gap-2 px-3 py-1 bg-green-100 text-green-800 rounded-full font-semibold">{{ student.gwa.toFixed(2) }}%</span>
                        <span v-else class="text-gray-400 italic">Not set</span>
                      </td>
                      <td class="px-4 py-4 text-sm">
                        <span v-if="student.behaviorGrade" :class="`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium border ${getBehaviorBadge(student.behaviorGrade).color}`">{{ getBehaviorBadge(student.behaviorGrade).label }}</span>
                        <span v-else class="text-gray-400 italic">Not set</span>
                      </td>
                      <td class="px-4 py-4">
                        <span class="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-700">
                          <XCircle class="w-3 h-3" /> Cannot Recommend
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>
                </div>
                  </div>
                </div>
            </div>

            <!-- Previous Students Accordion -->
            <div class="border border-green-200 rounded-xl overflow-hidden">
              <button
                @click="showPreviousStudents = !showPreviousStudents"
                class="w-full flex items-center justify-between px-5 py-4 bg-gradient-to-r from-green-50 to-green-100 hover:from-green-100 hover:to-green-200 transition-colors"
              >
                <div class="flex items-center gap-3">
                  <div class="bg-green-200 p-2 rounded-lg">
                    <GraduationCap class="w-5 h-5 text-green-700" />
                  </div>
                  <div class="text-left">
                    <h3 class="text-[#003399] font-bold">Previous Students</h3>
                    <p class="text-xs text-gray-500">{{ previousStudents.length }} student{{ previousStudents.length !== 1 ? 's' : '' }} — promoted from your class (can recommend)</p>
                  </div>
                </div>
                <div class="flex items-center gap-2">
                  <span class="px-2 py-1 bg-green-200 text-green-800 text-xs font-bold rounded-full">{{ previousStudents.length }}</span>
                  <svg :style="{ transform: showPreviousStudents ? 'rotate(180deg)' : 'rotate(0deg)' }" class="w-5 h-5 text-green-600 transition-transform duration-300" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" /></svg>
                </div>
              </button>
              <div class="grid transition-all duration-500 ease-in-out" :style="{ gridTemplateRows: showPreviousStudents ? '1fr' : '0fr', opacity: showPreviousStudents ? 1 : 0 }">
                <div class="overflow-hidden min-h-0">
                  <div class="p-3 border-b border-green-100">
                  <div class="relative">
                    <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                      type="text"
                      v-model="previousStudentSearch"
                      placeholder="Search by name or ID..."
                      class="w-full pl-10 pr-4 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-400 focus:border-transparent"
                    />
                  </div>
                </div>
                <div class="overflow-x-auto" v-if="showPreviousStudents">
                <div v-if="previousStudents.length === 0" class="text-center py-8 text-gray-400">
                  <p class="text-sm">No previous students found for your grade & section.</p>
                </div>
                <table v-else class="w-full">
                  <thead class="bg-green-50 border-b-2 border-green-200">
                    <tr>
                      <th class="px-4 py-3 text-left text-sm font-semibold text-gray-600">Student ID</th>
                      <th class="px-4 py-3 text-left text-sm font-semibold text-gray-600">Full Name</th>
                      <th class="px-4 py-3 text-left text-sm font-semibold text-gray-600">Current Grade</th>
                      <th class="px-4 py-3 text-left text-sm font-semibold text-gray-600">Previous Section</th>
                      <th class="px-4 py-3 text-left text-sm font-semibold text-gray-600">GWA</th>
                      <th class="px-4 py-3 text-left text-sm font-semibold text-gray-600">Behavior</th>
                      <th class="px-4 py-3 text-left text-sm font-semibold text-gray-600">Status</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-gray-200">
                    <tr v-if="filteredPreviousStudents.length === 0"><td colspan="7" class="px-4 py-6 text-center text-sm text-gray-400">No students match your search.</td></tr>
                    <tr v-for="student in filteredPreviousStudents" :key="student.studentId" class="hover:bg-green-50/50 transition-colors">
                      <td class="px-4 py-4 text-sm text-gray-900 font-medium">{{ student.studentId }}</td>
                      <td class="px-4 py-4 text-sm text-gray-900 font-semibold">{{ student.fullName }}</td>
                      <td class="px-4 py-4 text-sm text-gray-600">{{ student.gradeLevel }}</td>
                      <td class="px-4 py-4 text-sm">
                        <span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                          {{ student.previousSection || student.section }}
                        </span>
                      </td>
                      <td class="px-4 py-4 text-sm">
                        <span v-if="student.gwa" class="inline-flex items-center gap-2 px-3 py-1 bg-green-100 text-green-800 rounded-full font-semibold">{{ student.gwa.toFixed(2) }}%</span>
                        <span v-else class="text-gray-400 italic">Not set</span>
                      </td>
                      <td class="px-4 py-4 text-sm">
                        <span v-if="student.behaviorGrade" :class="`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium border ${getBehaviorBadge(student.behaviorGrade).color}`">{{ getBehaviorBadge(student.behaviorGrade).label }}</span>
                        <span v-else class="text-gray-400 italic">Not set</span>
                      </td>
                      <td class="px-4 py-4">
                        <span v-if="recommendations.some(r => r.studentId === student.studentId)" class="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-gray-200 text-gray-700">
                          <CheckCircle2 class="w-3 h-3" /> Recommended
                        </span>
                        <span v-else-if="getStudentRecStatus(student) === 'Not Yet Requested'" class="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-700">
                          <Clock class="w-3 h-3" /> Not Yet Requested
                        </span>
                        <span v-else-if="getStudentRecStatus(student) === 'Pending Request'" class="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700">
                          <Clock class="w-3 h-3" /> Pending Request
                        </span>
                        <span v-else-if="getStudentRecStatus(student) === 'Not Eligible'" class="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-700">
                          <XCircle class="w-3 h-3" /> Not Eligible
                        </span>
                        <span v-else class="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">
                          <CheckCircle2 class="w-3 h-3" /> Can Recommend
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>
                </div>
                  </div>
                </div>
            </div>

          </template>

          <!-- ── Subject Teacher view: grouped by Grade → Section ── -->
          <template v-else>
            <div>
              <!-- Search bar -->
              <div class="relative mb-5">
                <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />

                <input
                  type="text"
                  v-model="subjectStudentSearch"
                  placeholder="Find by name or student ID..."
                  autocomplete="off"
                  class="w-full pl-10 pr-4 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent bg-white placeholder:text-gray-400"
                />
              </div>

              <!-- Empty state -->
              <div v-if="subjectStudentsByGradeSection.length === 0" class="text-center py-10 text-gray-400">
                <div class="bg-gray-100 w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-3">
                  <Search class="w-6 h-6 text-gray-400" />
                </div>
                <p class="text-sm font-medium">No students match your search.</p>
              </div>

              <!-- Grade-level accordions -->
              <div v-else class="space-y-3">
                <div
                  v-for="gradeGroup in subjectStudentsByGradeSection"
                  :key="gradeGroup.grade"
                  class="border border-indigo-200 rounded-xl overflow-hidden"
                >
                  <!-- Grade header (toggle) -->
                  <button
                    @click="toggleGrade(gradeGroup.grade)"
                    class="w-full flex items-center justify-between px-5 py-4 bg-gradient-to-r from-indigo-50 to-indigo-100 hover:from-indigo-100 hover:to-indigo-200 transition-colors"
                  >
                    <div class="flex items-center gap-3">
                      <div class="bg-indigo-200 p-2 rounded-lg">
                        <GraduationCap class="w-5 h-5 text-indigo-700" />
                      </div>
                      <div class="text-left">
                        <h3 class="text-[#003399] font-bold">{{ gradeGroup.grade }}</h3>
                        <p class="text-xs text-gray-500">
                          {{ gradeGroup.sections.reduce((t, s) => t + s.students.length, 0) }} student{{ gradeGroup.sections.reduce((t, s) => t + s.students.length, 0) !== 1 ? 's' : '' }}
                          — {{ gradeGroup.sections.length }} section{{ gradeGroup.sections.length !== 1 ? 's' : '' }}
                        </p>
                      </div>
                    </div>
                    <div class="flex items-center gap-2">
                      <span class="px-2 py-1 bg-indigo-200 text-indigo-800 text-xs font-bold rounded-full">
                        {{ gradeGroup.sections.reduce((t, s) => t + s.students.length, 0) }}
                      </span>
                      <ChevronDown class="w-5 h-5 text-indigo-600 transition-all duration-300" :style="{ transform: isGradeExpanded(gradeGroup.grade) ? 'rotate(180deg)' : 'rotate(0deg)' }" />
                    </div>
                  </button>

                  <!-- Grade Expanded Content -->
                  <div class="grid transition-all duration-500 ease-in-out" :style="{ gridTemplateRows: isGradeExpanded(gradeGroup.grade) ? '1fr' : '0fr', opacity: isGradeExpanded(gradeGroup.grade) ? 1 : 0 }">
                    <div class="overflow-hidden min-h-0">
                      <div class="divide-y divide-indigo-100">
                    <div
                      v-for="sectionGroup in gradeGroup.sections"
                      :key="sectionGroup.section"
                      class="bg-white"
                    >
                      <!-- Section header -->
                      <button
                        @click="toggleSection(gradeGroup.grade, sectionGroup.section)"
                        class="w-full flex items-center justify-between px-6 py-3 bg-slate-50 hover:bg-slate-100 transition-colors border-l-4 border-indigo-300"
                      >
                        <div class="flex items-center gap-3">
                          <div class="bg-slate-200 p-1.5 rounded">
                            <BookOpen class="w-4 h-4 text-slate-600" />
                          </div>
                          <div class="text-left">
                            <span class="text-sm font-semibold text-gray-700">Section {{ sectionGroup.section }}</span>
                            <span class="ml-2 text-xs text-gray-400">{{ sectionGroup.students.length }} student{{ sectionGroup.students.length !== 1 ? 's' : '' }}</span>
                          </div>
                        </div>
                        <div class="flex items-center gap-2">
                          <span class="px-2 py-0.5 bg-slate-200 text-slate-700 text-xs font-bold rounded-full">{{ sectionGroup.students.length }}</span>
                          <ChevronDown class="w-4 h-4 text-slate-500 transition-all duration-300" :style="{ transform: isSectionExpanded(gradeGroup.grade, sectionGroup.section) ? 'rotate(180deg)' : 'rotate(0deg)' }" />
                        </div>
                      </button>

                      <!-- Student Table -->
                      <div class="grid transition-all duration-500 ease-in-out" :style="{ gridTemplateRows: isSectionExpanded(gradeGroup.grade, sectionGroup.section) ? '1fr' : '0fr', opacity: isSectionExpanded(gradeGroup.grade, sectionGroup.section) ? 1 : 0 }">
                        <div class="overflow-hidden min-h-0">
                          <div class="overflow-x-auto" v-if="isSectionExpanded(gradeGroup.grade, sectionGroup.section)">
                        <table class="w-full">
                          <thead class="bg-slate-100 border-b border-slate-200">
                            <tr>
                              <th class="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Student ID</th>
                              <th class="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Full Name</th>
                              <th class="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">GWA</th>
                              <th class="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Behavior</th>
                              <th class="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Status</th>
                            </tr>
                          </thead>
                          <tbody class="divide-y divide-gray-100">
                            <tr
                              v-for="student in sectionGroup.students"
                              :key="student.studentId"
                              class="hover:bg-indigo-50/40 transition-colors"
                            >
                              <td class="px-4 py-3 text-sm text-gray-700 font-mono">{{ student.studentId }}</td>
                              <td class="px-4 py-3 text-sm text-gray-900 font-semibold">{{ student.fullName }}</td>
                              <td class="px-4 py-3 text-sm">
                                <span v-if="student.gwa" class="inline-flex items-center gap-1 px-2.5 py-1 bg-green-100 text-green-800 rounded-full text-xs font-semibold">
                                  {{ student.gwa.toFixed(2) }}%
                                </span>
                                <span v-else class="text-gray-400 italic text-xs">Not set</span>
                              </td>
                              <td class="px-4 py-3 text-sm">
                                <span v-if="student.behaviorGrade" :class="`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium border ${getBehaviorBadge(student.behaviorGrade).color}`">
                                  {{ getBehaviorBadge(student.behaviorGrade).label }}
                                </span>
                                <span v-else class="text-gray-400 italic text-xs">Not set</span>
                              </td>
                              <td class="px-4 py-3">
                                <span v-if="recommendations.some(r => r.studentId === student.studentId)"
                                  class="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-gray-200 text-gray-600">
                                  <CheckCircle2 class="w-3 h-3" /> Recommended
                                </span>
                                <span v-else-if="getStudentRecStatus(student) === 'Highly Recommended' || getStudentRecStatus(student) === 'Recommended'"
                                  class="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">
                                  <CheckCircle2 class="w-3 h-3" /> Can Recommend
                                </span>
                                <span v-else-if="getStudentRecStatus(student) === 'Not Yet Requested'"
                                  class="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-700">
                                  <Clock class="w-3 h-3" /> Not Yet Requested
                                </span>
                                <span v-else-if="getStudentRecStatus(student) === 'Pending Request'"
                                  class="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700">
                                  <Clock class="w-3 h-3" /> Pending Request
                                </span>
                                <span v-else
                                  class="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-600">
                                  <XCircle class="w-3 h-3" /> Not Eligible
                                </span>
                              </td>
                            </tr>
                          </tbody>
                        </table>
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
          </template>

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
              <Search class="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                placeholder="Search by name or student ID..."
                v-model="searchTerm"
                class="w-full pl-10 pr-4 py-3 border-2 border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003399] focus:border-transparent"
              />
            </div>
          </div>

          <div class="overflow-x-auto border border-gray-200 rounded-lg">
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
        <div v-else class="overflow-x-auto">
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
                    <p class="text-sm text-gray-500">{{ rec.studentId }}</p>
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
                      class="flex items-center gap-2 px-4 py-2 bg-blue-100 hover:bg-blue-200 text-blue-700 rounded-lg transition-colors"
                    >
                      <FileText class="w-4 h-4" /> View
                    </button>
                    <button
                      v-if="false"
                      disabled
                      class="flex items-center gap-2 px-4 py-2 bg-gray-200 text-gray-400 rounded-lg cursor-not-allowed"
                      title="Cannot delete - candidate has been approved"
                    >
                      <Trash2 class="w-4 h-4" /> Delete
                    </button>
                    <button
                      v-else
                      @click="handleDeleteRecommendation(rec)"
                      class="flex items-center gap-2 px-4 py-2 bg-red-100 hover:bg-red-200 text-red-600 rounded-lg transition-colors"
                    >
                      <Trash2 class="w-4 h-4" /> Delete
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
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
