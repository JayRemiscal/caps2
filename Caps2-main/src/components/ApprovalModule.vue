<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';
import { CheckCircle2, XCircle, Calendar, Clock, Users, Vote, AlertTriangle } from 'lucide-vue-next';
import ImageWithFallback from './common/ImageWithFallback.vue';
import PartyListDisplay from './PartyListDisplay.vue';
import { candidateService } from '../services/candidateService';
import type { CandidacyApplication } from '../services/candidateService';
import { electionService } from '../services/electionService';
import { partyService } from '../services/partyService';
import { notificationService } from '../services/notificationService';
import { emailService } from '../services/emailService';
import { activityLogService } from '../services/activityLogService';
import { supabase } from '../lib/supabase';

const props = withDefaults(defineProps<{ userName?: string }>(), {
  userName: 'CeSA Admin',
});

// Extended type: candidacy_applications row + live candidate table status
interface ApprovalEntry extends CandidacyApplication {
  candidateStatus: 'pending' | 'submitted' | 'approved' | 'rejected' | 'pending_president_approval' | null;
  platform?: string;
  photo?: string;
}
const candidates = ref<ApprovalEntry[]>([]);
const selectedPosition = ref<string>('all');
const ballotPublished = ref(false);
const electionConfigId = ref<number | undefined>(undefined);

const ballotSetup = ref({
  electionName: 'Student Council Elections 2024',
  preElectionStartDate: '2025-02-01',
  preElectionEndDate: '2025-03-01',
  votingStartDate: '2025-03-11',
  votingEndDate: '2025-03-15',
  votingStartTime: '08:00',
  votingEndTime: '17:00',
  postElectionStartDate: '2025-03-16',
  postElectionEndDate: '',
  positions: ['President', 'Vice President for Religious Affairs', 'Vice President for Social Affairs', 'Vice President for Records', 'Vice President for Business and Finance', 'Executive Director for Sports', 'Executive Director for Literature, Music and Arts', 'Executive Director of Publication'],
});

const currentPhase = ref<'pre-election' | 'voting' | 'post-election' | 'none'>('none');
const currentElectionPhase = ref<string>('No Active Election');
const isCandidacyPhase = computed(() => currentElectionPhase.value === 'Filing of Candidacy');
let intervalId: ReturnType<typeof setInterval>;

// Archive Election — clears all election data from Supabase
// Pending candidates are deleted; approved ones are cleared along with all election data.
const archiveElection = async () => {
  try {
    console.log('Auto-archiving election...');
    // Automatically archive active audit logs before resetting election tables
    await activityLogService.archiveActiveAuditLogsOnly(
      crypto.randomUUID(),
      ballotSetup.value.electionName || 'Auto-Archived Election',
      '',
      ballotSetup.value.votingStartDate || new Date().toISOString().split('T')[0]
    );
    // Explicitly delete pending candidates first
    await supabase.from('candidates').delete().eq('status', 'pending');
    // Then clear all remaining election data
    await supabase.from('vote_choices').delete().neq('id', 0);
    await supabase.from('votes').delete().neq('id', 0);
    await supabase.from('candidates').delete().neq('id', '');
    await supabase.from('candidacy_applications').delete().neq('id', '');
    await supabase.from('election_config').delete().neq('id', 0);
    await supabase.from('students').update({ has_voted: false, is_candidate: false }).eq('status', 'active');
    console.log('Election archived successfully');
    window.dispatchEvent(new Event('ballotSetupChanged'));
  } catch (error) {
    console.error('Failed to archive election:', error);
  }
};

const getCurrentPhase = (): 'pre-election' | 'voting' | 'post-election' | 'none' => {
  const now = new Date();
  const preStart = ballotSetup.value.preElectionStartDate;
  const preEnd = ballotSetup.value.preElectionEndDate;
  const votingStart = ballotSetup.value.votingStartDate;
  const votingEnd = ballotSetup.value.votingEndDate;
  const postStart = ballotSetup.value.postElectionStartDate;
  const postEnd = ballotSetup.value.postElectionEndDate;

  if (postEnd) {
    const postEndDate = new Date(postEnd);
    if (now >= postEndDate) {
      archiveElection(); // async but fire-and-forget
      return 'none';
    }
  }

  // Check if in pre-election phase
  if (preStart && preEnd) {
    const preStartDate = new Date(preStart);
    const preEndDate = new Date(preEnd);
    if (now >= preStartDate && now <= preEndDate) {
      return 'pre-election';
    }
  }

  // Check if in voting phase
  if (votingStart && votingEnd) {
    const votingStartDate = new Date(votingStart);
    const votingEndDate = new Date(votingEnd);
    if (now >= votingStartDate && now <= votingEndDate) {
      return 'voting';
    }
  }

  // Check if in post-election phase
  if (postStart) {
    const postStartDate = new Date(postStart);
    if (now >= postStartDate) {
      // Only return post-election if we haven't passed the end date
      if (!postEnd || now < new Date(postEnd)) {
        return 'post-election';
      }
    }
  }

  return 'none';
};

