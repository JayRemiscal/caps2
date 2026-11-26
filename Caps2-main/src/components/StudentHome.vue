<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { Vote, Calendar, Trophy, Users, LogOut, X, User, AlertCircle, UserCheck, Eye, EyeOff, Edit2, Lock, Activity, Bell, ChevronRight, ArrowLeft, Save, Upload, Camera } from 'lucide-vue-next';
import { Card } from './ui/card';
import PageContainer from './ui/page-container.vue';
import PageHeader from './ui/page-header.vue';
import InfoCard from './ui/info-card.vue';
import SectionHeader from './ui/section-header.vue';
import ActionButton from './ui/action-button.vue';
import PartyListDisplay from './PartyListDisplay.vue';
import { electionService } from '../services/electionService';
import { candidateService } from '../services/candidateService';
import { studentService } from '../services/studentService';
import { authService } from '../services/authService';
import Skeleton from './ui/skeleton.vue';
import BaseModal from './common/BaseModal.vue';

interface ElectionConfig {
  status: 'pre-election' | 'voting' | 'post-election';
  preElectionStart: string;
  preElectionEnd: string;
  votingStart: string;
  votingEnd: string;
  postElectionStart: string;
  title: string;
  description: string;
}

interface Props {
  userName?: string;
  userEmail?: string;
  studentId?: string;
  userPhoto?: string;
}

const props = defineProps<Props>();
const emit = defineEmits<{
  (e: 'logout'): void
}>();

const electionConfig = ref<ElectionConfig | null>(null);
const showAccountSettings = ref(false);
const activeSettingsView = ref<'menu' | 'profile' | 'edit-profile' | 'change-password' | 'activity' | 'notifications'>('menu');
const currentPhase = ref<'pre-election' | 'voting' | 'post-election' | 'none'>('none');
const electionPhaseName = ref<string>('No Active Election');
const ballotPublished = ref(false);
const hasApprovedCandidates = ref(false);
const isLoading = ref(true);

const editName = ref('');
const currentPassword = ref('');
const newPassword = ref('');
const confirmPassword = ref('');
const showCurrentPw = ref(false);
const showNewPw = ref(false);
const showConfirmPw = ref(false);
const isSavingPassword = ref(false);
const profilePhoto = ref(props.userPhoto || '');
const isSavingPhoto = ref(false);
const photoInput = ref<HTMLInputElement | null>(null);

const openSettings = () => { activeSettingsView.value = 'menu'; showAccountSettings.value = true; };
const closeSettings = () => { showAccountSettings.value = false; activeSettingsView.value = 'menu'; };
const goBack = () => { activeSettingsView.value = 'menu'; };

const handlePhotoChange = (e: Event) => {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  if (file.size > 2 * 1024 * 1024) { alert('Photo must be under 2 MB'); return; }
  const reader = new FileReader();
  reader.onload = (ev) => { profilePhoto.value = ev.target?.result as string ?? ''; };
  reader.readAsDataURL(file);
};

const handleSaveProfile = async () => {
  if (!props.studentId) { alert('Student ID not found'); return; }
  if (isSavingPhoto.value) return;
  isSavingPhoto.value = true;
  try {
    const student = await studentService.getById(props.studentId);
    if (!student) throw new Error('Student not found');
    await studentService.update(student.id, {
      ...(editName.value.trim() ? { fullName: editName.value.trim() } : {}),
      profilePhoto: profilePhoto.value || undefined,
    });
    // Sync candidate tables
    try {
      const { supabase } = await import('../lib/supabase');
      await Promise.all([
        supabase.from('candidates').update({ photo_url: profilePhoto.value || null }).eq('student_id', props.studentId),
        supabase.from('candidacy_applications').update({ photo_url: profilePhoto.value || null }).eq('student_id', props.studentId),
      ]);
      const { candidateService } = await import('../services/candidateService');
      candidateService.invalidateCache();
    } catch {}

    alert('Profile saved!');
    window.dispatchEvent(new Event('studentsUpdated'));
    window.dispatchEvent(new Event('candidatesUpdated'));
    goBack();
  } catch (err) {
    console.error(err);
    alert('Failed to save profile.');
  } finally {
    isSavingPhoto.value = false;
  }
};

