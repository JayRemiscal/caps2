<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import {
  Vote,
  Calendar,
  Trophy,
  Users,
  LogOut,
  X,
  User,
  AlertCircle,
  UserCheck,
  Eye,
  EyeOff,
  Edit2,
  Lock,
  Activity,
  Bell,
  ChevronRight,
  ArrowLeft,
  Save,
  Upload,
  Camera
} from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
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
  (e: 'logout'): void;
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
  <div class="sh-root">
    <!-- 30% Opacity School Seal Watermark matching LandingPage -->
    <div class="sh-watermark-sticky" aria-hidden="true">
      <div class="sh-watermark-frame">
        <img :src="mmaLogo" alt="" />
      </div>
    </div>

    <div class="sh-inner">
      <!-- Skeleton loading -->
      <template v-if="isLoading">
        <div class="sh-skel-head">
          <Skeleton height="2.25rem" width="16rem" />
          <Skeleton height="1rem" width="24rem" />
        </div>
        <Skeleton height="6rem" />
        <Skeleton height="14rem" />
        <Skeleton height="12rem" />
      </template>

      <!-- Main content -->
      <template v-else>
        <!-- Current Election Phase Banner -->
        <section
          :class="['sh-status-banner', `sh-status-banner--${getPhaseInfo().variant}`]"
          role="status"
          aria-live="polite"
        >
          <span :class="['sh-status-ico', `sh-status-ico--${getPhaseInfo().variant}`]" aria-hidden="true">
            <component :is="getPhaseInfo().icon" />
          </span>
          <div class="min-w-0 flex-1">
            <div class="sh-status-title-row">
              <h1>{{ getPhaseInfo().title }}</h1>
              <span :class="['sh-phase-pill', `sh-phase-pill--${getPhaseInfo().variant}`]">
                {{ electionPhaseName }}
              </span>
            </div>
            <p class="sh-status-desc">{{ getPhaseInfo().description }}</p>
          </div>
        </section>

        <!-- Election Timeline Card -->
        <section v-if="electionConfig" class="sh-card" aria-labelledby="sh-timeline-heading">
          <header class="sh-card-head">
            <div class="sh-head-left">
              <span class="ico ico--gold" aria-hidden="true"><Calendar /></span>
              <div>
                <h2 id="sh-timeline-heading">Election Timeline</h2>
                <p class="sh-sub">Official phases and schedule for the current student council election</p>
              </div>
            </div>
          </header>

          <div class="sh-card-body">
            <div v-if="electionConfig.title" class="sh-election-banner">
              <h3>{{ electionConfig.title }}</h3>
              <p v-if="electionConfig.description">{{ electionConfig.description }}</p>
            </div>

            <div class="sh-timeline-list">
              <div
                v-if="electionConfig.preElectionStart && electionConfig.preElectionEnd"
                :class="['sh-phase-row', { 'sh-phase-row--amber': currentPhase === 'pre-election' }]"
              >
                <div class="sh-phase-left">
                  <span class="sh-phase-name">Filing of Candidacy</span>
                  <span v-if="currentPhase === 'pre-election'" class="sh-active-tag sh-active-tag--amber">
                    <i aria-hidden="true"></i> Active Now
                  </span>
                </div>
                <span class="sh-phase-date">
                  {{ new Date(electionConfig.preElectionStart).toLocaleDateString() }} – {{ new Date(electionConfig.preElectionEnd).toLocaleDateString() }}
                </span>
              </div>

              <div
                v-if="electionConfig.votingStart && electionConfig.votingEnd"
                :class="['sh-phase-row', { 'sh-phase-row--blue': currentPhase === 'voting' }]"
              >
                <div class="sh-phase-left">
                  <span class="sh-phase-name">Voting Process</span>
                  <span v-if="currentPhase === 'voting'" class="sh-active-tag sh-active-tag--blue">
                    <i aria-hidden="true"></i> Active Now
                  </span>
                </div>
                <span class="sh-phase-date">
                  {{ new Date(electionConfig.votingStart).toLocaleDateString() }} – {{ new Date(electionConfig.votingEnd).toLocaleDateString() }}
                </span>
              </div>

              <div
                v-if="electionConfig.postElectionStart"
                :class="['sh-phase-row', { 'sh-phase-row--green': currentPhase === 'post-election' }]"
              >
                <div class="sh-phase-left">
                  <span class="sh-phase-name">Results Announcement</span>
                  <span v-if="currentPhase === 'post-election'" class="sh-active-tag sh-active-tag--green">
                    <i aria-hidden="true"></i> Active Now
                  </span>
                </div>
                <span class="sh-phase-date">
                  {{ new Date(electionConfig.postElectionStart).toLocaleDateString() }}
                </span>
              </div>
            </div>
          </div>
        </section>

        <!-- Election Parties and Candidates -->
        <section v-if="hasApprovedCandidates" class="sh-section" aria-labelledby="sh-parties-heading">
          <div class="sh-section-head">
            <span class="ico ico--blue ico--sm" aria-hidden="true"><UserCheck /></span>
            <div>
              <h2 id="sh-parties-heading">Election Parties & Candidates</h2>
              <p class="sh-sub">Approved party slates and official nominees running for office</p>
            </div>
          </div>

          <div class="party-wrap">
            <PartyListDisplay :showOnlyApproved="true" />
          </div>
        </section>
      </template>
    </div>

    <!-- Account Settings Modal -->
    <BaseModal v-model:open="showAccountSettings" @close="closeSettings" maxWidth="md">
      <template #header>
        <div class="sh-modal-head">
          <div class="sh-modal-head-left">
            <button
              v-if="activeSettingsView !== 'menu'"
              type="button"
              @click="goBack()"
              aria-label="Back to settings menu"
              class="sh-modal-back"
            >
              <ArrowLeft aria-hidden="true" />
            </button>
            <div>
              <h2>
                {{ activeSettingsView === 'menu' ? 'Account Settings' :
                   activeSettingsView === 'profile' ? 'View Profile' :
                   activeSettingsView === 'edit-profile' ? 'Edit Profile' :
                   activeSettingsView === 'change-password' ? 'Change Password' :
                   activeSettingsView === 'activity' ? 'Activity Logs' : 'Notification Settings' }}
              </h2>
            </div>
          </div>
          <button type="button" @click="closeSettings()" aria-label="Close modal" class="sh-modal-close">
            <X aria-hidden="true" />
          </button>
        </div>
      </template>

      <template #default>
        <!-- MAIN MENU -->
        <div v-if="activeSettingsView === 'menu'" class="sh-modal-body">
          <div class="sh-modal-profile">
            <div class="sh-modal-avatar">
              <img v-if="profilePhoto" :src="profilePhoto" alt="Profile" />
              <span v-else aria-hidden="true"><User /></span>
            </div>
            <div class="min-w-0">
              <p class="sh-modal-pname">{{ userName }}</p>
              <p class="sh-modal-prole">Student Voter</p>
              <p v-if="userEmail" class="sh-modal-pemail">{{ userEmail }}</p>
            </div>
          </div>

          <div class="sh-menu-list">
            <button type="button" @click="activeSettingsView = 'profile'" class="sh-menu-item">
              <span class="sh-menu-left">
                <span class="sh-menu-ico sh-menu-ico--blue" aria-hidden="true"><Eye /></span>
                <span>View Profile</span>
              </span>
              <ChevronRight class="sh-menu-arrow" aria-hidden="true" />
            </button>

            <button type="button" @click="editName = userName || ''; activeSettingsView = 'edit-profile'" class="sh-menu-item">
              <span class="sh-menu-left">
                <span class="sh-menu-ico sh-menu-ico--green" aria-hidden="true"><Edit2 /></span>
                <span>Edit Profile / Name</span>
              </span>
              <ChevronRight class="sh-menu-arrow" aria-hidden="true" />
            </button>

            <button type="button" @click="currentPassword = ''; newPassword = ''; confirmPassword = ''; activeSettingsView = 'change-password'" class="sh-menu-item">
              <span class="sh-menu-left">
                <span class="sh-menu-ico sh-menu-ico--amber" aria-hidden="true"><Lock /></span>
                <span>Change Password</span>
              </span>
              <ChevronRight class="sh-menu-arrow" aria-hidden="true" />
            </button>

            <button type="button" @click="activeSettingsView = 'activity'" class="sh-menu-item">
              <span class="sh-menu-left">
                <span class="sh-menu-ico sh-menu-ico--blue" aria-hidden="true"><Activity /></span>
                <span>Activity Logs</span>
              </span>
              <ChevronRight class="sh-menu-arrow" aria-hidden="true" />
            </button>

            <button type="button" @click="activeSettingsView = 'notifications'" class="sh-menu-item">
              <span class="sh-menu-left">
                <span class="sh-menu-ico sh-menu-ico--amber" aria-hidden="true"><Bell /></span>
                <span>Notification Settings</span>
              </span>
              <ChevronRight class="sh-menu-arrow" aria-hidden="true" />
            </button>

            <div class="sh-menu-sep">
              <button type="button" @click="emit('logout')" class="sh-menu-item sh-menu-item--danger">
                <span class="sh-menu-left">
                  <span class="sh-menu-ico sh-menu-ico--red" aria-hidden="true"><LogOut /></span>
                  <span>Sign Out</span>
                </span>
              </button>
            </div>
          </div>
        </div>

        <!-- VIEW PROFILE -->
        <div v-else-if="activeSettingsView === 'profile'" class="sh-modal-body">
          <div class="sh-modal-center-avatar">
            <img v-if="profilePhoto" :src="profilePhoto" alt="Profile" />
            <span v-else aria-hidden="true"><User /></span>
          </div>
          <div class="sh-kv-list">
            <div class="sh-kv-item">
              <span>Full Name</span>
              <b>{{ userName }}</b>
            </div>
            <div class="sh-kv-item">
              <span>Role</span>
              <b>Student Voter</b>
            </div>
            <div v-if="userEmail" class="sh-kv-item">
              <span>Email Address</span>
              <b>{{ userEmail }}</b>
            </div>
          </div>
        </div>

        <!-- EDIT PROFILE -->
        <div v-else-if="activeSettingsView === 'edit-profile'" class="sh-modal-body">
          <div class="sh-photo-upload">
            <div class="sh-modal-center-avatar sh-modal-center-avatar--edit">
              <img v-if="profilePhoto" :src="profilePhoto" alt="Profile" />
              <span v-else aria-hidden="true"><User /></span>
              <button type="button" @click="photoInput?.click()" aria-label="Change profile photo" class="sh-avatar-overlay">
                <Camera aria-hidden="true" />
              </button>
            </div>
            <input ref="photoInput" type="file" accept="image/*" class="hidden" @change="handlePhotoChange" />
            <button type="button" @click="photoInput?.click()" class="sh-modal-btn sh-modal-btn--soft">
              <Upload aria-hidden="true" />
              <span>{{ profilePhoto ? 'Change Photo' : 'Upload Photo' }}</span>
            </button>
            <p class="sh-hint">Max 2 MB · JPG, PNG, or WEBP</p>
          </div>

          <div class="sh-field">
            <label for="sh-edit-name" class="sh-label">Display Name</label>
            <input id="sh-edit-name" v-model="editName" type="text" class="sh-input" placeholder="Enter your name" />
          </div>

          <div v-if="userEmail" class="sh-field">
            <label for="sh-edit-email" class="sh-label">Email Address</label>
            <input id="sh-edit-email" :value="userEmail" disabled type="text" class="sh-input sh-input--disabled" />
            <p class="sh-hint">Email cannot be changed here</p>
          </div>

          <button type="button" @click="handleSaveProfile" :disabled="isSavingPhoto" class="sh-modal-btn sh-modal-btn--brand sh-modal-btn--full">
            <Save aria-hidden="true" />
            <span>{{ isSavingPhoto ? 'Saving…' : 'Save Changes' }}</span>
          </button>
        </div>

        <!-- CHANGE PASSWORD -->
        <div v-else-if="activeSettingsView === 'change-password'" class="sh-modal-body">
          <div class="sh-field">
            <label for="sh-cur-pw" class="sh-label">Current Password</label>
            <div class="sh-pw-wrap">
              <input id="sh-cur-pw" v-model="currentPassword" :type="showCurrentPw ? 'text' : 'password'" class="sh-input sh-input--pw" placeholder="Enter current password" />
              <button type="button" @click="showCurrentPw = !showCurrentPw" aria-label="Toggle current password visibility" class="sh-pw-toggle">
                <EyeOff v-if="showCurrentPw" aria-hidden="true" />
                <Eye v-else aria-hidden="true" />
              </button>
            </div>
          </div>

          <div class="sh-field">
            <label for="sh-new-pw" class="sh-label">New Password</label>
            <div class="sh-pw-wrap">
              <input id="sh-new-pw" v-model="newPassword" :type="showNewPw ? 'text' : 'password'" class="sh-input sh-input--pw" placeholder="Enter new password" />
              <button type="button" @click="showNewPw = !showNewPw" aria-label="Toggle new password visibility" class="sh-pw-toggle">
                <EyeOff v-if="showNewPw" aria-hidden="true" />
                <Eye v-else aria-hidden="true" />
              </button>
            </div>
          </div>

          <div class="sh-field">
            <label for="sh-conf-pw" class="sh-label">Confirm New Password</label>
            <div class="sh-pw-wrap">
              <input id="sh-conf-pw" v-model="confirmPassword" :type="showConfirmPw ? 'text' : 'password'" class="sh-input sh-input--pw" placeholder="Confirm new password" />
              <button type="button" @click="showConfirmPw = !showConfirmPw" aria-label="Toggle confirm password visibility" class="sh-pw-toggle">
                <EyeOff v-if="showConfirmPw" aria-hidden="true" />
                <Eye v-else aria-hidden="true" />
              </button>
            </div>
          </div>

          <button type="button" @click="handleChangePassword" :disabled="isSavingPassword" class="sh-modal-btn sh-modal-btn--brand sh-modal-btn--full">
            <Lock aria-hidden="true" />
            <span>{{ isSavingPassword ? 'Updating…' : 'Update Password' }}</span>
          </button>
        </div>

        <!-- ACTIVITY LOGS -->
        <div v-else-if="activeSettingsView === 'activity'" class="sh-modal-body">
          <div class="sh-activity-row">
            <span class="sh-menu-ico sh-menu-ico--blue" aria-hidden="true"><LogOut /></span>
            <div>
              <p class="sh-act-title">Logged in</p>
              <p class="sh-hint">Today, {{ new Date().toLocaleTimeString() }}</p>
            </div>
          </div>
          <div class="sh-act-empty">
            <Activity aria-hidden="true" />
            <p>Full activity history coming soon</p>
          </div>
        </div>

        <!-- NOTIFICATION SETTINGS -->
        <div v-else-if="activeSettingsView === 'notifications'" class="sh-modal-body">
          <div class="sh-kv-list">
            <div class="sh-notif-pref">
              <div>
                <p class="sh-act-title">Election Notifications</p>
                <p class="sh-hint">Voting reminders and updates</p>
              </div>
              <span class="sh-toggle sh-toggle--on"><i></i></span>
            </div>
            <div class="sh-notif-pref">
              <div>
                <p class="sh-act-title">Result Announcements</p>
                <p class="sh-hint">Get notified when results are out</p>
              </div>
              <span class="sh-toggle sh-toggle--on"><i></i></span>
            </div>
            <div class="sh-notif-pref">
              <div>
                <p class="sh-act-title">Candidacy Updates</p>
                <p class="sh-hint">New candidates and party news</p>
              </div>
              <span class="sh-toggle"><i></i></span>
            </div>
          </div>
        </div>
      </template>
    </BaseModal>
  </div>
