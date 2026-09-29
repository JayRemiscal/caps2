<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';
import { Trophy, Download, Users, UserX, TrendingUp, Award, Archive, Calendar, Eye, X, Save } from 'lucide-vue-next';
import ImageWithFallback from './common/ImageWithFallback.vue';
import { voteService } from '../services/voteService';
import { candidateService } from '../services/candidateService';
import { studentService } from '../services/studentService';
import { electionService } from '../services/electionService';
import { supabase } from '../lib/supabase';
import { activityLogService } from '../services/activityLogService';
import { generateReportHTML, openReportBlob } from '../utils/reportGenerator';
import Skeleton from './ui/skeleton.vue';
import BaseModal from './common/BaseModal.vue';

interface ElectionResult {
  position: string;
  candidates: {
    id: string;
    name: string;
    photo: string;
    partyName?: string;
    votes: number;
    percentage: number;
    isWinner: boolean;
    isTied?: boolean;
    isTieLoser?: boolean;
    isUnopposed: boolean;
    percentageOfTotalPopulation: string | undefined;
  }[];
}

interface ArchivedElection {
  id: string;
  title: string;
  date: string;
  academicYear: string;
  totalVotes: number;
  validVotes: number;
  invalidVotes: number;
  turnoutRate: string;
  results: ElectionResult[];
}

interface Props {
  userRole: 'voter' | 'admin' | 'teacher' | 'principal' | 'registrar' | 'studentaffair' | null;
}

const props = defineProps<Props>();

const currentYear = new Date().getFullYear();
const currentAcademicYear = ref(`${currentYear}-${currentYear + 1}`);

const showArchive = ref(false);
const archivedElections = ref<ArchivedElection[]>([]);
const viewingArchive = ref<ArchivedElection | null>(null);
const showArchiveModal = ref(false);
const archiveTitle = ref('');
const showResolveTieModal = ref(false);
const resolvingTieCandidate = ref<{ id: string; name: string; position: string } | null>(null);
const isArchiving = ref(false);

const results = ref<ElectionResult[]>([]);
const totalVotes = ref(0);
const validVotes = ref(0);
const invalidVotes = ref(0);
const notVoted = ref(0);
const turnoutRate = ref('0.0%');
const isVotingEnded = ref(false);
const currentPhase = ref<string>('none');
const isResultsPublished = ref(false);
const isLoading = ref(true);

const canPublishResults = computed(() => props.userRole === 'admin');
const canViewUnpublishedResults = computed(() => props.userRole === 'admin' || props.userRole === 'principal');
const canSeeResults = computed(() => isResultsPublished.value || canViewUnpublishedResults.value);

const electionConfigId = ref<number | undefined>(undefined);

const checkPublicationStatus = async () => {
  try {
    const config = await electionService.getConfig();
    if (config) {
      electionConfigId.value = config.id;
      isResultsPublished.value = config.resultsPublished ?? false;
    }
  } catch (error) {
    console.error('Failed to check publication status:', error);
  }
};

const handleStorageChange = async () => {
  await checkPublicationStatus();
  await checkPhase();
  await checkVotingStatus();
  await loadResults();
};

const loadArchivedElections = async () => {
  try {
    const { data, error } = await supabase
      .from('election_archives')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    archivedElections.value = (data ?? []).map(row => ({
      id: row.id,
      title: row.title,
      date: row.date,
      academicYear: row.academic_year ?? currentAcademicYear.value,
      totalVotes: row.total_votes ?? 0,
      validVotes: row.valid_votes ?? 0,
      invalidVotes: row.invalid_votes ?? 0,
      turnoutRate: row.turnout_rate ?? '0.0%',
      results: row.results ?? [],
    }));
  } catch (error) {
    console.error('Failed to load archives:', error);
    archivedElections.value = [];
  }
};

onMounted(async () => {
  try {
    await checkPublicationStatus();
    await checkPhase();
    await checkVotingStatus();
    await loadResults();
    await loadArchivedElections();
  } finally {
    isLoading.value = false;
  }

  window.addEventListener('storage', handleStorageChange);
  window.addEventListener('resultsPublicationChanged', checkPublicationStatus);
  window.addEventListener('votesUpdated', loadResults);
  window.addEventListener('candidatesUpdated', loadResults);

  const interval = setInterval(async () => {
    await checkPhase();
    await checkVotingStatus();
  }, 60000);

  onUnmounted(() => {
    window.removeEventListener('storage', handleStorageChange);
    window.removeEventListener('resultsPublicationChanged', checkPublicationStatus);
    window.removeEventListener('votesUpdated', loadResults);
    window.removeEventListener('candidatesUpdated', loadResults);
    clearInterval(interval);
  });
});

const handlePublishResults = async () => {
  if (!canPublishResults.value) {
    alert('Only CeSA Admin can publish results');
    return;
  }
  if (electionConfigId.value === undefined) {
    alert('No active election config found.');
    return;
  }
  try {
    await electionService.setResultsPublished(electionConfigId.value, true);
    isResultsPublished.value = true;
    window.dispatchEvent(new Event('resultsPublicationChanged'));
    activityLogService.log(
      'CeSA Admin', 'admin', 'PUBLISH_RESULTS',
      `Election results published — ${results.value.length} positions, ${totalVotes.value} total votes cast`
    );
  } catch (error) {
    console.error('Failed to publish results:', error);
    alert('Failed to publish results. Please try again.');
  }
};

const handleUnpublishResults = async () => {
  if (!canPublishResults.value) {
    alert('Only CeSA Admin can unpublish results');
    return;
  }
  if (electionConfigId.value === undefined) return;
  try {
    await electionService.setResultsPublished(electionConfigId.value, false);
    isResultsPublished.value = false;
    window.dispatchEvent(new Event('resultsPublicationChanged'));
  } catch (error) {
    console.error('Failed to unpublish results:', error);
  }
};

const handleResolveTie = (candidateId: string, candidateName: string, position: string) => {
  resolvingTieCandidate.value = { id: candidateId, name: candidateName, position };
  showResolveTieModal.value = true;
};

const confirmResolveTie = async () => {
  if (!resolvingTieCandidate.value) return;
  const { id: candidateId, name: candidateName, position } = resolvingTieCandidate.value;
  
  try {
    await candidateService.resolveTieBreaker(candidateId);
    activityLogService.log(
      'CeSA Admin', 'admin', 'PUBLISH_RESULTS',
      `Resolved tie for ${position}: ${candidateName} declared as winner`
    );
    await loadResults();
    alert(`Tie resolved! ${candidateName} is now the official winner.`);
  } catch (error) {
    console.error('Failed to resolve tie:', error);
    alert('Failed to resolve tie. Please try again.');
  } finally {
    showResolveTieModal.value = false;
    resolvingTieCandidate.value = null;
  }
};

const checkPhase = async () => {
  try {
    const config = await electionService.getConfig();
    if (!config) { currentPhase.value = 'none'; return; }
    const now = new Date();
    const preStart = new Date(config.preElectionStart);
    const preEnd = new Date(config.preElectionEnd);
    const votingStart = new Date(config.votingStart);
    const votingEnd = new Date(config.votingEnd);
    const postStart = new Date(config.postElectionStart);
    if (now >= postStart) currentPhase.value = 'post-election';
    else if (now >= votingStart && now <= votingEnd) currentPhase.value = 'voting';
    else if (now >= preStart && now <= preEnd) currentPhase.value = 'pre-election';
    else currentPhase.value = 'none';
  } catch { currentPhase.value = 'none'; }
};

