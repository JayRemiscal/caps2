<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { User, Phone, Mail, Calendar, Award, Save, Eye, EyeOff, Edit2, Lock, CheckCircle2, FileText, Clock, Home, BookOpen, Cross, Bell, X, Upload, Camera } from 'lucide-vue-next';
import PageContainer from './ui/page-container.vue';
import PageHeader from './ui/page-header.vue';
import FormInput from './ui/form-input.vue';
import ActionButton from './ui/action-button.vue';
import InfoCard from './ui/info-card.vue';
import { Card } from './ui/card';
import Skeleton from './ui/skeleton.vue';
import { studentService } from '../services/studentService';
import { authService } from '../services/authService';
import { candidateService } from '../services/candidateService';
import { recommendationService } from '../services/recommendationService';
import { notificationService } from '../services/notificationService';
import { compressImage } from '../utils/imageUtils';

interface Props {
  studentId: string;
  studentEmail: string;
}

const props = defineProps<Props>();

interface Student {
  id?: string;
  studentId: string;
  fullName: string;
  email: string;
  password: string;
  age?: number;
  gradeLevel: string;
  section?: string;
  previousSection?: string;
  currentSection?: string;
  status: 'active' | 'inactive';
  hasVoted: boolean;
  isCandidate: boolean;
  candidatePosition?: string;
  candidateStatus?: string;
  religion?: string;
  isBaptized?: boolean;
  lrn?: string;
  contactNumber?: string;
  homeAddress?: string;
  isTransferee?: boolean;
  enrolledDate?: string;
  votedAt?: string;
}

interface TeacherRecommendation {
  id: string;
  teacherName: string;
  teacherEmail: string;
  studentId: string;
  studentName: string;
  position: string;
  remarks: string;
  dateSubmitted: string;
  status: 'submitted' | 'counted';
}

const student = ref<Student | null>(null);
const formData = ref({
  contactNumber: '',
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
});
const showCurrentPassword = ref(false);
const showNewPassword = ref(false);
const showConfirmPassword = ref(false);
const isChangingPassword = ref(false);
const recommendations = ref<TeacherRecommendation[]>([]);
const profilePhoto = ref('');
const photoInput = ref<HTMLInputElement | null>(null);
const profileMode = ref<'view' | 'edit'>('view');

const handlePhotoChange = async (e: Event) => {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { alert('Photo must be under 5 MB'); return; }
  try {
    profilePhoto.value = await compressImage(file, 200, 0.75);
  } catch {
    alert('Failed to process image');
  }
};

const notifications = ref<any[]>([]);
const showNotifications = ref(false);

const loadRecommendations = async () => {
  try {
    recommendations.value = await recommendationService.getByStudent(props.studentId);
  } catch (e) {
    console.error('Failed to load recommendations:', e);
  }
};

