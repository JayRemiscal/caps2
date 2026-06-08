<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';
import { Trophy, Download, Users, TrendingUp, Award, Archive, Calendar, Eye, X, Save } from 'lucide-vue-next';
import ImageWithFallback from './common/ImageWithFallback.vue';
import { voteService } from '../services/voteService';
import { candidateService } from '../services/candidateService';
import { studentService } from '../services/studentService';
import { electionService } from '../services/electionService';
import { supabase } from '../lib/supabase';
import { activityLogService } from '../services/activityLogService';
import { generateReportHTML, openReportBlob } from '../utils/reportGenerator';
import Skeleton from './ui/skeleton.vue';

interface ElectionResult {
  position: string;
  candidates: {
    id: string;
    name: string;
    photo: string;
    votes: number;
    percentage: number;
    isWinner: boolean;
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

const showArchive = ref(false);
const archivedElections = ref<ArchivedElection[]>([]);
const viewingArchive = ref<ArchivedElection | null>(null);
const showArchiveModal = ref(false);
const archiveTitle = ref('');
const isArchiving = ref(false);

const results = ref<ElectionResult[]>([]);
const totalVotes = ref(0);
const validVotes = ref(0);
const invalidVotes = ref(0);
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
      academicYear: row.academic_year ?? '2024-2025',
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

    // Fetch candidate photos so they display correctly in results and are stored in archives
    const allCandidates = await candidateService.getAllCandidates();
    const photoMap: Record<string, string> = {};
    allCandidates.forEach(c => { photoMap[c.id] = c.photoUrl ?? ''; });

    totalVotes.value = totalVotesCast;
    validVotes.value = totalVotesCast;
    invalidVotes.value = 0;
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

      const candidateResults = posItems.map(item => {
        const pct = positionTotalVotes > 0 ? Math.round((item.totalVotes / positionTotalVotes) * 100) : 0;
        let isWinner = item.totalVotes === maxVotes && item.totalVotes > 0;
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
          votes: item.totalVotes,
          percentage: pct,
          isWinner,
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
    turnoutRate.value = '0.0%';
  }
};

const handleDownloadReport = () => {
  const html = generateReportHTML(
    'CeSA Election Results',
    new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
    '2024-2025',
    totalVotes.value,
    validVotes.value,
    invalidVotes.value,
    turnoutRate.value,
    results.value
  );
  openReportBlob(html, 'CeSA_Election_Results.html');
};

const handleDownloadArchiveReport = (archive: typeof viewingArchive.value) => {
  if (!archive) return;
  const html = generateReportHTML(
    archive.title,
    archive.date,
    archive.academicYear,
    archive.totalVotes,
    archive.validVotes,
    archive.invalidVotes,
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
      academic_year: '2024-2025',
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

    // 9. Clear election config last (after all FK dependents are gone)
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
      `Election archived: "${archiveTitle.value.trim()}" — system reset and ready for a new election cycle`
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
  showArchive.value = false;
};

const chartData = computed(() => {
  return results.value.flatMap(result => 
    result.candidates.map(candidate => ({
      name: candidate.name,
      votes: candidate.votes,
      position: result.position,
    }))
  );
});

const maxChartVotes = computed(() => {
    let max = 0;
    chartData.value.forEach(d => {
        if(d.votes > max) max = d.votes;
    });
    return max > 0 ? max : 1;
});
</script>

<template>
  <div class="p-8">
    <!-- Skeleton loading -->
    <div v-if="isLoading" class="space-y-6">
      <div class="flex justify-between"><Skeleton height="2rem" width="35%" /><Skeleton height="2.5rem" width="12rem" /></div>
      <Skeleton height="8rem" />
      <Skeleton height="10rem" />
      <Skeleton height="6rem" :count="4" />
    </div>

    <div v-else class="space-y-6">
      
      <!-- Page Header -->
      <div class="relative overflow-hidden bg-gradient-to-br from-[#003399] via-[#0044CC] to-[#0055DD] rounded-3xl shadow-2xl">
        <div class="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(255,204,51,0.15),transparent_60%)]" />
        <div class="relative p-8">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div class="flex items-center gap-4">
              <div class="w-14 h-14 bg-white/20 backdrop-blur-sm rounded-2xl flex items-center justify-center shadow-lg flex-shrink-0">
                <Trophy class="w-8 h-8 text-[#FFCC33]" />
              </div>
              <div>
                <template v-if="!showArchive">
                  <h1 class="text-3xl font-bold text-white">Election Results</h1>
                  <p class="text-blue-100 text-sm mt-1">Official results of the CeSA Student Council Election</p>
                </template>
                <template v-else-if="showArchive && !viewingArchive">
                  <h1 class="text-3xl font-bold text-white">Election Archives</h1>
                  <p class="text-blue-100 text-sm mt-1">Browse all past election results</p>
                </template>
                <template v-else-if="viewingArchive">
                  <h1 class="text-2xl font-bold text-white break-words">{{ viewingArchive.title }}</h1>
                  <p class="text-blue-100 text-sm mt-1">{{ viewingArchive.academicYear }} • {{ viewingArchive.date }}</p>
                </template>
              </div>
            </div>

            <div class="flex flex-wrap gap-2">
              <button
                v-if="!viewingArchive"
                @click="showArchive = !showArchive"
                :class="[
                  'flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold transition-all shadow-md text-sm',
                  showArchive
                    ? 'bg-white text-[#003399]'
                    : 'bg-white/20 text-white border border-white/30 hover:bg-white/30'
                ]"
              >
                <Archive class="w-4 h-4" />
                {{ showArchive ? 'Current Results' : 'View Archives' }}
              </button>
              <button
                v-if="viewingArchive"
                @click="handleCloseArchive"
                class="flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold bg-white/20 text-white border border-white/30 hover:bg-white/30 transition-all text-sm"
              >
                <Archive class="w-4 h-4" />
                Back to Archives
              </button>
              <button
                v-if="viewingArchive"
                @click="handleDownloadArchiveReport(viewingArchive)"
                class="flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold bg-[#FFCC33] text-[#003399] hover:bg-[#FFDD66] transition-all shadow-md text-sm"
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
          <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] rounded-2xl shadow-2xl p-8 text-white border-b-4 border-[#FFCC33]">
            <div class="flex items-center gap-3 mb-2">
              <Trophy class="w-8 h-8" />
              <h1 class="text-3xl font-bold">{{ viewingArchive.title }}</h1>
            </div>
            <p class="text-[#99DDFF] break-all sm:break-normal">{{ viewingArchive.academicYear }} • {{ viewingArchive.date }}</p>
            
            <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 mt-6">
              <div class="bg-white/10 backdrop-blur rounded-lg p-4 border border-white/20">
                <p class="text-white/80 text-sm font-semibold uppercase tracking-wide">Total Votes Cast</p>
                <p class="text-white mt-1 text-2xl font-bold">{{ viewingArchive.totalVotes }}</p>
              </div>
              <div class="bg-white/10 backdrop-blur rounded-lg p-4 border border-white/20">
                <p class="text-white/80 text-sm font-semibold uppercase tracking-wide">Valid Votes</p>
                <p class="text-white mt-1 text-2xl font-bold">{{ viewingArchive.validVotes }}</p>
              </div>
              <div class="bg-white/10 backdrop-blur rounded-lg p-4 border border-white/20">
                <p class="text-white/80 text-sm font-semibold uppercase tracking-wide">Invalid Votes</p>
                <p class="text-white mt-1 text-2xl font-bold">{{ viewingArchive.invalidVotes }}</p>
              </div>
              <div class="bg-white/10 backdrop-blur rounded-lg p-4 border border-white/20">
                <p class="text-white/80 text-sm font-semibold uppercase tracking-wide">Turnout Rate</p>
                <p class="text-white mt-1 text-2xl font-bold">{{ viewingArchive.turnoutRate }}</p>
              </div>
            </div>
          </div>

          <div class="bg-white rounded-2xl shadow-lg border-2 border-[#003399]/20 p-6">
            <h2 class="text-[#003399] text-xl sm:text-2xl font-bold mb-6">Elected Student Council Members</h2>
            <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              <template v-for="result in viewingArchive.results" :key="result.position">
                <div
                  v-if="result.candidates.find(c => c.isWinner)"
                  class="relative bg-gradient-to-br from-[#F0F8FF] to-white rounded-xl p-6 border-2 border-[#66CCFF] overflow-hidden hover:shadow-xl transition-all"
                >
                  <div class="absolute top-2 right-2">
                    <div class="w-10 h-10 bg-gradient-to-br from-[#FFCC33] to-[#FFDD66] rounded-full flex items-center justify-center shadow-md">
                      <Award class="w-6 h-6 text-[#003399]" />
                    </div>
                  </div>
                  
                  <div class="flex flex-col items-center text-center">
                    <ImageWithFallback
                      :src="result.candidates.find(c => c.isWinner)!.photo"
                      :alt="result.candidates.find(c => c.isWinner)!.name"
                      class="w-24 h-24 rounded-full object-cover border-4 border-[#66CCFF] shadow-lg mb-4"
                    />
                    <h3 class="text-[#003399] font-bold mb-1">{{ result.candidates.find(c => c.isWinner)!.name }}</h3>
                    <p class="text-sm text-gray-600 mb-3 font-semibold">{{ result.position }}</p>
                    <div class="flex items-center gap-4">
                      <div class="text-center">
                        <p class="text-[#003399] text-xl font-bold">{{ result.candidates.find(c => c.isWinner)!.votes }}</p>
                        <p class="text-xs text-gray-600">Votes</p>
                      </div>
                      <div class="text-center">
                        <p class="text-[#33AA33] text-xl font-bold">{{ result.candidates.find(c => c.isWinner)!.percentage }}%</p>
                        <p class="text-xs text-gray-600">Share</p>
                      </div>
                    </div>
                  </div>
                </div>
              </template>
            </div>
          </div>

          <div v-for="result in viewingArchive.results" :key="result.position" class="bg-white rounded-2xl shadow-lg border-2 border-[#003399]/20 p-4 sm:p-6">
            <h3 class="text-[#003399] text-lg sm:text-xl font-bold mb-4 sm:mb-6">{{ result.position }}</h3>
            
            <div class="overflow-x-auto">
              <table class="w-full">
                <thead class="bg-gradient-to-r from-[#003399] to-[#0044CC]">
                  <tr class="border-b-4 border-[#FFCC33]">
                    <th class="text-left py-3 px-4 text-white font-semibold uppercase text-sm tracking-wide">Rank</th>
                    <th class="text-left py-3 px-4 text-white font-semibold uppercase text-sm tracking-wide">Candidate</th>
                    <th class="text-right py-3 px-4 text-white font-semibold uppercase text-sm tracking-wide">Votes</th>
                    <th class="text-right py-3 px-4 text-white font-semibold uppercase text-sm tracking-wide">Percentage</th>
                    <th class="text-center py-3 px-4 text-white font-semibold uppercase text-sm tracking-wide">Status</th>
                  </tr>
                </thead>
                <tbody>
                  <tr 
                    v-for="(candidate, index) in [...result.candidates].sort((a, b) => b.votes - a.votes)" 
                    :key="candidate.id" 
                    :class="['border-b border-[#66CCFF]/30 hover:bg-[#F0F8FF] transition-colors', candidate.isWinner ? 'bg-[#E8F5E8]' : '']"
                  >
                    <td class="py-4 px-4">
                      <span :class="['inline-flex items-center justify-center w-8 h-8 rounded-full text-sm font-bold', index === 0 ? 'bg-gradient-to-br from-[#FFCC33] to-[#FFDD66] text-[#003399]' : 'bg-gray-100 text-gray-700']">
                        {{ index + 1 }}
                      </span>
                    </td>
                    <td class="py-4 px-4">
                      <div class="flex items-center gap-3">
                        <ImageWithFallback
                          :src="candidate.photo"
                          :alt="candidate.name"
                          class="w-10 h-10 rounded-full object-cover border-2 border-[#66CCFF]/30"
                        />
                        <span class="text-[#003399] font-semibold">{{ candidate.name }}</span>
                      </div>
                    </td>
                    <td class="py-4 px-4 text-right">
                      <span class="text-[#003399] font-bold">{{ candidate.votes }}</span>
                    </td>
                    <td class="py-4 px-4 text-right">
                      <div class="flex items-center justify-end gap-3">
                        <div class="w-24 bg-[#E0F0FF] rounded-full h-3 overflow-hidden border border-[#66CCFF]">
                          <div 
                            :class="['h-3 rounded-full', candidate.isWinner ? 'bg-gradient-to-r from-[#33AA33] to-[#66CC66]' : 'bg-gradient-to-r from-[#003399] to-[#66CCFF]']"
                            :style="{ width: `${candidate.percentage}%` }"
                          />
                        </div>
                        <span class="text-[#003399] font-bold w-12">{{ candidate.percentage }}%</span>
                      </div>
                    </td>
                    <td class="py-4 px-4 text-center">
                      <span v-if="candidate.isWinner" class="inline-flex items-center gap-1 px-3 py-1 bg-[#E8F5E8] text-[#33AA33] border-2 border-[#33AA33] rounded-lg text-sm font-bold">
                        <Trophy class="w-3 h-3" />
                        Winner
                      </span>
                      <span v-else-if="candidate.isUnopposed && candidate.percentageOfTotalPopulation" class="inline-flex items-center gap-1 px-3 py-1 bg-red-50 text-red-700 border-2 border-red-300 rounded-lg text-sm font-bold">
                        Did Not Qualify
                      </span>
                      <span v-else-if="!candidate.isUnopposed" class="inline-flex items-center gap-1 px-3 py-1 bg-gray-50 text-gray-600 border-2 border-gray-300 rounded-lg text-sm font-bold">
                        Lost
                      </span>
                      <span v-else class="text-sm text-gray-500 font-semibold">—</span>
                    </td>
                  </tr>
                </tbody>
              </table>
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


        <!-- Publication Status Card -->
        <div v-if="canPublishResults && isVotingEnded && results.length > 0"
          :class="[
            'rounded-2xl border-2 p-5 shadow-md transition-all',
            isResultsPublished
              ? 'bg-gradient-to-r from-green-50 to-emerald-50 border-green-300'
              : 'bg-gradient-to-r from-amber-50 to-orange-50 border-amber-300'
          ]"
        >
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div class="flex items-center gap-3">
              <div :class="['w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 shadow-sm', isResultsPublished ? 'bg-green-500' : 'bg-amber-500']">
                <Eye v-if="isResultsPublished" class="w-5 h-5 text-white" />
                <Trophy v-else class="w-5 h-5 text-white" />
              </div>
              <div>
                <p class="font-bold text-sm" :class="isResultsPublished ? 'text-green-800' : 'text-amber-800'">Results Publication Status</p>
                <p class="text-xs mt-0.5" :class="isResultsPublished ? 'text-green-700' : 'text-amber-700'">
                  <span class="inline-flex items-center gap-1 font-bold mr-1">
                    <span v-if="isResultsPublished">✅ Published</span>
                    <span v-else>🔒 Unpublished</span>
                  </span>
                  <span v-if="isResultsPublished">Visible to all users.</span>
                  <span v-else>Only visible to you and the Principal.</span>
                </p>
              </div>
            </div>
            <div class="flex gap-2 flex-shrink-0">
              <button
                v-if="!isResultsPublished"
                @click="handlePublishResults"
                class="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white rounded-xl font-bold shadow-lg transition-all text-sm"
              >
                <Eye class="w-4 h-4" />
                Publish Results
              </button>
              <button
                v-else
                @click="handleUnpublishResults"
                class="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white rounded-xl font-bold shadow-lg transition-all text-sm"
              >
                <X class="w-4 h-4" />
                Unpublish
              </button>
            </div>
          </div>
        </div>