const checkVotingStatus = async () => {
  try {
    const config = await electionService.getConfig();
    if (!config) { isVotingEnded.value = false; return; }
    isVotingEnded.value = new Date() > new Date(config.votingEnd);
  } catch { isVotingEnded.value = false; }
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

const loadResults = async () => {
  try {
    const tally = await voteService.getTally();
    const allStudents = await studentService.getAll();
    const activeStudents = allStudents.filter(s => !s.status || s.status === 'active');
    const totalRegisteredVoters = activeStudents.length;
    const totalVotesCast = await voteService.getTotalVoters();
    const allApplications = await candidateService.getAllApplications();

    // Fetch candidate photos and party associations so they display correctly in results
    const allCandidates = await candidateService.getAllCandidates();
    const photoMap: Record<string, string> = {};
    const partyMap: Record<string, string> = {};
    allCandidates.forEach(c => { 
      photoMap[c.id] = c.photoUrl ?? ''; 
      partyMap[c.id] = c.partyAffiliation ?? '';
    });

    totalVotes.value = totalVotesCast;
    validVotes.value = totalVotesCast;
    invalidVotes.value = 0;
    notVoted.value = totalRegisteredVoters > 0 ? totalRegisteredVoters - totalVotesCast : 0;
    turnoutRate.value = totalRegisteredVoters > 0
      ? ((totalVotesCast / totalRegisteredVoters) * 100).toFixed(1) + '%'
      : '0.0%';

    // Group tally by position
    const byPosition: Record<string, typeof tally> = {};
    tally.forEach(item => {
      if (!byPosition[item.position]) byPosition[item.position] = [];
      byPosition[item.position].push(item);
    });

    const calculatedResults: ElectionResult[] = Object.entries(byPosition).map(([position, posItems]) => {
      const positionTotalVotes = posItems.reduce((sum, c) => sum + c.totalVotes, 0);
      const isUnopposed = posItems.length === 1;
      const maxVotes = Math.max(...posItems.map(c => c.totalVotes));
      const tiedCandidates = posItems.filter(c => c.totalVotes === maxVotes && maxVotes > 0);
      const isTie = tiedCandidates.length > 1;

      let tieBreakerWinnerId: string | null = null;
      if (isTie) {
        const tiedAppIds = tiedCandidates.map(c => c.candidateId);
        const tieBreakerApp = allApplications.find(app => tiedAppIds.includes(app.id) && app.reviewerNote?.includes('[TIE_BREAKER_WINNER]'));
        if (tieBreakerApp) {
          tieBreakerWinnerId = tieBreakerApp.id;
        }
      }

      const candidateResults = posItems.map(item => {
        const pct = positionTotalVotes > 0 ? Math.round((item.totalVotes / positionTotalVotes) * 100) : 0;
        let isWinner = item.totalVotes === maxVotes && item.totalVotes > 0;
        let isTied = false;
        let isTieLoser = false;
        
        if (isTie) {
          if (tieBreakerWinnerId) {
            isWinner = item.candidateId === tieBreakerWinnerId;
            if (!isWinner && item.totalVotes === maxVotes) {
              isTieLoser = true;
            }
          } else {
            isWinner = false; // No winner yet, wait for admin resolution
            isTied = item.totalVotes === maxVotes;
          }
        }

        let pctOfPop: string | undefined = undefined;
        if (isUnopposed && totalRegisteredVoters > 0) {
          const pop = (item.totalVotes / totalRegisteredVoters) * 100;
          isWinner = pop >= 85;
          pctOfPop = pop.toFixed(1);
        }
        return {
          id: item.candidateId,
          name: item.candidateName,
          photo: photoMap[item.candidateId] ?? '',
          partyName: partyMap[item.candidateId] ?? '',
          votes: item.totalVotes,
          percentage: pct,
          isWinner,
          isTied,
          isTieLoser,
          isUnopposed,
          percentageOfTotalPopulation: pctOfPop,
        };
      });

      return { position, candidates: candidateResults };
    });

    // Sort positions: President → VPs → Executive Directors → alphabetical for unknowns
    calculatedResults.sort((a, b) => {
      const ai = POSITION_ORDER.indexOf(a.position);
      const bi = POSITION_ORDER.indexOf(b.position);
      if (ai !== -1 && bi !== -1) return ai - bi;
      if (ai !== -1) return -1;
      if (bi !== -1) return 1;
      return a.position.localeCompare(b.position);
    });

    results.value = calculatedResults;
  } catch (error) {
    console.error('Failed to load results:', error);
    results.value = [];
    totalVotes.value = 0;
    validVotes.value = 0;
    invalidVotes.value = 0;
    notVoted.value = 0;
    turnoutRate.value = '0.0%';
  }
};

const handleDownloadReport = () => {
  const html = generateReportHTML(
    'CeSA Election Results',
    new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
    currentAcademicYear.value,
    totalVotes.value,
    notVoted.value,
    turnoutRate.value,
    results.value
  );
  openReportBlob(html, 'CeSA_Election_Results.html');
};

const handleDownloadArchiveReport = (archive: typeof viewingArchive.value) => {
  if (!archive) return;
  const parsedTurnout = parseFloat(archive.turnoutRate);
  const notVotedCalc = parsedTurnout > 0 
    ? Math.round(archive.totalVotes / (parsedTurnout / 100)) - archive.totalVotes 
    : 0;

  const html = generateReportHTML(
    archive.title,
    archive.date,
    archive.academicYear,
    archive.totalVotes,
    notVotedCalc,
    archive.turnoutRate,
    archive.results
  );
  const safeName = archive.title.replace(/[^a-z0-9]/gi, '_').toLowerCase();
  openReportBlob(html, `CeSA_${safeName}.html`);
};

const handleArchiveElection = async () => {
  if (isArchiving.value) return; // prevent double-submit
  if (!archiveTitle.value.trim()) {
    alert('Please enter an archive title before saving.');
    return;
  }
  isArchiving.value = true;

  try {
    // 1. Save archive to Supabase — generate UUID client-side (DB column has no default)
    const { error: archiveError } = await supabase.from('election_archives').insert({
      id: crypto.randomUUID(),
      title: archiveTitle.value.trim(),
      date: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
      academic_year: currentAcademicYear.value,
      total_votes: totalVotes.value,
      valid_votes: validVotes.value,
      invalid_votes: invalidVotes.value,
      turnout_rate: turnoutRate.value,
      results: results.value,
    });
    if (archiveError) {
      console.error('Archive insert error:', archiveError);
      throw archiveError;
    }

    // 2. Clear vote choices first (FK child of votes)
    const { error: e1 } = await supabase.from('vote_choices').delete().not('id', 'is', null);
    if (e1) console.error('vote_choices delete error:', e1);

    // 3. Clear votes
    const { error: e2 } = await supabase.from('votes').delete().not('id', 'is', null);
    if (e2) console.error('votes delete error:', e2);

    // 4. Clear candidates
    const { error: e3 } = await supabase.from('candidates').delete().not('id', 'is', null);
    if (e3) console.error('candidates delete error:', e3);

    // 5. Clear candidacy applications
    const { error: e4 } = await supabase.from('candidacy_applications').delete().not('id', 'is', null);
    if (e4) console.error('candidacy_applications delete error:', e4);

    // 6. Clear teacher recommendations
    const { error: e5 } = await supabase.from('teacher_recommendations').delete().not('id', 'is', null);
    if (e5) console.error('teacher_recommendations delete error:', e5);

    // 7. Clear party members and parties
    const { error: e6 } = await supabase.from('party_members').delete().not('party_id', 'is', null);
    if (e6) console.error('party_members delete error:', e6);

    const { error: e7 } = await supabase.from('parties').delete().not('id', 'is', null);
    if (e7) console.error('parties delete error:', e7);

    // 8. Reset student flags
    await supabase.from('students').update({ has_voted: false, is_candidate: false }).eq('status', 'active');

    // 9. Clear all student info requests submitted to registrar
    const { error: e9 } = await supabase.from('student_info_requests').delete().not('id', 'is', null);
    if (e9) console.error('student_info_requests delete error:', e9);

    // 10. Clear election config last (after all FK dependents are gone)
    const { error: e8 } = await supabase.from('election_config').delete().not('id', 'is', null);
    if (e8) console.error('election_config delete error:', e8);

    // 10. Reload archives and reset UI
    await loadArchivedElections();
    showArchiveModal.value = false;
    archiveTitle.value = '';

    window.dispatchEvent(new Event('ballotSetupChanged'));
    window.dispatchEvent(new Event('studentsUpdated'));
    window.dispatchEvent(new Event('candidatesUpdated'));
    window.dispatchEvent(new Event('recommendationsUpdated'));
    window.dispatchEvent(new Event('partiesUpdated'));

    results.value = [];
    totalVotes.value = 0;
    validVotes.value = 0;
    invalidVotes.value = 0;
    turnoutRate.value = '0.0%';

    activityLogService.log(
      'CeSA Admin', 'admin', 'ARCHIVE_ELECTION',
      `Election archived:"${archiveTitle.value.trim()}" — system reset and ready for a new election cycle`
    );
    alert('Election archived successfully! The system is ready for a new election cycle.');
  } catch (error: any) {
    console.error('Failed to archive election:', error);
    alert('Failed to archive election: ' + (error?.message ?? String(error)));
  } finally {
    isArchiving.value = false;
  }
};

const handleViewArchive = (archive: ArchivedElection) => {
  viewingArchive.value = archive;
  showArchive.value = true;
};

const handleCloseArchive = () => {
  viewingArchive.value = null;
  showArchive.value = true; // go back to archive list, not current results
};

</script>

<template>
  <div class="p-2 sm:p-8">
    <!-- Skeleton loading -->
    <div v-if="isLoading" class="space-y-6">
      <div class="flex justify-between"><Skeleton height="2rem" width="35%" /><Skeleton height="2.5rem" width="12rem" /></div>
      <Skeleton height="8rem" />
      <Skeleton height="10rem" />
      <Skeleton height="6rem" :count="4" />
    </div>

    <div v-else class="space-y-6">
      
      <!-- Page Header -->
      <div class="relative overflow-hidden rounded-3xl shadow-2xl" style="background: linear-gradient(to bottom right, #001f6b, #003399, #0044cc);">
        <div class="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(255,204,51,0.18),transparent_55%)]" />
        <div class="absolute bottom-0 left-0 w-64 h-64 rounded-full translate-y-1/2 -translate-x-1/4" style="background-color: rgba(255,204,51,0.05);" />
        <div class="relative p-4 sm:p-8">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div class="flex items-center gap-4">
              <div class="w-16 h-16 backdrop-blur-sm rounded-2xl flex items-center justify-center shadow-lg flex-shrink-0 border" style="background-color: rgba(255,204,51,0.2); border-color: rgba(255, 204, 51, 0.3);">
                <Trophy class="w-9 h-9" style="color: #FFCC33;" />
              </div>
              <div>
                <template v-if="!showArchive">
                  <h1 class="text-xl sm:text-3xl font-bold text-white tracking-tight">Election Results</h1>
                  <p class="text-sm mt-1" style="color: #bfdbfe;">Official results of the CeSA Student Council Election</p>
                </template>
                <template v-else-if="showArchive && !viewingArchive">
                  <h1 class="text-xl sm:text-3xl font-bold text-white tracking-tight">Election Archives</h1>
                  <p class="text-sm mt-1" style="color: #bfdbfe;">Browse all past election results</p>
                </template>
                <template v-else-if="viewingArchive">
                  <h1 class="text-2xl font-bold text-white break-words tracking-tight">{{ viewingArchive.title }}</h1>
                  <p class="text-sm mt-1" style="color: #bfdbfe;">{{ viewingArchive.academicYear }} • {{ viewingArchive.date }}</p>
                </template>
              </div>
            </div>

            <div class="flex flex-wrap gap-2">
              <button
                v-if="!viewingArchive"
                @click="showArchive = !showArchive"
                :class="[
                  'flex items-center gap-2 px-3 sm:px-5 py-2 sm:py-2.5 rounded-xl font-semibold transition-all shadow-md text-xs sm:text-sm',
                  showArchive
                    ? 'bg-white shadow-lg'
                    : 'bg-white/15 border border-white/30 hover:bg-white/25'
                ]"
                :style="{ color: showArchive ? '#003399' : 'white' }"
              >
                <Archive class="w-4 h-4" />
                {{ showArchive ? 'Current Results' : 'View Archives' }}
              </button>
              <button
                v-if="viewingArchive"
                @click="handleCloseArchive"
                class="flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold bg-white/15 text-white border border-white/30 hover:bg-white/25 transition-all text-sm"
              >
                <Archive class="w-4 h-4" />
                Back to Archives
              </button>
              <button
                v-if="viewingArchive"
                @click="handleDownloadArchiveReport(viewingArchive)"
                class="flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold hover:bg-[#FFDD66] transition-all shadow-md text-sm font-bold" style="background-color: #FFCC33; color: #003399;"
              >
                <Download class="w-4 h-4" />
                Download Report
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Archives List View -->
      <template v-if="showArchive && !viewingArchive">
        <div class="space-y-6">
          <div class="bg-gradient-to-br from-purple-500 to-pink-600 rounded-2xl shadow-lg p-8 text-white">
            <div class="flex items-center gap-3 mb-2">
              <Archive class="w-8 h-8" />
              <h1 class="text-2xl font-bold">Election Archives</h1>
            </div>
            <p class="text-purple-100">View all past election results</p>
          </div>

          <div v-if="archivedElections.length === 0" class="bg-white rounded-2xl shadow-sm border border-slate-200 p-12 text-center">
            <Archive class="w-16 h-16 text-slate-300 mx-auto mb-4" />
            <h3 class="text-slate-900 mb-2 font-bold text-xl">No Archived Elections</h3>
            <p class="text-sm text-slate-500">Archive completed elections to view them here</p>
          </div>
          <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div
              v-for="archive in archivedElections"
              :key="archive.id"
              class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 hover:shadow-md transition-shadow cursor-pointer"
              @click="handleViewArchive(archive)"
            >
              <div class="flex items-start justify-between mb-4">
                <div class="flex-1">
                  <h3 class="text-slate-900 mb-1 font-bold">{{ archive.title }}</h3>
                  <div class="flex items-center gap-2 text-sm text-slate-500">
                    <Calendar class="w-4 h-4" />
                    {{ archive.date }}
                  </div>
                </div>
                <button
                  @click.stop="handleViewArchive(archive)"
                  class="flex items-center gap-2 px-3 py-1 bg-purple-50 text-purple-700 rounded-lg hover:bg-purple-100 transition-colors"
                >
                  <Eye class="w-4 h-4" />
                  View
                </button>
              </div>

              <div class="space-y-2">
                <div class="flex justify-between text-sm">
                  <span class="text-slate-600">Academic Year</span>
                  <span class="text-slate-900 font-semibold">{{ archive.academicYear }}</span>
                </div>
                <div class="flex justify-between text-sm">
                  <span class="text-slate-600">Total Votes</span>
                  <span class="text-slate-900 font-semibold">{{ archive.totalVotes }}</span>
                </div>
                <div class="flex justify-between text-sm">
                  <span class="text-slate-600">Turnout Rate</span>
                  <span class="text-green-700 font-semibold">{{ archive.turnoutRate }}</span>
                </div>
              </div>

              <div class="mt-4 pt-4 border-t border-slate-100">
                <p class="text-xs text-slate-500">
                  {{ archive.results.length }} positions • {{ archive.results.reduce((sum, r) => sum + r.candidates.length, 0) }} candidates
                </p>
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- Archived Election Detail View -->
      <template v-if="showArchive && viewingArchive">
        <div class="space-y-6">
          <div class="rounded-2xl shadow-2xl p-8 text-white border-b-4" style="border-color: #FFCC33; background: linear-gradient(to right, #003399, #0044CC);">
            <div class="flex items-center gap-3 mb-2">
              <Trophy class="w-8 h-8" />
              <h1 class="text-3xl font-bold">{{ viewingArchive.title }}</h1>
            </div>
            <p class="break-all sm:break-normal" style="color: #99DDFF;">{{ viewingArchive.academicYear }} • {{ viewingArchive.date }}</p>
            
            <div class="grid grid-cols-1 md:grid-cols-3 gap-6 mt-8">
              <div class="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20 shadow-lg hover:bg-white/15 transition-all">
                <div class="flex items-center gap-3 mb-2">
                  <Users class="w-5 h-5 text-blue-200" />
                  <p class="text-white/80 text-sm font-semibold uppercase tracking-wider">Total Votes Cast</p>
                </div>
                <p class="text-white mt-2 text-3xl font-black">{{ viewingArchive.totalVotes }}</p>
              </div>
              <div class="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20 shadow-lg hover:bg-white/15 transition-all">
                <div class="flex items-center gap-3 mb-2">
                  <UserX class="w-5 h-5 text-slate-300" />
                  <p class="text-white/80 text-sm font-semibold uppercase tracking-wider">Not Voted</p>
                </div>
                <p class="text-white mt-2 text-3xl font-black">{{ 
                  parseFloat(viewingArchive.turnoutRate) > 0 
                    ? Math.round(viewingArchive.totalVotes / (parseFloat(viewingArchive.turnoutRate) / 100)) - viewingArchive.totalVotes 
                    : 0 
                }}</p>
              </div>
              <div class="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20 shadow-lg hover:bg-white/15 transition-all">
                <div class="flex items-center gap-3 mb-2">
                  <Award class="w-5 h-5 text-yellow-300" />
                  <p class="text-white/80 text-sm font-semibold uppercase tracking-wider">Turnout Rate</p>
                </div>
                <p class="text-white mt-2 text-3xl font-black">{{ viewingArchive.turnoutRate }}</p>
              </div>
            </div>
          </div>

          <div class="bg-white rounded-2xl shadow-lg border-2 p-6" style="border-color: rgba(0, 51, 153, 0.2);">
            <h2 class="text-xl sm:text-2xl font-bold mb-6" style="color: #003399;">Elected Student Council Members</h2>
            <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              <template v-for="result in viewingArchive.results" :key="result.position">
                <div
                  v-for="winner in result.candidates.filter(c => c.isWinner)"
                  :key="winner.id"
                  class="relative rounded-xl p-6 border-2 overflow-hidden hover:shadow-xl transition-all" style="border-color: #66CCFF; background: linear-gradient(to bottom right, #F0F8FF, #ffffff);"
                >
                  <div class="absolute top-2 right-2">
                    <div class="w-10 h-10 bg-gradient-to-br from-[#FFCC33] to-[#FFDD66] rounded-full flex items-center justify-center shadow-md">
                      <Award class="w-6 h-6" style="color: #003399;" />
                    </div>
                  </div>
                  
                  <div class="flex flex-col items-center text-center">
                    <ImageWithFallback
                      :src="winner.photo"
                      :alt="winner.name"
                      class="w-24 h-24 rounded-full object-cover border-4 shadow-lg mb-4" style="border-color: #66CCFF;"
                    />
                    <h3 class="font-bold mb-1" style="color: #003399;">{{ winner.name }}</h3>
                    <p class="text-sm text-gray-600 mb-3 font-semibold">{{ result.position }}</p>
                    <div class="flex items-center gap-4">
                      <div class="text-center">
                        <p class="text-xl font-bold" style="color: #003399;">{{ winner.votes }}</p>
                        <p class="text-xs text-gray-600">Votes</p>
                      </div>
                      <div class="text-center">
                        <p class="text-xl font-bold" style="color: #33AA33;">{{ winner.percentage }}%</p>
                        <p class="text-xs text-gray-600">Percentage</p>
                      </div>
                    </div>
                  </div>
                </div>
              </template>
            </div>
          </div>

          <div v-for="result in viewingArchive.results" :key="result.position" class="bg-white rounded-2xl shadow-lg border-2 p-4 sm:p-6" style="border-color: rgba(0, 51, 153, 0.2);">
            <h3 class="text-lg sm:text-xl font-bold mb-4 sm:mb-6" style="color: #003399;">{{ result.position }}</h3>
            
            <!-- Candidate rows styling mirroring the active election view -->
            <div class="space-y-3">
              <div
                v-for="(candidate, index) in [...result.candidates].sort((a, b) => (a.isWinner === b.isWinner ? b.votes - a.votes : a.isWinner ? -1 : 1))"
                :key="candidate.id"
                class="group relative flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-2xl transition-all duration-300 hover:bg-slate-50 border border-transparent"
                :style="candidate.isWinner ? 'background: linear-gradient(to right, rgba(34,197,94,0.03), transparent); border-color: rgba(34,197,94,0.2); box-shadow: 0 4px 15px -3px rgba(34,197,94,0.1);' : 'hover:border-slate-200'"
              >
                <!-- Winner background glow effect -->
                <div v-if="candidate.isWinner" class="absolute inset-0 rounded-2xl bg-gradient-to-r from-green-50 to-transparent opacity-50" style="pointer-events: none;"></div>

                <div class="relative w-full flex items-center gap-4 sm:flex-1">
                  <!-- Rank badge -->
                  <div class="flex-shrink-0 z-10">
                    <span
                      class="inline-flex items-center justify-center w-10 h-10 rounded-xl text-base font-black shadow-md border-2 border-white"
                      :style="
                        index === 0 ? 'background: linear-gradient(135deg, #FFCC33, #FFAA00); color: #5a3800;' :
                        index === 1 ? 'background: linear-gradient(135deg, #e2e8f0, #94a3b8); color: #334155;' :
                        index === 2 ? 'background: linear-gradient(135deg, #f59e0b, #b45309); color: #fff;' :
                        'background-color: #f1f5f9; color: #64748b;'"
                    >
                      {{ index + 1 }}
                    </span>
                  </div>

                  <!-- Photo + name -->
                  <div class="flex items-center gap-4 flex-1 min-w-0 z-10">
                    <ImageWithFallback
                      :src="candidate.photo"
                      :alt="candidate.name"
                      class="w-12 h-12 rounded-full object-cover shadow-sm flex-shrink-0 border-2"
                      :style="candidate.isWinner ? 'border-color: #22c55e;' : 'border-color: #e2e8f0;'"
                    />
                    <div class="min-w-0 flex-1">
                      <div class="flex items-center gap-2 flex-wrap mb-0.5">
                        <span class="font-bold text-base truncate transition-colors group-hover:text-blue-800" style="color: #1e293b;">{{ candidate.name }}</span>
                        <!-- Status Badge (Matching the old table's exact conditions but with new styling) -->
                        <span v-if="candidate.isWinner" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold flex-shrink-0 shadow-sm" style="background: linear-gradient(to right, #22c55e, #16a34a); color: white;">
                          <Trophy class="w-3 h-3" />
                          Winner
                        </span>
                        <span v-else-if="candidate.isTied" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold flex-shrink-0 shadow-sm" style="background: linear-gradient(to right, #facc15, #eab308); color: white;">
                          Tied
                        </span>
                        <span v-else-if="candidate.isUnopposed && candidate.percentageOfTotalPopulation" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold flex-shrink-0" style="background-color: #fef2f2; color: #b91c1c; border: 1px solid #fecaca;">
                          <X class="w-3 h-3" />
                          Did Not Qualify
                        </span>
                        <span v-else-if="!candidate.isUnopposed" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold flex-shrink-0" style="background-color: #f1f5f9; color: #64748b; border: 1px solid #e2e8f0;">
                          Lose
                        </span>
                      </div>
                      <div class="flex items-center gap-2">
                        <span v-if="candidate.partyName" class="text-xs font-semibold px-2 py-0.5 rounded-md" style="background-color: #f1f5f9; color: #475569;">{{ candidate.partyName }}</span>
                      </div>
                      <div v-if="candidate.isTied && canPublishResults" class="mt-3">
                        <button 
                          @click="handleResolveTie(candidate.id, candidate.name, result.position)"
                          class="cursor-pointer px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 hover:text-blue-900 text-[10px] font-bold rounded-full shadow-sm hover:shadow-md transition-all flex items-center gap-1 border border-blue-200 hover:border-blue-300 hover:scale-105"
                        >
                          <Award class="w-3 h-3" />
                          Set as Winner
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- Vote bar & Count -->
                <div class="relative w-full sm:w-auto flex items-center justify-between sm:justify-end gap-6 sm:pl-4 sm:border-l border-slate-100 mt-2 sm:mt-0 z-10 pl-14 sm:ml-0">
                  <!-- Vote bar -->
                  <div class="flex items-center gap-3 flex-1 sm:flex-initial sm:w-48">
                    <div class="flex-1 rounded-full h-2.5 overflow-hidden shadow-inner" style="background-color: #e2e8f0;">
                      <div
                        class="h-2.5 rounded-full transition-all duration-1000 ease-out"
                        :style="{ 
                          width: `${candidate.percentage}%`,
                          background: candidate.isWinner ? 'linear-gradient(90deg, #4ade80, #16a34a)' : 'linear-gradient(90deg, #60a5fa, #2563eb)'
                        }"
                      ></div>
                    </div>
                    <span class="font-bold text-sm w-11 text-right tabular-nums" style="color: #334155;">{{ candidate.percentage }}%</span>
                  </div>

                  <!-- Vote count -->
                  <div class="flex flex-col items-end justify-center flex-shrink-0 w-16">
                    <p class="font-black text-2xl leading-none tabular-nums" style="color: #0d276b;">{{ candidate.votes }}</p>
                    <p class="text-[10px] uppercase font-bold tracking-widest mt-1" style="color: #64748b;">votes</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- Current Results View -->
      <template v-if="!showArchive">

        <!-- Phase-aware waiting message for non-admin/principal when results not visible -->
        <div v-if="!canSeeResults" class="text-center py-12">
          <Trophy class="w-16 h-16 text-gray-300 mx-auto mb-4" />

          <template v-if="currentPhase === 'pre-election'">
            <h3 class="text-gray-900 mb-2 font-bold text-xl">Filing of Candidacy in Progress</h3>
            <p class="text-sm text-gray-500 mb-4">Candidacy applications are still being submitted and reviewed.</p>
          </template>
          <template v-else-if="currentPhase === 'voting'">
            <h3 class="text-gray-900 mb-2 font-bold text-xl">Voting Still in Progress</h3>
            <p class="text-sm text-gray-500 mb-4">The election winners will be announced after the voting period ends.</p>
          </template>
          <template v-else-if="currentPhase === 'post-election' && !isResultsPublished">
            <h3 class="text-gray-900 mb-2 font-bold text-xl">Results Not Yet Published</h3>
            <p class="text-sm text-gray-500 mb-4">Voting has ended. The CeSA Admin is reviewing and will publish the official results soon.</p>
          </template>
          <template v-else>
            <h3 class="text-gray-900 mb-2 font-bold text-xl">Results Not Yet Available</h3>
            <p class="text-sm text-gray-500 mb-4">Election results will be displayed once the voting process has ended and results are officially published.</p>
          </template>

          <div class="mt-4 p-4 bg-amber-50 border border-amber-200 rounded-lg text-sm text-left max-w-md mx-auto">
            <p class="text-amber-900 mb-2 font-semibold">⏳ Please wait until:</p>
            <ul class="list-disc list-inside text-amber-800 space-y-1">
              <template v-if="currentPhase === 'pre-election'">
                <li>Candidacy applications are approved</li>
                <li>The voting phase begins</li>
                <li>All votes are cast and counted</li>
                <li>Results are officially published</li>
              </template>
              <template v-else-if="currentPhase === 'voting'">
                <li>The voting phase has ended</li>
                <li>All votes have been counted</li>
                <li>Results are officially published</li>
              </template>
              <template v-else-if="currentPhase === 'post-election'">
                <li>The CeSA Admin reviews the final tally</li>
                <li>Results are officially published</li>
              </template>
              <template v-else>
                <li>An election is configured and started</li>
                <li>The voting phase completes</li>
                <li>Results are calculated and published</li>
              </template>
            </ul>
          </div>
        </div>


        <!-- Publication Status Card — UNPUBLISHED -->
        <!-- Publication Status Card — UNPUBLISHED -->
        <div
          v-if="canPublishResults && isVotingEnded && results.length > 0 && !isResultsPublished"
          class="rounded-2xl overflow-hidden shadow-lg"
          style="border: 2px solid #FFCC33;"
        >
          <div style="height: 4px; background: linear-gradient(to right, #FFAA00, #FFCC33, #FFAA00);"></div>
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5" style="background: linear-gradient(135deg, #fffbea, #fff8d6);">
            <div class="flex items-center gap-4">
              <div class="relative flex-shrink-0">
                <div class="w-12 h-12 rounded-xl flex items-center justify-center" style="background-color: #FFCC33; box-shadow: 0 0 0 4px rgba(255,204,51,0.2);">
                  <svg class="w-6 h-6" style="color: #003399;" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
                </div>
                <span class="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full border-2 border-white animate-pulse" style="background-color: #f59e0b;"></span>
              </div>
              <div>
                <div class="flex flex-wrap items-center gap-2 mb-1">
                  <p class="font-extrabold text-sm" style="color: #92400e;">Results Not Published Yet</p>
                  <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold" style="background-color: rgba(245,158,11,0.12); color: #92400e; border: 1px solid #fcd34d;">
                    🔒 Unpublished
                  </span>
                </div>
                <p class="text-xs" style="color: #78350f;">Only you and the Principal can see these results. Click <strong>Publish</strong> to make them visible to all.</p>
              </div>
            </div>
            <div class="flex gap-2 flex-shrink-0">
              <button
                @click="handlePublishResults"
                class="flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-sm transition-all"
                style="background: linear-gradient(135deg, #003399, #0044cc); color: white; box-shadow: 0 4px 14px rgba(0,51,153,0.35);"
                onmouseover="this.style.transform='translateY(-1px)'; this.style.boxShadow='0 6px 20px rgba(0,51,153,0.45)';"
                onmouseout="this.style.transform='translateY(0)'; this.style.boxShadow='0 4px 14px rgba(0,51,153,0.35)';"
              >
                <Eye class="w-4 h-4" />
                Publish Results
              </button>
            </div>
          </div>
        </div>

        <!-- Publication Status Card — PUBLISHED -->
        <div
          v-if="canPublishResults && isVotingEnded && results.length > 0 && isResultsPublished"
          class="rounded-2xl overflow-hidden shadow-lg"
          style="border: 2px solid #22c55e;"
        >
          <div style="height: 4px; background: linear-gradient(to right, #16a34a, #4ade80, #16a34a);"></div>
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5" style="background: linear-gradient(135deg, #f0fdf4, #dcfce7);">
            <div class="flex items-center gap-4">
              <div class="relative flex-shrink-0">
                <div class="w-12 h-12 rounded-xl flex items-center justify-center" style="background-color: #22c55e; box-shadow: 0 0 0 4px rgba(34,197,94,0.2);">
                  <Eye class="w-6 h-6 text-white" />
                </div>
                <span class="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full border-2 border-white animate-pulse" style="background-color: #4ade80;"></span>
              </div>
              <div>
                <div class="flex flex-wrap items-center gap-2 mb-1">
                  <p class="font-extrabold text-sm" style="color: #14532d;">Results Are Live</p>
                  <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold" style="background-color: #22c55e; color: white;">
                    ✅ Published
                  </span>
                </div>
                <p class="text-xs" style="color: #166534;">All students and staff can now view the official election results.</p>
              </div>
            </div>
            <div class="flex gap-2 flex-shrink-0">
              <button
                @click="handleUnpublishResults"
                class="flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all"
                style="background-color: white; color: #92400e; border: 1.5px solid #fcd34d;"
                onmouseover="this.style.backgroundColor='#fffbeb';"
                onmouseout="this.style.backgroundColor='white';"
              >
                <X class="w-4 h-4" />
                Unpublish
              </button>
            </div>
          </div>
        </div>

        <div v-if="props.userRole === 'principal' && !isResultsPublished && isVotingEnded && results.length > 0" class="bg-gradient-to-r from-violet-50 to-purple-50 border border-violet-300 rounded-2xl p-5 shadow">
          <div class="flex items-start gap-4">
            <div class="w-10 h-10 bg-violet-100 rounded-xl flex items-center justify-center flex-shrink-0 border border-violet-300">
              <Eye class="w-5 h-5 text-violet-600" />
            </div>
            <div class="flex-1">
              <h3 class="text-violet-900 font-bold mb-1">Principal Preview Access</h3>
              <p class="text-sm text-violet-700">
                You have special access to view unpublished results. Only the CeSA Admin can publish results to make them visible to all users.
              </p>
            </div>
          </div>
        </div>

        <template v-if="canSeeResults">
          <!-- Official Election Results Stats Banner -->
          <div class="relative overflow-hidden rounded-2xl shadow-2xl text-white border-b-4" style="border-color: #FFCC33; background: linear-gradient(135deg, #001f6b 0%, #003399 50%, #0044CC 100%);">
            <div class="absolute inset-0" style="background: radial-gradient(ellipse at bottom left, rgba(255,204,51,0.1) 0%, transparent 60%);"></div>
            <div class="relative p-6 sm:p-8">
              <div class="flex flex-col sm:flex-row items-start gap-3 mb-6">
                <div class="flex items-center gap-3">
                  <Trophy class="w-7 h-7" style="color: #FFCC33;" />
                  <div>
                    <h2 class="text-xl sm:text-2xl font-bold tracking-tight">Official Election Results</h2>
                    <p class="text-xs mt-0.5" style="color: #99bbff;">Final tally for the CeSA Student Council Election</p>
                  </div>
                </div>
              </div>
              
              <div class="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 mt-4">
                <!-- Total Votes -->
                <div class="rounded-2xl p-6 border transition-all duration-300 hover:scale-105 shadow-lg" style="background: linear-gradient(135deg, rgba(255,255,255,0.1), rgba(255,255,255,0.05)); border-color: rgba(255,255,255,0.2);">
                  <div class="flex items-center gap-3 mb-4">
                    <div class="w-10 h-10 rounded-xl flex items-center justify-center shadow-inner" style="background-color: rgba(153,187,255,0.2);">
                      <Users class="w-5 h-5" style="color: #cce0ff;" />
                    </div>
                    <p class="text-sm font-bold uppercase tracking-widest" style="color: #99bbff;">Total Votes</p>
                  </div>
                  <p class="text-white text-4xl font-black tracking-tight">{{ totalVotes }}</p>
                </div>
                <!-- Not Voted -->
                <div class="rounded-2xl p-6 border transition-all duration-300 hover:scale-105 shadow-lg" style="background: linear-gradient(135deg, rgba(255,255,255,0.1), rgba(255,255,255,0.05)); border-color: rgba(255,255,255,0.2);">
                  <div class="flex items-center gap-3 mb-4">
                    <div class="w-10 h-10 rounded-xl flex items-center justify-center shadow-inner" style="background-color: rgba(200,200,200,0.2);">
                      <UserX class="w-5 h-5" style="color: #e2e8f0;" />
                    </div>
                    <p class="text-sm font-bold uppercase tracking-widest" style="color: #cbd5e1;">Not Voted</p>
                  </div>
                  <p class="text-white text-4xl font-black tracking-tight">{{ notVoted }}</p>
                </div>
                <!-- Turnout Rate -->
                <div class="rounded-2xl p-6 border transition-all duration-300 hover:scale-105 shadow-lg" style="background: linear-gradient(135deg, rgba(255,204,51,0.15), rgba(255,204,51,0.05)); border-color: rgba(255,204,51,0.3);">
                  <div class="flex items-center gap-3 mb-4">
                    <div class="w-10 h-10 rounded-xl flex items-center justify-center shadow-inner" style="background-color: rgba(255,204,51,0.2);">
                      <Award class="w-5 h-5" style="color: #FFCC33;" />
                    </div>
                    <p class="text-sm font-bold uppercase tracking-widest" style="color: #ffee99;">Turnout Rate</p>
                  </div>
                  <p class="text-4xl font-black tracking-tight" style="color: #ffdd55;">{{ turnoutRate }}</p>
                </div>
              </div>
            </div>
          </div>

          <div v-if="!isVotingEnded" class="bg-white rounded-2xl shadow-lg border-2 p-6" style="border-color: rgba(255, 204, 51, 0.5);">
            <div class="text-center py-12">
              <Trophy class="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <template v-if="currentPhase === 'pre-election'">
                <h3 class="text-gray-900 mb-2 font-bold text-xl">Filing of Candidacy in Progress</h3>
                <p class="text-sm text-gray-500 mb-4">Candidacy applications are being reviewed and processed.</p>
              </template>
              <template v-else-if="currentPhase === 'voting'">
                <h3 class="text-gray-900 mb-2 font-bold text-xl">Voting Still in Progress</h3>
                <p class="text-sm text-gray-500 mb-4">The election winners will be announced after the voting process ends.</p>
              </template>
              <template v-else-if="(currentPhase === 'post-election' || currentPhase === 'none') && !isVotingEnded">
                <h3 class="text-gray-900 mb-2 font-bold text-xl">Results Not Yet Available</h3>
                <p class="text-sm text-gray-500 mb-4">Election results will be displayed once the voting process has ended.</p>
              </template>
              
              <div class="mt-4 p-4 bg-amber-50 border border-amber-200 rounded-lg text-sm text-left max-w-md mx-auto">
                <p class="text-amber-900 mb-2 font-semibold">⏳ Please wait until:</p>
                <ul class="list-disc list-inside text-amber-800 space-y-1">
                  <template v-if="currentPhase === 'pre-election'">
                    <li>Candidacy applications are approved</li>
                    <li>The voting phase begins</li>
                    <li>All votes are cast and counted</li>
                  </template>
                  <template v-else-if="currentPhase === 'voting'">
                    <li>The voting phase has ended</li>
                    <li>All votes have been counted</li>
                    <li>Results are officially published</li>
                  </template>
                  <template v-else-if="currentPhase === 'post-election' || currentPhase === 'none'">
                    <li>An election is configured</li>
                    <li>The voting phase completes</li>
                    <li>Results are calculated and published</li>
                  </template>
                </ul>
              </div>
            </div>
          </div>
          <div v-else class="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
            <!-- Winner cards header -->
            <div class="px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4" style="background: linear-gradient(to right, #001f6b, #003399);">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-xl flex items-center justify-center border" style="background-color: rgba(255, 204, 51, 0.2); border-color: rgba(255, 204, 51, 0.3);">
                  <Award class="w-6 h-6" style="color: #FFCC33;" />
                </div>
                <div>
                  <h2 class="text-white text-xl font-bold">Elected Student Council Members</h2>
                  <p class="text-blue-300 text-xs mt-0.5" style="color: #93c5fd;">{{ results.filter(r => r.candidates.some(c => c.isWinner)).length }} positions filled</p>
                </div>
              </div>
              <button
                v-if="props.userRole === 'admin' || props.userRole === 'principal'"
                @click="handleDownloadReport"
                class="flex items-center gap-2 px-4 py-2.5 rounded-xl hover:bg-[#FFDD66] transition-all font-bold shadow-md text-sm" style="background-color: #FFCC33; color: #003399;"
              >
                <Download class="w-4 h-4" />
                Download Report
              </button>
            </div>

            <div v-if="results.length === 0" class="text-center py-12 px-6">
              <Trophy class="w-16 h-16 text-slate-200 mx-auto mb-4" />
              <h3 class="text-slate-700 mb-2 font-bold text-xl">No Results Available</h3>
              <p class="text-sm text-slate-500">No votes have been cast yet, or there are no approved candidates in the ballot.</p>
              <div class="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-xl text-sm text-left max-w-md mx-auto">
                <p class="text-blue-900 mb-2 font-bold">To see results, make sure:</p>
                <ul class="list-disc list-inside text-blue-800 space-y-1">
                  <li>Candidates have been approved and added to the ballot</li>
                  <li>Students have cast their votes during the voting phase</li>
                  <li>You are in the Result phase</li>
                </ul>
              </div>
            </div>

            <!-- Winner cards grid -->
            <div v-else class="p-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              <template v-for="result in results" :key="result.position">
                <div
                  v-for="winner in result.candidates.filter(c => c.isWinner)"
                  :key="winner.id"
                  class="group relative bg-gradient-to-br from-slate-50 to-white rounded-2xl overflow-hidden border border-slate-200 hover:border-[#FFCC33]/60 hover:shadow-xl transition-all duration-300"
                >
                  <!-- Gold ribbon stripe at top -->
                  <div class="h-1.5" style="background: linear-gradient(to right, #FFAA00, #FFCC33, #FFAA00);"/>

                  <!-- Award badge -->
                  <div class="absolute top-4 right-4">
                    <div class="w-9 h-9 bg-gradient-to-br from-[#FFCC33] to-[#FFAA00] rounded-full flex items-center justify-center shadow-lg border-2 border-white">
                      <Award class="w-5 h-5" style="color: #7a4d00;" />
                    </div>
                  </div>

                  <div class="p-5 flex flex-col items-center text-center">
                    <!-- Photo -->
                    <div style="position: relative; width: 96px; height: 96px; margin: 0 auto 16px auto; flex-shrink: 0;">
                      <div style="width: 100%; height: 100%; border-radius: 9999px; overflow: hidden; border: 4px solid white; box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1);">
                        <ImageWithFallback
                          :src="winner.photo"
                          :alt="winner.name"
                          style="width: 100%; height: 100%; object-fit: cover;"
                          class="transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                      <div style="position: absolute; bottom: -4px; right: 0px; width: 28px; height: 28px; border-radius: 9999px; background-color: #22c55e; border: 2px solid white; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1); display: flex; align-items: center; justify-content: center; z-index: 10;">
                        <Trophy style="width: 14px; height: 14px; color: white;" />
                      </div>
                    </div>

                    <!-- Name -->
                    <h3 class="font-bold text-sm leading-tight mb-1" style="color: #003399;">{{ winner.name }}</h3>
                    <p v-if="winner.partyName" class="text-xs font-semibold mb-2" style="color: #64748b;">{{ winner.partyName }}</p>

                    <!-- Position badge -->
                    <span class="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold mb-3 leading-tight text-center" style="background-color: rgba(0,51,153,0.08); color: #003399; border: 1px solid rgba(0,51,153,0.15);">
                      {{ result.position }}
                    </span>

                    <!-- Stats row -->
                    <div class="flex items-center gap-3 w-full pt-3 border-t border-slate-100">
                      <div class="flex-1 text-center">
                        <p class="text-xl font-black" style="color: #003399;">{{ winner.votes }}</p>
                        <p class="text-xs font-medium" style="color: #64748b;">Votes</p>
                      </div>
                      <div class="w-px h-8" style="background-color: #e2e8f0;" />
                      <div class="flex-1 text-center">
                        <p class="text-xl font-black" style="color: #16a34a;">{{ winner.percentage }}%</p>
                        <p class="text-xs font-medium" style="color: #64748b;">Percentage</p>
                      </div>
                    </div>
                  </div>
                </div>
              </template>
            </div>
          </div>


          <!-- Per-position tables -->
          <div class="space-y-6">
            <div v-for="result in results" :key="result.position" class="bg-white rounded-xl shadow border overflow-hidden" style="border-color: #e2e8f0;">
              
              <!-- Position header -->
              <div class="flex items-center justify-between px-6 py-4 bg-white border-b" style="border-color: #f1f5f9;">
                <h3 class="font-bold text-lg" style="color: #003399;">{{ result.position }}</h3>
                <span v-if="result.candidates.length === 1" class="text-xs px-3 py-1 rounded-full font-semibold" style="background-color: #fffbeb; color: #d97706; border: 1px solid #fcd34d;">
                  Unopposed
                </span>
              </div>

              <!-- Unopposed rule notice -->
              <div v-if="result.candidates.length === 1 && result.candidates[0].percentageOfTotalPopulation" class="mx-6 mt-4 p-3 rounded-lg" style="background-color: #eff6ff; border: 1px solid #bfdbfe;">
                <p class="text-xs" style="color: #1e40af;">
                  <strong>Unopposed Candidate Rule:</strong> This candidate is running unopposed and needs 85% of total registered voters to win (Currently has {{ result.candidates[0].percentageOfTotalPopulation }}%).
                </p>
              </div>

              <!-- Table Data -->
              <div class="mt-4 px-6 pb-6">
                <div class="overflow-x-auto">
                  <table class="w-full min-w-[700px]">
                    <thead style="background: linear-gradient(to right, #003399, #0044CC);">
                      <tr class="border-b-4" style="border-color: #FFCC33;">
                        <th class="py-3 px-4 text-left text-white font-semibold text-xs tracking-wide w-20">RANK</th>
                        <th class="py-3 px-4 text-left text-white font-semibold text-xs tracking-wide">CANDIDATE</th>
                        <th class="py-3 px-4 text-center text-white font-semibold text-xs tracking-wide w-32">VOTES</th>
                        <th class="py-3 px-4 text-center text-white font-semibold text-xs tracking-wide w-48">PERCENTAGE</th>
                        <th class="py-3 px-4 text-center text-white font-semibold text-xs tracking-wide w-32">STATUS</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr
                        v-for="(candidate, index) in [...result.candidates].sort((a, b) => (a.isWinner === b.isWinner ? b.votes - a.votes : a.isWinner ? -1 : 1))"
                        :key="candidate.id"
                        class="border-b transition-colors"
                        :style="candidate.isWinner ? 'background-color: #eef8f0; border-color: #e2e8f0;' : 'background-color: #f8fafc; border-color: #e2e8f0;'"
                      >
                        <!-- Rank -->
                        <td class="py-4 px-4 align-middle">
                          <div class="flex justify-start">
                            <span
                              class="inline-flex items-center justify-center w-8 h-8 rounded-full text-sm font-bold shadow-sm"
                              :style="
                                index === 0 ? 'background-color: #fcd34d; color: #003399;' :
                                index === 1 ? 'background-color: #e2e8f0; color: #475569;' :
                                index === 2 ? 'background-color: #f59e0b; color: white;' :
                                'background-color: #f1f5f9; color: #64748b;'"
                            >
                              {{ index + 1 }}
                            </span>
                          </div>
                        </td>

                        <!-- Photo + info -->
                        <td class="py-4 px-4 align-middle">
                          <div class="flex items-center gap-4">
                            <ImageWithFallback
                              :src="candidate.photo"
                              :alt="candidate.name"
                              class="w-10 h-10 rounded-full object-cover border"
                              :style="candidate.isWinner ? 'border-color: #22c55e;' : 'border-color: #cbd5e1;'"
                            />
                            <div>
                              <div class="font-semibold text-sm" style="color: #003399;">{{ candidate.name }}</div>
                              <div class="text-[10px] text-slate-500 mt-0.5 flex flex-col gap-0.5">
                                <span v-if="candidate.partyName" class="font-medium text-slate-600">{{ candidate.partyName }}</span>
                                <span v-if="candidate.isUnopposed && candidate.percentageOfTotalPopulation" class="text-amber-600">
                                  {{ candidate.percentageOfTotalPopulation }}% of total voters
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <!-- Votes -->
                        <td class="py-4 px-4 align-middle text-center">
                          <span class="font-bold text-sm" style="color: #003399;">{{ candidate.votes }}</span>
                        </td>

                        <!-- Percentage -->
                        <td class="py-4 px-4 align-middle text-center">
                          <div class="flex items-center justify-center gap-3">
                            <div class="w-16 rounded-full h-2.5 overflow-hidden" style="background-color: #e2e8f0;">
                              <div
                                class="h-2.5 rounded-full"
                                :style="{ 
                                  width: `${candidate.percentage}%`,
                                  background: candidate.isWinner ? '#4ade80' : '#60a5fa'
                                }"
                              ></div>
                            </div>
                            <span class="font-bold text-sm" style="color: #003399;">{{ candidate.percentage }}%</span>
                          </div>
                        </td>

                        <!-- Status -->
                        <td class="py-4 px-4 align-middle">
                          <div class="flex flex-col items-center gap-2">
                            <span v-if="candidate.isWinner" class="inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold" style="border: 1px solid #22c55e; color: #16a34a; background-color: transparent;">
                              <Trophy class="w-3 h-3" />
                              Winner
                            </span>
                            <span v-else-if="candidate.isTied" class="inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold" style="border: 1px solid #facc15; color: #eab308; background-color: transparent;">
                              Tied
                            </span>
                            <span v-else-if="candidate.isTieLoser" class="inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold" style="border: 1px solid #ef4444; color: #dc2626; background-color: transparent;">
                              Lose
                            </span>
                            <span v-else-if="candidate.isUnopposed && candidate.percentageOfTotalPopulation" class="inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold" style="border: 1px solid #ef4444; color: #dc2626; background-color: transparent;">
                              Failed
                            </span>
                            <span v-else-if="!candidate.isUnopposed" class="inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold" style="border: 1px solid #e2e8f0; color: #64748b; background-color: #f1f5f9;">
                              Lose
                            </span>
                            <span v-else class="text-xs text-slate-400 font-medium">—</span>

                            <button 
                              v-if="candidate.isTied && canPublishResults && currentPhase === 'post-election'"
                              @click="handleResolveTie(candidate.id, candidate.name, result.position)"
                              class="cursor-pointer px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 hover:text-blue-900 text-[10px] font-bold rounded-full shadow-sm hover:shadow-md transition-all flex items-center gap-1 border border-blue-200 hover:border-blue-300 hover:scale-105 whitespace-nowrap"
                            >
                              <Award class="w-3 h-3" />
                              Set as Winner
                            </button>
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
              
            </div>
          </div>
        </template>
        
        <!-- Archive Section -->
        <div v-if="props.userRole === 'admin' && canSeeResults" class="rounded-2xl overflow-hidden shadow" style="border: 1px solid #e2e8f0;">
          <!-- Section header -->
          <div class="px-6 py-5" style="background-color: #003399;">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl flex items-center justify-center" style="background-color: rgba(255,255,255,0.2);">
                <Archive class="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 class="text-white font-bold text-lg">Archive Current Election</h2>
                <p class="text-xs mt-0.5" style="color: #99bbff;">Preserve results and reset for a new cycle</p>
              </div>
            </div>
          </div>

          <div class="bg-white p-6">
            <!-- Warning notice -->
            <div class="flex gap-3 p-4 rounded-xl mb-5" style="background-color: #fffbeb; border: 1px solid #fde68a;">
              <div class="flex-shrink-0 mt-0.5">
                <svg class="w-5 h-5" style="color: #f59e0b;" fill="currentColor" viewBox="0 0 20 20">
                  <path fill-rule="evenodd" d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 5a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 5zm0 9a1 1 0 100-2 1 1 0 000 2z" clip-rule="evenodd" />
                </svg>
              </div>
              <div>
                <p class="font-semibold text-sm" style="color: #92400e;">This action is irreversible</p>
                <p class="text-xs mt-1" style="color: #b45309;">Archiving will reset all vote data, candidates, and election configuration. All current results will be saved to the archive before clearing.</p>
              </div>
            </div>

            <button
              @click="showArchiveModal = true"
              class="flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold shadow-md transition-all text-sm mb-2 mt-4"
              style="background-color: #003399; color: white;"
              onmouseover="this.style.backgroundColor='#002277'" onmouseout="this.style.backgroundColor='#003399'"
            >
              <Archive class="w-4 h-4" />
              Archive This Election
            </button>
          </div>
        </div>

        <!-- Archive Modal -->
        <BaseModal v-model:open="showArchiveModal" maxWidth="md" :preventClose="isArchiving">
            <!-- Modal header -->
            <div class="px-6 py-5 flex items-center justify-between rounded-t-2xl" style="background-color: #003399;">
              <div class="flex items-center gap-3">
                <Archive class="w-5 h-5 text-white" />
                <h3 class="text-white font-bold text-lg">Archive Election</h3>
              </div>
              <button
                @click="showArchiveModal = false"
                class="p-1.5 rounded-lg transition-colors"
                style="color: rgba(255,255,255,0.7);"
                onmouseover="this.style.backgroundColor='rgba(255,255,255,0.2)'; this.style.color='white';"
                onmouseout="this.style.backgroundColor='transparent'; this.style.color='rgba(255,255,255,0.7)';"
              >
                <X class="w-5 h-5" />
              </button>
            </div>

            <div class="p-6 space-y-4">
              <!-- Warning in modal -->
              <div class="p-3 rounded-xl" style="background-color: #fef2f2; border: 1px solid #fecaca;">
                <p class="text-xs" style="color: #991b1b;">
                  <strong>⚠️ Warning:</strong> This will permanently clear all current vote data, candidates, and election config. Make sure you have reviewed and confirmed the results before archiving.
                </p>
              </div>

              <!-- Archive title input -->
              <div class="space-y-1.5">
                <label class="text-sm font-semibold" style="color: #334155;">Archive Title</label>
                <input
                  type="text"
                  v-model="archiveTitle"
                  placeholder="e.g., 2024-2025 CeSA Council Election"
                  class="w-full px-4 py-2.5 rounded-xl text-sm transition-all outline-none"
                  style="border: 1px solid #cbd5e1;"
                  onfocus="this.style.borderColor='#003399'; this.style.boxShadow='0 0 0 2px rgba(0,51,153,0.2)';"
                  onblur="this.style.borderColor='#cbd5e1'; this.style.boxShadow='none';"
                />
              </div>
            </div>

            <div class="px-6 pb-6 flex justify-end gap-3">
              <button
                @click="showArchiveModal = false"
                class="px-4 py-2.5 rounded-xl transition-colors font-semibold text-sm"
                style="border: 1px solid #cbd5e1; color: #475569;"
                onmouseover="this.style.backgroundColor='#f8fafc';" onmouseout="this.style.backgroundColor='transparent';"
              >
                Cancel
              </button>
              <button
                @click="handleArchiveElection"
                :disabled="isArchiving"
                class="flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold shadow-md transition-all text-sm disabled:opacity-60 disabled:cursor-not-allowed"
                style="background-color: #003399; color: white;"
                onmouseover="if(!this.disabled) this.style.backgroundColor='#002277';" onmouseout="if(!this.disabled) this.style.backgroundColor='#003399';"
              >
                <Save class="w-4 h-4" />
                {{ isArchiving ? 'Archiving...' : 'Save & Archive' }}
              </button>
            </div>
        </BaseModal>

        <!-- Resolve Tie Confirmation Modal -->
        <BaseModal :open="showResolveTieModal && !!resolvingTieCandidate" @update:open="!$event && (showResolveTieModal = false)" maxWidth="md">
            <!-- Modal header -->
            <div class="px-6 py-4 flex items-center justify-between rounded-t-2xl" style="background-color: #f8fafc; border-bottom: 1px solid #e2e8f0;">
              <div class="flex items-center gap-3">
                <div class="w-8 h-8 rounded-full flex items-center justify-center" style="background-color: #dbeafe;">
                  <Award class="w-4 h-4" style="color: #2563eb;" />
                </div>
                <h3 class="font-bold text-slate-800">Resolve Election Tie</h3>
              </div>
              <button
                @click="showResolveTieModal = false"
                class="p-1.5 rounded-lg transition-colors text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X class="w-4 h-4" />
              </button>
            </div>

            <div v-if="resolvingTieCandidate" class="p-6 space-y-4">
              <p class="text-sm text-slate-600 leading-relaxed">
                You are about to declare <strong class="text-slate-900">{{ resolvingTieCandidate.name }}</strong> as the official winner for the <strong>{{ resolvingTieCandidate.position }}</strong> position.
              </p>
              
              <div class="p-3 rounded-xl border" style="background-color: #fffbeb; border-color: #fde68a;">
                <p class="text-xs" style="color: #92400e;">
                  <strong>⚠️ Warning:</strong> This action is final and will permanently break the tie in favor of this candidate. The other tied candidates will be marked as lost.
                </p>
              </div>
            </div>

            <div class="px-6 py-4 flex justify-end gap-3 border-t" style="background-color: #f8fafc; border-color: #f1f5f9;">
              <button
                @click="showResolveTieModal = false"
                class="px-4 py-2 rounded-xl text-sm font-semibold transition-colors"
                style="color: #475569; background-color: transparent;"
                onmouseover="this.style.backgroundColor='#e2e8f0';"
                onmouseout="this.style.backgroundColor='transparent';"
              >
                Cancel
              </button>
              <button
                @click="confirmResolveTie"
                class="flex items-center gap-2 px-4 py-2 rounded-xl font-bold shadow-sm transition-colors text-sm"
                style="background-color: #2563eb; color: white;"
                onmouseover="this.style.backgroundColor='#1d4ed8';"
                onmouseout="this.style.backgroundColor='#2563eb';"
              >
                <Award class="w-3.5 h-3.5" />
                Confirm Winner
              </button>
            </div>
        </BaseModal>
      </template>
    </div>
  </div>
</template>