const loadNotifications = async () => {
  try {
    notifications.value = await notificationService.getByRecipient(props.studentId);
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

const handleUpdateProfile = async () => {
  if (!student.value) return;
  try {
    await studentService.update(student.value.id!, {
      contactNumber: formData.value.contactNumber,
      ...(profilePhoto.value ? { profilePhoto: profilePhoto.value } : {}),
    });
    student.value = { ...student.value, contactNumber: formData.value.contactNumber };
    window.dispatchEvent(new Event('studentsUpdated'));
    alert('Profile updated successfully!');
  } catch (e) {
    console.error('Failed to update profile:', e);
    alert('Failed to update profile');
  }
};

const handlePasswordChange = async () => {
  if (!student.value) return;
  if (formData.value.newPassword !== formData.value.confirmPassword) {
    alert('New password and confirm password do not match'); return;
  }
  if (formData.value.newPassword.length < 6) {
    alert('New password must be at least 6 characters long'); return;
  }
  try {
    // Uses authService which: accepts student ID as default current password,
    // trims whitespace, and handles null/undefined stored password correctly
    await authService.updateStudentPassword(
      student.value.studentId,
      formData.value.currentPassword,
      formData.value.newPassword
    );
    student.value = { ...student.value, password: formData.value.newPassword };
    window.dispatchEvent(new Event('studentsUpdated'));
    alert('Password updated successfully!');
    isChangingPassword.value = false;
    formData.value.currentPassword = '';
    formData.value.newPassword = '';
    formData.value.confirmPassword = '';
  } catch (e: any) {
    alert(e.message ?? 'Failed to update password');
  }
};

onMounted(async () => {
  try {
    const [all, allCandidates] = await Promise.all([
      studentService.getAll(),
      candidateService.getAllCandidates(),
    ]);
    const currentStudent = all.find((s: any) => String(s.studentId).trim() === String(props.studentId).trim());
    if (currentStudent) {
      // Cross-reference candidates table for accurate real-time status
      const candidateEntry = allCandidates.find(
        c => String(c.studentId).trim() === String(props.studentId).trim()
      );
      student.value = {
        ...currentStudent,
        isCandidate: candidateEntry ? candidateEntry.status === 'approved' : (currentStudent as any).isCandidate ?? false,
        candidatePosition: candidateEntry?.position ?? (currentStudent as any).candidatePosition,
        candidateStatus: candidateEntry?.status ?? (currentStudent as any).candidateStatus,
      } as any;
      formData.value.contactNumber = currentStudent.contactNumber || '';
      profilePhoto.value = (currentStudent as any).profilePhoto || '';
    }
  } catch (e) {
    console.error('Failed to load student data:', e);
  }
  await loadRecommendations();
  await loadNotifications();

  window.addEventListener('recommendationsUpdated', loadRecommendations);
  window.addEventListener('notificationsUpdated', loadNotifications);
});

onUnmounted(() => {
  window.removeEventListener('recommendationsUpdated', loadRecommendations);
  window.removeEventListener('notificationsUpdated', loadNotifications);
});
</script>

<template>
  <PageContainer v-if="student">
    <div class="space-y-6">

      <!-- ── Page Header with notification bell ── -->
      <div class="relative">
        <PageHeader title="My Profile" description="Manage your account information and settings" :icon="User" />
        <div class="absolute top-0 right-0 z-10">
          <button @click="showNotifications = !showNotifications" class="relative p-3 hover:bg-gray-100 rounded-full transition-colors" :title="`${notifications.filter(n => !n.read).length} unread notifications`">
            <Bell class="w-6 h-6 text-[#003399]" />
            <span v-if="notifications.filter(n => !n.read).length > 0" class="absolute top-1 right-1 flex items-center justify-center w-5 h-5 bg-red-500 text-white text-xs font-bold rounded-full border-2 border-white">
              {{ notifications.filter(n => !n.read).length }}
            </span>
          </button>
          <template v-if="showNotifications">
            <div class="fixed inset-0 z-20" @click="showNotifications = false" />
            <div class="absolute right-0 mt-2 w-[360px] max-w-[calc(100vw-1rem)] bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden z-30 flex flex-col" style="max-height: 560px;">

              <!-- Header -->
              <div class="bg-gradient-to-r from-[#003399] to-[#0055CC] px-5 py-4 flex items-center justify-between flex-shrink-0">
                <div class="flex items-center gap-3">
                  <div class="w-9 h-9 bg-white/15 rounded-xl flex items-center justify-center">
                    <Bell class="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h3 class="text-white font-bold text-base leading-tight">Notifications</h3>
                    <p class="text-blue-200 text-xs">{{ notifications.filter(n => !n.read).length }} unread</p>
                  </div>
                </div>
                <div class="flex items-center gap-2">
                  <button
                    v-if="notifications.some(n => !n.read)"
                    @click="notifications.filter(n => !n.read).forEach(n => handleMarkNotificationAsRead(n.id))"
                    class="text-xs px-3 py-1.5 bg-white/15 hover:bg-white/25 text-white rounded-lg transition-colors font-medium whitespace-nowrap"
                  >
                    Mark all read
                  </button>
                  <button @click="showNotifications = false" class="w-8 h-8 flex items-center justify-center hover:bg-white/20 rounded-lg transition-colors flex-shrink-0">
                    <X class="w-4 h-4 text-white" />
                  </button>
                </div>
              </div>

              <!-- Empty state -->
              <div v-if="notifications.length === 0" class="flex-1 flex flex-col items-center justify-center py-16 px-6 text-center">
                <div class="w-16 h-16 bg-gradient-to-br from-blue-50 to-indigo-50 rounded-2xl flex items-center justify-center mb-4 border border-blue-100">
                  <Bell class="w-8 h-8 text-[#003399]/30" />
                </div>
                <p class="text-gray-700 font-semibold">All caught up!</p>
                <p class="text-gray-400 text-sm mt-1">No new notifications at the moment.</p>
              </div>

              <!-- Notification list -->
              <div class="overflow-y-auto flex-1 divide-y divide-gray-50">
                <div
                  v-for="notif in notifications"
                  :key="notif.id"
                  :class="['group px-4 py-4 transition-colors', !notif.read ? 'bg-blue-50/60 hover:bg-blue-50' : 'bg-white hover:bg-gray-50/80']"
                >
                  <div class="flex items-start gap-3">
                    <!-- Icon -->
                    <div :class="['w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5', !notif.read ? 'bg-[#FFCC33] shadow-sm' : 'bg-gray-100']">
                      <Bell :class="['w-5 h-5', !notif.read ? 'text-[#003399]' : 'text-gray-400']" />
                    </div>

                    <!-- Content -->
                    <div class="flex-1 min-w-0">
                      <div class="flex items-start justify-between gap-2 mb-0.5">
                        <h4 :class="['text-sm font-bold leading-snug', !notif.read ? 'text-[#003399]' : 'text-gray-700']">{{ notif.title }}</h4>
                        <span v-if="!notif.read" class="w-2 h-2 bg-red-500 rounded-full flex-shrink-0 mt-1.5 ring-2 ring-white" />
                      </div>
                      <p class="text-gray-600 text-sm leading-relaxed mb-2">{{ notif.message }}</p>
                      <!-- Timestamp -->
                      <div class="flex items-center flex-wrap gap-2 text-[11px] mb-3 mt-2">
                        <span class="font-semibold text-[#003399] bg-blue-50 px-2 py-0.5 rounded text-[10px] uppercase tracking-wide border border-blue-100">
                          {{ notif.from }}
                        </span>
                        <div class="flex items-center gap-1 text-gray-500">
                          <Clock class="w-3 h-3" />
                          <span>{{ new Date(notif.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) }}</span>
                        </div>
                      </div>
                      <!-- Action buttons -->
                      <div class="flex items-center gap-2">
                        <button
                          v-if="!notif.read"
                          @click="handleMarkNotificationAsRead(notif.id)"
                          class="flex-1 text-[11px] px-2 py-1.5 bg-[#003399] hover:bg-[#002266] text-white rounded-lg transition-colors font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
                        >
                          <CheckCircle2 class="w-3.5 h-3.5 flex-shrink-0" /> Mark Read
                        </button>
                        <button
                          @click="handleDismissNotification(notif.id)"
                          class="flex-1 text-[11px] px-2 py-1.5 text-red-500 hover:bg-red-50 border border-red-200 rounded-lg transition-colors font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
                        >
                          <X class="w-3.5 h-3.5 flex-shrink-0" /> Dismiss
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Footer -->
              <div v-if="notifications.length > 0" class="flex-shrink-0 px-5 py-3 bg-gray-50 border-t border-gray-100 flex items-center justify-between">
                <p class="text-xs text-gray-400">{{ notifications.length }} total notification{{ notifications.length !== 1 ? 's' : '' }}</p>
                <button
                  v-if="notifications.some(n => n.read)"
                  @click="notifications.filter(n => n.read).forEach(n => handleDismissNotification(n.id))"
                  class="text-xs text-red-500 hover:text-red-700 font-medium transition-colors"
                >
                  Clear read
                </button>
              </div>

            </div>
          </template>
        </div>
      </div>

      <!-- ── Hero / Profile Card ── -->
      <div class="bg-white rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-gray-100 overflow-hidden relative">
        <!-- Cover banner -->
        <div class="h-44 bg-gradient-to-br from-[#003399] via-[#0044CC] to-[#3388FF] relative overflow-hidden">
          <div class="absolute inset-0 opacity-10" style="background-image: repeating-linear-gradient(45deg,#fff 0,#fff 1px,transparent 0,transparent 50%); background-size: 20px 20px;" />
          <div class="absolute -bottom-24 -right-24 w-80 h-80 bg-white/10 rounded-full blur-3xl pointer-events-none"></div>
          <div class="absolute -top-24 -left-24 w-80 h-80 bg-[#66CCFF]/20 rounded-full blur-3xl pointer-events-none"></div>
        </div>

        <!-- Avatar row -->
        <div class="px-4 sm:px-8 pb-6 sm:pb-8">
          <div class="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-6 mt-4 relative z-10">
            <!-- Avatar -->
            <div class="relative w-32 h-32 rounded-full border-[6px] border-white shadow-2xl overflow-hidden bg-gradient-to-br from-[#003399] to-[#0055ff] flex-shrink-0 group">
              <img v-if="profilePhoto" :src="profilePhoto" alt="Profile" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
              <div v-else class="w-full h-full flex items-center justify-center bg-[#003399]"><User class="w-16 h-16 text-white/90" /></div>
              <button v-if="profileMode === 'edit'" @click="photoInput?.click()" class="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity backdrop-blur-sm">
                <Camera class="w-8 h-8 text-white" />
              </button>
            </div>

            <!-- View / Edit toggle -->
            <div class="flex items-center bg-gray-100/80 backdrop-blur rounded-2xl p-1.5 shadow-inner mt-4 sm:mt-0 sm:mb-2">
              <button @click="profileMode = 'view'" :class="['flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-xl transition-all duration-300', profileMode === 'view' ? 'bg-white text-[#003399] shadow-md' : 'text-gray-500 hover:text-gray-700']">
                <Eye class="w-4 h-4" /> View Info
              </button>
              <button @click="profileMode = 'edit'" :class="['flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-xl transition-all duration-300', profileMode === 'edit' ? 'bg-white text-[#003399] shadow-md' : 'text-gray-500 hover:text-gray-700']">
                <Edit2 class="w-4 h-4" /> Edit Mode
              </button>
            </div>
          </div>

          <!-- Name & meta -->
          <div class="mt-6">
            <h2 class="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">{{ student.fullName }}</h2>
            <div class="flex flex-wrap items-center gap-3 mt-2 font-medium">
              <span class="inline-flex items-center gap-1.5 text-sm text-gray-500"><BookOpen class="w-4 h-4 text-blue-400" /> Grade {{ student.gradeLevel }}</span>
              <span class="w-1.5 h-1.5 rounded-full bg-gray-300"></span>
              <span class="inline-flex items-center gap-1.5 text-sm text-gray-500"><Award class="w-4 h-4 text-purple-400" /> Section {{ student.currentSection || student.section || '—' }}</span>
              <span class="w-1.5 h-1.5 rounded-full bg-gray-300"></span>
              <span class="inline-flex items-center gap-1.5 text-sm text-gray-500"><Mail class="w-4 h-4 text-emerald-400" /> {{ student.email }}</span>
            </div>
            <!-- Status pills -->
            <div class="flex flex-wrap gap-4 mt-4">
              <span :class="['inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold shadow-sm', student.hasVoted ? 'bg-blue-50 text-blue-700 border border-blue-200' : 'bg-gray-50 text-gray-600 border border-gray-200']">
                <Award class="w-3.5 h-3.5" /> {{ student.hasVoted ? 'Voted' : 'Not Voted Yet' }}
              </span>
              <span :class="['inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold shadow-sm', student.isCandidate ? 'bg-gradient-to-r from-amber-100 to-amber-50 text-amber-700 border border-amber-300' : 'bg-gray-50 text-gray-500 border border-gray-200']">
                <Award class="w-3.5 h-3.5" /> {{ student.isCandidate ? `Candidate — ${student.candidatePosition}` : 'Not a Candidate' }}
              </span>
              <span v-if="student.isTransferee" class="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200 shadow-sm">
                Transferee
              </span>
            </div>
          </div>
        </div>

        <input ref="photoInput" type="file" accept="image/*" class="hidden" @change="handlePhotoChange" />

        <!-- ── VIEW mode info grid ── -->
        <div v-if="profileMode === 'view'" class="border-t border-gray-100 bg-gray-50/50 px-4 sm:px-8 py-6 sm:py-8">
          <div class="flex items-center gap-3 mb-6">
            <div class="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center text-blue-600">
              <User class="w-4 h-4 font-bold" />
            </div>
            <h3 class="text-sm font-extrabold text-[#003399] uppercase tracking-widest">Personal Information</h3>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <div class="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm hover:shadow-md hover:border-blue-200 transition-all group">
              <p class="text-xs font-bold text-gray-400 mb-1.5 flex items-center gap-1.5 uppercase tracking-wide"><User class="w-3.5 h-3.5 text-blue-400 group-hover:text-blue-600 transition-colors" /> Student ID</p>
              <p class="font-extrabold text-lg text-gray-900 font-mono">{{ student.studentId }}</p>
            </div>
            <div class="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm hover:shadow-md hover:border-blue-200 transition-all group">
              <p class="text-xs font-bold text-gray-400 mb-1.5 flex items-center gap-1.5 uppercase tracking-wide"><FileText class="w-3.5 h-3.5 text-blue-400 group-hover:text-blue-600 transition-colors" /> LRN</p>
              <p class="font-extrabold text-lg text-gray-900 font-mono">{{ student.lrn || '—' }}</p>
            </div>
            <div class="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm hover:shadow-md hover:border-blue-200 transition-all group">
              <p class="text-xs font-bold text-gray-400 mb-1.5 flex items-center gap-1.5 uppercase tracking-wide"><Calendar class="w-3.5 h-3.5 text-purple-400 group-hover:text-purple-600 transition-colors" /> Age</p>
              <p class="font-extrabold text-lg text-gray-900">{{ student.age || '—' }}</p>
            </div>
            <div class="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm hover:shadow-md hover:border-blue-200 transition-all group">
              <p class="text-xs font-bold text-gray-400 mb-1.5 flex items-center gap-1.5 uppercase tracking-wide"><Phone class="w-3.5 h-3.5 text-emerald-400 group-hover:text-emerald-600 transition-colors" /> Contact Number</p>
              <p class="font-extrabold text-lg text-gray-900">{{ student.contactNumber || '—' }}</p>
            </div>
            <div class="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm hover:shadow-md hover:border-blue-200 transition-all group">
              <p class="text-xs font-bold text-gray-400 mb-1.5 flex items-center gap-1.5 uppercase tracking-wide"><Cross class="w-3.5 h-3.5 text-amber-400 group-hover:text-amber-600 transition-colors" /> Religion</p>
              <p class="font-extrabold text-lg text-gray-900">{{ student.religion || '—' }}</p>
            </div>
            <div class="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm hover:shadow-md hover:border-blue-200 transition-all group">
              <p class="text-xs font-bold text-gray-400 mb-1.5 flex items-center gap-1.5 uppercase tracking-wide"><BookOpen class="w-3.5 h-3.5 text-indigo-400 group-hover:text-indigo-600 transition-colors" /> Section</p>
              <p class="font-extrabold text-lg text-gray-900">{{ student.currentSection || student.section || '—' }}</p>
            </div>
            <div class="sm:col-span-2 lg:col-span-3 bg-white rounded-2xl p-5 border border-gray-100 shadow-sm hover:shadow-md hover:border-blue-200 transition-all group">
              <p class="text-xs font-bold text-gray-400 mb-1.5 flex items-center gap-1.5 uppercase tracking-wide"><Home class="w-3.5 h-3.5 text-rose-400 group-hover:text-rose-600 transition-colors" /> Home Address</p>
              <p class="font-extrabold text-lg text-gray-900">{{ student.homeAddress || '—' }}</p>
            </div>
          </div>
        </div>

        <!-- ── EDIT mode ── -->
        <div v-else class="border-t border-gray-100 px-6 py-6 space-y-5">
          <h3 class="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Edit Profile</h3>
          <div class="flex flex-col items-center gap-2">
            <button @click="photoInput?.click()" class="flex items-center gap-2 px-5 py-2.5 text-sm bg-[#F0F8FF] text-[#003399] border-2 border-[#66CCFF] rounded-xl hover:bg-[#e0f0ff] transition-colors font-semibold">
              <Upload class="w-4 h-4" /> {{ profilePhoto ? 'Change Photo' : 'Upload Photo' }}
            </button>
            <p class="text-xs text-gray-400">Compressed automatically · Max 5 MB</p>
          </div>
          <FormInput label="Contact Number" type="text" :icon="Phone" v-model="formData.contactNumber" placeholder="Enter your contact number" />
          <div class="flex justify-end pt-2">
            <ActionButton @click="handleUpdateProfile" variant="primary" :icon="Save">Save Changes</ActionButton>
          </div>
        </div>
      </div>

      <!-- ── Login Credentials info ── -->
      <div class="bg-gradient-to-r from-[#003399]/5 to-[#0044CC]/5 border border-[#003399]/10 rounded-3xl p-4 sm:p-6 md:p-8 flex flex-col sm:flex-row items-start gap-4 sm:gap-8 shadow-sm">
        <div class="w-14 h-14 bg-white rounded-2xl flex items-center justify-center flex-shrink-0 shadow-sm border border-gray-100">
          <Lock class="w-6 h-6 text-[#003399]" />
        </div>
        <div class="flex-1 min-w-0">
          <h4 class="font-extrabold text-[#003399] text-xl mb-1.5 tracking-tight">Login Credentials</h4>
          <p class="text-gray-600 mb-4 font-medium max-w-2xl">Your Student ID is used to access the portal. By default, your initial password matches your Student ID.</p>
          <div class="flex flex-wrap gap-4">
            <div class="bg-white border border-gray-200 px-4 py-2 rounded-xl shadow-sm">
              <span class="text-xs font-bold text-gray-400 uppercase tracking-widest mr-2">Student ID</span>
              <code class="font-extrabold font-mono text-[#003399] text-lg">{{ student.studentId }}</code>
            </div>
            <div class="bg-white border border-gray-200 px-4 py-2 rounded-xl shadow-sm">
              <span class="text-xs font-bold text-gray-400 uppercase tracking-widest mr-2">Default Password</span>
              <code class="font-extrabold font-mono text-[#003399] text-lg">{{ student.studentId }}</code>
            </div>
          </div>
        </div>
      </div>

      <!-- ── Two-column lower cards ── -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">

        <!-- Teacher Recommendations -->
        <div class="bg-white rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-gray-100 p-8">
          <div class="flex items-center gap-4 mb-6">
            <div class="w-12 h-12 bg-gradient-to-br from-indigo-50 to-blue-50 border border-blue-100 rounded-2xl flex items-center justify-center shadow-sm text-blue-600">
              <FileText class="w-5 h-5 font-bold" />
            </div>
            <div>
              <h3 class="font-extrabold text-[#003399] text-lg tracking-tight">Teacher Recommendations</h3>
              <p class="text-sm text-gray-500 font-medium">{{ recommendations.length }} received</p>
            </div>
          </div>
          <div v-if="recommendations.length === 0" class="text-center py-12 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200">
            <div class="w-14 h-14 bg-white rounded-full flex items-center justify-center mx-auto mb-3 shadow-sm border border-gray-100"><FileText class="w-6 h-6 text-gray-400" /></div>
            <p class="text-gray-600 text-[15px] font-medium">No recommendations yet</p>
            <p class="text-gray-400 text-sm mt-1">Teachers can recommend you for SC positions</p>
          </div>
          <div v-else class="space-y-3">
            <div v-for="rec in recommendations" :key="rec.id" class="flex flex-col gap-3 p-4 bg-[#F8FBFF] rounded-xl border border-[#E0EEFF]">
              <div class="flex items-start gap-3">
                <div class="w-9 h-9 bg-[#003399] rounded-full flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                  {{ rec.teacherName.charAt(0) }}
                </div>
                <div class="flex-1 min-w-0">
                  <div class="flex items-center justify-between gap-2">
                    <p class="font-bold text-[#003399] text-sm truncate">{{ rec.teacherName }}</p>
                    <span v-if="rec.status === 'submitted'" class="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full text-xs font-semibold flex-shrink-0">
                      <Clock class="w-3 h-3" /> Submitted
                    </span>
                    <span v-else class="inline-flex items-center gap-1 px-2 py-0.5 bg-green-100 text-green-700 rounded-full text-xs font-semibold flex-shrink-0">
                      <CheckCircle2 class="w-3 h-3" /> Counted
                    </span>
                  </div>
                  <p class="text-xs text-gray-400 mt-0.5">{{ new Date(rec.dateSubmitted).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) }}</p>
                </div>
              </div>
              <div class="bg-white rounded-lg p-3 border border-[#E0EEFF] overflow-hidden">
                <p class="text-sm text-gray-700 whitespace-pre-wrap break-words leading-relaxed italic">"{{ rec.remarks }}"</p>
              </div>
            </div>
          </div>
        </div>

        <!-- Security Settings -->
        <div class="bg-white rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-gray-100 p-8">
          <div class="flex items-center gap-4 mb-6">
            <div class="w-12 h-12 bg-gradient-to-br from-indigo-50 to-blue-50 border border-blue-100 rounded-2xl flex items-center justify-center shadow-sm text-blue-600">
              <Lock class="w-5 h-5 font-bold" />
            </div>
            <div>
              <h3 class="font-extrabold text-[#003399] text-lg tracking-tight">Security Settings</h3>
              <p class="text-sm text-gray-500 font-medium">Manage your password</p>
            </div>
          </div>
          <div v-if="!isChangingPassword" class="text-center py-10 bg-gradient-to-b from-gray-50 to-white border border-gray-100 rounded-2xl shadow-inner">
            <div class="w-14 h-14 bg-white rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm border border-gray-200"><Lock class="w-6 h-6 text-gray-400" /></div>
            <p class="text-gray-600 text-[15px] font-medium mb-6">Want to use a custom password?</p>
            <div class="flex justify-center">
              <ActionButton @click="isChangingPassword = true" variant="primary" :icon="Lock" class="scale-105 shadow-md">Change Password</ActionButton>
            </div>
          </div>
          <div v-else class="space-y-4">
            <FormInput label="Current Password" :type="showCurrentPassword ? 'text' : 'password'" :icon="Lock" v-model="formData.currentPassword" placeholder="Current password" required :rightElement="true">
              <template #rightElement>
                <button type="button" @click="showCurrentPassword = !showCurrentPassword" class="text-gray-400 hover:text-gray-600">
                  <EyeOff v-if="showCurrentPassword" class="w-5 h-5" /><Eye v-else class="w-5 h-5" />
                </button>
              </template>
            </FormInput>
            <FormInput label="New Password" :type="showNewPassword ? 'text' : 'password'" :icon="Lock" v-model="formData.newPassword" placeholder="Min 6 characters" required helpText="Password must be at least 6 characters" :rightElement="true">
              <template #rightElement>
                <button type="button" @click="showNewPassword = !showNewPassword" class="text-gray-400 hover:text-gray-600">
                  <EyeOff v-if="showNewPassword" class="w-5 h-5" /><Eye v-else class="w-5 h-5" />
                </button>
              </template>
            </FormInput>
            <FormInput label="Confirm New Password" :type="showConfirmPassword ? 'text' : 'password'" :icon="Lock" v-model="formData.confirmPassword" placeholder="Repeat new password" required :rightElement="true">
              <template #rightElement>
                <button type="button" @click="showConfirmPassword = !showConfirmPassword" class="text-gray-400 hover:text-gray-600">
                  <EyeOff v-if="showConfirmPassword" class="w-5 h-5" /><Eye v-else class="w-5 h-5" />
                </button>
              </template>
            </FormInput>
            <div class="flex gap-3 pt-2">
              <ActionButton @click="handlePasswordChange" variant="primary" :icon="Save" class="flex-1">Update Password</ActionButton>
              <ActionButton @click="() => { isChangingPassword = false; formData.currentPassword = ''; formData.newPassword = ''; formData.confirmPassword = ''; }" variant="secondary" class="flex-1">Cancel</ActionButton>
            </div>
          </div>
        </div>

      </div>
    </div>
  </PageContainer>

  <!-- Skeleton while profile loads -->
  <div v-else class="space-y-6 max-w-7xl mx-auto">
    <!-- Profile card skeleton -->
    <div class="bg-white border-2 border-gray-100 rounded-2xl shadow-lg overflow-hidden">
      <Skeleton height="7rem" class-name="rounded-none" />
      <div class="flex flex-col items-center -mt-8 pb-8 px-6 space-y-3">
        <Skeleton height="7rem" width="7rem" class-name="rounded-full" />
        <Skeleton height="1.5rem" width="40%" />
        <Skeleton height="1rem" width="30%" />
        <Skeleton height="2.5rem" width="12rem" />
      </div>
      <div class="px-8 pb-8 grid grid-cols-1 md:grid-cols-2 gap-4">
        <Skeleton v-for="i in 6" :key="i" height="4rem" />
      </div>
    </div>
    <!-- Additional cards skeleton -->
    <Skeleton height="10rem" />
    <Skeleton height="8rem" />
  </div>
</template>