const handleChangePassword = async () => {
  if (!props.studentId) { alert('Student ID not found'); return; }
  if (!currentPassword.value.trim()) { alert('Please enter your current password.'); return; }
  if (!newPassword.value.trim()) { alert('Please enter a new password.'); return; }
  if (newPassword.value !== confirmPassword.value) { alert('New passwords do not match.'); return; }
  if (isSavingPassword.value) return;
  isSavingPassword.value = true;
  try {
    await authService.updateStudentPassword(props.studentId, currentPassword.value, newPassword.value);
    alert('Password updated successfully!');
    currentPassword.value = '';
    newPassword.value = '';
    confirmPassword.value = '';
    goBack();
  } catch (err: any) {
    alert(err.message ?? 'Failed to update password.');
  } finally {
    isSavingPassword.value = false;
  }
};

const loadData = async () => {
  try {
    const config = await electionService.getConfig(true);
    if (!config) {
      currentPhase.value = 'none';
      ballotPublished.value = false;
      electionConfig.value = null;
      electionPhaseName.value = 'No Active Election';
      isLoading.value = false;
      return;
    }

    ballotPublished.value = config.ballotPublished;

    // Map to local interface
    electionConfig.value = {
      status: 'pre-election',
      preElectionStart: config.preElectionStart,
      preElectionEnd: config.preElectionEnd,
      votingStart: config.votingStart,
      votingEnd: config.votingEnd,
      postElectionStart: config.postElectionStart,
      title: config.electionName,
      description: config.description ?? '',
    };

    // Calculate phase using centralized electionService
    const phaseName = electionService.getElectionPhase(config);
    electionPhaseName.value = phaseName;

    if (phaseName === 'Filing of Candidacy') {
      currentPhase.value = 'pre-election';
    } else if (phaseName === 'Voting') {
      currentPhase.value = 'voting';
    } else if (phaseName === 'Result' || phaseName.startsWith('Result')) {
      currentPhase.value = 'post-election';
    } else {
      currentPhase.value = 'none';
    }
  } catch (e) {
    console.error('Failed to load election config:', e);
    currentPhase.value = 'none';
    electionPhaseName.value = 'No Active Election';
    electionConfig.value = null;
  }

  try {
    const candidates = await candidateService.getAllCandidates();
    const approved = candidates.filter(c => c.status === 'approved');
    hasApprovedCandidates.value = approved.length > 0;
  } catch (e) {
    console.error('Failed to load candidates:', e);
    hasApprovedCandidates.value = false;
  } finally {
    isLoading.value = false;
  }
};

onMounted(async () => {
  loadData();
  window.addEventListener('ballotSetupChanged', loadData);
  window.addEventListener('candidatesUpdated', loadData);

  // Load saved profile photo — only if not already provided via prop
  if (props.studentId && !profilePhoto.value) {
    try {
      const student = await studentService.getById(props.studentId);
      if (student?.profilePhoto) profilePhoto.value = student.profilePhoto;
    } catch { /* ignore */ }
  }

  const interval = setInterval(loadData, 60000);
  onUnmounted(() => {
    window.removeEventListener('ballotSetupChanged', loadData);
    window.removeEventListener('candidatesUpdated', loadData);
    clearInterval(interval);
  });
});

