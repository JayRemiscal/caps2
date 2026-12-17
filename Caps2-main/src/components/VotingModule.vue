<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed, watch } from 'vue';
import {
  User,
  CheckCircle2,
  Lock,
  AlertCircle,
  Vote as VoteIcon,
  X,
  Shield,
  Mail,
  Info
} from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
import ImageWithFallback from './common/ImageWithFallback.vue';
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
  <div class="vm-stu-root">
    <!-- 30% Opacity School Seal Watermark matching LandingPage -->
    <div class="vm-stu-watermark-sticky" aria-hidden="true">
      <div class="vm-stu-watermark-frame">
        <img :src="mmaLogo" alt="" />
      </div>
    </div>

    <div class="vm-stu-inner">
      <!-- Skeleton loading state -->
      <div v-if="isLoading" class="vm-stu-center">
        <Skeleton height="2rem" width="14rem" />
        <Skeleton height="12rem" />
        <Skeleton height="10rem" />
      </div>

      <template v-else>
        <!-- Voting Has Ended -->
        <section v-if="currentPhase === 'post-election'" class="vm-stu-center">
          <div class="vm-stu-card">
            <div class="vm-stu-status">
              <span class="ico ico--blue" aria-hidden="true"><Lock /></span>
              <h1>Voting Has Ended</h1>
              <p>The voting period has concluded. Thank you for participating in the Student Council Election.</p>
              <div class="vm-stu-note">
                Election results are now available. Check the
                <button type="button" @click="emit('navigate', 'post-election')" class="vm-stu-link">View Results</button>
                section.
              </div>
            </div>
          </div>
        </section>

        <!-- Ballot not yet published -->
        <section v-else-if="!ballotPublished" class="vm-stu-center">
          <div class="vm-stu-card">
            <div class="vm-stu-status">
              <span class="ico ico--gold" aria-hidden="true"><Lock /></span>
              <h1>Voting Not Yet Started</h1>
              <p>The voting period has not started yet. Please check back later during the official voting period.</p>
            </div>
          </div>
        </section>

        <!-- Not in Voting Phase -->
        <section v-else-if="currentPhase !== 'voting'" class="vm-stu-center">
          <div class="vm-stu-card">
            <div class="vm-stu-status">
              <span :class="['ico', currentPhase === 'pre-election' ? 'ico--gold' : 'ico--blue']" aria-hidden="true"><AlertCircle /></span>
              <h1>{{ currentPhase === 'pre-election' ? 'Voting Not Yet Open' : 'Voting Has Ended' }}</h1>
              <p>
                {{ currentPhase === 'pre-election' ? votingInfoText : 'The voting period has concluded. Thank you for participating in the Student Council Election.' }}
              </p>
              <div class="vm-stu-note">
                <template v-if="currentPhase === 'pre-election'">
                  Please come back during the voting process to cast your vote.
                </template>
                <template v-else>
                  Election results are now available. Check the
                  <button type="button" @click="emit('navigate', 'post-election')" class="vm-stu-link">View Results</button>
                  section.
                </template>
              </div>
            </div>
          </div>
        </section>

        <!-- Already Voted -->
        <section v-else-if="hasVoted" class="vm-stu-center">
          <div class="vm-stu-card">
            <div class="vm-stu-status">
              <span class="ico ico--green" aria-hidden="true"><CheckCircle2 /></span>
              <h1>Vote Successfully Submitted</h1>
              <p>Thank you for participating in the Student Council Election. Your vote has been recorded and will be counted.</p>
              <div class="vm-stu-note">
                Results will be announced after the voting process ends.
              </div>
            </div>
          </div>
        </section>

        <!-- Voter OTP Authentication -->
        <section v-else-if="!isAuthenticated" class="vm-stu-auth-wrap">
          <div class="vm-stu-card">
            <header class="vm-stu-card-head">
              <div class="vm-stu-head-left">
                <span class="ico ico--gold" aria-hidden="true"><Lock /></span>
                <div>
                  <h1>Voter Authentication</h1>
                  <p class="vm-stu-sub">Confirm your identity to access your official ballot</p>
                </div>
              </div>
            </header>

            <form @submit.prevent="otpSent ? handleAuth($event) : handleSendOTP($event)" class="vm-stu-auth-body">
              <div class="vm-stu-field">
                <label class="vm-stu-label">Student ID</label>
                <div class="vm-stu-id-box">
                  <User class="vm-stu-id-ico" aria-hidden="true" />
                  <span>{{ studentId || 'Not detected' }}</span>
                  <span v-if="studentId" class="vm-stu-verified">
                    <CheckCircle2 aria-hidden="true" /> Logged in
                  </span>
                </div>
              </div>

              <template v-if="!otpSent">
                <p class="vm-stu-copy">
                  We will send a 6-digit One-Time Password to your registered email for verification.
                </p>
                <button type="submit" :disabled="isSendingOTP" class="vm-stu-btn vm-stu-btn--brand vm-stu-btn--full">
                  <Mail aria-hidden="true" />
                  <span>{{ isSendingOTP ? 'Sending OTP to email…' : 'Send OTP to Email' }}</span>
                </button>
              </template>

              <template v-else>
                <div class="vm-stu-field">
                  <label for="vm-otp-input" class="vm-stu-label">6-Digit OTP</label>
                  <input
                    id="vm-otp-input"
                    type="text"
                    required
                    v-model="authOtp"
                    placeholder="Enter the OTP from your email"
                    class="vm-stu-input"
                  />
                </div>

                <div class="vm-stu-otp-meta">
                  <span v-if="resendMessage" class="vm-stu-resent">
                    <CheckCircle2 aria-hidden="true" /> {{ resendMessage }}
                  </span>
                  <button
                    type="button"
                    :disabled="isSendingOTP"
                    @click="handleResendOTP"
                    class="vm-stu-resend"
                  >
                    {{ isSendingOTP ? 'Sending new OTP…' : "Didn't receive it? Click to resend." }}
                  </button>
                </div>

                <button type="submit" :disabled="isSendingOTP" class="vm-stu-btn vm-stu-btn--green vm-stu-btn--full">
                  <Shield aria-hidden="true" />
                  <span>Verify & Access Ballot</span>
                </button>
              </template>

              <div v-if="authError" class="vm-stu-err" role="alert">
                {{ authError }}
              </div>
            </form>
          </div>
        </section>

        <!-- Official Ballot -->
        <div v-else class="vm-stu-ballot-wrap">
          <header class="vm-stu-ballot-head">
            <div class="vm-stu-head-left">
              <span class="ico ico--gold" aria-hidden="true"><VoteIcon /></span>
              <div>
                <h1>Official Ballot</h1>
                <p class="vm-stu-sub">Select one candidate for each position. Leave blank to abstain.</p>
              </div>
            </div>
            <span class="vm-stu-progress-pill">
              {{ Object.keys(selectedCandidates).length }} / {{ uniquePositions.length }} selected
            </span>
          </header>

          <section v-for="position in uniquePositions" :key="position" class="vm-stu-card">
            <header class="vm-stu-pos-head">
              <h2>{{ position }}</h2>
              <span class="vm-stu-hint-pill">Select 1 candidate</span>
            </header>

            <div class="vm-stu-cand-grid">
              <button
                v-for="candidate in candidates.filter(c => c.position === position)"
                :key="candidate.id"
                type="button"
                @click="handleVoteSelection(position, candidate.id)"
                :class="['vm-stu-cand', { 'vm-stu-cand--selected': selectedCandidates[position] === candidate.id }]"
              >
                <span :class="['vm-stu-radio', { 'vm-stu-radio--checked': selectedCandidates[position] === candidate.id }]" aria-hidden="true">
                  <i v-if="selectedCandidates[position] === candidate.id"></i>
                </span>

                <ImageWithFallback
                  :src="candidate.photo"
                  :alt="candidate.name"
                  class="vm-stu-cand-photo"
                />

                <div class="min-w-0 flex-1 text-left">
                  <p class="vm-stu-cand-name">{{ candidate.name }}</p>
                  <span v-if="candidate.partyAffiliation" class="vm-stu-party-pill vm-stu-party-pill--blue">
                    {{ candidate.partyAffiliation }}
                  </span>
                  <span v-else class="vm-stu-party-pill">
                    Independent
                  </span>
                </div>
              </button>
            </div>
          </section>

          <!-- Submit Bar -->
          <section class="vm-stu-submit-bar">
            <div>
              <p class="vm-stu-submit-title">Ready to submit your vote?</p>
              <p class="vm-stu-submit-sub">
                {{ Object.keys(selectedCandidates).length }} of {{ uniquePositions.length }} positions selected
              </p>
              <p v-if="Object.keys(selectedCandidates).length < uniquePositions.length" class="vm-stu-abstain">
                <Info aria-hidden="true" /> Unselected positions will be abstained
              </p>
            </div>

            <button
              type="button"
              @click="handleSubmitVote"
              :disabled="Object.keys(selectedCandidates).length === 0"
              class="vm-stu-btn vm-stu-btn--green"
            >
              <CheckCircle2 aria-hidden="true" />
              <span>Submit Vote</span>
            </button>
          </section>

          <!-- Verification Modal -->
          <BaseModal v-model:open="showVerificationModal" maxWidth="md">
            <template #header>
              <div class="vm-stu-modal-head">
                <div class="vm-stu-modal-head-left">
                  <span class="vm-stu-modal-ico" aria-hidden="true"><Shield /></span>
                  <div>
                    <h2>Confirm Ballot Submission</h2>
                    <p>Final vote verification</p>
                  </div>
                </div>
                <button type="button" @click="showVerificationModal = false" aria-label="Close modal" class="vm-stu-modal-close">
                  <X aria-hidden="true" />
                </button>
              </div>
            </template>

            <template #default>
              <div class="vm-stu-modal-body">
                <h3 class="vm-stu-modal-q">
                  Are you <strong>ABSOLUTELY</strong> sure you want to submit your vote?
                </h3>

                <div class="vm-stu-modal-warn">
                  <strong>Once submitted, your vote CANNOT be changed.</strong>
                  This action is final and cannot be undone. Review your selections carefully before confirming.
                </div>

                <form @submit.prevent="handleVerifyAndSubmit" class="vm-stu-modal-form">
                  <label for="vm-confirm-input" class="vm-stu-label">
                    Type "CONFIRM" below to finalize your vote
                  </label>
                  <input
                    id="vm-confirm-input"
                    type="text"
                    required
                    v-model="verificationStudentId"
                    @input="verificationError = ''"
                    placeholder="Type CONFIRM to proceed"
                    class="vm-stu-input"
                  />

                  <div v-if="verificationError" class="vm-stu-err" role="alert">
                    {{ verificationError }}
                  </div>

                  <button
                    type="submit"
                    :disabled="!verificationStudentId || isSubmittingVote"
                    :class="['vm-stu-btn vm-stu-btn--full', confirmTyped ? 'vm-stu-btn--green' : 'vm-stu-btn--danger']"
                  >
                    <CheckCircle2 aria-hidden="true" />
                    <span>{{ isSubmittingVote ? 'Submitting Vote…' : 'I confirm that my vote is final. Submit my vote.' }}</span>
                  </button>
                </form>
              </div>
            </template>
          </BaseModal>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.vm-stu-root {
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

.vm-stu-watermark-sticky {
  position: sticky;
  top: 0;
  height: 0;
  z-index: 0;
  pointer-events: none;
  overflow: visible;
}

.vm-stu-watermark-frame {
  height: calc(100vh - 80px);
  display: grid;
  place-items: center;
  overflow: hidden;
}

.vm-stu-watermark-frame img {
  width: min(56vw, 460px);
  height: min(56vw, 460px);
  max-width: none;
  object-fit: contain;
  opacity: 0.3;
}

.vm-stu-inner {
  position: relative;
  z-index: 1;
  width: 100%;
  padding: 20px 16px 40px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.vm-stu-center {
  width: 100%;
  max-width: 680px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.vm-stu-auth-wrap {
  width: 100%;
  max-width: 480px;
  margin: 12px auto 0;
}

.vm-stu-ballot-wrap {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.vm-stu-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 22px;
  box-shadow: 0 14px 32px rgba(15, 27, 61, 0.05);
  overflow: hidden;
}

.vm-stu-card-head {
  padding: 18px 22px;
  background: var(--soft);
  border-bottom: 1px solid var(--line);
}

.vm-stu-head-left {
  display: flex;
  align-items: center;
  gap: 14px;
}

.ico {
  width: 46px;
  height: 46px;
  border-radius: 14px;
  display: grid;
  place-items: center;
  flex: none;
}

.ico svg {
  width: 22px;
  height: 22px;
}

.ico--gold {
  background: var(--gold);
  color: #1a1300;
}

.ico--blue {
  background: var(--soft);
  border: 1px solid #c7d9f8;
  color: var(--brand);
}

.ico--green {
  background: #dcfce7;
  color: #15803d;
}

.vm-stu-card-head h1,
.vm-stu-ballot-head h1 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.3rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--fg);
}

.vm-stu-sub {
  margin: 3px 0 0;
  font-size: 0.84rem;
  color: var(--muted);
}

.vm-stu-status {
  padding: 36px 26px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 12px;
}

.vm-stu-status h1 {
  margin: 4px 0 0;
  font-family: var(--head);
  font-size: 1.35rem;
  font-weight: 700;
  color: var(--fg);
}

.vm-stu-status p {
  margin: 0;
  max-width: 48ch;
  font-size: 0.9rem;
  color: var(--muted);
  line-height: 1.5;
}

.vm-stu-note {
  width: 100%;
  padding: 13px 16px;
  border-radius: 14px;
  background: var(--soft);
  border: 1px solid #c7d9f8;
  font-size: 0.86rem;
  color: var(--fg);
}

.vm-stu-link {
  border: 0;
  background: none;
  padding: 0;
  color: var(--brand);
  font-weight: 700;
  text-decoration: underline;
  cursor: pointer;
}

/* Auth Form */
.vm-stu-auth-body {
  padding: 22px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.vm-stu-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.vm-stu-label {
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--fg);
}

.vm-stu-id-box {
  min-height: 44px;
  padding: 8px 14px;
  border-radius: 12px;
  background: #f8fafc;
  border: 1.5px solid var(--line);
  display: flex;
  align-items: center;
  gap: 10px;
  font-weight: 600;
  font-size: 0.9rem;
}

.vm-stu-id-ico {
  width: 16px;
  height: 16px;
  color: var(--muted);
  flex: none;
}

.vm-stu-verified {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.74rem;
  font-weight: 700;
  color: #15803d;
}

.vm-stu-verified svg {
  width: 14px;
  height: 14px;
}

.vm-stu-copy {
  margin: 0;
  font-size: 0.86rem;
  color: var(--muted);
  line-height: 1.5;
}

.vm-stu-input {
  width: 100%;
  min-height: 42px;
  padding: 8px 14px;
  border: 1.5px solid var(--line);
  border-radius: 12px;
  background: #f8fafc;
  color: var(--fg);
  font-family: var(--body);
  font-size: 0.92rem;
  outline: none;
  box-sizing: border-box;
}

.vm-stu-input:focus {
  border-color: var(--brand);
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
  background: #ffffff;
}

.vm-stu-otp-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 0.78rem;
}

