<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';
import {
  Users, Send, CheckCircle2, Clock, Award, Search, UserPlus,
  FileText, X, CheckSquare, Square, Trash2, Bell, Upload,
  Download, User, Mail, GraduationCap, BookOpen, XCircle
} from 'lucide-vue-next';
import { toast } from 'vue-sonner';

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

const showCurrentStudents = ref(true);
const showPreviousStudents = ref(true);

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
    const activeStudents = allStudents.filter(s => s.status === 'active');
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

      // Advisers can only recommend previous students (not current — bias rule)
      const recommendable = prevStudents;

      // Others: students NOT already in my groups but in a higher grade (school-wide eligible)
      const otherStud = activeStudents.filter(s =>
        !myStudentIds.has(s.studentId) &&
        getGradeNumber(s.gradeLevel) > teacherGradeNum
      ) as any[];

      currentStudents.value   = sortByBehavior(currStudents);
      previousStudents.value  = sortByBehavior(prevStudents);
      otherStudents.value     = sortByBehavior(otherStud);
      connectedStudents.value = sortByBehavior([...currStudents, ...prevStudents]) as any[];
      // Advisers can only recommend previous students — no "other" students
      recommendableStudents.value = sortByBehavior(recommendable);

    } else if (props.teacherGradeLevel && !props.teacherSection) {
      // ── Subject Teacher with a grade level: match by grade only ──
      const teacherGrade = props.teacherGradeLevel.trim().toLowerCase();

      const myStudents = activeStudents.filter(s =>
        s.gradeLevel.trim().toLowerCase() === teacherGrade
      ) as any[];

      // Subject Teachers can recommend any of their students
      currentStudents.value   = sortByBehavior(myStudents);
      previousStudents.value  = [];
      otherStudents.value     = [];
      connectedStudents.value = sortByBehavior(myStudents);
      recommendableStudents.value = sortByBehavior(myStudents);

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
    toast.success('Notification dismissed');
  } catch (e) {
    toast.error('Failed to dismiss notification');
  }
};