const getPhaseInfo = () => {
  if (isLoading.value) {
    return { 
      title: 'Election Information', 
      description: 'Loading election details...', 
      icon: Users, 
      variant: 'neutral' as const
    };
  }

  if (!electionConfig.value || electionPhaseName.value === 'No Active Election') {
    return {
      title: 'No Active Election',
      description: 'There is currently no active election scheduled. Please check back later.',
      icon: AlertCircle,
      variant: 'neutral' as const
    };
  }

  switch (electionPhaseName.value) {
    case 'Filing of Candidacy':
      return {
        title: 'Filing of Candidacy',
        description: 'Students can apply as candidates during this period.',
        icon: Users,
        variant: 'warning' as const
      };
    case 'Voting':
      return {
        title: 'Voting',
        description: 'Cast your vote now! The election is officially in progress.',
        icon: Vote,
        variant: 'info' as const
      };
    case 'Result':
    case 'Result (Ended - Ready to Archive)':
      return {
        title: 'Result',
        description: 'Election has concluded. View the official results.',
        icon: Trophy,
        variant: 'success' as const
      };
    case 'Election Not Started':
      return {
        title: 'Election Not Started',
        description: 'The election schedule has been set but has not started yet. Please check the timeline below.',
        icon: Calendar,
        variant: 'neutral' as const
      };
    case 'Between Phases':
      return {
        title: 'Between Election Phases',
        description: 'The current phase has concluded. The next phase will begin according to the election schedule.',
        icon: AlertCircle,
        variant: 'neutral' as const
      };
    default:
      return {
        title: 'No Active Election',
        description: 'There is currently no active election. Please check back later.',
        icon: AlertCircle,
        variant: 'neutral' as const
      };
  }
};
</script>