.vm-stu-resent {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: #15803d;
  font-weight: 600;
}

.vm-stu-resent svg {
  width: 14px;
  height: 14px;
}

.vm-stu-resend {
  margin-left: auto;
  border: 0;
  background: none;
  padding: 0;
  color: var(--brand);
  font-weight: 600;
  cursor: pointer;
}

.vm-stu-resend:hover:not(:disabled) {
  text-decoration: underline;
}

.vm-stu-resend:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.vm-stu-err {
  padding: 11px 14px;
  border-radius: 12px;
  background: #fef2f2;
  border: 1px solid #fecaca;
  color: #b91c1c;
  font-size: 0.82rem;
  font-weight: 600;
}

/* Ballot */
.vm-stu-ballot-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 18px;
}

.vm-stu-progress-pill {
  padding: 6px 14px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid var(--line);
  color: var(--brand);
  font-size: 0.82rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.vm-stu-pos-head {
  padding: 16px 22px;
  background: var(--soft);
  border-bottom: 1px solid var(--line);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.vm-stu-pos-head h2 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.15rem;
  font-weight: 700;
  color: var(--fg);
}

.vm-stu-hint-pill {
  padding: 3px 10px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid var(--line);
  color: var(--muted);
  font-size: 0.74rem;
  font-weight: 600;
}

.vm-stu-cand-grid {
  padding: 18px 22px;
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
}

.vm-stu-cand {
  width: 100%;
  padding: 14px 16px;
  border-radius: 16px;
  border: 1.5px solid var(--line);
  background: #ffffff;
  display: flex;
  align-items: center;
  gap: 14px;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease, box-shadow 0.16s ease;
}

.vm-stu-cand:hover {
  border-color: #93c5fd;
  background: rgba(238, 244, 255, 0.45);
}

.vm-stu-cand--selected {
  border-color: var(--brand);
  background: var(--soft);
  box-shadow: 0 8px 20px rgba(29, 78, 216, 0.1);
}

.vm-stu-radio {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 2px solid #cbd5e1;
  display: grid;
  place-items: center;
  flex: none;
  background: #ffffff;
}

.vm-stu-radio--checked {
  border-color: var(--brand);
  background: var(--brand);
}

.vm-stu-radio--checked i {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #ffffff;
}

.vm-stu-cand-photo {
  width: 56px;
  height: 56px;
  border-radius: 14px;
  object-fit: cover;
  border: 2px solid var(--line);
  flex: none;
}

.vm-stu-cand-name {
  margin: 0 0 4px;
  font-family: var(--head);
  font-size: 1rem;
  font-weight: 700;
  color: var(--fg);
}

.vm-stu-party-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 10px;
  border-radius: 999px;
  background: #f1f5f9;
  border: 1px solid var(--line);
  color: var(--muted);
  font-size: 0.72rem;
  font-weight: 600;
}