</template>

<style scoped>
.sh-root {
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

.sh-watermark-sticky {
  position: sticky;
  top: 0;
  height: 0;
  z-index: 0;
  pointer-events: none;
  overflow: visible;
}

.sh-watermark-frame {
  height: calc(100vh - 80px);
  display: grid;
  place-items: center;
  overflow: hidden;
}

.sh-watermark-frame img {
  width: min(56vw, 460px);
  height: min(56vw, 460px);
  max-width: none;
  object-fit: contain;
  opacity: 0.3;
}

.sh-inner {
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

.sh-skel-head {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

/* Status Banner */
.sh-status-banner {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 20px;
  border-radius: 20px;
  border: 1px solid;
  background: rgba(255, 255, 255, 0.96);
  box-shadow: 0 12px 28px rgba(15, 27, 61, 0.05);
}

.sh-status-banner--neutral {
  border-color: var(--line);
}

.sh-status-banner--warning {
  background: #fffbeb;
  border-color: #fde68a;
}

.sh-status-banner--info {
  background: var(--soft);
  border-color: #c7d9f8;
}

.sh-status-banner--success {
  background: #f0fdf4;
  border-color: #bbf7d0;
}

.sh-status-ico {
  width: 44px;
  height: 44px;
  border-radius: 13px;
  display: grid;
  place-items: center;
  flex: none;
}

.sh-status-ico svg {
  width: 21px;
  height: 21px;
}

.sh-status-ico--neutral {
  background: var(--soft);
  color: var(--brand);
}

.sh-status-ico--warning {
  background: var(--gold);
  color: #1a1300;
}

.sh-status-ico--info {
  background: var(--brand);
  color: #ffffff;
}

.sh-status-ico--success {
  background: #16a34a;
  color: #ffffff;
}

.sh-status-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.sh-status-banner h1 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--fg);
}

.sh-phase-pill {
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 700;
  border: 1px solid;
  white-space: nowrap;
}

.sh-phase-pill--neutral {
  background: #ffffff;
  border-color: var(--line);
  color: var(--muted);
}

.sh-phase-pill--warning {
  background: #fef3c7;
  border-color: #fde68a;
  color: #92400e;
}

.sh-phase-pill--info {
  background: #ffffff;
  border-color: #c7d9f8;
  color: var(--brand);
}

.sh-phase-pill--success {
  background: #dcfce7;
  border-color: #86efac;
  color: #15803d;
}

.sh-status-desc {
  margin: 4px 0 0;
  font-size: 0.88rem;
  color: var(--muted);
  line-height: 1.45;
}

/* Timeline Card */
.sh-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 22px;
  box-shadow: 0 14px 32px rgba(15, 27, 61, 0.05);
  overflow: hidden;
}