<template>
  <PageContainer>
    <div class="space-y-8">

      <!-- Skeleton loading -->
      <template v-if="isLoading">
        <div class="space-y-3">
          <Skeleton height="2.5rem" width="40%" />
          <Skeleton height="1rem" width="60%" />
        </div>
        <Skeleton height="6rem" />
        <Skeleton height="12rem" />
        <Skeleton height="10rem" />
      </template>

      <!-- Actual content -->
      <template v-else>
      <!-- Election Status Card -->

      <!-- Election Status Card -->
      <InfoCard
        :title="getPhaseInfo().title"
        :variant="getPhaseInfo().variant"
        :icon="getPhaseInfo().icon"
      >
        <p>{{ getPhaseInfo().description }}</p>
      </InfoCard>

      <!-- Timeline Card -->
      <div v-if="electionConfig">
        <SectionHeader
          title="Election Timeline"
          :icon="Calendar"
          variant="compact"
        />
        <Card class="bg-white border-2 border-[#003399]/20 p-4 sm:p-8 rounded-2xl shadow-lg overflow-hidden">
          <div class="space-y-4">
            <!-- Election Title -->
            <div v-if="electionConfig.title" class="mb-6 pb-4 border-b-2 border-[#66CCFF]/30 overflow-hidden">
              <h3 class="text-lg sm:text-2xl font-bold text-[#003399] text-center break-words break-all [overflow-wrap:anywhere]">{{ electionConfig.title }}</h3>
              <p v-if="electionConfig.description" class="text-sm text-gray-600 text-center mt-2 break-words break-all [overflow-wrap:anywhere]">{{ electionConfig.description }}</p>
            </div>
            
            <div
              v-if="electionConfig.preElectionStart && electionConfig.preElectionEnd"
              :class="[
                'flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 py-3 px-4 rounded-lg border transition-all',
                currentPhase === 'pre-election'
                  ? 'bg-amber-50 border-amber-400 shadow-sm'
                  : 'bg-gradient-to-r from-[#F0F8FF] to-white border-[#66CCFF]/30'
              ]"
            >
              <div class="flex items-center gap-2">
                <span :class="currentPhase === 'pre-election' ? 'text-amber-800 font-semibold text-sm' : 'text-gray-700 text-sm'">Filing of Candidacy:</span>
                <span v-if="currentPhase === 'pre-election'" class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-amber-400 text-white animate-pulse"></span>
              </div>
              <span :class="['text-sm', currentPhase === 'pre-election' ? 'text-amber-700 font-semibold' : 'text-[#003399]']">
                {{ new Date(electionConfig.preElectionStart).toLocaleDateString() }} – {{ new Date(electionConfig.preElectionEnd).toLocaleDateString() }}
              </span>
            </div>
            <div
              v-if="electionConfig.votingStart && electionConfig.votingEnd"
              :class="[
                'flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 py-3 px-4 rounded-lg border transition-all',
                currentPhase === 'voting'
                  ? 'bg-indigo-50 border-indigo-400 shadow-sm'
                  : 'bg-gradient-to-r from-[#F0F8FF] to-white border-[#66CCFF]/30'
              ]"
            >
              <div class="flex items-center gap-2">
                <span :class="currentPhase === 'voting' ? 'text-indigo-800 font-semibold text-sm' : 'text-gray-700 text-sm'">Voting Process:</span>
                <span v-if="currentPhase === 'voting'" class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-indigo-500 text-white animate-pulse"></span>
              </div>
              <span :class="['text-sm', currentPhase === 'voting' ? 'text-indigo-700 font-semibold' : 'text-[#003399]']">
                {{ new Date(electionConfig.votingStart).toLocaleDateString() }} – {{ new Date(electionConfig.votingEnd).toLocaleDateString() }}
              </span>
            </div>
            <div
              v-if="electionConfig.postElectionStart"
              :class="[
                'flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 py-3 px-4 rounded-lg border transition-all',
                currentPhase === 'post-election'
                  ? 'bg-green-50 border-green-400 shadow-sm'
                  : 'bg-gradient-to-r from-[#F0F8FF] to-white border-[#66CCFF]/30'
              ]"
            >
              <div class="flex items-center gap-2">
                <span :class="currentPhase === 'post-election' ? 'text-green-800 font-semibold text-sm' : 'text-gray-700 text-sm'">Results Announcement:</span>
                <span v-if="currentPhase === 'post-election'" class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-green-500 text-white animate-pulse"></span>
              </div>
              <span :class="['text-sm', currentPhase === 'post-election' ? 'text-green-700 font-semibold' : 'text-[#003399]']">
                {{ new Date(electionConfig.postElectionStart).toLocaleDateString() }}
              </span>
            </div>
          </div>
        </Card>
      </div>

      <!-- Election Parties and Candidates -->
      <div v-if="hasApprovedCandidates">
        <SectionHeader
          title="Election Parties & Candidates"
          :icon="UserCheck"
          variant="compact"
        />
        <PartyListDisplay :showOnlyApproved="true" />
      </div>
      </template>
    </div>

    <!-- Account Settings Modal -->
    <BaseModal v-model:open="showAccountSettings" @close="closeSettings" maxWidth="md">
        <!-- Header -->
        <div class="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-[#003399] to-[#0044CC] rounded-t-2xl">
          <div class="flex items-center gap-2">
            <button v-if="activeSettingsView !== 'menu'" @click="goBack()" class="p-1.5 hover:bg-white/20 rounded-lg transition-colors mr-1">
              <ArrowLeft class="w-4 h-4 text-white" />
            </button>
            <h3 class="text-white text-lg font-bold">
              {{ activeSettingsView === 'menu' ? 'Account Settings' :
                 activeSettingsView === 'profile' ? 'View Profile' :
                 activeSettingsView === 'edit-profile' ? 'Edit Profile' :
                 activeSettingsView === 'change-password' ? 'Change Password' :
                 activeSettingsView === 'activity' ? 'Activity Logs' : 'Notification Settings' }}
            </h3>
          </div>
          <button @click="closeSettings()" class="p-2 hover:bg-white/20 rounded-lg transition-colors">
            <X class="w-5 h-5 text-white" />
          </button>
        </div>

        <!-- MAIN MENU -->
        <div v-if="activeSettingsView === 'menu'" class="p-4">
          <div class="flex items-center gap-4 px-3 py-4 mb-2">
            <div class="w-14 h-14 rounded-full overflow-hidden flex-shrink-0 border-2 border-[#66CCFF] shadow">
              <img v-if="profilePhoto" :src="profilePhoto" alt="Profile" class="w-full h-full object-cover" />
              <div v-else class="w-full h-full bg-gradient-to-br from-[#003399] to-[#0044CC] flex items-center justify-center">
                <User class="w-7 h-7 text-white" />
              </div>
            </div>
            <div>
              <p class="text-[#003399] font-bold text-base">{{ userName }}</p>
              <p class="text-sm text-gray-500">Student Voter</p>
              <p v-if="userEmail" class="text-xs text-gray-400">{{ userEmail }}</p>
            </div>
          </div>
          <div class="space-y-1">
            <button @click="activeSettingsView = 'profile'" class="w-full flex items-center justify-between px-4 py-3 rounded-xl hover:bg-[#F0F8FF] transition-colors group">
              <div class="flex items-center gap-3">
                <div class="w-9 h-9 bg-blue-50 rounded-lg flex items-center justify-center group-hover:bg-blue-100 transition-colors">
                  <Eye class="w-4 h-4 text-[#003399]" />
                </div>
                <span class="text-gray-700 font-medium">View Profile</span>
              </div>
              <ChevronRight class="w-4 h-4 text-gray-400" />
            </button>
            <button @click="editName = userName || ''; activeSettingsView = 'edit-profile'" class="w-full flex items-center justify-between px-4 py-3 rounded-xl hover:bg-[#F0F8FF] transition-colors group">
              <div class="flex items-center gap-3">
                <div class="w-9 h-9 bg-green-50 rounded-lg flex items-center justify-center group-hover:bg-green-100 transition-colors">
                  <Edit2 class="w-4 h-4 text-green-600" />
                </div>
                <span class="text-gray-700 font-medium">Edit Profile / Name</span>
              </div>
              <ChevronRight class="w-4 h-4 text-gray-400" />
            </button>
            <button @click="currentPassword = ''; newPassword = ''; confirmPassword = ''; activeSettingsView = 'change-password'" class="w-full flex items-center justify-between px-4 py-3 rounded-xl hover:bg-[#F0F8FF] transition-colors group">
              <div class="flex items-center gap-3">
                <div class="w-9 h-9 bg-yellow-50 rounded-lg flex items-center justify-center group-hover:bg-yellow-100 transition-colors">
                  <Lock class="w-4 h-4 text-yellow-600" />
                </div>
                <span class="text-gray-700 font-medium">Change Password</span>
              </div>
              <ChevronRight class="w-4 h-4 text-gray-400" />
            </button>
            <button @click="activeSettingsView = 'activity'" class="w-full flex items-center justify-between px-4 py-3 rounded-xl hover:bg-[#F0F8FF] transition-colors group">
              <div class="flex items-center gap-3">
                <div class="w-9 h-9 bg-purple-50 rounded-lg flex items-center justify-center group-hover:bg-purple-100 transition-colors">
                  <Activity class="w-4 h-4 text-purple-600" />
                </div>
                <span class="text-gray-700 font-medium">Activity Logs</span>
              </div>
              <ChevronRight class="w-4 h-4 text-gray-400" />
            </button>
            <button @click="activeSettingsView = 'notifications'" class="w-full flex items-center justify-between px-4 py-3 rounded-xl hover:bg-[#F0F8FF] transition-colors group">
              <div class="flex items-center gap-3">
                <div class="w-9 h-9 bg-orange-50 rounded-lg flex items-center justify-center group-hover:bg-orange-100 transition-colors">
                  <Bell class="w-4 h-4 text-orange-500" />
                </div>
                <span class="text-gray-700 font-medium">Notification Settings</span>
              </div>
              <ChevronRight class="w-4 h-4 text-gray-400" />
            </button>
            <div class="pt-2 border-t border-gray-100 mt-2">
              <button @click="emit('logout')" class="w-full flex items-center justify-between px-4 py-3 rounded-xl hover:bg-red-50 transition-colors group">
                <div class="flex items-center gap-3">
                  <div class="w-9 h-9 bg-red-50 rounded-lg flex items-center justify-center group-hover:bg-red-100 transition-colors">
                    <LogOut class="w-4 h-4 text-red-500" />
                  </div>
                  <span class="text-red-600 font-medium">Sign Out</span>
                </div>
              </button>
            </div>
          </div>
        </div>

        <!-- VIEW PROFILE -->
        <div v-else-if="activeSettingsView === 'profile'" class="p-6 space-y-4">
          <div class="flex justify-center">
            <div class="w-24 h-24 rounded-full overflow-hidden border-4 border-[#66CCFF] shadow-lg">
              <img v-if="profilePhoto" :src="profilePhoto" alt="Profile" class="w-full h-full object-cover" />
              <div v-else class="w-full h-full bg-gradient-to-br from-[#003399] to-[#0044CC] flex items-center justify-center">
                <User class="w-12 h-12 text-white" />
              </div>
            </div>
          </div>
          <div class="space-y-3">
            <div class="bg-gray-50 rounded-xl px-4 py-3">
              <p class="text-xs text-gray-400 mb-1">Full Name</p>
              <p class="text-gray-800 font-semibold">{{ userName }}</p>
            </div>
            <div class="bg-gray-50 rounded-xl px-4 py-3">
              <p class="text-xs text-gray-400 mb-1">Role</p>
              <p class="text-gray-800 font-semibold">Student Voter</p>
            </div>
            <div v-if="userEmail" class="bg-gray-50 rounded-xl px-4 py-3">
              <p class="text-xs text-gray-400 mb-1">Email Address</p>
              <p class="text-gray-800 font-semibold">{{ userEmail }}</p>
            </div>
          </div>
        </div>

        <!-- EDIT PROFILE -->
        <div v-else-if="activeSettingsView === 'edit-profile'" class="p-6 space-y-4">
          <div class="flex flex-col items-center gap-3">
            <div class="relative w-24 h-24 rounded-full overflow-hidden border-4 border-[#66CCFF] shadow-lg">
              <img v-if="profilePhoto" :src="profilePhoto" alt="Profile" class="w-full h-full object-cover" />
              <div v-else class="w-full h-full bg-gradient-to-br from-[#003399] to-[#0044CC] flex items-center justify-center">
                <User class="w-12 h-12 text-white" />
              </div>
              <button @click="photoInput?.click()" class="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity rounded-full">
                <Camera class="w-7 h-7 text-white" />
              </button>
            </div>
            <input ref="photoInput" type="file" accept="image/*" class="hidden" @change="handlePhotoChange" />
            <button @click="photoInput?.click()" class="flex items-center gap-2 px-4 py-2 text-sm bg-[#F0F8FF] text-[#003399] border-2 border-[#66CCFF] rounded-xl hover:bg-[#e0f0ff] transition-colors font-semibold">
              <Upload class="w-4 h-4" />
              {{ profilePhoto ? 'Change Photo' : 'Upload Photo' }}
            </button>
            <p class="text-xs text-gray-400">Max 2 MB · JPG, PNG, or WEBP</p>
          </div>
          <div class="space-y-3">
            <div>
              <label class="text-sm font-medium text-gray-600 mb-1 block">Display Name</label>
              <input v-model="editName" type="text" class="w-full border-2 border-[#66CCFF] focus:border-[#003399] rounded-xl px-4 py-3 outline-none transition-colors" placeholder="Enter your name" />
            </div>
            <div v-if="userEmail">
              <label class="text-sm font-medium text-gray-600 mb-1 block">Email Address</label>
              <input :value="userEmail" disabled type="text" class="w-full border-2 border-gray-200 rounded-xl px-4 py-3 outline-none bg-gray-50 text-gray-400 cursor-not-allowed" />
              <p class="text-xs text-gray-400 mt-1">Email cannot be changed here</p>
            </div>
          </div>
          <button @click="handleSaveProfile" :disabled="isSavingPhoto" class="w-full flex items-center justify-center gap-2 px-4 py-3 bg-[#003399] text-white rounded-xl hover:bg-[#002266] transition-colors font-semibold disabled:opacity-60 disabled:cursor-not-allowed">
            <Save class="w-4 h-4" />
            {{ isSavingPhoto ? 'Saving...' : 'Save Changes' }}
          </button>
        </div>

        <!-- CHANGE PASSWORD -->
        <div v-else-if="activeSettingsView === 'change-password'" class="p-6 space-y-4">
          <div class="space-y-3">
            <div>
              <label class="text-sm font-medium text-gray-600 mb-1 block">Current Password</label>
              <div class="relative">
                <input v-model="currentPassword" :type="showCurrentPw ? 'text' : 'password'" class="w-full border-2 border-[#66CCFF] focus:border-[#003399] rounded-xl px-4 py-3 outline-none transition-colors pr-12" placeholder="Enter current password" />
                <button @click="showCurrentPw = !showCurrentPw" class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"><Eye class="w-4 h-4" /></button>
              </div>
            </div>
            <div>
              <label class="text-sm font-medium text-gray-600 mb-1 block">New Password</label>
              <div class="relative">
                <input v-model="newPassword" :type="showNewPw ? 'text' : 'password'" class="w-full border-2 border-[#66CCFF] focus:border-[#003399] rounded-xl px-4 py-3 outline-none transition-colors pr-12" placeholder="Enter new password" />
                <button @click="showNewPw = !showNewPw" class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"><Eye class="w-4 h-4" /></button>
              </div>
            </div>
            <div>
              <label class="text-sm font-medium text-gray-600 mb-1 block">Confirm New Password</label>
              <div class="relative">
                <input v-model="confirmPassword" :type="showConfirmPw ? 'text' : 'password'" class="w-full border-2 border-[#66CCFF] focus:border-[#003399] rounded-xl px-4 py-3 outline-none transition-colors pr-12" placeholder="Confirm new password" />
                <button @click="showConfirmPw = !showConfirmPw" class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  <EyeOff v-if="showConfirmPw" class="w-4 h-4" />
                  <Eye v-else class="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
          <button @click="handleChangePassword" :disabled="isSavingPassword" class="w-full flex items-center justify-center gap-2 px-4 py-3 bg-[#003399] text-white rounded-xl hover:bg-[#002266] transition-colors font-semibold disabled:opacity-60 disabled:cursor-not-allowed">
            <Lock class="w-4 h-4" />
            {{ isSavingPassword ? 'Updating...' : 'Update Password' }}
          </button>
        </div>

        <!-- ACTIVITY LOGS -->
        <div v-else-if="activeSettingsView === 'activity'" class="p-6">
          <div class="space-y-3">
            <div class="flex items-start gap-3 p-3 bg-gray-50 rounded-xl">
              <div class="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                <LogOut class="w-4 h-4 text-blue-600" />
              </div>
              <div>
                <p class="text-sm font-medium text-gray-700">Logged in</p>
                <p class="text-xs text-gray-400">Today, {{ new Date().toLocaleTimeString() }}</p>
              </div>
            </div>
            <div class="text-center py-8 text-gray-400">
              <Activity class="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p class="text-sm">Full activity history coming soon</p>
            </div>
          </div>
        </div>

        <!-- NOTIFICATION SETTINGS -->
        <div v-else-if="activeSettingsView === 'notifications'" class="p-6 space-y-4">
          <div class="space-y-3">
            <div class="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
              <div>
                <p class="text-sm font-medium text-gray-700">Election Notifications</p>
                <p class="text-xs text-gray-400">Voting reminders and updates</p>
              </div>
              <div class="w-11 h-6 bg-[#003399] rounded-full relative cursor-pointer">
                <div class="w-5 h-5 bg-white rounded-full absolute right-0.5 top-0.5 shadow"></div>
              </div>
            </div>
            <div class="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
              <div>
                <p class="text-sm font-medium text-gray-700">Result Announcements</p>
                <p class="text-xs text-gray-400">Get notified when results are out</p>
              </div>
              <div class="w-11 h-6 bg-[#003399] rounded-full relative cursor-pointer">
                <div class="w-5 h-5 bg-white rounded-full absolute right-0.5 top-0.5 shadow"></div>
              </div>
            </div>
            <div class="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
              <div>
                <p class="text-sm font-medium text-gray-700">Candidacy Updates</p>
                <p class="text-xs text-gray-400">New candidates and party news</p>
              </div>
              <div class="w-11 h-6 bg-gray-300 rounded-full relative cursor-pointer">
                <div class="w-5 h-5 bg-white rounded-full absolute left-0.5 top-0.5 shadow"></div>
              </div>
            </div>
          </div>
        </div>

    </BaseModal>
  </PageContainer>
</template>