const loadPublishStatus = async () => {
  try {
    const config = await electionService.getConfig();
    if (config) {
      electionConfigId.value = config.id;
      ballotPublished.value = config.ballotPublished ?? false;
    }
  } catch (error) {
    console.error('Failed to load publish status:', error);
  }
};

const updateCurrentPhase = async () => {
  currentElectionPhase.value = await electionService.getCurrentPhase(true);
  currentPhase.value = getCurrentPhase();
};

onMounted(async () => {
  try {
    // Load ALL submitted candidacy applications + cross-reference candidates table for live status
    const [allApps, allCandidates] = await Promise.all([
      candidateService.getAllApplications(),
      candidateService.getAllCandidates(),
    ]);
    const submitted = allApps.filter(a => a.status !== 'draft');
    candidates.value = submitted.map(a => {
      const match = allCandidates.find(c => c.studentId === a.studentId);
      return {
        ...a,
        fullName: a.fullName,
        platform: a.platformStatement,
        photo: a.photoUrl,
        candidateStatus: match?.status ?? null,
      } as ApprovalEntry;
    });
  } catch (error) {
    console.error('Failed to load candidates:', error);
  }

  // Load publish status + ballot setup from Supabase
  await loadPublishStatus();

  try {
    const config = await electionService.getConfig();
    if (config) {
      ballotSetup.value = {
        electionName: config.electionName || 'Student Council Elections 2024',
        preElectionStartDate: config.preElectionStart?.split('T')[0] || '2025-02-01',
        preElectionEndDate: config.preElectionEnd?.split('T')[0] || '2025-03-01',
        votingStartDate: config.votingStart?.split('T')[0] || '2025-03-11',
        votingEndDate: config.votingEnd?.split('T')[0] || '2025-03-15',
        votingStartTime: config.votingStart?.split('T')[1]?.slice(0, 5) || '08:00',
        votingEndTime: config.votingEnd?.split('T')[1]?.slice(0, 5) || '17:00',
        postElectionStartDate: config.postElectionStart?.split('T')[0] || '2025-03-16',
        postElectionEndDate: config.postElectionEnd?.split('T')[0] || '',
        positions: ['President', 'Vice President for Religious Affairs', 'Vice President for Social Affairs',
          'Vice President for Records', 'Vice President for Business and Finance',
          'Executive Director for Sports', 'Executive Director for Literature, Music and Arts',
          'Executive Director of Publication'],
      };
    }
  } catch (error) {
    console.error('Failed to load ballot setup:', error);
  }

  updateCurrentPhase();
  intervalId = setInterval(updateCurrentPhase, 30000);
  window.addEventListener('ballotPublished', loadPublishStatus);
  window.addEventListener('ballotSetupChanged', updateCurrentPhase);
});

onUnmounted(() => {
  window.removeEventListener('ballotPublished', loadPublishStatus);
  window.removeEventListener('ballotSetupChanged', updateCurrentPhase);
  clearInterval(intervalId);
});

// Removed: saveCandidates (data goes to Supabase on each action)
// Removed: saveBallotSetup (handled by ElectionSetup.vue via electionService)

const handlePublishBallot = async () => {
  if (electionConfigId.value === undefined) {
    alert('No active election found. Please set up the election first.');
    return;
  }
  try {
    await electionService.setPublished(electionConfigId.value, true);
    ballotPublished.value = true;
    activityLogService.log(
      props.userName || 'CeSA Admin',
      'admin',
      'PUBLISH_BALLOT',
      `Published official election ballot for "${ballotSetup.value.electionName}"`
    );

    // Broadcast in-app notification to all students and faculty
    const notifTitle = 'Voting Is Now Live! 🗳️';
    const notifMessage = 'The official ballot has been published and the election is now live! Log in to cast your vote.';
    notificationService.broadcastToAll(notifTitle, notifMessage, 'voting_started').catch(err => {
      console.error('Failed broadcasting voting started notification:', err);
    });

    alert('Ballot has been published! Students can now view candidates during the voting phase.');
  } catch (error) {
    console.error('Failed to publish ballot:', error);
    alert('Failed to publish ballot. Please try again.');
  }
};

