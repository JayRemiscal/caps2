<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed, watch } from 'vue';
import { User, Key, CheckCircle2, Lock, AlertCircle, Vote as VoteIcon, X, Shield, AlertTriangle, Mail } from 'lucide-vue-next';
import ImageWithFallback from './common/ImageWithFallback.vue';
import PageContainer from './ui/page-container.vue';
import PageHeader from './ui/page-header.vue';
import InfoCard from './ui/info-card.vue';
import ActionButton from './ui/action-button.vue';
import FormInput from './ui/form-input.vue';
import { Card } from './ui/card';
import { voteService } from '../services/voteService';
import { candidateService } from '../services/candidateService';
import { studentService } from '../services/studentService';
import { electionService } from '../services/electionService';
import { emailService } from '../services/emailService';
import Skeleton from './ui/skeleton.vue';
import BaseModal from './common/BaseModal.vue';

interface Candidate {
  id: string;
  name: string;
  position: string;
  photo: string;
  partyAffiliation?: string;
}

interface Props {
  currentStudentId?: string;
  currentStudentEmail?: string;
}

const props = defineProps<Props>();
const emit = defineEmits<{ (e: 'navigate', module: string): void }>();

const isAuthenticated = ref(false);
const hasVoted = ref(false);
const studentId = ref('');
const authOtp = ref('');
const actualOtp = ref('');
const otpSent = ref(false);
const isSendingOTP = ref(false);
const selectedCandidates = ref<Record<string, string>>({});
const candidates = ref<Candidate[]>([]);
const ballotPublished = ref(false);
const currentPhase = ref<'pre-election' | 'voting' | 'post-election' | 'none'>('none');
const currentVoterId = ref('');
const authError = ref('');
const resendMessage = ref('');
const currentStudent = ref<any>(null);
const showVerificationModal = ref(false);
const verificationStudentId = ref('');
const verificationError = ref('');
const isLoading = ref(true);
const isSubmittingVote = ref(false);

const OTP_STORAGE_PREFIX = 'cesa_voter_otp_';
const OTP_EXPIRY_MS = 15 * 60 * 1000; // 15 minutes

const getStorageKey = (id: string) => `${OTP_STORAGE_PREFIX}${id.trim().toLowerCase()}`;

const saveVotingState = () => {
  const id = studentId.value || props.currentStudentId;
  if (!id) return;
  try {
    const state = {
      studentId: id,
      otpSent: otpSent.value,
      actualOtp: actualOtp.value,
      authOtp: authOtp.value,
      isAuthenticated: isAuthenticated.value,
      currentVoterId: currentVoterId.value,
      selectedCandidates: selectedCandidates.value,
      timestamp: Date.now(),
    };
    sessionStorage.setItem(getStorageKey(id), JSON.stringify(state));
  } catch (err) {
    console.warn('Failed to save voting state to sessionStorage:', err);
  }
};

const clearVotingStorage = (id?: string) => {
  const targetId = id || studentId.value || props.currentStudentId;
  if (!targetId) return;
  try {
    sessionStorage.removeItem(getStorageKey(targetId));
  } catch (err) {
    console.warn('Failed to clear voting state from sessionStorage:', err);
  }
};

const restoreVotingState = (targetId: string) => {
  try {
    const raw = sessionStorage.getItem(getStorageKey(targetId));
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;

    if (parsed.timestamp && Date.now() - parsed.timestamp > OTP_EXPIRY_MS) {
      clearVotingStorage(targetId);
      return;
    }

    if (parsed.actualOtp && parsed.otpSent) {
      otpSent.value = true;
      actualOtp.value = parsed.actualOtp;
      if (parsed.authOtp) authOtp.value = parsed.authOtp;
    }

    if (parsed.isAuthenticated) {
      isAuthenticated.value = true;
      currentVoterId.value = parsed.currentVoterId || targetId.toLowerCase();
      if (parsed.selectedCandidates) {
        selectedCandidates.value = parsed.selectedCandidates;
      }
    }
  } catch (err) {
    console.warn('Failed to restore voting state from sessionStorage:', err);
  }
};

watch(authOtp, () => {
  if (otpSent.value && !isAuthenticated.value) {
    saveVotingState();
  }
});

