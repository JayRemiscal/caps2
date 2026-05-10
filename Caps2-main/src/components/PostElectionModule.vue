<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';
import { Trophy, Download, Users, TrendingUp, Award, Archive, Calendar, Eye, X, Save } from 'lucide-vue-next';
import { toast } from 'vue-sonner';
import ImageWithFallback from './common/ImageWithFallback.vue';
import { voteService } from '../services/voteService';
import { candidateService } from '../services/candidateService';
import { studentService } from '../services/studentService';
import { electionService } from '../services/electionService';
import { supabase } from '../lib/supabase';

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
  await checkPublicationStatus();
  await checkPhase();
  await checkVotingStatus();
  await loadResults();
  await loadArchivedElections();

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
    toast.error('Only CeSA Admin can publish results');
    return;
  }
  if (electionConfigId.value === undefined) {
    toast.error('No active election config found.');
    return;
  }
  try {
    await electionService.setResultsPublished(electionConfigId.value, true);
    isResultsPublished.value = true;
    window.dispatchEvent(new Event('resultsPublicationChanged'));
    toast.success('Election results have been published and are now visible to all users!');
  } catch (error) {
    console.error('Failed to publish results:', error);
    toast.error('Failed to publish results. Please try again.');
  }
};

const handleUnpublishResults = async () => {
  if (!canPublishResults.value) {
    toast.error('Only CeSA Admin can unpublish results');
    return;
  }
  if (electionConfigId.value === undefined) return;
  try {
    await electionService.setResultsPublished(electionConfigId.value, false);
    isResultsPublished.value = false;
    window.dispatchEvent(new Event('resultsPublicationChanged'));
    toast.warning('Election results have been unpublished');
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
          photo: '',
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

const generateReportHTML = (
  title: string,
  date: string,
  academicYear: string,
  totalV: number,
  validV: number,
  invalidV: number,
  turnout: string,
  electionResults: typeof results.value
) => {
  const winners = electionResults.flatMap(r =>
    r.candidates.filter(c => c.isWinner).map(c => ({ ...c, position: r.position }))
  );

  const positionRows = electionResults.map(r => {
    const sorted = [...r.candidates].sort((a, b) => b.votes - a.votes);
    const rows = sorted.map((c, i) => `
      <tr style="background:${c.isWinner ? '#e8f5e8' : i % 2 === 0 ? '#f9f9f9' : '#fff'}">
        <td style="padding:8px 12px;border-bottom:1px solid #ddd;text-align:center;font-weight:bold">${i + 1}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #ddd;font-weight:${c.isWinner ? 'bold' : 'normal'}">${c.name}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #ddd;text-align:center">${c.votes}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #ddd;text-align:center">${c.percentage}%</td>
        <td style="padding:8px 12px;border-bottom:1px solid #ddd;text-align:center;font-weight:bold;color:${c.isWinner ? '#1a7a1a' : '#666'}">${c.isWinner ? '✓ Winner' : 'Lost'}</td>
      </tr>`).join('');
    return `
      <div style="margin-bottom:28px">
        <h3 style="color:#003399;border-left:4px solid #FFCC33;padding-left:12px;margin-bottom:12px">${r.position}</h3>
        <table style="width:100%;border-collapse:collapse;font-size:13px">
          <thead>
            <tr style="background:#003399;color:#fff">
              <th style="padding:10px 12px;text-align:center">Rank</th>
              <th style="padding:10px 12px;text-align:left">Candidate</th>
              <th style="padding:10px 12px;text-align:center">Votes</th>
              <th style="padding:10px 12px;text-align:center">Percentage</th>
              <th style="padding:10px 12px;text-align:center">Result</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
  }).join('');

  const winnerCards = winners.map(w => `
    <div style="display:inline-block;width:180px;margin:8px;padding:16px;background:#f0f8ff;border:2px solid #66ccff;border-radius:12px;text-align:center;vertical-align:top">
      <div style="width:48px;height:48px;background:#003399;border-radius:50%;margin:0 auto 10px;display:flex;align-items:center;justify-content:center;color:#FFCC33;font-size:20px">★</div>
      <p style="font-weight:bold;color:#003399;margin:0 0 4px;font-size:14px">${w.name}</p>
      <p style="color:#555;font-size:12px;margin:0 0 4px">${w.position}</p>
      <p style="color:#1a7a1a;font-weight:bold;font-size:13px;margin:0">${w.votes} votes (${w.percentage}%)</p>
    </div>`).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${title}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #222; background: #fff; }
    @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  </style>
</head>
<body style="padding:32px;max-width:900px;margin:0 auto">
  <!-- Header -->
  <div style="background:linear-gradient(135deg,#003399,#0044cc);color:#fff;padding:32px;border-radius:12px;margin-bottom:28px;border-bottom:4px solid #FFCC33">
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px">
      <span style="font-size:28px">🏆</span>
      <div>
        <h1 style="font-size:24px;font-weight:900;letter-spacing:-0.5px">${title}</h1>
        <p style="color:#99ddff;font-size:14px;margin-top:4px">Mindanao Mission Academy — CeSA Official Election Report</p>
      </div>
    </div>
    <p style="color:#cce5ff;font-size:13px;margin-top:8px">${academicYear} · ${date}</p>
  </div>

  <!-- Stats -->
  <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:28px">
    ${[
      ['Total Votes', totalV],
      ['Valid Votes', validV],
      ['Invalid Votes', invalidV],
      ['Turnout', turnout]
    ].map(([label, val]) => `
      <div style="background:#f0f8ff;border:1px solid #c5e0ff;border-radius:10px;padding:16px;text-align:center">
        <p style="font-size:11px;color:#666;text-transform:uppercase;letter-spacing:1px;font-weight:600">${label}</p>
        <p style="font-size:24px;font-weight:900;color:#003399;margin-top:4px">${val}</p>
      </div>`).join('')}
  </div>

  <!-- Winners -->
  <div style="margin-bottom:28px">
    <h2 style="color:#003399;font-size:18px;font-weight:800;margin-bottom:16px;padding-bottom:8px;border-bottom:2px solid #FFCC33">🎖 Elected Student Council Members</h2>
    <div style="text-align:center">${winnerCards || '<p style="color:#666">No winners determined yet.</p>'}</div>
  </div>

  <!-- Per-position breakdown -->
  <div>
    <h2 style="color:#003399;font-size:18px;font-weight:800;margin-bottom:20px;padding-bottom:8px;border-bottom:2px solid #FFCC33">📊 Detailed Results by Position</h2>
    ${positionRows}
  </div>

  <!-- Footer -->
  <div style="margin-top:40px;padding-top:16px;border-top:1px solid #ddd;text-align:center;font-size:11px;color:#999">
    <p>Official Election Report — Mindanao Mission Academy CeSA Election System</p>
    <p style="margin-top:4px">Generated on ${new Date().toLocaleString()}</p>
  </div>

  <script>window.onload = () => { window.print(); }</script>
</body>
</html>`;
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
  const win = window.open('', '_blank');
  if (win) { win.document.write(html); win.document.close(); }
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
  const win = window.open('', '_blank');
  if (win) { win.document.write(html); win.document.close(); }
};

const handleArchiveElection = async () => {
  if (isArchiving.value) return; // prevent double-submit
  isArchiving.value = true;
  const newArchive: ArchivedElection = {
    id: Date.now().toString(),
    title: archiveTitle.value,
    date: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
    academicYear: '2024-2025',
    totalVotes: totalVotes.value,
    validVotes: validVotes.value,
    invalidVotes: invalidVotes.value,
    turnoutRate: turnoutRate.value,
    results: results.value,
  };

  try {
    // Save archive to Supabase first
    const { error: archiveError } = await supabase.from('election_archives').insert({
      id: newArchive.id,
      title: newArchive.title,
      date: newArchive.date,
      academic_year: newArchive.academicYear,
      total_votes: newArchive.totalVotes,
      valid_votes: newArchive.validVotes,
      invalid_votes: newArchive.invalidVotes,
      turnout_rate: newArchive.turnoutRate,
      results: newArchive.results,
    });
    if (archiveError) throw archiveError;

    // Clear Supabase election data
    await supabase.from('vote_choices').delete().neq('id', 0);
    await supabase.from('votes').delete().neq('id', 0);
    await supabase.from('candidates').delete().neq('id', '');
    await supabase.from('candidacy_applications').delete().neq('id', '');
    await supabase.from('election_config').delete().neq('id', 0);
    await supabase.from('students').update({ has_voted: false, is_candidate: false }).eq('status', 'active');
    // Reset all teacher recommendations for the next election cycle
    await supabase.from('teacher_recommendations').delete().neq('id', '');
    // Clear parties so past presidents can create new ones in the next election
    await supabase.from('party_members').delete().neq('party_id', '');
    await supabase.from('parties').delete().neq('id', '');

    // Reload archives from DB
    await loadArchivedElections();

    showArchiveModal.value = false;
    archiveTitle.value = '';

    window.dispatchEvent(new Event('ballotSetupChanged'));
    window.dispatchEvent(new Event('studentsUpdated'));
    window.dispatchEvent(new Event('candidatesUpdated'));
    window.dispatchEvent(new Event('recommendationsUpdated'));
    window.dispatchEvent(new Event('partiesUpdated'));

    toast.success('Election archived successfully! The system is now ready for a new election cycle.');

    results.value = [];
    totalVotes.value = 0;
    validVotes.value = 0;
    invalidVotes.value = 0;
    turnoutRate.value = '0.0%';
  } catch (error) {
    console.error('Failed to archive election:', error);
    toast.error('Failed to archive election. Please try again.');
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
    <div class="space-y-6">
      
      <!-- Toggle View -->
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <template v-if="!showArchive">
            <Trophy class="w-6 h-6 text-[#FFCC33]" />
            <h2 class="text-[#003399] text-2xl font-bold">Election Results</h2>
          </template>
          <template v-if="showArchive && !viewingArchive">
            <Archive class="w-6 h-6 text-[#003399]" />
            <h2 class="text-[#003399] text-2xl font-bold">Archived Elections</h2>
          </template>
          <template v-if="viewingArchive">
            <Eye class="w-6 h-6 text-[#003399]" />
            <h2 class="text-[#003399] text-2xl font-bold">{{ viewingArchive.title }}</h2>
          </template>
        </div>
        
        <div class="flex gap-2">
          <button
            v-if="!viewingArchive"
            @click="showArchive = !showArchive"
            :class="[
              'px-4 py-2 rounded-lg font-semibold transition-all',
              showArchive
                ? 'bg-gradient-to-r from-[#003399] to-[#0044CC] text-white shadow-lg'
                : 'bg-white text-[#003399] border-2 border-[#66CCFF] hover:bg-[#F0F8FF]'
            ]"
          >
            <Archive class="w-4 h-4 inline mr-2" />
            {{ showArchive ? 'View Current Results' : 'View Archives' }}
          </button>
          
          <button
            v-if="viewingArchive"
            @click="handleCloseArchive"
            class="px-4 py-2 rounded-lg font-semibold transition-all bg-white text-[#003399] border-2 border-[#66CCFF] hover:bg-[#F0F8FF]"
          >
            <Archive class="w-4 h-4 inline mr-2" />
            Back to Archives
          </button>
          <button
            v-if="viewingArchive"
            @click="handleDownloadArchiveReport(viewingArchive)"
            class="px-4 py-2 rounded-lg font-semibold transition-all bg-gradient-to-r from-[#003399] to-[#0044CC] text-white shadow-md hover:from-[#002266] hover:to-[#003399]"
          >
            <Download class="w-4 h-4 inline mr-2" />
            Download Report
          </button>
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
            <p class="text-[#99DDFF]">{{ viewingArchive.academicYear }} • {{ viewingArchive.date }}</p>
            
            <div class="grid grid-cols-1 md:grid-cols-4 gap-4 mt-6">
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
            <h2 class="text-[#003399] text-2xl font-bold mb-6">Elected Student Council Members</h2>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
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

          <div v-for="result in viewingArchive.results" :key="result.position" class="bg-white rounded-2xl shadow-lg border-2 border-[#003399]/20 p-6">
            <h3 class="text-[#003399] text-xl font-bold mb-6">{{ result.position }}</h3>
            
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
        <div v-if="!canSeeResults && isVotingEnded && results.length > 0" class="bg-gradient-to-r from-amber-50 to-yellow-50 border-2 border-amber-300 rounded-2xl p-6 shadow-lg">
          <div class="flex items-start gap-4">
            <div class="w-12 h-12 bg-amber-200 rounded-full flex items-center justify-center flex-shrink-0">
              <Eye class="w-6 h-6 text-amber-700" />
            </div>
            <div class="flex-1">
              <h3 class="text-amber-900 font-bold text-lg mb-2">Results Not Yet Published</h3>
              <p class="text-amber-800 mb-3">
                The election results have been calculated but have not been published yet. 
                Please wait for the CeSA Admin to officially publish the results.
              </p>
            </div>
          </div>
        </div>

        <div v-if="canPublishResults && isVotingEnded && results.length > 0" class="bg-gradient-to-r from-blue-50 to-indigo-50 border-2 border-[#003399]/30 rounded-2xl p-6 shadow-lg">
          <div class="flex items-start justify-between gap-4">
            <div class="flex items-start gap-4 flex-1">
              <div class="w-12 h-12 bg-[#003399] rounded-full flex items-center justify-center flex-shrink-0">
                <Eye v-if="isResultsPublished" class="w-6 h-6 text-white" />
                <Trophy v-else class="w-6 h-6 text-white" />
              </div>
              <div class="flex-1">
                <h3 class="text-[#003399] font-bold text-lg mb-2">
                  Results Publication Status
                </h3>
                <p class="text-gray-700 mb-3">
                  <template v-if="isResultsPublished">
                    <span class="inline-flex items-center gap-1 px-3 py-1 bg-green-100 text-green-800 border border-green-300 rounded-full text-sm font-bold mr-2">
                      <Eye class="w-4 h-4" />
                      Published
                    </span>
                    Results are currently visible to all users (students, teachers, registrars, student affairs, and principal).
                  </template>
                  <template v-else>
                    <span class="inline-flex items-center gap-1 px-3 py-1 bg-amber-100 text-amber-800 border border-amber-300 rounded-full text-sm font-bold mr-2">
                      <X class="w-4 h-4" />
                      Unpublished
                    </span>
                    Results are only visible to you (CeSA Admin) and the Principal. Publish to make them visible to everyone.
                  </template>
                </p>
              </div>
            </div>
            <div class="flex flex-col gap-2">
              <button
                v-if="!isResultsPublished"
                @click="handlePublishResults"
                class="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-[#33AA33] to-[#66CC66] text-white rounded-lg hover:from-[#2a8a2a] hover:to-[#55bb55] transition-all font-bold shadow-lg whitespace-nowrap"
              >
                <Eye class="w-5 h-5" />
                Publish Results
              </button>
              <button
                v-else
                @click="handleUnpublishResults"
                class="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-lg hover:from-amber-600 hover:to-orange-600 transition-all font-bold shadow-lg whitespace-nowrap"
              >
                <X class="w-5 h-5" />
                Unpublish Results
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
            <div class="flex items-center gap-3 mb-6">
              <Trophy class="w-8 h-8" />
              <h1 class="text-3xl font-bold">Official Election Results</h1>
            </div>
            
            <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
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
          <div v-else class="bg-white rounded-2xl shadow-lg border-2 border-[#003399]/20 p-6">
            <div class="flex items-center justify-between mb-6">
              <h2 class="text-[#003399] text-2xl font-bold">Elected Student Council Members</h2>
              <button
                v-if="props.userRole === 'admin'"
                @click="handleDownloadReport"
                class="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-[#003399] to-[#0044CC] text-white rounded-lg hover:from-[#002266] hover:to-[#003399] transition-all font-bold shadow-lg"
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
            <div v-else class="grid grid-cols-1 md:grid-cols-3 gap-4">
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

          <!-- Vote Distribution Chart Replacement (Custom HTML Bar Chart) -->
          <div v-if="chartData.length > 0" class="bg-white rounded-2xl shadow-lg border-2 border-[#003399]/20 p-6 mt-6">
              <h2 class="text-[#003399] text-2xl font-bold mb-6">Vote Distribution</h2>
              <div class="flex flex-col gap-4">
                  <div v-for="(item, idx) in chartData" :key="idx" class="flex flex-col">
                      <div class="flex justify-between items-center mb-1 text-sm bg-gray-50 rounded-lg p-2 border border-gray-100">
                          <span class="font-bold text-[#003399]">{{ item.name }}</span>
                          <span class="text-gray-500 font-semibold text-xs">{{ item.position }} | {{ item.votes }} vote(s)</span>
                      </div>
                      <div class="w-full bg-gray-100 rounded-full h-4 overflow-hidden shadow-inner">
                          <div class="h-4 bg-gradient-to-r from-[#003399] to-[#66CCFF] rounded-full transition-all duration-500 ease-out"
                               :style="{ width: `${(item.votes / maxChartVotes) * 100}%` }"></div>
                      </div>
                  </div>
              </div>
          </div>

          <div v-for="result in results" :key="result.position" class="bg-white rounded-2xl shadow-lg border-2 border-[#003399]/20 p-6 mt-6">
            <div class="flex items-center justify-between mb-6">
              <h3 class="text-[#003399] text-xl font-bold">{{ result.position }}</h3>
              <span v-if="result.candidates.length === 1" class="text-xs px-3 py-1 bg-amber-50 text-amber-700 border border-amber-300 rounded-full font-semibold">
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