.sh-card-head {
  padding: 16px 22px;
  background: var(--soft);
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.sh-head-left,
.sh-section-head {
  display: flex;
  align-items: center;
  gap: 14px;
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

.sh-card-head h2,
.sh-section-head h2 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.2rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--fg);
}

.sh-sub {
  margin: 2px 0 0;
  font-size: 0.84rem;
  color: var(--muted);
}

.sh-card-body {
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.sh-election-banner {
  padding-bottom: 14px;
  border-bottom: 1px solid #e7edf7;
  text-align: center;
}

.sh-election-banner h3 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.35rem;
  font-weight: 700;
  color: var(--fg);
  overflow-wrap: anywhere;
}

.sh-election-banner p {
  margin: 6px 0 0;
  font-size: 0.88rem;
  color: var(--muted);
  overflow-wrap: anywhere;
}

.sh-timeline-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sh-phase-row {
  padding: 13px 16px;
  border-radius: 14px;
  border: 1px solid var(--line);
  background: #f8fafc;
  display: flex;
  flex-direction: column;
  gap: 4px;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

.sh-phase-row--amber {
  background: #fffbeb;
  border-color: #fde68a;
}

.sh-phase-row--blue {
  background: var(--soft);
  border-color: #93c5fd;
}

.sh-phase-row--green {
  background: #f0fdf4;
  border-color: #bbf7d0;
}

.sh-phase-left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.sh-phase-name {
  font-family: var(--head);
  font-size: 0.94rem;
  font-weight: 700;
  color: var(--fg);
}

.sh-active-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 0.7rem;
  font-weight: 700;
}