watch(selectedCandidates, () => {
  if (isAuthenticated.value) {
    saveVotingState();
  }
}, { deep: true });

watch(() => props.currentStudentId, (newId) => {
  if (newId) checkAutoAuth();
});

const calculateElectionPhase = async (): Promise<'pre-election' | 'voting' | 'post-election' | 'none'> => {
  try {
    const config = await electionService.getConfig();
    if (!config) return 'none';
    const now = new Date();
    const preStart = new Date(config.preElectionStart);
    const preEnd = new Date(config.preElectionEnd);
    const votingStart = new Date(config.votingStart);
    const votingEnd = new Date(config.votingEnd);
    const postStart = new Date(config.postElectionStart);
    if (now >= preStart && now <= preEnd) return 'pre-election';
    if (now >= votingStart && now <= votingEnd) return 'voting';
    if (now >= postStart) return 'post-election';
    return 'none';
  } catch {
    return 'none';
  }
};

const loadData = async () => {
  isLoading.value = true;
  try {
    const phase = await calculateElectionPhase();
    currentPhase.value = phase;

    const config = await electionService.getConfig();
    ballotPublished.value = phase === 'voting' || (config?.ballotPublished ?? false);

    if (ballotPublished.value) {
      try {
        const allCandidates = await candidateService.getAllCandidates();
        candidates.value = allCandidates
          .filter(c => c.status === 'approved')
          .map(c => ({
            id: c.id,
            name: c.fullName,
            position: c.position,
            photo: c.photoUrl ?? '',
            partyAffiliation: c.partyAffiliation ?? undefined,
          }));
      } catch (error) {
        console.error('Failed to load candidates:', error);
      }
    }
  } finally {
    isLoading.value = false;
  }
};

onMounted(async () => {
  await loadData();

  window.addEventListener('ballotSetupChanged', loadData);
  window.addEventListener('ballotPublished', loadData);
  window.addEventListener('candidatesUpdated', loadData);

  await checkAutoAuth();

  onUnmounted(() => {
    window.removeEventListener('ballotSetupChanged', loadData);
    window.removeEventListener('ballotPublished', loadData);
    window.removeEventListener('candidatesUpdated', loadData);
  });
});

const checkAutoAuth = async () => {
  const targetStudentId = props.currentStudentId || studentId.value;
  if (targetStudentId && !hasVoted.value) {
    try {
      const student = await studentService.getById(targetStudentId);
      if (student) {
        const alreadyVoted = student.hasVoted || await voteService.hasVoted(student.studentId);
        if (alreadyVoted) {
          hasVoted.value = true;
          clearVotingStorage(targetStudentId);
          return;
        }
        // Pre-fill the student ID
        studentId.value = targetStudentId;
        currentStudent.value = student;
        // Restore persistent OTP/auth state if user navigated to another tab and returned
        restoreVotingState(targetStudentId);
      }
    } catch (error) {
      console.error('Failed to pre-fill auth:', error);
    }
  }
};

const POSITION_ORDER = [
  'President',
  'Vice President for Religious Affairs',
  'Vice President for Social Affairs',
  'Vice President for Records',
  'Vice President for Business and Finance',
  'Executive Director for Sports',
  'Executive Director for Literature, Music and Arts',
  'Executive Director of Publication',
];

const uniquePositions = computed(() => {
  const positions = Array.from(new Set(candidates.value.map(c => c.position)));
  return positions.sort((a, b) => {
    const ai = POSITION_ORDER.indexOf(a);
    const bi = POSITION_ORDER.indexOf(b);
    if (ai !== -1 && bi !== -1) return ai - bi;       // both known → use order
    if (ai !== -1) return -1;                          // a known, b unknown → a first
    if (bi !== -1) return 1;                           // b known, a unknown → b first
    return a.localeCompare(b);                         // both unknown → alphabetical
  });
});