const handleUnpublishBallot = async () => {
  if (electionConfigId.value === undefined) return;
  try {
    await electionService.setPublished(electionConfigId.value, false);
    ballotPublished.value = false;
    activityLogService.log(
      props.userName || 'CeSA Admin',
      'admin',
      'UNPUBLISH_BALLOT',
      `Unpublished official election ballot for "${ballotSetup.value.electionName}"`
    );
    alert('Ballot has been unpublished. Students will not see candidates until it is published again.');
  } catch (error) {
    console.error('Failed to unpublish ballot:', error);
  }
};

const reloadCandidates = async () => {
  try {
    const [allApps, allCandidates] = await Promise.all([
      candidateService.getAllApplications(),
      candidateService.getAllCandidates(),
    ]);
    const submitted = allApps.filter(a => a.status !== 'draft');
    candidates.value = submitted.map(a => {
      const match = allCandidates.find(c => c.studentId === a.studentId);
      return {
        ...a,
        fullName: a.fullName,
        platform: a.platformStatement,
        photo: a.photoUrl,
        candidateStatus: match?.status ?? null,
      } as ApprovalEntry;
    });
  } catch (error) {
    console.error('Failed to reload candidates:', error);
  }
};

const handleApprove = async (app: ApprovalEntry) => {
  const phase = await electionService.getCurrentPhase(true);
  currentElectionPhase.value = phase;
  if (phase !== 'Filing of Candidacy') {
    alert(`Cannot approve candidate application. Candidate applications can only be accepted and approved during the "Filing of Candidacy" phase.\n\nApprovals are locked during Voting and Result phases.\nCurrent phase: "${phase}".`);
    return;
  }

  try {
    // First check if there's already a candidates record for this student
    const existingCandidates = await candidateService.getAllCandidates();
    const existing = existingCandidates.find(c => c.studentId === app.studentId);

    // null/empty partyAffiliation also means Independent
    const isIndependent = !app.partyAffiliation || app.partyAffiliation.trim().toLowerCase() === 'independent';
    const isPresident = app.positionApplying === 'President';
    // Presidential candidates don't wait for president approval; they ARE the president
    const nextStatus = (isIndependent || isPresident) ? 'approved' : 'pending_president_approval';

    if (existing) {
      // Update the existing record's status
      await candidateService.updateCandidateStatus(existing.id, nextStatus);
    } else {
      // No existing record — create one using the application data
      await candidateService.upsertCandidate({
        id: app.id,
        studentId: app.studentId,
        fullName: app.fullName,
        email: app.email,
        gradeLevel: app.gradeLevel,
        position: app.positionApplying,
        platform: app.platformStatement,
        photoUrl: app.photoUrl,
        partyAffiliation: app.partyAffiliation,
        status: nextStatus,
        applicationDate: app.submittedDate ?? new Date().toISOString(),
      });
    }

    await Promise.allSettled([
      candidateService.updateApplicationStatus(app.id, 'approved', 'CeSA Admin'),
      candidateService.updateApplicationStatusByStudentId(app.studentId, 'approved', 'CeSA Admin'),
    ]);

    // If approving a President with a party, also approve their created party
    if (isPresident && !isIndependent && app.studentId) {
      try {
        const party = await partyService.getPartyByCreator(app.studentId);
        if (party && party.status !== 'approved') {
          await partyService.updatePartyStatus(party.id, 'approved', 'CeSA Admin');
        }
      } catch (partyErr) {
        console.error('Failed to auto-approve party for president:', partyErr);
      }
    }

    // Reflect in local state
    candidates.value = candidates.value.map(c =>
      c.id === app.id ? { ...c, candidateStatus: nextStatus } : c
    );
    activityLogService.log(
      props.userName || 'CeSA Admin',
      'admin',
      'APPROVE_CANDIDATE',
      nextStatus === 'approved'
        ? `Approved candidate ${app.fullName} (${app.partyAffiliation || 'Independent'}) for ${app.positionApplying}`
        : `Approved and forwarded candidate ${app.fullName} (${app.partyAffiliation || 'Party'}) for ${app.positionApplying} to party president`
    );

    // If fully approved (e.g. Independent candidate), send approval email to candidate
    if (nextStatus === 'approved' && app.email) {
      emailService.sendCandidacyResult(
        app.email,
        app.fullName,
        app.positionApplying,
        app.partyAffiliation || 'Independent',
        'approved',
        'CeSA Admin'
      ).catch(e => console.error('Failed to send approval email:', e));
    }

    // If forwarded to party president for review/approval, alert the party president
    if (nextStatus === 'pending_president_approval' && app.partyAffiliation) {
      try {
        const party = await partyService.getPartyByName(app.partyAffiliation);
        if (party && party.creatorStudentId) {
          // 1. In-App notification for the party president
          await notificationService.create({
            id: `notif_${Date.now()}_party_fwd`,
            recipientType: 'student',
            recipientId: party.creatorStudentId,
            title: 'Party Application Ready for Review',
            message: `${app.fullName} has applied to run for ${app.positionApplying} in ${party.partyName} and has been approved by admin. Please review and accept them in Pre-Election.`,
            isRead: false,
            notificationType: 'party_application',
            relatedId: app.id,
          });

          // 2. Email alert to the party president
          const { studentService } = await import('../services/studentService');
          const president = await studentService.getById(party.creatorStudentId);
          if (president?.email) {
            emailService.sendPartyApplicationAlert(
              president.email,
              president.fullName,
              party.partyName,
              app.fullName,
              app.positionApplying,
              app.gradeLevel
            ).catch(err => console.error('Failed to email party president on admin forward:', err));
          }
        }
      } catch (err) {
        console.error('Failed to alert party president of verified candidate:', err);
      }
    }

    window.dispatchEvent(new Event('notificationsUpdated'));
    window.dispatchEvent(new Event('partyApplicationsUpdated'));
    setTimeout(() => window.dispatchEvent(new CustomEvent('candidatesUpdated')), 100);
  } catch (error) {
    console.error('Failed to approve candidate:', error);
    alert('Failed to approve candidate. Please try again.');
  }
};
// Set an approved/forwarded candidate back to pending for re-review
const handleSetPending = async (app: ApprovalEntry) => {
  const phase = await electionService.getCurrentPhase(true);
  currentElectionPhase.value = phase;
  if (phase !== 'Filing of Candidacy') {
    alert(`Cannot modify candidate status. Candidate applications can only be modified during the "Filing of Candidacy" phase.\n\nCurrent phase is "${phase}".`);
    return;
  }

  try {
    const existingCandidates = await candidateService.getAllCandidates();
    const existing = existingCandidates.find(c => c.studentId === app.studentId);
    
    if (existing) {
      await candidateService.updateCandidateStatus(existing.id, 'pending');
    }

    await Promise.allSettled([
      candidateService.updateApplicationStatus(app.id, 'submitted', ''),
      candidateService.updateApplicationStatusByStudentId(app.studentId, 'submitted', ''),
    ]);

    candidates.value = candidates.value.map(c =>
      c.id === app.id ? { ...c, candidateStatus: 'pending' } : c
    );
    setTimeout(() => window.dispatchEvent(new CustomEvent('candidatesUpdated')), 100);
  } catch (error) {
    console.error('Failed to set candidate to pending:', error);
    alert('Failed to update candidate status. Please try again.');
  }
};