const handleSubmitRecommendation = async () => {
  if (selectedStudents.value.length === 0) {
    toast.error('Please select at least one student'); return;
  }
  if (!remarks.value.trim()) {
    toast.error('Please provide remarks for your recommendation'); return;
  }
  const alreadyRecommended = selectedStudents.value.filter(student =>
    recommendations.value.some(r => r.studentId === student.studentId)
  );
  if (alreadyRecommended.length > 0) {
    toast.error(`You have already recommended: ${alreadyRecommended.map(s => s.fullName).join(', ')}`);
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
  try {
    for (const rec of newRecs) {
      await recommendationService.create(rec);
    }
    await loadRecommendations(); // reload from DB — avoids duplicate from local push
    window.dispatchEvent(new Event('recommendationsUpdated'));
    selectedStudents.value = [];
    remarks.value = '';
    searchTerm.value = '';
    showStudentList.value = false;
    toast.success(`${newRecs.length} recommendation(s) submitted successfully`);
  } catch (error) {
    console.error('Failed to submit recommendation:', error);
    toast.error('Failed to submit recommendations. Please try again.');
  }
};

const handleToggleStudent = (student: Student) => {
  const isAlreadySelected = selectedStudents.value.some(s => s.studentId === student.studentId);
  const hasRecommended = recommendations.value.some(r => r.studentId === student.studentId);

  if (hasRecommended) {
    toast.error('You have already recommended this student');
    return;
  }

  if (isAlreadySelected) {
    selectedStudents.value = selectedStudents.value.filter(s => s.studentId !== student.studentId);
  } else {
    selectedStudents.value = [...selectedStudents.value, student];
  }
};

const handleSelectAll = () => {
  const unrecommendedStudents = filteredRecommendableStudents.value.filter(
    student => !recommendations.value.some(r => r.studentId === student.studentId)
  );

  if (selectedStudents.value.length === unrecommendedStudents.length && unrecommendedStudents.length > 0) {
    selectedStudents.value = [];
  } else {
    selectedStudents.value = unrecommendedStudents;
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
    toast.error('Cannot delete recommendation - candidate has been approved');
    return;
  }
  try {
    await recommendationService.delete(recommendation.id);
    recommendations.value = recommendations.value.filter(r => r.id !== recommendation.id);
    window.dispatchEvent(new Event('recommendationsUpdated'));
    toast.success('Recommendation deleted successfully');
  } catch (error) {
    console.error('Failed to delete recommendation:', error);
    toast.error('Failed to delete recommendation');
  }
};

const filteredRecommendableStudents = computed(() => {
  return recommendableStudents.value.filter(student =>
    student.fullName.toLowerCase().includes(searchTerm.value.toLowerCase()) ||
    student.studentId.toLowerCase().includes(searchTerm.value.toLowerCase())
  );
});

const submittedCount = computed(() => {
  return recommendations.value.filter(r => r.status === 'submitted').length;
});

const getBehaviorBadge = (grade: string) => {
  const badges = {
    'A': { color: 'bg-green-100 text-green-800 border-green-300', label: 'A - Outstanding' },
    'B': { color: 'bg-blue-100 text-blue-800 border-blue-300', label: 'B - Above Average' },
    'C': { color: 'bg-yellow-100 text-yellow-800 border-yellow-300', label: 'C - Average' },
    'D': { color: 'bg-red-100 text-red-800 border-red-300', label: 'D - Needs Improvement' }
  };
  return badges[grade as keyof typeof badges] || badges['C'];
};

const handleStudentsUpdated = () => loadStudents();
const handleNotificationsUpdated = () => loadNotifications();

onMounted(async () => {
  await loadStudents();
  await loadRecommendations();
  await loadNotifications();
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
        
        <button
          @click="showNotifications = !showNotifications"
          class="relative p-3 hover:bg-gray-100 rounded-full transition-colors"
          :title="`${notifications.filter(n => !n.read).length} unread notifications`"
        >
          <Bell class="w-6 h-6 text-[#003399]" />
          <span v-if="notifications.filter(n => !n.read).length > 0" class="absolute top-1 right-1 flex items-center justify-center w-5 h-5 bg-red-500 text-white text-xs font-bold rounded-full border-2 border-white">
            {{ notifications.filter(n => !n.read).length }}
          </span>
        </button>
        
        <div v-if="showNotifications">
          <div class="fixed inset-0 z-20" @click="showNotifications = false" />
          
          <div class="absolute right-0 mt-2 w-96 max-h-[600px] bg-white rounded-xl shadow-2xl border-2 border-gray-200 overflow-hidden z-30">
            <div class="bg-gradient-to-r from-[#003399] to-[#66CCFF] p-4">
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-2">
                  <Bell class="w-5 h-5 text-white" />
                  <h3 class="text-white font-bold">Notifications</h3>
                </div>
                <button
                  @click="showNotifications = false"
                  class="p-1 hover:bg-white/20 rounded-lg transition-colors"
                >
                  <X class="w-5 h-5 text-white" />
                </button>
              </div>
              <p class="text-white/80 text-xs mt-1">
                {{ notifications.filter(n => !n.read).length }} unread
              </p>
            </div>
            
            <div class="max-h-[500px] overflow-y-auto">
              <div v-if="notifications.length === 0" class="text-center py-12 px-4">
                <div class="bg-gray-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-3">
                  <Bell class="w-8 h-8 text-gray-400" />
                </div>
                <p class="text-gray-500 font-medium">No notifications</p>
                <p class="text-gray-400 text-sm mt-1">You're all caught up!</p>
              </div>
              <div v-else class="divide-y divide-gray-200">
                <div
                  v-for="notif in notifications"
                  :key="notif.id"
                  :class="['p-4 hover:bg-gray-50 transition-colors', !notif.read ? 'bg-[#FFCC33]/5' : '']"
                >
                  <div class="flex items-start gap-3">
                    <div :class="['p-2 rounded-lg flex-shrink-0', notif.read ? 'bg-gray-200' : 'bg-[#FFCC33]']">
                      <Bell :class="['w-5 h-5', notif.read ? 'text-gray-500' : 'text-white']" />
                    </div>
                    <div class="flex-1 min-w-0">
                      <div class="flex items-start justify-between gap-2 mb-1">
                        <h4 class="text-[#003399] font-bold text-sm">{{ notif.title }}</h4>
                        <span v-if="!notif.read" class="w-2 h-2 bg-red-500 rounded-full flex-shrink-0 mt-1.5" />
                      </div>
                      <p class="text-gray-700 text-sm mb-2">{{ notif.message }}</p>
                      <div class="text-xs text-gray-500 mb-2">
                        <p class="font-medium">From: {{ notif.from }}</p>
                        <p>{{ new Date(notif.createdAt).toLocaleDateString('en-US', {
                          month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                        }) }}</p>
                      </div>
                      <div class="flex items-center gap-2">
                        <button
                          v-if="!notif.read"
                          @click="handleMarkNotificationAsRead(notif.id)"
                          class="text-xs px-2 py-1 bg-[#003399] hover:bg-[#002266] text-white rounded transition-colors"
                        >
                          Mark as Read
                        </button>
                        <button
                          @click="handleDismissNotification(notif.id)"
                          class="text-xs px-2 py-1 hover:bg-red-100 text-red-600 rounded transition-colors"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        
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
                  
                  <div v-if="!teacherGradeLevel" class="flex items-start gap-3 p-3 bg-green-50 rounded-lg border border-green-100">
                    <BookOpen class="w-5 h-5 text-green-600 mt-0.5" />
                    <div class="flex-1">
                      <p class="text-xs text-green-700 font-medium">
                        ✨ You can recommend ANY student with no restrictions.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              
              <div class="pt-4 border-t border-gray-200">
                <h4 class="text-[#003399] font-bold text-sm mb-3">Quick Statistics</h4>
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

    <div v-if="teacherGradeLevel" class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
      <StatsCard title="Previous Students" :value="previousStudents.length" subtitle="Can recommend" color="green" :icon="CheckCircle2" />
      <StatsCard title="Current Students" :value="currentStudents.length" subtitle="Cannot recommend" color="blue" :icon="Users" />
      <StatsCard title="Recommendations Made" :value="submittedCount" subtitle="Total submitted" color="purple" :icon="Send" />
    </div>
    <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
      <StatsCard title="Recommendable Students" :value="recommendableStudents.length" subtitle="All students available" color="green" :icon="Users" />
      <StatsCard title="Recommendations Made" :value="submittedCount" subtitle="Total submitted" color="purple" :icon="Send" />
    </div>

    <!-- Student List Section - Only for Advisers -->
    <Card class="mb-8">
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
        <div v-if="connectedStudents.length === 0" class="text-center py-12">
          <div class="bg-gray-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
            <Users class="w-8 h-8 text-gray-400" />
          </div>
          <p class="text-gray-500 font-semibold mb-2">No connected students found</p>
          <p class="text-sm text-gray-400">
            Please contact the registrar to set up student connections.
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
                  <svg :class="['w-5 h-5 text-blue-600 transition-transform duration-300', showCurrentStudents ? 'rotate-180' : '']" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" /></svg>
                </div>
              </button>
              <div v-show="showCurrentStudents" class="overflow-x-auto">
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
                    <tr v-for="student in currentStudents" :key="student.studentId" class="hover:bg-blue-50/50 transition-colors">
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
                  <svg :class="['w-5 h-5 text-green-600 transition-transform duration-300', showPreviousStudents ? 'rotate-180' : '']" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" /></svg>
                </div>
              </button>
              <div v-show="showPreviousStudents" class="overflow-x-auto">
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
                    <tr v-for="student in previousStudents" :key="student.studentId" class="hover:bg-green-50/50 transition-colors">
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
                        <span v-else class="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">
                          <CheckCircle2 class="w-3 h-3" /> Can Recommend
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

          </template>

          <!-- ── Subject Teacher view: unified students list ── -->
          <template v-else>
            <div>
              <div class="flex items-center gap-2 mb-4">
                <div class="bg-blue-100 p-2 rounded-lg">
                  <Users class="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <h3 class="text-[#003399] font-bold">My Students</h3>
                  <p class="text-sm text-gray-600">Students assigned to you — all are eligible for recommendations</p>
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
                      <th class="px-4 py-3 text-left text-sm font-semibold text-white">Behavior</th>
                      <th class="px-4 py-3 text-left text-sm font-semibold text-white">Type</th>
                      <th class="px-4 py-3 text-left text-sm font-semibold text-white">Status</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-gray-200">
                    <tr v-for="student in connectedStudents" :key="student.studentId" class="hover:bg-blue-50/50 transition-colors">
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
                      <td class="px-4 py-4 text-sm">
                        <span :class="['inline-flex items-center px-2 py-1 rounded-full text-xs font-medium', previousStudents.some(s => s.studentId === student.studentId) ? 'bg-green-100 text-green-800' : 'bg-blue-100 text-blue-800']">
                          {{ previousStudents.some(s => s.studentId === student.studentId) ? 'Previous' : 'Current' }}
                        </span>
                      </td>
                      <td class="px-4 py-4">
                        <span v-if="recommendations.some(r => r.studentId === student.studentId)" class="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-gray-200 text-gray-700">
                          <CheckCircle2 class="w-3 h-3" /> Recommended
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
          </template>

        </div>
      </div>
    </Card>

    <Card class="mb-8">
      <div class="bg-gradient-to-r from-[#FFCC33] to-[#FFAA00] p-6 rounded-t-lg">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="bg-white/20 p-3 rounded-lg backdrop-blur-sm">
              <CheckSquare class="w-6 h-6 text-white" />
            </div>
            <div>
              <h2 class="text-white text-xl font-bold">Students You Can Recommend</h2>
              <p class="text-white/90 text-sm">Select multiple students to recommend at once</p>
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
        <div v-if="recommendableStudents.length === 0" class="text-center py-12">
          <div class="bg-gray-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
            <Users class="w-8 h-8 text-gray-400" />
          </div>
          <p class="text-gray-500 font-semibold mb-2">No students available for recommendation</p>
          <p class="text-sm text-gray-400">
            {{ teacherGradeLevel ? `As a Grade ${getGradeNumber(teacherGradeLevel)} adviser, you can only recommend students in Grade ${getGradeNumber(teacherGradeLevel) + 1} and above.` : 'No students found in the system.' }}
          </p>
        </div>
        <template v-else>
          <div class="flex items-center justify-between mb-4 p-4 bg-gray-50 rounded-lg">
            <div class="flex items-center gap-4">
              <button
                @click="handleSelectAll"
                class="flex items-center gap-2 px-4 py-2 bg-[#003399] hover:bg-[#002266] text-white rounded-lg transition-colors font-medium"
              >
                <template v-if="selectedStudents.length === filteredRecommendableStudents.filter(s => !recommendations.some(r => r.studentId === s.studentId)).length && filteredRecommendableStudents.length > 0">
                  <Square class="w-4 h-4" />
                  Deselect All
                </template>
                <template v-else>
                  <CheckSquare class="w-4 h-4" />
                  Select All
                </template>
              </button>
              <p class="text-sm text-gray-600">
                {{ recommendableStudents.filter(s => !recommendations.some(r => r.studentId === s.studentId)).length }} students available
              </p>
            </div>
            <div v-if="selectedStudents.length > 0" class="flex items-center gap-2">
              <span class="text-sm text-gray-600">
                {{ selectedStudents.length }} student{{ selectedStudents.length > 1 ? 's' : '' }} selected
              </span>
              <button
                @click="selectedStudents = []"
                class="text-sm text-red-600 hover:text-red-800 font-medium"
              >
                Clear Selection
              </button>
            </div>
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
                  <th class="px-4 py-3 text-left">
                    <input
                      type="checkbox"
                      :checked="selectedStudents.length === filteredRecommendableStudents.filter(s => !recommendations.some(r => r.studentId === s.studentId)).length && filteredRecommendableStudents.length > 0"
                      @change="handleSelectAll"
                      class="w-5 h-5 rounded border-2 border-white cursor-pointer"
                    />
                  </th>
                  <th class="px-4 py-3 text-left text-sm font-semibold text-white">Student ID</th>
                  <th class="px-4 py-3 text-left text-sm font-semibold text-white">Full Name</th>
                  <th class="px-4 py-3 text-left text-sm font-semibold text-white">Grade Level</th>
                  <th class="px-4 py-3 text-left text-sm font-semibold text-white">Section</th>
                  <th class="px-4 py-3 text-left text-sm font-semibold text-white">Previous General %</th>
                  <th class="px-4 py-3 text-left text-sm font-semibold text-white">Behavior Grade</th>
                  <th class="px-4 py-3 text-left text-sm font-semibold text-white">Connection</th>
                  <th class="px-4 py-3 text-left text-sm font-semibold text-white">Status</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-200">
                <tr v-if="filteredRecommendableStudents.length === 0">
                  <td colspan="9" class="px-4 py-8 text-center text-gray-500">
                    No students found matching your search.
                  </td>
                </tr>
                <tr
                  v-for="student in filteredRecommendableStudents"
                  :key="student.studentId"
                  :class="['hover:bg-yellow-50 transition-colors', selectedStudents.some(s => s.studentId === student.studentId) ? 'bg-yellow-100' : '', recommendations.some(r => r.studentId === student.studentId) ? 'opacity-50' : '']"
                >
                  <td class="px-4 py-4">
                    <div v-if="recommendations.some(r => r.studentId === student.studentId)" class="w-5 h-5 bg-gray-300 rounded flex items-center justify-center" title="Already recommended">
                      <CheckCircle2 class="w-4 h-4 text-gray-500" />
                    </div>
                    <input
                      v-else
                      type="checkbox"
                      :checked="selectedStudents.some(s => s.studentId === student.studentId)"
                      @change="handleToggleStudent(student)"
                      class="w-5 h-5 rounded border-2 border-gray-300 cursor-pointer checked:bg-[#003399] checked:border-[#003399]"
                    />
                  </td>
                  <td class="px-4 py-4 text-sm text-gray-900 font-medium">{{ student.studentId }}</td>
                  <td class="px-4 py-4 text-sm text-gray-900 font-semibold">{{ student.fullName }}</td>
                  <td class="px-4 py-4 text-sm text-gray-600">{{ student.gradeLevel }}</td>
                  <td class="px-4 py-4 text-sm">
                    <span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                      {{ student.currentSection || student.section }}
                    </span>
                  </td>
                  <td class="px-4 py-4 text-sm">
                    <span v-if="student.gwa" class="inline-flex items-center gap-2 px-3 py-1 bg-green-100 text-green-800 rounded-full font-semibold">
                      {{ student.gwa.toFixed(2) }}%
                    </span>
                    <span v-else class="text-gray-400 italic">Not set</span>
                  </td>
                  <td class="px-4 py-4 text-sm">
                    <span v-if="student.behaviorGrade" :class="`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium border ${getBehaviorBadge(student.behaviorGrade).color}`">
                      {{ getBehaviorBadge(student.behaviorGrade).label }}
                    </span>
                    <span v-else class="text-gray-400 italic">Not set</span>
                  </td>
                  <td class="px-4 py-4 text-sm">
                    <span :class="['inline-flex items-center px-2 py-1 rounded-full text-xs font-medium', previousStudents.some(s => s.studentId === student.studentId) ? 'bg-green-100 text-green-800' : currentStudents.some(s => s.studentId === student.studentId) ? 'bg-blue-100 text-blue-800' : 'bg-yellow-100 text-yellow-800']">
                      {{ previousStudents.some(s => s.studentId === student.studentId) ? 'Previous' : currentStudents.some(s => s.studentId === student.studentId) ? 'Current' : 'Other' }}
                    </span>
                  </td>
                  <td class="px-4 py-4">
                    <span v-if="recommendations.some(r => r.studentId === student.studentId)" class="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-gray-200 text-gray-700">
                      <CheckCircle2 class="w-3 h-3" /> Recommended
                    </span>
                    <span v-else class="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">
                      <CheckCircle2 class="w-3 h-3" /> Available
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div v-if="selectedStudents.length > 0" class="mt-6 p-6 bg-gradient-to-r from-blue-50 to-indigo-50 border-2 border-blue-200 rounded-xl">
            <h3 class="text-[#003399] font-bold text-lg mb-4 flex items-center gap-2">
              <Send class="w-5 h-5" />
              Submit Recommendations for {{ selectedStudents.length }} Student{{ selectedStudents.length > 1 ? 's' : '' }}
            </h3>

            <div class="mb-4">
              <p class="text-sm text-gray-600 font-medium mb-2">Selected Students:</p>
              <div class="flex flex-wrap gap-2">
                <div v-for="student in selectedStudents" :key="student.studentId" class="flex items-center gap-2 px-3 py-1.5 bg-white border border-blue-200 rounded-lg">
                  <span class="text-sm font-medium text-gray-900">{{ student.fullName }}</span>
                  <button @click="handleRemoveStudent(student.studentId)" class="text-red-500 hover:text-red-700">
                    <X class="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <div class="mb-4">
              <label class="block text-sm font-medium text-gray-700 mb-2">Remarks (Optional)</label>
              <textarea
                v-model="remarks"
                placeholder="Add your recommendation remarks here..."
                rows="4"
                class="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003399] focus:border-transparent"
              />
            </div>

            <div class="flex items-center gap-3">
              <button
                @click="handleSubmitRecommendation"
                class="flex-1 flex items-center justify-center gap-2 px-6 py-3 bg-[#003399] hover:bg-[#002266] text-white font-bold rounded-lg transition-colors"
              >
                <Send class="w-5 h-5" /> Submit {{ selectedStudents.length }} Recommendation{{ selectedStudents.length > 1 ? 's' : '' }}
              </button>
              <button
                @click="selectedStudents = []; remarks = ''"
                class="px-6 py-3 bg-gray-200 hover:bg-gray-300 text-gray-700 font-bold rounded-lg transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </template>
      </div>
    </Card>

    <Card>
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
                <th class="px-4 py-3 text-left text-sm font-medium text-gray-600">Remarks</th>
                <th class="px-4 py-3 text-left text-sm font-medium text-gray-600">Date Submitted</th>
                <th class="px-4 py-3 text-left text-sm font-medium text-gray-600">Status</th>
                <th class="px-4 py-3 text-left text-sm font-medium text-gray-600">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-200">
              <tr v-for="rec in recommendations" :key="rec.id" class="hover:bg-gray-50">
                <td class="px-4 py-4">
                  <div>
                    <p class="font-medium text-gray-900">{{ rec.studentName }}</p>
                    <p class="text-sm text-gray-500">{{ rec.studentId }}</p>
                  </div>
                </td>
                <td class="px-4 py-4">
                  <p class="text-sm text-gray-600 max-w-md truncate" :title="rec.remarks">{{ rec.remarks }}</p>
                </td>
                <td class="px-4 py-4">
                  <p class="text-sm text-gray-600">
                    {{ new Date(rec.dateSubmitted).toLocaleDateString('en-US', {
                      year: 'numeric', month: 'short', day: 'numeric',
                    }) }}
                  </p>
                </td>
                <td class="px-4 py-4">
                  <span v-if="rec.status === 'submitted'" class="inline-flex items-center gap-1 px-3 py-1 bg-blue-100 text-[#003399] rounded-full text-sm">
                    <Clock class="w-3 h-3" /> Submitted
                  </span>
                  <span v-else class="inline-flex items-center gap-1 px-3 py-1 bg-green-100 text-[#33AA33] rounded-full text-sm">
                    <CheckCircle2 class="w-3 h-3" /> Counted
                  </span>
                </td>
                <td class="px-4 py-4">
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
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  </PageContainer>
</template>