.vm-stu-party-pill--blue {
  background: #ffffff;
  border-color: #c7d9f8;
  color: var(--brand);
}

.vm-stu-submit-bar {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 22px;
  padding: 20px 24px;
  box-shadow: 0 14px 32px rgba(15, 27, 61, 0.05);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px 20px;
}

.vm-stu-submit-title {
  margin: 0;
  font-family: var(--head);
  font-size: 1.05rem;
  font-weight: 700;
  color: var(--fg);
}

.vm-stu-submit-sub {
  margin: 3px 0 0;
  font-size: 0.84rem;
  color: var(--muted);
}

.vm-stu-abstain {
  margin: 5px 0 0;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 0.8rem;
  font-weight: 600;
  color: #b45309;
}

.vm-stu-abstain svg {
  width: 14px;
  height: 14px;
}

.vm-stu-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 42px;
  padding: 0 22px;
  border-radius: 999px;
  border: 0;
  font-family: var(--body);
  font-size: 0.88rem;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.16s ease, background-color 0.16s ease, opacity 0.16s ease;
}

.vm-stu-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.vm-stu-btn svg {
  width: 16px;
  height: 16px;
}

.vm-stu-btn--full {
  width: 100%;
}

.vm-stu-btn--brand {
  background: var(--brand);
  color: #ffffff;
}