const handleSendOTP = async (e?: Event) => {
  if (e) e.preventDefault();
  authError.value = '';
  resendMessage.value = '';
  isSendingOTP.value = true;
  try {
    const student = currentStudent.value ?? await studentService.getById(studentId.value);
    if (!student) {
      authError.value = 'Student ID not found. Only registered students can vote.';
      return;
    }
    const alreadyVoted = student.hasVoted || await voteService.hasVoted(student.studentId);
    if (alreadyVoted) {
      hasVoted.value = true;
      clearVotingStorage();
      return;
    }
    if (!student.email) {
      authError.value = 'We found your account, but there is no email configured to receive the OTP.';
      return;
    }

    currentStudent.value = student;
    const generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();
    actualOtp.value = generatedOtp;

    await emailService.sendOTP(student.email, generatedOtp, student.fullName);
    
    otpSent.value = true;
    saveVotingState();
  } catch (error: any) {
    console.error('Failed to send OTP:', error);
    authError.value = `Failed to send OTP: ${error.message || 'Unknown error'}`;
  } finally {
    isSendingOTP.value = false;
  }
};

const handleResendOTP = async () => {
  if (isSendingOTP.value) return;
  authError.value = '';
  resendMessage.value = '';
  isSendingOTP.value = true;
  try {
    const student = currentStudent.value ?? await studentService.getById(studentId.value);
    if (!student) {
      authError.value = 'Student ID not found. Only registered students can vote.';
      return;
    }
    const alreadyVoted = student.hasVoted || await voteService.hasVoted(student.studentId);
    if (alreadyVoted) {
      hasVoted.value = true;
      clearVotingStorage();
      return;
    }
    if (!student.email) {
      authError.value = 'We found your account, but there is no email configured to receive the OTP.';
      return;
    }

    currentStudent.value = student;
    const generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();
    actualOtp.value = generatedOtp;
    authOtp.value = '';

    await emailService.sendOTP(student.email, generatedOtp, student.fullName);

    otpSent.value = true;
    resendMessage.value = 'New code sent to your email!';
    saveVotingState();
  } catch (error: any) {
    console.error('Failed to resend OTP:', error);
    authError.value = `Failed to resend OTP: ${error.message || 'Unknown error'}`;
  } finally {
    isSendingOTP.value = false;
  }
};

const handleAuth = async (e: Event) => {
  e.preventDefault();
  authError.value = '';
  resendMessage.value = '';
  
  if (!authOtp.value.trim()) {
    authError.value = 'Please enter the 6-digit OTP sent to your email.';
    return;
  }
  
  if (authOtp.value !== actualOtp.value) {
    authError.value = 'Incorrect OTP. Please check your email and try again.';
    authOtp.value = '';
    saveVotingState();
    return;
  }
  
  currentVoterId.value = studentId.value.toLowerCase();
  isAuthenticated.value = true;
  authOtp.value = '';
  saveVotingState();
};

const handleVoteSelection = (position: string, candidateId: string) => {
  if (selectedCandidates.value[position] === candidateId) {
    // Clicking the already-selected candidate deselects them
    const updated = { ...selectedCandidates.value };
    delete updated[position];
    selectedCandidates.value = updated;
  } else {
    selectedCandidates.value = { ...selectedCandidates.value, [position]: candidateId };
  }
  saveVotingState();
};

const handleSubmitVote = () => {
  if (Object.keys(selectedCandidates.value).length === 0) {
    alert('Please select at least one candidate before submitting your ballot.');
    return;
  }
  showVerificationModal.value = true;
  verificationStudentId.value = '';
  verificationError.value = '';
};

const handleVerifyAndSubmit = async () => {
  if (isSubmittingVote.value) return;
  if (verificationStudentId.value.toUpperCase() !== 'CONFIRM') {
    verificationError.value = 'Please type "CONFIRM" exactly to proceed with vote submission.';
    return;
  }

  if (Object.keys(selectedCandidates.value).length === 0) {
    verificationError.value = 'Please select at least one candidate before submitting your vote.';
    return;
  }

  isSubmittingVote.value = true;
  try {
    await voteService.castVote(currentVoterId.value, selectedCandidates.value);
    await studentService.markVoted(currentVoterId.value);
    clearVotingStorage(currentVoterId.value);
    showVerificationModal.value = false;
    hasVoted.value = true;
    window.dispatchEvent(new Event('studentsUpdated'));
    window.dispatchEvent(new Event('voteSubmitted'));
    window.dispatchEvent(new Event('votesUpdated'));
  } catch (error) {
    console.error('Failed to submit vote:', error);
    verificationError.value = 'Failed to submit vote. Please try again.';
  } finally {
    isSubmittingVote.value = false;
  }
};