        <div v-if="props.userRole === 'principal' && !isResultsPublished && isVotingEnded && results.length > 0" class="bg-gradient-to-r from-purple-50 to-pink-50 border-2 border-purple-300 rounded-2xl p-6 shadow-lg">
          <div class="flex items-start gap-4">
            <div class="w-12 h-12 bg-purple-200 rounded-full flex items-center justify-center flex-shrink-0">
              <Eye class="w-6 h-6 text-purple-700" />
            </div>
            <div class="flex-1">
              <h3 class="text-purple-900 font-bold text-lg mb-2">Principal Preview Access</h3>
              <p class="text-purple-800">
                You have special access to view unpublished results. However, only the CeSA Admin 
                can publish results to make them visible to students, teachers, and staff.
              </p>
            </div>
          </div>
        </div>

        <template v-if="canSeeResults">
          <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] rounded-2xl shadow-2xl p-8 text-white border-b-4 border-[#FFCC33]">
            <div class="flex flex-col sm:flex-row items-center sm:items-start gap-3 mb-6 text-center sm:text-left">
              <Trophy class="w-8 h-8" />
              <h1 class="text-2xl sm:text-3xl font-bold">Official Election Results</h1>
            </div>
            
            <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <div class="bg-white/10 backdrop-blur rounded-lg p-4 border border-white/20">
                <p class="text-white/80 text-sm font-semibold uppercase tracking-wide">Total Votes Cast</p>
                <p class="text-white mt-1 text-2xl font-bold">{{ totalVotes }}</p>
              </div>
              <div class="bg-white/10 backdrop-blur rounded-lg p-4 border border-white/20">
                <p class="text-white/80 text-sm font-semibold uppercase tracking-wide">Valid Votes</p>
                <p class="text-white mt-1 text-2xl font-bold">{{ validVotes }}</p>
              </div>
              <div class="bg-white/10 backdrop-blur rounded-lg p-4 border border-white/20">
                <p class="text-white/80 text-sm font-semibold uppercase tracking-wide">Invalid Votes</p>
                <p class="text-white mt-1 text-2xl font-bold">{{ invalidVotes }}</p>
              </div>
              <div class="bg-white/10 backdrop-blur rounded-lg p-4 border border-white/20">
                <p class="text-white/80 text-sm font-semibold uppercase tracking-wide">Turnout Rate</p>
                <p class="text-white mt-1 text-2xl font-bold">{{ turnoutRate }}</p>
              </div>
            </div>
          </div>

          <div v-if="!isVotingEnded" class="bg-white rounded-2xl shadow-lg border-2 border-[#FFCC33]/50 p-6">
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
          <div v-else class="bg-white rounded-2xl shadow-lg border-2 border-[#003399]/20 overflow-hidden">
            <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
                  <Award class="w-6 h-6 text-[#FFCC33]" />
                </div>
                <h2 class="text-white text-xl font-bold">Elected Student Council Members</h2>
              </div>
              <button
                v-if="props.userRole === 'admin' || props.userRole === 'principal'"
                @click="handleDownloadReport"
                class="flex items-center gap-2 px-4 py-2 bg-[#FFCC33] text-[#003399] rounded-xl hover:bg-[#FFDD66] transition-all font-bold shadow-md text-sm"
              >
                <Download class="w-4 h-4" />
                Download Report
              </button>
            </div>

            <div v-if="results.length === 0" class="text-center py-12">
              <Trophy class="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <h3 class="text-gray-900 mb-2 font-bold text-xl">No Results Available</h3>
              <p class="text-sm text-gray-500">
                No votes have been cast yet, or there are no approved candidates in the ballot.
              </p>
              <div class="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg text-sm text-left max-w-md mx-auto">
                <p class="text-blue-900 mb-2 font-bold">To see results, make sure:</p>
                <ul class="list-disc list-inside text-blue-800 space-y-1">
                  <li>Candidates have been approved and added to the ballot</li>
                  <li>Students have cast their votes during the voting phase</li>
                  <li>You are in the Result phase</li>
                </ul>
              </div>
            </div>
            <div v-else class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              <template v-for="result in results" :key="result.position">
                <div
                  v-if="result.candidates.find(c => c.isWinner)"
                  class="relative bg-gradient-to-br from-[#F0F8FF] to-white rounded-xl p-6 border-2 border-[#66CCFF] overflow-hidden hover:shadow-xl transition-all"
                >
                  <div class="absolute top-2 right-2">
                    <div class="w-10 h-10 bg-gradient-to-br from-[#FFCC33] to-[#FFDD66] rounded-full flex items-center justify-center shadow-md">
                      <Award class="w-6 h-6 text-[#003399]" />
                    </div>
                  </div>
                  
                  <div class="flex flex-col items-center text-center">
                    <ImageWithFallback
                      :src="result.candidates.find(c => c.isWinner)!.photo"
                      :alt="result.candidates.find(c => c.isWinner)!.name"
                      class="w-24 h-24 rounded-full object-cover border-4 border-[#66CCFF] shadow-lg mb-4"
                    />
                    <h3 class="text-[#003399] font-bold mb-1">{{ result.candidates.find(c => c.isWinner)!.name }}</h3>
                    <p class="text-sm text-gray-600 mb-3 font-semibold">{{ result.position }}</p>
                    <div class="flex items-center gap-4">
                      <div class="text-center">
                        <p class="text-[#003399] text-xl font-bold">{{ result.candidates.find(c => c.isWinner)!.votes }}</p>
                        <p class="text-xs text-gray-600">Votes</p>
                      </div>
                      <div class="text-center">
                        <p class="text-[#33AA33] text-xl font-bold">{{ result.candidates.find(c => c.isWinner)!.percentage }}%</p>
                        <p class="text-xs text-gray-600">Of Votes</p>
                      </div>
                    </div>
                  </div>
                </div>
              </template>
            </div>
          </div>


          <div v-for="result in results" :key="result.position" class="bg-white rounded-2xl shadow-lg border-2 border-[#003399]/20 p-4 sm:p-6 mt-6">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 sm:mb-6">
              <h3 class="text-[#003399] text-xl font-bold">{{ result.position }}</h3>
              <span v-if="result.candidates.length === 1" class="text-xs px-3 py-1 bg-amber-50 text-amber-700 border border-amber-300 rounded-full font-semibold self-start sm:self-auto">
                Unopposed
              </span>
            </div>
            
            <div v-if="result.candidates.length === 1 && result.candidates[0].percentageOfTotalPopulation" class="mb-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <p class="text-sm text-blue-900">
                <strong>Unopposed Candidate Rule:</strong> This candidate is running unopposed and needs {{ result.candidates[0].percentageOfTotalPopulation }}% of total registered voters (85% required) to win.
              </p>
            </div>
            
            <div class="overflow-x-auto">
              <table class="w-full">
                <thead class="bg-gradient-to-r from-[#003399] to-[#0044CC]">
                  <tr class="border-b-4 border-[#FFCC33]">
                    <th class="text-left py-3 px-4 text-white font-semibold uppercase text-sm tracking-wide">Rank</th>
                    <th class="text-left py-3 px-4 text-white font-semibold uppercase text-sm tracking-wide">Candidate</th>
                    <th class="text-right py-3 px-4 text-white font-semibold uppercase text-sm tracking-wide">Votes</th>
                    <th class="text-right py-3 px-4 text-white font-semibold uppercase text-sm tracking-wide">Percentage</th>
                    <th class="text-center py-3 px-4 text-white font-semibold uppercase text-sm tracking-wide">Status</th>
                  </tr>
                </thead>
                <tbody>
                  <tr 
                    v-for="(candidate, index) in [...result.candidates].sort((a, b) => b.votes - a.votes)" 
                    :key="candidate.id" 
                    :class="['border-b border-[#66CCFF]/30 hover:bg-[#F0F8FF] transition-colors', candidate.isWinner ? 'bg-[#E8F5E8]' : candidate.isUnopposed && !candidate.isWinner ? 'bg-red-50' : '']"
                  >
                    <td class="py-4 px-4">
                      <span :class="['inline-flex items-center justify-center w-8 h-8 rounded-full text-sm font-bold', index === 0 ? 'bg-gradient-to-br from-[#FFCC33] to-[#FFDD66] text-[#003399]' : 'bg-gray-100 text-gray-700']">
                        {{ index + 1 }}
                      </span>
                    </td>
                    <td class="py-4 px-4">
                      <div class="flex items-center gap-3">
                        <ImageWithFallback
                          :src="candidate.photo"
                          :alt="candidate.name"
                          class="w-10 h-10 rounded-full object-cover border-2 border-[#66CCFF]/30"
                        />
                        <div>
                          <span class="text-[#003399] font-semibold">{{ candidate.name }}</span>
                          <div v-if="candidate.isUnopposed && candidate.percentageOfTotalPopulation" class="text-xs text-gray-600 mt-1">
                            {{ candidate.percentageOfTotalPopulation }}% of total voters
                          </div>
                        </div>
                      </div>
                    </td>
                    <td class="py-4 px-4 text-right">
                      <span class="text-[#003399] font-bold">{{ candidate.votes }}</span>
                    </td>
                    <td class="py-4 px-4 text-right">
                      <div class="flex items-center justify-end gap-3">
                        <div class="w-24 bg-[#E0F0FF] rounded-full h-3 overflow-hidden border border-[#66CCFF]">
                          <div 
                            :class="['h-3 rounded-full', candidate.isWinner ? 'bg-gradient-to-r from-[#33AA33] to-[#66CC66]' : 'bg-gradient-to-r from-[#003399] to-[#66CCFF]']"
                            :style="{ width: `${candidate.percentage}%` }"
                          />
                        </div>
                        <span class="text-[#003399] font-bold w-12">{{ candidate.percentage }}%</span>
                      </div>
                    </td>
                    <td class="py-4 px-4 text-center">
                      <span v-if="candidate.isWinner" class="inline-flex items-center gap-1 px-3 py-1 bg-[#E8F5E8] text-[#33AA33] border-2 border-[#33AA33] rounded-lg text-sm font-bold">
                        <Trophy class="w-3 h-3" />
                        {{ isVotingEnded ? 'Winner' : 'Leading' }}
                      </span>
                      <span v-else-if="candidate.isUnopposed && candidate.percentageOfTotalPopulation" class="inline-flex items-center gap-1 px-3 py-1 bg-red-50 text-red-700 border-2 border-red-300 rounded-lg text-sm font-bold">
                        {{ isVotingEnded ? 'Did Not Qualify' : 'Below 85%' }}
                      </span>
                      <span v-else class="text-sm text-gray-500 font-semibold">—</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </template>
        
        <div v-if="props.userRole === 'admin' && canSeeResults" class="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 mt-6">
          <div class="flex items-center justify-between mb-6">
            <h2 class="text-slate-900 font-bold text-xl">Archive Current Election</h2>
          </div>

          <div class="p-4 bg-indigo-50 border border-indigo-200 rounded-lg mb-4">
            <p class="text-sm text-indigo-900">
              Archive this election to preserve the results and start a new election cycle.
            </p>
          </div>

          <button
            @click="showArchiveModal = true"
            class="flex items-center gap-2 px-4 py-2 bg-purple-500 text-white rounded-lg hover:bg-purple-600 transition-colors font-bold"
          >
            <Archive class="w-4 h-4" />
            Archive Election
          </button>
        </div>

        <div v-if="showArchiveModal" class="fixed inset-0 bg-white/60 backdrop-blur-sm flex items-center justify-center z-50">
          <div class="bg-white rounded-lg p-6 w-96 border-2 border-gray-200 shadow-2xl">
            <div class="flex items-center justify-between mb-4">
              <h3 class="text-slate-900 font-bold text-lg">Archive Election</h3>
              <button
                @click="showArchiveModal = false"
                class="text-slate-500 hover:text-slate-700 p-1 rounded-full hover:bg-gray-100"
              >
                <X class="w-5 h-5" />
              </button>
            </div>
            <div class="space-y-4">
              <label class="text-sm text-slate-600 font-semibold">Archive Title</label>
              <input
                type="text"
                v-model="archiveTitle"
                placeholder="e.g., 2024-2025 Council Election"
                class="w-full px-4 py-2 border-2 border-slate-300 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div class="mt-6 flex justify-end gap-3">
              <button
                @click="showArchiveModal = false"
                class="px-4 py-2 border-2 border-gray-300 text-gray-600 rounded-lg hover:bg-gray-50 transition-colors font-semibold"
              >
                Cancel
              </button>
              <button
                @click="handleArchiveElection"
                :disabled="isArchiving"
                class="flex items-center gap-2 px-4 py-2 bg-purple-500 text-white rounded-lg hover:bg-purple-600 transition-colors font-bold disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <Save class="w-4 h-4" />
                {{ isArchiving ? 'Archiving...' : 'Save Archive' }}
              </button>
            </div>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>