.vm-stu-btn--brand:hover:not(:disabled) {
  background: var(--brand-h);
}

.vm-stu-btn--green {
  background: #16a34a;
  color: #ffffff;
}

.vm-stu-btn--green:hover:not(:disabled) {
  background: #15803d;
}

.vm-stu-btn--danger {
  background: #dc2626;
  color: #ffffff;
}

.vm-stu-btn--danger:hover:not(:disabled) {
  background: #b91c1c;
}

@media (min-width: 640px) {
  .vm-stu-inner {
    padding: 24px 24px 44px;
  }
}

@media (min-width: 960px) {
  .vm-stu-inner {
    padding: 28px 28px 48px;
  }
  .vm-stu-cand-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>

<style>
/* Voting CONFIRM Modal (Teleported) */
.vm-stu-modal-head {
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

.vm-stu-modal-head-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.vm-stu-modal-ico {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  background: #f5b700;
  color: #1a1300;
  display: grid;
  place-items: center;
  flex: none;
}

.vm-stu-modal-ico svg {
  width: 19px;
  height: 19px;
}

.vm-stu-modal-head h2 {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.1rem;
  font-weight: 700;
  color: #ffffff;
}

.vm-stu-modal-head p {
  margin: 2px 0 0;
  font-size: 0.76rem;
  color: #dbeafe;
}

.vm-stu-modal-close {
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

.vm-stu-modal-close:hover {
  background: rgba(255, 255, 255, 0.16);
}

.vm-stu-modal-close svg {
  width: 18px;
  height: 18px;
}

.vm-stu-modal-body {
  padding: 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  color: #0f1b3d;
}

.vm-stu-modal-q {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.1rem;
  font-weight: 600;
  color: #0f1b3d;
  line-height: 1.35;
}

.vm-stu-modal-warn {
  padding: 12px 14px;
  border-radius: 14px;
  background: #fffbeb;
  border: 1px solid #fde68a;
  color: #78350f;
  font-size: 0.82rem;
  line-height: 1.5;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.vm-stu-modal-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
</style>

