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
    <div class="space-y-8">
      <!-- Header with Notification Bell -->
      <div class="relative">
        <PageHeader
          title="My Profile"
          description="Manage your account information and settings"
          :icon="User"
        />
        
        <!-- Notification Bell Icon - Upper Right Corner -->
        <div class="absolute top-0 right-0 z-10">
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
          
          <!-- Notification Dropdown -->
          <template v-if="showNotifications">
            <!-- Backdrop -->
            <div 
              class="fixed inset-0 z-20" 
              @click="showNotifications = false"
            />
            
            <!-- Notification Panel -->
            <div class="absolute right-0 mt-2 w-96 max-h-[600px] bg-white rounded-xl shadow-2xl border-2 border-gray-200 overflow-hidden z-30">
              <!-- Header -->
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
              
              <!-- Notifications List -->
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
                          <h4 class="text-[#003399] font-bold text-sm">
                            {{ notif.title }}
                          </h4>
                          <span v-if="!notif.read" class="w-2 h-2 bg-red-500 rounded-full flex-shrink-0 mt-1.5" />
                        </div>
                        <p class="text-gray-700 text-sm mb-2">
                          {{ notif.message }}
                        </p>
                        <div class="text-xs text-gray-500 mb-2">
                          <p class="font-medium">From: {{ notif.from }}</p>
                          <p>{{ new Date(notif.createdAt).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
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
          </template>
        </div>
      </div>

      <!-- Profile Card -->
      <Card class="bg-white border-2 border-[#003399]/20 rounded-2xl shadow-lg">
        <!-- Blue banner + avatar (no overflow-hidden so avatar is not clipped) -->
        <div class="relative h-28 bg-gradient-to-r from-[#003399] to-[#0044CC] rounded-t-2xl">
          <!-- Avatar centred on the banner bottom edge -->
          <div class="absolute left-1/2 -translate-x-1/2 -bottom-14">
            <div class="relative w-28 h-28 rounded-full border-4 border-white shadow-xl overflow-hidden bg-[#003399]">
              <img v-if="profilePhoto" :src="profilePhoto" alt="Profile" class="w-full h-full object-cover" />
              <div v-else class="w-full h-full flex items-center justify-center">
                <User class="w-14 h-14 text-white" />
              </div>
              <!-- camera overlay in edit mode -->
              <button
                v-if="profileMode === 'edit'"
                @click="photoInput?.click()"
                class="absolute inset-0 bg-black/50 flex items-center justify-center transition-opacity"
              >
                <Camera class="w-8 h-8 text-white" />
              </button>
            </div>
          </div>
        </div>
        <input ref="photoInput" type="file" accept="image/*" class="hidden" @change="handlePhotoChange" />

        <!-- Avatar spacer + name -->
        <div class="flex flex-col items-center pt-16 pb-6 px-6">
          <h2 class="text-xl font-bold text-[#003399]">{{ student.fullName }}</h2>
          <p class="text-gray-500 text-sm">Grade {{ student.gradeLevel }} &bull; {{ student.section }}</p>
          <p class="text-gray-400 text-xs">{{ student.email }}</p>

          <!-- View / Edit toggle -->
          <div class="flex mt-4 rounded-xl overflow-hidden border-2 border-[#66CCFF]">
            <button
              @click="profileMode = 'view'"
              :class="['px-6 py-2 text-sm font-semibold transition-colors flex items-center gap-1.5', profileMode === 'view' ? 'bg-[#003399] text-white' : 'bg-white text-[#003399] hover:bg-[#F0F8FF]']"
            >
              <Eye class="w-4 h-4" /> View
            </button>
            <button
              @click="profileMode = 'edit'"
              :class="['px-6 py-2 text-sm font-semibold transition-colors flex items-center gap-1.5', profileMode === 'edit' ? 'bg-[#003399] text-white' : 'bg-white text-[#003399] hover:bg-[#F0F8FF]']"
            >
              <Edit2 class="w-4 h-4" /> Edit
            </button>
          </div>
        </div>

        <!-- VIEW mode -->
        <div v-if="profileMode === 'view'" class="px-8 pb-8 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div class="bg-[#F0F8FF] rounded-xl p-4">
            <p class="text-xs text-gray-400 mb-1">Student ID</p>
            <p class="font-semibold text-[#003399]">{{ student.studentId }}</p>
          </div>
          <div class="bg-[#F0F8FF] rounded-xl p-4">
            <p class="text-xs text-gray-400 mb-1">LRN</p>
            <p class="font-semibold text-[#003399]">{{ student.lrn || '—' }}</p>
          </div>
          <div class="bg-[#F0F8FF] rounded-xl p-4">
            <p class="text-xs text-gray-400 mb-1">Contact Number</p>
            <p class="font-semibold text-[#003399]">{{ student.contactNumber || '—' }}</p>
          </div>
          <div class="bg-[#F0F8FF] rounded-xl p-4">
            <p class="text-xs text-gray-400 mb-1">Religion</p>
            <p class="font-semibold text-[#003399]">{{ student.religion || '—' }}</p>
          </div>
          <div class="bg-[#F0F8FF] rounded-xl p-4">
            <p class="text-xs text-gray-400 mb-1">Age</p>
            <p class="font-semibold text-[#003399]">{{ student.age || '—' }}</p>
          </div>
          <div class="bg-[#F0F8FF] rounded-xl p-4">
            <p class="text-xs text-gray-400 mb-1">Section</p>
            <p class="font-semibold text-[#003399]">{{ student.currentSection || student.section || '—' }}</p>
          </div>
          <div class="md:col-span-2 bg-[#F0F8FF] rounded-xl p-4">
            <p class="text-xs text-gray-400 mb-1">Home Address</p>
            <p class="font-semibold text-[#003399]">{{ student.homeAddress || '—' }}</p>
          </div>
        </div>

        <!-- EDIT mode -->
        <div v-else class="px-8 pb-8 space-y-4">
          <div class="flex flex-col items-center gap-2 mb-2">
            <button
              @click="photoInput?.click()"
              class="flex items-center gap-2 px-5 py-2 text-sm bg-[#F0F8FF] text-[#003399] border-2 border-[#66CCFF] rounded-xl hover:bg-[#e0f0ff] transition-colors font-semibold"
            >
              <Upload class="w-4 h-4" />
              {{ profilePhoto ? 'Change Photo' : 'Upload Photo' }}
            </button>
            <p class="text-xs text-gray-400">Compressed automatically &bull; Max 5 MB</p>
          </div>
          <FormInput
            label="Contact Number"
            type="text"
            :icon="Phone"
            v-model="formData.contactNumber"
            placeholder="Enter your contact number"
          />
          <div class="flex justify-end pt-2">
            <ActionButton @click="handleUpdateProfile" variant="primary" :icon="Save">
              Save Changes
            </ActionButton>
          </div>
        </div>
      </Card>

      <!-- Teacher Recommendations Section -->
      <Card class="bg-white border-2 border-[#003399]/20 p-8 rounded-2xl shadow-lg">
        <div class="flex items-center gap-3 mb-6">
          <div class="w-10 h-10 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-lg flex items-center justify-center shadow-md">
            <FileText class="w-5 h-5 text-white" />
          </div>
          <h3 class="text-[#003399]">Teacher Recommendations</h3>
        </div>

        <div v-if="recommendations.length === 0" class="text-center py-8 bg-gray-50 rounded-lg border-2 border-dashed border-gray-200">
          <div class="bg-gray-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-3">
            <FileText class="w-8 h-8 text-gray-400" />
          </div>
          <p class="text-gray-500">No teacher recommendations yet</p>
          <p class="text-sm text-gray-400 mt-1">
            Teachers can recommend you for Student Council positions
          </p>
        </div>
        <div v-else class="mt-4 space-y-3">
          <div v-for="(rec, index) in recommendations" :key="rec.id" class="bg-gradient-to-r from-[#66CCFF]/10 to-[#FFCC33]/10 p-4 rounded-lg border-2 border-[#66CCFF]/30">
            <div class="flex items-start justify-between mb-3">
              <div class="flex items-start gap-3">
                <div class="bg-[#003399] text-white w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm">
                  {{ index + 1 }}
                </div>
                <div>
                  <p class="font-bold text-[#003399]">{{ rec.teacherName }}</p>
                </div>
              </div>
              <span v-if="rec.status === 'submitted'" class="inline-flex items-center gap-1 px-3 py-1 bg-blue-100 text-[#003399] rounded-full text-sm">
                <Clock class="w-3 h-3" />
                Submitted
              </span>
              <span v-else class="inline-flex items-center gap-1 px-3 py-1 bg-green-100 text-[#33AA33] rounded-full text-sm">
                <CheckCircle2 class="w-3 h-3" />
                Counted
              </span>
            </div>
            
            <p class="text-xs text-gray-500">
              Date: {{ new Date(rec.dateSubmitted).toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              }) }}
            </p>
          </div>
        </div>
      </Card>

      <!-- Account Status -->
      <Card class="bg-white border-2 border-[#003399]/20 p-8 rounded-2xl shadow-lg">
        <div class="flex items-center gap-3 mb-6">
          <div class="w-10 h-10 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-lg flex items-center justify-center shadow-md">
            <CheckCircle2 class="w-5 h-5 text-white" />
          </div>
          <h3 class="text-[#003399]">Account Status</h3>
        </div>
        
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div :class="['p-4 rounded-lg border-2', student.status === 'active' ? 'bg-[#E8F5E8] border-[#33AA33]' : 'bg-red-50 border-red-200']">
            <p class="text-sm text-slate-600 mb-1">Status</p>
            <p :class="[student.status === 'active' ? 'text-[#33AA33]' : 'text-red-700']">
              {{ student.status === 'active' ? 'Active' : 'Inactive' }}
            </p>
          </div>

          <div :class="['p-4 rounded-lg border-2', student.hasVoted ? 'bg-[#E8F5E8] border-[#33AA33]' : 'bg-gray-50 border-gray-200']">
            <p class="text-sm text-slate-600 mb-1">Voting Status</p>
            <p :class="[student.hasVoted ? 'text-[#33AA33]' : 'text-gray-700']">
              {{ student.hasVoted ? 'Voted' : 'Not Voted' }}
            </p>
          </div>

          <div :class="['p-4 rounded-lg border-2', student.isCandidate ? 'bg-[#FFCC33]/20 border-[#FFCC33]' : 'bg-gray-50 border-gray-200']">
            <p class="text-sm text-slate-600 mb-1">Candidate Status</p>
            <p :class="[student.isCandidate ? 'text-[#FFCC33]' : 'text-gray-700']">
              {{ student.isCandidate ? student.candidatePosition || 'Candidate' : 'Not a Candidate' }}
            </p>
          </div>
        </div>
      </Card>

      <!-- Login Credentials Info Card -->
      <Card class="bg-gradient-to-r from-[#66CCFF]/10 to-[#FFCC33]/10 border-2 border-[#66CCFF] p-6 rounded-2xl shadow-lg">
        <div class="flex items-start gap-4">
          <div class="w-12 h-12 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-lg flex items-center justify-center shadow-md flex-shrink-0">
            <Lock class="w-6 h-6 text-white" />
          </div>
          <div class="flex-1">
            <h3 class="text-[#003399] font-bold mb-2">Login Credentials</h3>
            <div class="space-y-2 text-sm text-gray-700">
              <p>
                <strong class="text-[#003399]">Student ID:</strong> <span class="font-mono bg-white px-2 py-1 rounded border border-[#66CCFF]">{{ student.studentId }}</span>
              </p>
              <p>
                <strong class="text-[#003399]">Default Password:</strong> <span class="font-mono bg-white px-2 py-1 rounded border border-[#66CCFF]">{{ student.studentId }}</span>
              </p>
              <div class="bg-white border-2 border-[#003399]/20 rounded-lg p-3 mt-3">
                <p class="text-xs text-gray-600">
                  <strong class="text-[#003399]">📌 Note:</strong> By default, your password is the same as your Student ID. 
                  You can change it below in the Security Settings section.
                </p>
              </div>
            </div>
          </div>
        </div>
      </Card>

      <!-- Security Settings Card -->
      <Card class="bg-white border-2 border-[#003399]/20 p-8 rounded-2xl shadow-lg">
        <div class="flex items-center gap-3 mb-6">
          <div class="w-10 h-10 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-lg flex items-center justify-center shadow-md">
            <Lock class="w-5 h-5 text-white" />
          </div>
          <h3 class="text-[#003399]">Security Settings</h3>
        </div>

        <div v-if="!isChangingPassword" class="text-center py-8 bg-gray-50 rounded-lg">
          <Lock class="w-12 h-12 text-gray-400 mx-auto mb-4" />
          <p class="text-gray-600 mb-4">Want to use a custom password?</p>
          <ActionButton
            @click="isChangingPassword = true"
            variant="primary"
            :icon="Lock"
          >
            Change Password
          </ActionButton>
        </div>
        <div v-else class="space-y-4">
          <FormInput
            label="Current Password"
            :type="showCurrentPassword ? 'text' : 'password'"
            :icon="Lock"
            v-model="formData.currentPassword"
            placeholder="Enter your current password"
            required
            :rightElement="true"
          >
            <template #rightElement>
              <button
                type="button"
                @click="showCurrentPassword = !showCurrentPassword"
                class="text-gray-400 hover:text-gray-600"
              >
                <EyeOff v-if="showCurrentPassword" class="w-5 h-5" />
                <Eye v-else class="w-5 h-5" />
              </button>
            </template>
          </FormInput>

          <FormInput
            label="New Password"
            :type="showNewPassword ? 'text' : 'password'"
            :icon="Lock"
            v-model="formData.newPassword"
            placeholder="Enter your new password (min 6 characters)"
            required
            helpText="Password must be at least 6 characters"
            :rightElement="true"
          >
            <template #rightElement>
              <button
                type="button"
                @click="showNewPassword = !showNewPassword"
                class="text-gray-400 hover:text-gray-600"
              >
                <EyeOff v-if="showNewPassword" class="w-5 h-5" />
                <Eye v-else class="w-5 h-5" />
              </button>
            </template>
          </FormInput>

          <FormInput
            label="Confirm New Password"
            :type="showConfirmPassword ? 'text' : 'password'"
            :icon="Lock"
            v-model="formData.confirmPassword"
            placeholder="Confirm your new password"
            required
            :rightElement="true"
          >
            <template #rightElement>
              <button
                type="button"
                @click="showConfirmPassword = !showConfirmPassword"
                class="text-gray-400 hover:text-gray-600"
              >
                <EyeOff v-if="showConfirmPassword" class="w-5 h-5" />
                <Eye v-else class="w-5 h-5" />
              </button>
            </template>
          </FormInput>

          <div class="flex gap-3 pt-4">
            <ActionButton
              @click="handlePasswordChange"
              variant="primary"
              :icon="Save"
              class="flex-1"
            >
              Update Password
            </ActionButton>
            <ActionButton
              @click="() => {
                isChangingPassword = false;
                formData.currentPassword = '';
                formData.newPassword = '';
                formData.confirmPassword = '';
              }"
              variant="secondary"
              class="flex-1"
            >
              Cancel
            </ActionButton>
          </div>
        </div>
      </Card>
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