.sh-active-tag i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

.sh-active-tag--amber {
  background: #fef3c7;
  color: #92400e;
}

.sh-active-tag--amber i {
  background: #d97706;
}

.sh-active-tag--blue {
  background: #ffffff;
  color: var(--brand);
}

.sh-active-tag--blue i {
  background: var(--brand);
}

.sh-active-tag--green {
  background: #dcfce7;
  color: #15803d;
}

.sh-active-tag--green i {
  background: #16a34a;
}

.sh-phase-date {
  font-size: 0.86rem;
  font-weight: 600;
  color: var(--brand);
  font-variant-numeric: tabular-nums;
}

.sh-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.party-wrap :deep(> div > div > div) {
  border-radius: 20px;
  border-width: 1px;
  border-color: var(--line);
  box-shadow: 0 12px 28px rgba(15, 27, 61, 0.05);
}

@media (min-width: 640px) {
  .sh-inner {
    padding: 22px 24px 40px;
  }
  .sh-phase-row {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
}

@media (min-width: 960px) {
  .sh-inner {
    padding: 24px 28px 44px;
  }
}
</style>

<style>
/* StudentHome Account Settings Modal (Teleported) */
.sh-modal-head {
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

.sh-modal-head-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.sh-modal-head h2 {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.125rem;
  font-weight: 700;
  color: #ffffff;
}

.sh-modal-back,
.sh-modal-close {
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

.sh-modal-back:hover,
.sh-modal-close:hover {
  background: rgba(255, 255, 255, 0.16);
}

.sh-modal-back svg,
.sh-modal-close svg {
  width: 18px;
  height: 18px;
}

.sh-modal-body {
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  color: #0f1b3d;
}

.sh-modal-profile {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 14px;
  border-radius: 16px;
  background: #eef4ff;
  border: 1px solid #d5deee;
}

.sh-modal-avatar {
  width: 50px;
  height: 50px;
  border-radius: 50%;
  overflow: hidden;
  border: 2px solid #ffffff;
  background: #1d4ed8;
  color: #ffffff;
  display: grid;
  place-items: center;
  flex: none;
}

.sh-modal-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.sh-modal-avatar svg {
  width: 22px;
  height: 22px;
}

.sh-modal-pname {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-weight: 700;
  font-size: 0.98rem;
  color: #0f1b3d;
}

.sh-modal-prole {
  margin: 1px 0 0;
  font-size: 0.78rem;
  color: #1d4ed8;
  font-weight: 600;
}

.sh-modal-pemail {
  margin: 1px 0 0;
  font-size: 0.74rem;
  color: #475569;
}

.sh-menu-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sh-menu-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-radius: 12px;
  border: 0;
  background: transparent;
  color: #0f1b3d;
  font-size: 0.88rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.sh-menu-item:hover {
  background: #eef4ff;
}

.sh-menu-item--danger {
  color: #dc2626;
}

.sh-menu-item--danger:hover {
  background: #fef2f2;
}

.sh-menu-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.sh-menu-ico {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  flex: none;
}

.sh-menu-ico svg {
  width: 16px;
  height: 16px;
}

.sh-menu-ico--blue {
  background: #eef4ff;
  color: #1d4ed8;
}

.sh-menu-ico--green {
  background: #dcfce7;
  color: #15803d;
}

.sh-menu-ico--amber {
  background: #fef3c7;
  color: #92400e;
}

.sh-menu-ico--red {
  background: #fee2e2;
  color: #dc2626;
}

.sh-menu-arrow {
  width: 16px;
  height: 16px;
  color: #64748b;
}

.sh-menu-sep {
  margin-top: 6px;
  padding-top: 8px;
  border-top: 1px solid #d5deee;
}

.sh-modal-center-avatar {
  position: relative;
  width: 88px;
  height: 88px;
  margin: 0 auto;
  border-radius: 50%;
  overflow: hidden;
  border: 3px solid #eef4ff;
  background: #1d4ed8;
  color: #ffffff;
  display: grid;
  place-items: center;
  box-shadow: 0 8px 18px rgba(15, 27, 61, 0.12);
}

.sh-modal-center-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.sh-modal-center-avatar svg {
  width: 38px;
  height: 38px;
}

.sh-avatar-overlay {
  position: absolute;
  inset: 0;
  border: 0;
  background: rgba(15, 27, 61, 0.48);
  color: #ffffff;
  display: grid;
  place-items: center;
  opacity: 0;
  cursor: pointer;
  transition: opacity 0.16s ease;
}

.sh-modal-center-avatar--edit:hover .sh-avatar-overlay {
  opacity: 1;
}

.sh-avatar-overlay svg {
  width: 24px;
  height: 24px;
}

.sh-photo-upload {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.sh-hint {
  margin: 0;
  font-size: 0.76rem;
  color: #64748b;
}

.sh-kv-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sh-kv-item {
  padding: 10px 14px;
  border-radius: 12px;
  background: #f8fafc;
  border: 1px solid #e7edf7;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sh-kv-item span {
  font-size: 0.72rem;
  color: #64748b;
  font-weight: 600;
}

.sh-kv-item b {
  font-size: 0.88rem;
  color: #0f1b3d;
}

.sh-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sh-label {
  font-size: 0.82rem;
  font-weight: 600;
  color: #0f1b3d;
}

.sh-input {
  width: 100%;
  min-height: 42px;
  padding: 8px 14px;
  border: 1.5px solid #d5deee;
  border-radius: 12px;
  background: #f8fafc;
  color: #0f1b3d;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.9rem;
  outline: none;
  box-sizing: border-box;
}

.sh-input:focus {
  border-color: #1d4ed8;
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
  background: #ffffff;
}

.sh-input--disabled {
  background: #f1f5f9;
  color: #64748b;
  cursor: not-allowed;
}

.sh-pw-wrap {
  position: relative;
}

.sh-input--pw {
  padding-right: 42px;
}

.sh-pw-toggle {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  width: 30px;
  height: 30px;
  border: 0;
  background: none;
  color: #64748b;
  display: grid;
  place-items: center;
  cursor: pointer;
}

.sh-pw-toggle svg {
  width: 17px;
  height: 17px;
}

.sh-modal-btn {
  min-height: 40px;
  padding: 0 18px;
  border-radius: 999px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.86rem;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
}

.sh-modal-btn svg {
  width: 15px;
  height: 15px;
}

.sh-modal-btn--brand {
  background: #1d4ed8;
  color: #ffffff;
  border: 0;
}

.sh-modal-btn--brand:hover:not(:disabled) {
  background: #1741b8;
}

.sh-modal-btn--brand:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.sh-modal-btn--soft {
  background: #eef4ff;
  color: #1d4ed8;
  border: 1px solid #c7d9f8;
}

.sh-modal-btn--full {
  width: 100%;
}

.sh-activity-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 12px;
  background: #f8fafc;
  border: 1px solid #e7edf7;
}

.sh-act-title {
  margin: 0;
  font-size: 0.86rem;
  font-weight: 600;
  color: #0f1b3d;
}

.sh-act-empty {
  padding: 24px 12px;
  text-align: center;
  color: #64748b;
  font-size: 0.84rem;
}

.sh-act-empty svg {
  width: 34px;
  height: 34px;
  margin: 0 auto 6px;
  opacity: 0.35;
}

.sh-notif-pref {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  border-radius: 12px;
  background: #f8fafc;
  border: 1px solid #e7edf7;
}

.sh-toggle {
  width: 42px;
  height: 24px;
  border-radius: 999px;
  background: #cbd5e1;
  position: relative;
  display: inline-block;
}

.sh-toggle--on {
  background: #1d4ed8;
}

.sh-toggle i {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #ffffff;
  transition: transform 0.16s ease;
}

.sh-toggle--on i {
  transform: translateX(18px);
}
</style>