const updateBallotSetupDate = (field: keyof typeof ballotSetup.value, value: string) => {
  (ballotSetup.value as any)[field] = value;
  // Note: date changes here are display-only; full save is done via ElectionSetup.vue
  updateCurrentPhase();
};

// Reload when candidates updated elsewhere
window.addEventListener('candidatesUpdated', reloadCandidates);
onUnmounted(() => window.removeEventListener('candidatesUpdated', reloadCandidates));

const groupedCandidates = computed(() => {
  return candidates.value.reduce((acc, c) => {
    const pos = c.positionApplying;
    if (!acc[pos]) acc[pos] = [];
    acc[pos].push(c);
    return acc;
  }, {} as Record<string, ApprovalEntry[]>);
});

const approvedCount = computed(() => candidates.value.filter(c => c.candidateStatus === 'approved').length);
const pendingCount = computed(() => candidates.value.filter(c => !c.candidateStatus || c.candidateStatus === 'pending').length);
const presidentPendingCount = computed(() => candidates.value.filter(c => c.candidateStatus === 'pending_president_approval').length);
</script>

<template>
  <div class="space-y-6">

    <!-- Statistics Cards -->
    <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-3 sm:p-6">
        <div class="flex items-center justify-between">
          <div>
            <p class="text-sm text-slate-600">Total</p>
            <p class="text-slate-900 mt-1">{{ candidates.length }}</p>
          </div>
          <div class="w-12 h-12 bg-indigo-50 rounded-lg flex items-center justify-center">
            <Users class="w-6 h-6 text-indigo-500" />
          </div>
        </div>
      </div>

      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-3 sm:p-6">
        <div class="flex items-center justify-between">
          <div>
            <p class="text-sm text-slate-600">Pending Review</p>
            <p class="text-slate-900 mt-1">{{ pendingCount }}</p>
          </div>
          <div class="w-12 h-12 bg-amber-50 rounded-lg flex items-center justify-center">
            <Clock class="w-6 h-6 text-amber-500" />
          </div>
        </div>
      </div>

      <div class="bg-white rounded-xl shadow-sm border border-purple-100 p-3 sm:p-6">
        <div class="flex items-center justify-between">
          <div>
            <p class="text-sm text-slate-600">Awaiting President</p>
            <p class="text-purple-700 mt-1 font-bold">{{ presidentPendingCount }}</p>
          </div>
          <div class="w-12 h-12 bg-purple-50 rounded-lg flex items-center justify-center">
            <Clock class="w-6 h-6 text-purple-500" />
          </div>
        </div>
      </div>

      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-3 sm:p-6">
        <div class="flex items-center justify-between">
          <div>
            <p class="text-sm text-slate-600">Fully Approved</p>
            <p class="text-slate-900 mt-1">{{ approvedCount }}</p>
          </div>
          <div class="w-12 h-12 bg-green-50 rounded-lg flex items-center justify-center">
            <CheckCircle2 class="w-6 h-6 text-green-500" />
          </div>
        </div>
      </div>
    </div>

    <!-- Ballot Setup -->
    <div class="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
      <div class="flex items-center justify-between mb-6">
        <h2 class="text-slate-900">Election Schedule & Ballot Setup</h2>
        
        <!-- Current Phase Indicator -->
        <div class="flex items-center gap-2">
          <span class="text-sm text-slate-600">Current Phase:</span>
          <span v-if="currentPhase === 'pre-election'" class="px-3 py-1 bg-indigo-100 text-indigo-700 rounded-full text-sm flex items-center gap-1">
            <div class="w-2 h-2 bg-indigo-500 rounded-full animate-pulse"></div>
            Filing of Candidacy
          </span>
          <span v-else-if="currentPhase === 'voting'" class="px-3 py-1 bg-green-100 text-green-700 rounded-full text-sm flex items-center gap-1">
            <div class="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
            Voting Active
          </span>
          <span v-else-if="currentPhase === 'post-election'" class="px-3 py-1 bg-purple-100 text-purple-700 rounded-full text-sm flex items-center gap-1">
            <div class="w-2 h-2 bg-purple-500 rounded-full animate-pulse"></div>
            Result
          </span>
          <span v-else class="px-3 py-1 bg-slate-100 text-slate-700 rounded-full text-sm">
            Not Started
          </span>
        </div>
      </div>
      
      <div class="space-y-6">
        <!-- Pre-Election Phase -->
        <div class="p-4 bg-indigo-50 border border-indigo-200 rounded-lg">
          <h3 class="text-slate-900 mb-4 flex items-center gap-2">
            <div class="w-2 h-2 bg-indigo-500 rounded-full"></div>
            Filing of Candidacy (Candidacy Application Period)
          </h3>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="block text-sm text-slate-700 mb-2">
                <Calendar class="w-4 h-4 inline mr-1" />
                Start Date
              </label>
              <input
                type="date"
                :value="ballotSetup.preElectionStartDate"
                @input="e => updateBallotSetupDate('preElectionStartDate', (e.target as HTMLInputElement).value)"
                class="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
            </div>
            <div>
              <label class="block text-sm text-slate-700 mb-2">
                <Calendar class="w-4 h-4 inline mr-1" />
                End Date
              </label>
              <input
                type="date"
                :value="ballotSetup.preElectionEndDate"
                @input="e => updateBallotSetupDate('preElectionEndDate', (e.target as HTMLInputElement).value)"
                class="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
            </div>
          </div>
          <p class="text-xs text-indigo-700 mt-2">
            Students can apply for candidacy during this period
          </p>
        </div>

        <!-- Voting Phase -->
        <div class="p-4 bg-green-50 border border-green-200 rounded-lg">
          <h3 class="text-slate-900 mb-4 flex items-center gap-2">
            <div class="w-2 h-2 bg-green-500 rounded-full"></div>
            Voting (Active Voting Process)
          </h3>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label class="block text-sm text-slate-700 mb-2">
                <Calendar class="w-4 h-4 inline mr-1" />
                Start Date
              </label>
              <input
                type="date"
                :value="ballotSetup.votingStartDate"
                @input="e => updateBallotSetupDate('votingStartDate', (e.target as HTMLInputElement).value)"
                class="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
              />
            </div>
            <div>
              <label class="block text-sm text-slate-700 mb-2">
                <Calendar class="w-4 h-4 inline mr-1" />
                End Date
              </label>
              <input
                type="date"
                :value="ballotSetup.votingEndDate"
                @input="e => updateBallotSetupDate('votingEndDate', (e.target as HTMLInputElement).value)"
                class="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
              />
            </div>
            <div>
              <label class="block text-sm text-slate-700 mb-2">
                <Clock class="w-4 h-4 inline mr-1" />
                Start Time
              </label>
              <input
                type="time"
                :value="ballotSetup.votingStartTime"
                @input="e => updateBallotSetupDate('votingStartTime', (e.target as HTMLInputElement).value)"
                class="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
              />
            </div>
            <div>
              <label class="block text-sm text-slate-700 mb-2">
                <Clock class="w-4 h-4 inline mr-1" />
                End Time
              </label>
              <input
                type="time"
                :value="ballotSetup.votingEndTime"
                @input="e => updateBallotSetupDate('votingEndTime', (e.target as HTMLInputElement).value)"
                class="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
              />
            </div>
          </div>
          <p class="text-xs text-green-700 mt-2">
            Students can cast their votes during this time window
          </p>
        </div>

        <!-- Post-Election Phase -->
        <div class="p-4 bg-purple-50 border border-purple-200 rounded-lg">
          <h3 class="text-slate-900 mb-4 flex items-center gap-2">
            <div class="w-2 h-2 bg-purple-500 rounded-full"></div>
            Result (Results Publication)
          </h3>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="block text-sm text-slate-700 mb-2">
                <Calendar class="w-4 h-4 inline mr-1" />
                Results Publication Date
              </label>
              <input
                type="date"
                :value="ballotSetup.postElectionStartDate"
                @input="e => updateBallotSetupDate('postElectionStartDate', (e.target as HTMLInputElement).value)"
                class="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              />
            </div>
            <div class="flex items-end">
              <div class="text-sm text-slate-600">
                Results will be automatically published and accessible to all students
              </div>
            </div>
          </div>
          <p class="text-xs text-purple-700 mt-2">
            Official results will be published and winners announced on this date
          </p>
        </div>
      </div>

      <!-- Timeline Summary -->
      <div v-if="ballotSetup" class="mt-6 p-4 bg-slate-50 border border-slate-200 rounded-lg">
        <h4 class="text-sm text-slate-700 mb-3">Election Timeline Summary</h4>
        <div class="space-y-2 text-sm">
          <div class="flex items-start gap-3">
            <div class="w-5 h-5 bg-indigo-100 rounded flex items-center justify-center flex-shrink-0 mt-0.5">
              <div class="w-2 h-2 bg-indigo-500 rounded-full"></div>
            </div>
            <div v-if="ballotSetup.preElectionStartDate && ballotSetup.preElectionEndDate">
              <span class="text-slate-900">Pre-Election:</span>
              <span class="text-slate-600">
                {{ new Date(ballotSetup.preElectionStartDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) }} - {{ new Date(ballotSetup.preElectionEndDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) }}
              </span>
            </div>
          </div>
          <div class="flex items-start gap-3">
            <div class="w-5 h-5 bg-green-100 rounded flex items-center justify-center flex-shrink-0 mt-0.5">
              <div class="w-2 h-2 bg-green-500 rounded-full"></div>
            </div>
            <div v-if="ballotSetup.votingStartDate && ballotSetup.votingEndDate">
              <span class="text-slate-900">Voting:</span>
              <span class="text-slate-600">
                {{ new Date(ballotSetup.votingStartDate).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) }} to {{ new Date(ballotSetup.votingEndDate).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) }} from {{ ballotSetup.votingStartTime }} to {{ ballotSetup.votingEndTime }}
              </span>
            </div>
          </div>
          <div class="flex items-start gap-3">
            <div class="w-5 h-5 bg-purple-100 rounded flex items-center justify-center flex-shrink-0 mt-0.5">
              <div class="w-2 h-2 bg-purple-500 rounded-full"></div>
            </div>
            <div v-if="ballotSetup.postElectionStartDate">
              <span class="text-slate-900">Results:</span>
              <span class="text-slate-600">
                {{ new Date(ballotSetup.postElectionStartDate).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Party List Display -->
    <div class="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
      <h2 class="text-slate-900 mb-6">Party Lists & Members</h2>
      <PartyListDisplay :showOnlyApproved="true" />
    </div>

    <!-- Candidates by Position -->
    <div v-if="!isCandidacyPhase" class="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start sm:items-center gap-3 text-amber-900 text-sm shadow-xs">
      <AlertTriangle class="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5 sm:mt-0" />
      <div class="flex-1">
        <strong class="font-bold">Application Approvals Locked:</strong> Candidate applications can only be accepted and approved during the <strong>Filing of Candidacy</strong> phase.
        Approvals are disabled during Voting and Result phases. (Current phase: <span class="font-bold underline text-amber-950">{{ currentElectionPhase }}</span>).
      </div>
    </div>

    <div
      v-for="(positionCandidates, position) in groupedCandidates"
      :key="position"
      class="bg-white rounded-2xl shadow-sm border border-slate-200 p-6"
    >
      <div class="flex items-center justify-between mb-6">
        <h2 class="text-slate-900">{{ position }}</h2>
        <span class="px-3 py-1 bg-slate-100 text-slate-700 rounded-full text-sm">
          {{ positionCandidates.length }} candidate{{ positionCandidates.length !== 1 ? 's' : '' }}
        </span>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div
          v-for="candidate in positionCandidates"
          :key="candidate.id"
          :class="[
            'rounded-xl border-2 p-4 transition-all',
            candidate.candidateStatus === 'approved'
              ? 'border-green-200 bg-green-50'
              : candidate.candidateStatus === 'pending_president_approval'
              ? 'border-purple-200 bg-purple-50/40'
              : 'border-amber-200 bg-amber-50/40'
          ]"
        >
          <div class="flex gap-4">
            <ImageWithFallback v-if="candidate.photo"
              :src="candidate.photo"
              :alt="candidate.fullName"
              class="w-20 h-20 rounded-lg object-cover flex-shrink-0"
            />
            
            <div class="flex-1 min-w-0">
              <h3 class="text-slate-900">{{ candidate.fullName }}</h3>
              <p class="text-sm text-slate-600">{{ candidate.studentId }}</p>
              <div class="flex items-center gap-3 mt-2">
                <span class="text-xs text-slate-600">{{ candidate.gradeLevel }}</span>
                <span v-if="candidate.partyAffiliation" class="text-xs text-slate-600 flex items-center gap-1">
                  <Users class="w-3 h-3" />
                  {{ candidate.partyAffiliation }}
                </span>
              </div>
              <!-- Application Status Badge -->
              <div class="mt-2">
                <span v-if="candidate.candidateStatus === 'approved'" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-green-100 text-green-700 border border-green-300">
                  <CheckCircle2 class="w-3 h-3" /> APPROVED
                </span>
                <span v-else-if="candidate.candidateStatus === 'pending_president_approval'" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-700 border border-purple-300">
                  <Clock class="w-3 h-3" /> PENDING PRESIDENT APPROVAL
                </span>
                <span v-else class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-700 border border-amber-300">
                  <Clock class="w-3 h-3" /> PENDING REVIEW
                </span>
              </div>
            </div>

            <!-- corner icon -->
            <div v-if="candidate.candidateStatus === 'approved'" class="flex-shrink-0">
              <div class="w-8 h-8 bg-green-500 rounded-full flex items-center justify-center">
                <CheckCircle2 class="w-5 h-5 text-white" />
              </div>
            </div>
            <div v-else-if="candidate.candidateStatus === 'pending_president_approval'" class="flex-shrink-0">
              <div class="w-8 h-8 bg-purple-500 rounded-full flex items-center justify-center">
                <Clock class="w-5 h-5 text-white" />
              </div>
            </div>
            <div v-else class="flex-shrink-0">
              <div class="w-8 h-8 bg-amber-400 rounded-full flex items-center justify-center">
                <Clock class="w-5 h-5 text-white" />
              </div>
            </div>
          </div>

          <p class="text-sm text-slate-600 mt-3 line-clamp-2">{{ candidate.platform }}</p>

          <!-- Pending: show Approve button (send to president) -->
          <div v-if="!candidate.candidateStatus || candidate.candidateStatus === 'pending'" class="flex gap-2 mt-4">
            <button
              @click="handleApprove(candidate)"
              :disabled="!isCandidacyPhase"
              :class="[
                'flex-1 px-4 py-2 flex items-center justify-center gap-2 font-bold rounded-lg transition-all shadow-md',
                isCandidacyPhase
                  ? 'bg-gradient-to-r from-[#33AA33] to-[#66CC66] hover:from-[#2a8c2a] hover:to-[#33AA33] text-white cursor-pointer'
                  : 'bg-slate-300 text-slate-500 cursor-not-allowed opacity-60'
              ]"
              :title="isCandidacyPhase ? 'Approve candidate application' : `Approvals are locked during ${currentElectionPhase}`"
            >
              <CheckCircle2 class="w-4 h-4" />
              {{ (!candidate.partyAffiliation || candidate.partyAffiliation.trim().toLowerCase() === 'independent') ? 'Approve Application' : 'Approve → Send to President' }}
            </button>
          </div>

          <!-- Pending President Approval: show Set Back to Pending button -->
          <div v-if="candidate.candidateStatus === 'pending_president_approval'" class="flex gap-2 mt-4">
            <button
              @click="handleSetPending(candidate)"
              :disabled="!isCandidacyPhase"
              :class="[
                'flex-1 px-4 py-2 flex items-center justify-center gap-2 font-semibold rounded-lg transition-colors',
                isCandidacyPhase
                  ? 'bg-amber-500 hover:bg-amber-600 text-white cursor-pointer'
                  : 'bg-slate-300 text-slate-500 cursor-not-allowed opacity-60'
              ]"
              :title="isCandidacyPhase ? 'Set candidate back to pending' : `Action disabled during ${currentElectionPhase}`"
            >
              <Clock class="w-4 h-4" />
              Set Back to Pending
            </button>
          </div>

          <!-- Fully Approved: show Set Back to Pending button -->
          <div v-if="candidate.candidateStatus === 'approved'" class="flex gap-2 mt-4">
            <button
              @click="handleSetPending(candidate)"
              :disabled="!isCandidacyPhase"
              :class="[
                'flex-1 px-4 py-2 flex items-center justify-center gap-2 font-semibold rounded-lg transition-colors',
                isCandidacyPhase
                  ? 'bg-amber-500 hover:bg-amber-600 text-white cursor-pointer'
                  : 'bg-slate-300 text-slate-500 cursor-not-allowed opacity-60'
              ]"
              :title="isCandidacyPhase ? 'Set candidate back to pending' : `Action disabled during ${currentElectionPhase}`"
            >
              <Clock class="w-4 h-4" />
              Set Back to Pending
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Finalize Ballot -->
    <div class="flex justify-end">
      <div v-if="ballotPublished" class="flex items-center gap-3">
        <span class="text-sm text-green-600 flex items-center gap-2">
          <CheckCircle2 class="w-4 h-4" />
          {{ currentPhase === 'voting' ? 'Ballot Auto-Published (Voting Phase Active)' : 'Ballot Published' }}
        </span>
        <button
          @click="handleUnpublishBallot"
          class="px-6 py-3 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors"
        >
          Unpublish Ballot
        </button>
      </div>
      <button
        v-else
        @click="handlePublishBallot"
        class="px-6 py-3 bg-indigo-500 text-white rounded-lg hover:bg-indigo-600 transition-colors"
      >
        Finalize Ballot & Publish
      </button>
    </div>
  </div>
</template>