const votingInfoText = computed(() => 'The voting process will begin soon.');
const confirmTyped = computed(() => verificationStudentId.value.toUpperCase() === 'CONFIRM');
</script>

<template>
  <PageContainer>
    <!-- Skeleton loading state -->
    <div v-if="isLoading" class="space-y-6">
      <div class="space-y-3">
        <Skeleton height="2rem" width="35%" />
        <Skeleton height="1rem" width="55%" />
      </div>
      <Skeleton height="8rem" />
      <Skeleton height="8rem" />
      <Skeleton height="8rem" />
    </div>
    <!-- Actual content (only shown when loaded) -->
    <template v-else>
    <div v-if="currentPhase === 'post-election'" class="max-w-2xl mx-auto">
      <InfoCard
        title="Voting Has Ended"
        variant="neutral"
        :icon="Lock"
      >
        <p class="mb-4">
          The voting period has concluded. Thank you for participating in the Student Council Election.
        </p>
        <div class="bg-gradient-to-r from-[#F0F8FF] to-white border-2 border-[#66CCFF]/30 rounded-xl p-4">
          <p class="text-sm text-[#003399]">
            Election results are now available. Please check the
            <button
              @click="emit('navigate', 'post-election')"
              class="font-bold underline text-[#003399] hover:text-[#0044CC] transition-colors cursor-pointer"
            >View Results</button> section.
          </p>
        </div>
      </InfoCard>
    </div>

    <!-- Ballot not yet published -->
    <div v-else-if="!ballotPublished" class="max-w-2xl mx-auto">
      <InfoCard
        title="Voting Not Yet Started"
        variant="warning"
        :icon="Lock"
      >
        <p>
          The voting period has not started yet. Please check back later during the official voting period.
        </p>
      </InfoCard>
    </div>
    
    <div v-else-if="currentPhase !== 'voting'" class="max-w-2xl mx-auto">
      <InfoCard
        :title="currentPhase === 'pre-election' ? 'Voting Not Yet Open' : 'Voting Has Ended'"
        :variant="currentPhase === 'pre-election' ? 'warning' : 'neutral'"
        :icon="AlertCircle"
      >
        <p class="mb-4">
          {{ currentPhase === 'pre-election' ? votingInfoText : 'The voting period has concluded. Thank you for participating in the Student Council Election.' }}
        </p>
        <div class="bg-gradient-to-r from-[#F0F8FF] to-white border-2 border-[#66CCFF]/30 rounded-xl p-4">
          <p v-if="currentPhase === 'pre-election'" class="text-sm text-[#003399]">
              Please come back during the voting process to cast your vote.
            </p>
            <p v-else class="text-sm text-[#003399]">
              Election results are now available. Please check the
              <button
                @click="emit('navigate', 'post-election')"
                class="font-bold underline text-[#003399] hover:text-[#0044CC] transition-colors cursor-pointer"
              >View Results</button> section.
            </p>
        </div>
      </InfoCard>
    </div>

    <div v-else-if="hasVoted" class="max-w-2xl mx-auto">
      <InfoCard
        title="Vote Successfully Submitted!"
        variant="success"
        :icon="CheckCircle2"
      >
        <p class="mb-4">
          Thank you for participating in the Student Council Election. Your vote has been recorded and will be counted.
        </p>
        <div class="bg-gradient-to-r from-[#F0F8FF] to-white border-2 border-[#66CCFF]/30 rounded-lg p-4">
          <p class="text-sm text-[#003399]">
            Results will be announced after the voting process ends
          </p>
        </div>
      </InfoCard>
    </div>

    <div v-else-if="!isAuthenticated" class="max-w-md mx-auto">
      <Card class="bg-white border-2 border-[#003399]/20 p-8 rounded-2xl shadow-lg">
        <div class="text-center mb-8">
          <div class="w-16 h-16 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-full flex items-center justify-center mx-auto mb-4 shadow-lg">
            <Lock class="w-8 h-8 text-white" />
          </div>
          <h2 class="text-[#003399] mb-2">Voter Authentication</h2>
          <p class="text-gray-600">Confirm your identity to access your ballot</p>
        </div>

        <form @submit.prevent="otpSent ? handleAuth($event) : handleSendOTP($event)" class="space-y-5">
          <!-- Student ID: read-only if pre-filled from login -->
          <div>
            <label class="block text-sm font-semibold text-[#003399] mb-1">Student ID</label>
            <div class="flex items-center gap-2 px-4 py-3 bg-gray-50 border-2 border-gray-200 rounded-lg text-gray-700 font-medium">
              <User class="w-4 h-4 text-gray-400 flex-shrink-0" />
              <span>{{ studentId || 'Not detected' }}</span>
              <span v-if="studentId" class="ml-auto text-xs text-green-600 font-semibold">✓ Logged in</span>
            </div>
          </div>

          <template v-if="!otpSent">
            <!-- Instructions and Send button -->
            <p class="text-sm text-gray-600 mb-2">We will send a 6-digit One-Time Password to your registered email for verification.</p>
            <ActionButton
              type="submit"
              variant="primary"
              fullWidth
              :disabled="isSendingOTP"
            >
              <Mail class="w-4 h-4 mr-2" />
              {{ isSendingOTP ? 'Sending OTP to email...' : 'Send OTP to Email' }}
            </ActionButton>
          </template>

          <template v-else>
            <!-- OTP Verification -->
            <FormInput
              label="6-Digit OTP"
              type="text"
              :icon="Lock"
              required
              v-model="authOtp"
              placeholder="Enter the OTP from your email"
            />
            
            <div class="flex items-center justify-between text-xs mt-1 mb-2">
              <span v-if="resendMessage" class="text-emerald-600 font-semibold flex items-center gap-1">
                <CheckCircle2 class="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                <span>{{ resendMessage }}</span>
              </span>
              <span v-else></span>
              <button
                type="button"
                :disabled="isSendingOTP"
                @click="handleResendOTP"
                class="text-[#003399] hover:underline cursor-pointer font-medium disabled:opacity-50 ml-auto"
              >
                {{ isSendingOTP ? 'Sending new OTP...' : "Didn't receive it? Click to resend." }}
              </button>
            </div>

            <ActionButton
              type="submit"
              variant="success"
              fullWidth
              :disabled="isSendingOTP"
            >
              <Shield class="w-4 h-4 mr-2" />
              Verify & Access Ballot
            </ActionButton>
          </template>
        </form>

        <div v-if="authError" class="mt-4">
          <InfoCard variant="warning">
            {{ authError }}
          </InfoCard>
        </div>


      </Card>
    </div>

    <div v-else class="space-y-4 sm:space-y-8">
      <!-- Header -->
      <PageHeader
        title="Official Ballot"
        description="Select one candidate for each position. You may leave positions blank to abstain."
        :icon="VoteIcon"
      />

      <Card v-for="position in uniquePositions" :key="position" class="bg-white border-2 border-[#003399]/20 p-4 sm:p-6 rounded-2xl shadow-lg">
        <div class="flex items-center justify-between mb-3">
          <h3 class="text-[#003399] text-lg sm:text-2xl font-bold leading-tight">{{ position }}</h3>
          <span class="text-xs sm:text-sm text-gray-500 font-medium">Select 1 candidate</span>
        </div>
        <div class="h-0.5 bg-gradient-to-r from-[#003399] via-[#66CCFF] to-[#FFCC33] rounded-full mb-4"></div>

        <div class="space-y-3">
          <button
            v-for="candidate in candidates.filter(c => c.position === position)"
            :key="candidate.id"
            @click="handleVoteSelection(position, candidate.id)"
            :class="['w-full p-5 rounded-xl border-2 transition-all text-left hover:shadow-md',
              selectedCandidates[position] === candidate.id
                ? 'border-[#003399] bg-gradient-to-r from-[#F0F8FF] to-white shadow-lg'
                : 'border-[#66CCFF]/30 hover:border-[#66CCFF] bg-white'
            ]"
          >
            <div class="flex items-center gap-4">
              <div :class="['w-6 h-6 rounded-full border-2 flex items-center justify-center flex-shrink-0',
                selectedCandidates[position] === candidate.id ? 'border-[#003399] bg-[#003399]' : 'border-gray-300'
              ]">
                <div v-if="selectedCandidates[position] === candidate.id" class="w-3 h-3 bg-white rounded-full" />
              </div>
              
              <ImageWithFallback
                :src="candidate.photo"
                :alt="candidate.name"
                class="w-16 h-16 rounded-lg object-cover flex-shrink-0 border-2 border-[#66CCFF]/30"
              />
              
              <div class="flex-1 min-w-0">
                <p class="text-[#003399] font-semibold">{{ candidate.name }}</p>
                <p v-if="candidate.partyAffiliation" class="text-xs mt-0.5">
                  <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#003399]/10 text-[#003399] font-medium border border-[#003399]/20">
                    {{ candidate.partyAffiliation }}
                  </span>
                </p>
                <p v-else class="text-xs mt-0.5">
                  <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 font-medium border border-gray-200">
                    Independent
                  </span>
                </p>
              </div>
            </div>
          </button>
        </div>
      </Card>

      <!-- Submit Button -->
      <Card class="bg-white border-2 border-[#003399]/20 p-8 rounded-2xl shadow-lg">
        <div class="flex items-center justify-between">
          <div>
            <p class="text-[#003399]">Ready to submit your vote?</p>
            <p class="text-sm text-gray-600 mt-1">
              {{ Object.keys(selectedCandidates).length }} of {{ uniquePositions.length }} positions selected
            </p>
            <p v-if="Object.keys(selectedCandidates).length < uniquePositions.length" class="text-sm text-amber-600 font-semibold mt-1">
              ℹ️ Unselected positions will be abstained
            </p>
          </div>
          <ActionButton
            @click="handleSubmitVote"
            :disabled="Object.keys(selectedCandidates).length === 0"
            variant="success"
            :icon="CheckCircle2"
          >
            Submit Vote
          </ActionButton>
        </div>
      </Card>
      
      <!-- Verification Modal -->
      <BaseModal v-model:open="showVerificationModal" maxWidth="md" contentClass="p-6 relative border border-gray-300">
          <!-- Close Button -->
          <button
            @click="showVerificationModal = false"
            class="absolute top-4 right-4 p-1 hover:bg-gray-100 rounded-md transition-colors"
          >
            <X class="w-5 h-5 text-gray-400" />
          </button>

          <!-- Header -->
          <div class="mb-4 pr-6">
            <h3 class="text-gray-800 text-xl leading-snug">
              Are you <span class="font-bold">ABSOLUTELY</span> sure you want to submit your vote?
            </h3>
          </div>

          <!-- Bold Warning -->
          <div class="mb-4">
            <p class="text-gray-900 font-bold">
              Once submitted, your vote CANNOT be changed.
            </p>
          </div>

          <!-- Description -->
          <div class="mb-4 space-y-3">
            <p class="text-sm text-gray-700">
              This action is <span class="font-bold">FINAL</span> and <span class="font-bold">CANNOT</span> be undone. Your vote will be officially counted in this election, and no modifications can be made after submission.
            </p>
            <p class="text-sm text-gray-700">
              Please review your selection carefully before proceeding.
            </p>
            <p class="text-sm text-gray-700 font-semibold">
              Type "CONFIRM" below to finalize your vote.
            </p>
          </div>

          <!-- Form -->
          <form @submit.prevent="handleVerifyAndSubmit" class="space-y-4">
            <input
              type="text"
              required
              v-model="verificationStudentId"
              @input="verificationError = ''"
              placeholder="Type CONFIRM to proceed"
              class="w-full px-4 py-2 border-2 border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-gray-800"
            />

            <div v-if="verificationError" class="p-3 bg-red-50 border border-red-300 rounded-md">
              <p class="text-sm text-red-800">{{ verificationError }}</p>
            </div>

            <button
              type="submit"
              :class="[
                'w-full px-6 py-2.5 text-white font-semibold rounded-md transition-all shadow-sm disabled:bg-gray-300 disabled:cursor-not-allowed',
                confirmTyped
                  ? 'bg-green-600 hover:bg-green-700'
                  : 'bg-red-600 hover:bg-red-700'
              ]"
              :disabled="!verificationStudentId"
            >
              I confirm that my vote is final and cannot be changed. Submit my vote.
            </button>
          </form>
      </BaseModal>
    </div>
    </template>
  </PageContainer>
</template>
