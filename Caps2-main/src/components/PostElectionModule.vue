<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed, watch } from 'vue';
import {
  Trophy,
  Download,
  Users,
  UserX,
  Award,
  Archive,
  Calendar,
  Eye,
  X,
  Save,
  AlertTriangle,
  Lock,
  CheckCircle,
  Clock,
  Scale,
  ArrowLeft,
  ClipboardList
} from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
import ImageWithFallback from './common/ImageWithFallback.vue';
import { voteService } from '../services/voteService';
import { candidateService } from '../services/candidateService';
import { studentService } from '../services/studentService';
import { electionService, type ElectionConfig } from '../services/electionService';
import { supabase } from '../lib/supabase';
import { activityLogService, normalizeAuditAction, type ActivityLog } from '../services/activityLogService';
import { generateReportHTML, openReportBlob } from '../utils/reportGenerator';
import Skeleton from './ui/skeleton.vue';
import BaseModal from './common/BaseModal.vue';
import { getAcademicYear } from '../utils/academicYear';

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
  auditLogs: ActivityLog[];
}

interface Props {
  userRole: 'voter' | 'admin' | 'teacher' | 'principal' | 'registrar' | 'studentaffair' | null;
  userName?: string;
  initialArchiveId?: string | null;
}

const props = withDefaults(defineProps<Props>(), {
  userName: 'CeSA Admin',
  initialArchiveId: null,
});

const emit = defineEmits<{
  archiveOpened: [];
}>();

const currentAcademicYear = ref(getAcademicYear());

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
const electionConfigData = ref<ElectionConfig | null>(null);

const formatElectionDate = (iso?: string): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
};

const getElectionDateRangeLabel = (config: ElectionConfig | null): string => {
  const startLabel = formatElectionDate(config?.preElectionStart);
  const votingLabel = formatElectionDate(config?.votingStart);
  if (startLabel && votingLabel) {
    return startLabel === votingLabel ? votingLabel : `${startLabel} – ${votingLabel}`;
  }
  return startLabel || votingLabel || new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
};

const syncElectionConfig = (config: ElectionConfig | null) => {
  electionConfigData.value = config;
  if (config) {
    electionConfigId.value = config.id;
    const refDateStr = config.preElectionStart || config.votingStart;
    const refDate = refDateStr && !isNaN(new Date(refDateStr).getTime()) ? new Date(refDateStr) : new Date();
    currentAcademicYear.value = getAcademicYear(refDate, config.electionName);
    isResultsPublished.value = config.resultsPublished ?? false;
    isVotingEnded.value = new Date() > new Date(config.votingEnd);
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
  } else {
    electionConfigId.value = undefined;
    isResultsPublished.value = false;
    isVotingEnded.value = false;
    currentPhase.value = 'none';
  }
};

const checkElectionConfig = async () => {
  try {
    const config = await electionService.getConfig();
    syncElectionConfig(config);
  } catch (error) {
    console.error('Failed to check election config:', error);
  }
};

const handleResultsPublicationChanged = async () => {
  await checkElectionConfig();
  if (canSeeResults.value) {
    await loadResults();
  }
};

const handleStorageChange = async () => {
  await checkElectionConfig();
  await loadResults();
};

const loadArchivedElections = async () => {
  try {
    const [archivesRes, fallbackLogsMap] = await Promise.all([
      supabase
        .from('election_archives')
        .select('*')
        .order('created_at', { ascending: false }),
      activityLogService.getFallbackArchiveLogsMap(),
    ]);
    if (archivesRes.error) throw archivesRes.error;
    archivedElections.value = (archivesRes.data ?? []).map(row => {
      const nativeLogs = Array.isArray(row.audit_logs)
        ? row.audit_logs.map((l: any) => ({
            id: Number(l.id ?? 0),
            actor: l.actor ?? 'CeSA Admin',
            actorRole: l.actorRole ?? l.actor_role ?? 'admin',
            action: normalizeAuditAction(l.action ?? 'CONFIGURE_ELECTION', l.description ?? ''),
            description: l.description ?? '',
            createdAt: l.createdAt ?? l.created_at ?? row.created_at ?? new Date().toISOString(),
          }))
        : [];
      const fallbackLogs = fallbackLogsMap.get(String(row.id)) ?? [];
      return {
        id: row.id,
        title: row.title,
        date: row.date,
        academicYear: row.academic_year ?? currentAcademicYear.value,
        totalVotes: row.total_votes ?? 0,
        validVotes: row.valid_votes ?? 0,
        invalidVotes: row.invalid_votes ?? 0,
        turnoutRate: row.turnout_rate ?? '0.0%',
        results: row.results ?? [],
        auditLogs: nativeLogs.length > 0 ? nativeLogs : fallbackLogs,
      };
    });
  } catch (error) {
    console.error('Failed to load archives:', error);
    archivedElections.value = [];
  }
};

const openInitialArchiveIfRequested = () => {
  if (!props.initialArchiveId) return;
  const match = archivedElections.value.find(a => a.id === props.initialArchiveId);
  if (match) {
    viewingArchive.value = match;
    showArchive.value = true;
    emit('archiveOpened');
  }
};

watch(() => props.initialArchiveId, () => {
  openInitialArchiveIfRequested();
});

onMounted(async () => {
  try {
    const config = await electionService.getConfig();
    syncElectionConfig(config);

    await Promise.all([
      loadResults(),
      loadArchivedElections(),
    ]);
    openInitialArchiveIfRequested();
  } finally {
    isLoading.value = false;
  }

  window.addEventListener('storage', handleStorageChange);
  window.addEventListener('resultsPublicationChanged', handleResultsPublicationChanged);
  window.addEventListener('votesUpdated', loadResults);
  window.addEventListener('candidatesUpdated', loadResults);

  const interval = setInterval(async () => {
    await checkElectionConfig();
  }, 60000);

  onUnmounted(() => {
    window.removeEventListener('storage', handleStorageChange);
    window.removeEventListener('resultsPublicationChanged', handleResultsPublicationChanged);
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
    const electionTitle = electionConfigData.value?.electionName || 'CeSA Election';
    activityLogService.log(
      props.userName || 'CeSA Admin', 'admin', 'PUBLISH_RESULTS',
      `Published official election results for "${electionTitle}" — ${results.value.length} positions, ${totalVotes.value} total votes cast`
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
    const electionTitle = electionConfigData.value?.electionName || 'CeSA Election';
    activityLogService.log(
      props.userName || 'CeSA Admin', 'admin', 'UNPUBLISH_RESULTS',
      `Unpublished election results for "${electionTitle}"`
    );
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
      props.userName || 'CeSA Admin', 'admin', 'TIE_BREAKER',
      `Resolved tie breaker for ${position}: declared ${candidateName} as official winner`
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
  if (!canSeeResults.value) {
    results.value = [];
    totalVotes.value = 0;
    validVotes.value = 0;
    invalidVotes.value = 0;
    notVoted.value = 0;
    turnoutRate.value = '0.0%';
    return;
  }
  try {
    const [tally, allStudents, totalVotesCast, allApplications, allCandidates] = await Promise.all([
      voteService.getTally(),
      studentService.getAll(),
      voteService.getTotalVoters(),
      candidateService.getAllApplications(),
      candidateService.getAllCandidates(),
    ]);

    const activeStudents = allStudents.filter(s => !s.status || s.status === 'active');
    const totalRegisteredVoters = activeStudents.length;

    // Fetch candidate photos and party associations so they display correctly in results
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
    electionConfigData.value?.electionName || 'CeSA Election Results',
    getElectionDateRangeLabel(electionConfigData.value),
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
  if (isArchiving.value) return;
  const archiveTitleTrimmed = archiveTitle.value.trim();
  if (!archiveTitleTrimmed) {
    alert('Please enter an archive title before saving.');
    return;
  }
  isArchiving.value = true;

  try {
    const activeConfig = electionConfigData.value ?? await electionService.getConfig(true);
    const archiveDate = getElectionDateRangeLabel(activeConfig);
    const archiveRefDateStr = activeConfig?.preElectionStart || activeConfig?.votingStart;
    const archiveRefDate = archiveRefDateStr && !isNaN(new Date(archiveRefDateStr).getTime())
      ? new Date(archiveRefDateStr)
      : new Date();
    const archiveAcademicYear = activeConfig
      ? getAcademicYear(archiveRefDate, activeConfig.electionName)
      : currentAcademicYear.value;

    // 1. Save archive to Supabase together with the active election's audit logs,
    //    and clear those active audit logs so the next election starts fresh.
    const { archivedLogs } = await activityLogService.archiveElectionWithAuditLogs({
      id: crypto.randomUUID(),
      title: archiveTitleTrimmed,
      date: archiveDate,
      academic_year: archiveAcademicYear,
      total_votes: totalVotes.value,
      valid_votes: validVotes.value,
      invalid_votes: invalidVotes.value,
      turnout_rate: turnoutRate.value,
      results: results.value,
    });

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
    electionConfigData.value = null;
    electionConfigId.value = undefined;

    // 11. Reload archives and reset UI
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
      props.userName || 'CeSA Admin', 'admin', 'ARCHIVE_ELECTION',
      `Election archived: "${archiveTitleTrimmed}" with ${archivedLogs.length} audit log ${archivedLogs.length === 1 ? 'entry' : 'entries'} — system reset and ready for a new election cycle`
    );
    alert(
      `Election archived successfully! ${archivedLogs.length} audit log ${archivedLogs.length === 1 ? 'entry was' : 'entries were'} automatically archived with this election.`
    );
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
  showArchive.value = true;
};

const archiveNotVoted = computed(() => {
  if (!viewingArchive.value) return 0;
  const rate = parseFloat(viewingArchive.value.turnoutRate);
  if (!rate || rate <= 0) return 0;
  return Math.max(0, Math.round(viewingArchive.value.totalVotes / (rate / 100)) - viewingArchive.value.totalVotes);
});

const sortedCandidates = (candidates: ElectionResult['candidates']) =>
  [...candidates].sort((a, b) => (a.isWinner === b.isWinner ? b.votes - a.votes : a.isWinner ? -1 : 1));

const formatAuditActionLabel = (action: string): string => {
  const labels: Record<string, string> = {
    CONFIGURE_ELECTION: 'Election Schedule',
    APPROVE_CANDIDATE: 'Approve Candidate',
    REJECT_CANDIDATE: 'Reject Candidate',
    DELETE_CANDIDATE: 'Delete Candidate',
    TIE_BREAKER: 'Tie Breaker',
    PUBLISH_BALLOT: 'Publish Ballot',
    UNPUBLISH_BALLOT: 'Unpublish Ballot',
    PUBLISH_RESULTS: 'Publish Results',
    UNPUBLISH_RESULTS: 'Unpublish Results',
  };
  return labels[action] ?? action;
};

const formatAuditBadgeClass = (action: string): string => {
  switch (action) {
    case 'CONFIGURE_ELECTION': return 'pe-audit-pill--gold';
    case 'APPROVE_CANDIDATE':  return 'pe-audit-pill--green';
    case 'REJECT_CANDIDATE':
    case 'DELETE_CANDIDATE':   return 'pe-audit-pill--red';
    case 'TIE_BREAKER':        return 'pe-audit-pill--amber';
    default:                   return 'pe-audit-pill--blue';
  }
};

const formatAuditTimestamp = (iso: string): string => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  });
};
</script>

<template>
  <div class="pe-root">
    <!-- 30% Opacity School Seal Watermark matching LandingPage -->
    <div class="pe-watermark-sticky" aria-hidden="true">
      <div class="pe-watermark-frame">
        <img :src="mmaLogo" alt="" />
      </div>
    </div>

    <div class="pe-inner">
      <!-- Skeleton loading -->
      <template v-if="isLoading">
        <div class="pe-skel-top">
          <Skeleton height="2rem" width="14rem" />
          <Skeleton height="2.5rem" width="10rem" />
        </div>
        <div class="pe-stats-grid">
          <Skeleton v-for="i in 3" :key="i" height="8.5rem" />
        </div>
        <Skeleton height="16rem" />
        <Skeleton height="14rem" />
      </template>

      <template v-else>
        <!-- Top Page Bar & Archive Toggle -->
        <header class="pe-topbar">
          <div>
            <h1>
              <template v-if="showArchive && viewingArchive">{{ viewingArchive.title }}</template>
              <template v-else-if="showArchive">Election Archives</template>
              <template v-else>Election Results</template>
            </h1>
            <p class="pe-top-sub">
              <template v-if="showArchive && viewingArchive">
                {{ viewingArchive.academicYear }} · {{ viewingArchive.date }}
              </template>
              <template v-else-if="showArchive">
                Past election tallies preserved for school records
              </template>
              <template v-else>
                Official CeSA Student Council tally · AY {{ currentAcademicYear }}
              </template>
            </p>
          </div>

          <div class="pe-top-actions">
            <button
              v-if="!viewingArchive"
              type="button"
              @click="showArchive = !showArchive"
              :class="['pe-btn', showArchive ? 'pe-btn--brand' : 'pe-btn--ghost']"
            >
              <Trophy v-if="showArchive" aria-hidden="true" />
              <Archive v-else aria-hidden="true" />
              <span>{{ showArchive ? 'Current Results' : 'View Archives' }}</span>
            </button>

            <template v-if="viewingArchive">
              <button type="button" @click="handleCloseArchive" class="pe-btn pe-btn--ghost">
                <ArrowLeft aria-hidden="true" />
                <span>Back to Archives</span>
              </button>
              <button type="button" @click="handleDownloadArchiveReport(viewingArchive)" class="pe-btn pe-btn--gold">
                <Download aria-hidden="true" />
                <span>Download Report</span>
              </button>
            </template>
          </div>
        </header>

        <!-- ── ARCHIVES LIST VIEW ── -->
        <template v-if="showArchive && !viewingArchive">
          <div v-if="archivedElections.length === 0" class="pe-card">
            <div class="pe-empty">
              <div class="pe-empty-ico" aria-hidden="true"><Archive /></div>
              <h3>No Archived Elections</h3>
              <p>Archive completed elections to preserve official winners and turnout history here.</p>
            </div>
          </div>

          <div v-else class="pe-archive-grid">
            <article
              v-for="archive in archivedElections"
              :key="archive.id"
              class="pe-archive-card"
              @click="handleViewArchive(archive)"
            >
              <div class="pe-archive-top">
                <div class="min-w-0">
                  <h3>{{ archive.title }}</h3>
                  <p class="pe-archive-date">
                    <Calendar aria-hidden="true" />
                    <span>{{ archive.date }}</span>
                  </p>
                </div>
                <button type="button" @click.stop="handleViewArchive(archive)" class="pe-btn pe-btn--soft pe-btn--sm">
                  <Eye aria-hidden="true" />
                  <span>View</span>
                </button>
              </div>

              <dl class="pe-archive-stats">
                <div class="pe-archive-row">
                  <dt>Academic Year</dt>
                  <dd>{{ archive.academicYear }}</dd>
                </div>
                <div class="pe-archive-row">
                  <dt>Total Votes</dt>
                  <dd>{{ archive.totalVotes }}</dd>
                </div>
                <div class="pe-archive-row">
                  <dt>Turnout Rate</dt>
                  <dd class="pe-archive-rate">{{ archive.turnoutRate }}</dd>
                </div>
              </dl>

              <p class="pe-archive-foot">
                {{ archive.results.length }} positions · {{ archive.results.reduce((sum, r) => sum + r.candidates.length, 0) }} candidates<template v-if="props.userRole === 'admin'"> · {{ archive.auditLogs.length }} audit {{ archive.auditLogs.length === 1 ? 'log' : 'logs' }}</template>
              </p>
            </article>
          </div>
        </template>

        <!-- ── ARCHIVED ELECTION DETAIL VIEW ── -->
        <template v-if="showArchive && viewingArchive">
          <!-- Archive Summary Stats -->
          <section class="pe-stats-grid" aria-label="Archived election summary">
            <article class="stat-card">
              <div class="stat-top">
                <span class="ico ico--blue" aria-hidden="true"><Users /></span>
                <span class="stat-tag">Archived</span>
              </div>
              <div class="stat-body">
                <span class="stat-label">Total Votes Cast</span>
                <strong class="stat-value">{{ viewingArchive.totalVotes }}</strong>
                <p class="stat-desc">Submitted ballots</p>
              </div>
            </article>

            <article class="stat-card">
              <div class="stat-top">
                <span class="ico ico--slate" aria-hidden="true"><UserX /></span>
                <span class="stat-tag">Pending</span>
              </div>
              <div class="stat-body">
                <span class="stat-label">Not Voted</span>
                <strong class="stat-value">{{ archiveNotVoted }}</strong>
                <p class="stat-desc">Non-participating voters</p>
              </div>
            </article>

            <article class="stat-card">
              <div class="stat-top">
                <span class="ico ico--gold" aria-hidden="true"><Award /></span>
                <span class="stat-tag stat-tag--green">Participation</span>
              </div>
              <div class="stat-body">
                <span class="stat-label">Turnout Rate</span>
                <strong class="stat-value">{{ viewingArchive.turnoutRate }}</strong>
                <p class="stat-desc">{{ viewingArchive.academicYear }}</p>
              </div>
            </article>
          </section>

          <!-- Archived Winners -->
          <section class="pe-card" aria-labelledby="pe-arch-winners-heading">
            <header class="pe-card-head">
              <div class="pe-head-left">
                <span class="ico ico--gold" aria-hidden="true"><Award /></span>
                <div>
                  <h2 id="pe-arch-winners-heading">Elected Student Council Members</h2>
                  <p class="pe-sub">Official winners for this archived election period</p>
                </div>
              </div>
            </header>

            <div class="pe-winners-grid">
              <template v-for="result in viewingArchive.results" :key="result.position">
                <article
                  v-for="winner in result.candidates.filter(c => c.isWinner)"
                  :key="winner.id"
                  class="pe-winner-card"
                >
                  <div class="pe-winner-ribbon" aria-hidden="true"></div>
                  <span class="pe-winner-seal" aria-hidden="true"><Award /></span>

                  <div class="pe-winner-body">
                    <div class="pe-winner-avatar-wrap">
                      <ImageWithFallback :src="winner.photo" :alt="winner.name" class="pe-winner-avatar" />
                      <span class="pe-winner-trophy" aria-hidden="true"><Trophy /></span>
                    </div>

                    <h3>{{ winner.name }}</h3>
                    <span class="pe-pos-pill">{{ result.position }}</span>

                    <div class="pe-winner-metrics">
                      <div>
                        <strong>{{ winner.votes }}</strong>
                        <span>Votes</span>
                      </div>
                      <i aria-hidden="true"></i>
                      <div>
                        <strong class="pe-pct-green">{{ winner.percentage }}%</strong>
                        <span>Share</span>
                      </div>
                    </div>
                  </div>
                </article>
              </template>
            </div>
          </section>

          <!-- Archived Per-Position Breakdown -->
          <div class="pe-pos-stack">
            <section v-for="result in viewingArchive.results" :key="result.position" class="pe-card">
              <header class="pe-card-head">
                <div class="pe-head-left">
                  <span class="ico ico--blue ico--sm" aria-hidden="true"><Trophy /></span>
                  <div>
                    <h2>{{ result.position }}</h2>
                    <p class="pe-sub">{{ result.candidates.length }} candidate(s)</p>
                  </div>
                </div>
                <span v-if="result.candidates.length === 1" class="pe-badge pe-badge--amber">Unopposed</span>
              </header>

              <div class="pe-cand-list">
                <div
                  v-for="(candidate, index) in sortedCandidates(result.candidates)"
                  :key="candidate.id"
                  :class="['pe-cand-row', candidate.isWinner ? 'pe-cand-row--winner' : candidate.isTied ? 'pe-cand-row--tied' : '']"
                >
                  <div class="pe-cand-main">
                    <span :class="['pe-rank', index === 0 ? 'pe-rank--1' : index === 1 ? 'pe-rank--2' : index === 2 ? 'pe-rank--3' : '']">
                      {{ index + 1 }}
                    </span>
                    <ImageWithFallback
                      :src="candidate.photo"
                      :alt="candidate.name"
                      :class="['pe-cand-avatar', { 'pe-cand-avatar--winner': candidate.isWinner }]"
                    />
                    <div class="min-w-0 flex-1">
                      <div class="pe-cand-title-row">
                        <span class="pe-cand-name">{{ candidate.name }}</span>
                        <span v-if="candidate.isWinner" class="pe-status pe-status--winner">
                          <Trophy aria-hidden="true" /> Winner
                        </span>
                        <span v-else-if="candidate.isTied" class="pe-status pe-status--tied">
                          <Scale aria-hidden="true" /> Tied
                        </span>
                        <span v-else-if="candidate.isUnopposed && candidate.percentageOfTotalPopulation" class="pe-status pe-status--dnq">
                          <X aria-hidden="true" /> Did Not Qualify
                        </span>
                        <span v-else-if="!candidate.isUnopposed" class="pe-status pe-status--lose">
                          Lose
                        </span>
                      </div>
                      <p v-if="candidate.partyName" class="pe-cand-party">{{ candidate.partyName }}</p>

                      <button
                        v-if="candidate.isTied && canPublishResults"
                        type="button"
                        @click="handleResolveTie(candidate.id, candidate.name, result.position)"
                        class="pe-tie-btn"
                      >
                        <Award aria-hidden="true" />
                        <span>Set as Winner</span>
                      </button>
                    </div>
                  </div>

                  <div class="pe-cand-tally">
                    <div class="pe-bar-wrap">
                      <div class="pe-bar-track">
                        <div
                          :class="['pe-bar-fill', candidate.isWinner ? 'pe-bar-fill--winner' : candidate.isTied ? 'pe-bar-fill--tied' : '']"
                          :style="{ width: `${candidate.percentage}%` }"
                        ></div>
                      </div>
                      <span class="pe-pct-val">{{ candidate.percentage }}%</span>
                    </div>
                    <div class="pe-votes-col">
                      <strong>{{ candidate.votes }}</strong>
                      <span>votes</span>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>

          <!-- Archived Audit Trail (Admin only) -->
          <section v-if="props.userRole === 'admin'" class="pe-card" aria-labelledby="pe-arch-audit-heading">
            <header class="pe-card-head">
              <div class="pe-head-left">
                <span class="ico ico--blue ico--sm" aria-hidden="true"><ClipboardList /></span>
                <div>
                  <h2 id="pe-arch-audit-heading">Archived Election Audit Logs</h2>
                  <p class="pe-sub">Administrative actions automatically preserved when this election was archived</p>
                </div>
              </div>
              <span class="pe-badge pe-badge--blue">
                {{ viewingArchive.auditLogs.length }} {{ viewingArchive.auditLogs.length === 1 ? 'entry' : 'entries' }}
              </span>
            </header>

            <div v-if="viewingArchive.auditLogs.length === 0" class="pe-audit-empty">
              No audit log entries were recorded for this archived election.
            </div>

            <div v-else class="pe-audit-list">
              <div v-for="(entry, idx) in viewingArchive.auditLogs" :key="`${entry.id}-${idx}`" class="pe-audit-row">
                <div class="pe-audit-row-top">
                  <span :class="['pe-audit-pill', formatAuditBadgeClass(entry.action)]">
                    {{ formatAuditActionLabel(entry.action) }}
                  </span>
                  <span class="pe-audit-time">{{ formatAuditTimestamp(entry.createdAt) }}</span>
                </div>
                <p class="pe-audit-desc">{{ entry.description }}</p>
                <p class="pe-audit-actor">Performed by <strong>{{ entry.actor }}</strong></p>
              </div>
            </div>
          </section>
        </template>

        <!-- ── CURRENT RESULTS VIEW ── -->
        <template v-if="!showArchive">
          <!-- Waiting message for non-admin/principal when results not visible -->
          <section v-if="!canSeeResults" class="pe-card">
            <div class="pe-empty">
              <div class="pe-empty-ico" aria-hidden="true"><Trophy /></div>

              <template v-if="currentPhase === 'pre-election'">
                <h3>Filing of Candidacy in Progress</h3>
                <p>Candidacy applications are still being submitted and reviewed.</p>
              </template>
              <template v-else-if="currentPhase === 'voting'">
                <h3>Voting Still in Progress</h3>
                <p>The election winners will be announced after the voting period ends.</p>
              </template>
              <template v-else-if="currentPhase === 'post-election' && !isResultsPublished">
                <h3>Results Not Yet Published</h3>
                <p>Voting has ended. The CeSA Admin is reviewing and will publish the official results soon.</p>
              </template>
              <template v-else>
                <h3>Results Not Yet Available</h3>
                <p>Election results will be displayed once voting has ended and results are officially published.</p>
              </template>

              <div class="pe-wait-box">
                <p class="pe-wait-title">
                  <Clock aria-hidden="true" />
                  <span>Please wait until:</span>
                </p>
                <ul>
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
          </section>

          <!-- Publication Status Banner — UNPUBLISHED -->
          <div
            v-if="canPublishResults && isVotingEnded && results.length > 0 && !isResultsPublished"
            class="pe-banner pe-banner--amber"
            role="status"
          >
            <div class="pe-banner-left">
              <span class="pe-banner-ico pe-banner-ico--amber" aria-hidden="true"><Lock /></span>
              <div class="min-w-0">
                <div class="pe-banner-title-row">
                  <p class="pe-banner-title">Results Not Published Yet</p>
                  <span class="pe-badge pe-badge--amber"><Lock aria-hidden="true" /> Unpublished</span>
                </div>
                <p class="pe-banner-desc">
                  Only you and the Principal can see these results. Click <strong>Publish</strong> to make them visible to all.
                </p>
              </div>
            </div>
            <button type="button" @click="handlePublishResults" class="pe-btn pe-btn--brand pe-btn--sm">
              <Eye aria-hidden="true" />
              <span>Publish</span>
            </button>
          </div>

          <!-- Publication Status Banner — PUBLISHED -->
          <div
            v-if="canPublishResults && isVotingEnded && results.length > 0 && isResultsPublished"
            class="pe-banner pe-banner--green"
            role="status"
          >
            <div class="pe-banner-left">
              <span class="pe-banner-ico pe-banner-ico--green" aria-hidden="true"><CheckCircle /></span>
              <div class="min-w-0">
                <div class="pe-banner-title-row">
                  <p class="pe-banner-title">Results Are Live</p>
                  <span class="pe-badge pe-badge--green"><CheckCircle aria-hidden="true" /> Published</span>
                </div>
                <p class="pe-banner-desc">All students and staff can now view the official election results.</p>
              </div>
            </div>
            <button type="button" @click="handleUnpublishResults" class="pe-btn pe-btn--ghost-amber pe-btn--sm">
              <X aria-hidden="true" />
              <span>Unpublish</span>
            </button>
          </div>

          <!-- Principal Preview Banner -->
          <div
            v-if="props.userRole === 'principal' && !isResultsPublished && isVotingEnded && results.length > 0"
            class="pe-banner pe-banner--blue"
            role="status"
          >
            <div class="pe-banner-left">
              <span class="pe-banner-ico pe-banner-ico--blue" aria-hidden="true"><Eye /></span>
              <div>
                <p class="pe-banner-title">Principal Preview Access</p>
                <p class="pe-banner-desc">
                  You have preview access to unpublished results. Only the CeSA Admin can publish results to all users.
                </p>
              </div>
            </div>
          </div>

          <template v-if="canSeeResults">
            <!-- Stats Overview -->
            <section class="pe-stats-grid" aria-label="Election turnout statistics">
              <article class="stat-card">
                <div class="stat-top">
                  <span class="ico ico--blue" aria-hidden="true"><Users /></span>
                  <span class="stat-tag">Submitted</span>
                </div>
                <div class="stat-body">
                  <span class="stat-label">Total Votes</span>
                  <strong class="stat-value">{{ totalVotes }}</strong>
                  <p class="stat-desc">Ballots recorded</p>
                </div>
              </article>

              <article class="stat-card">
                <div class="stat-top">
                  <span class="ico ico--slate" aria-hidden="true"><UserX /></span>
                  <span class="stat-tag">Remaining</span>
                </div>
                <div class="stat-body">
                  <span class="stat-label">Not Voted</span>
                  <strong class="stat-value">{{ notVoted }}</strong>
                  <p class="stat-desc">Active voters pending</p>
                </div>
              </article>

              <article class="stat-card">
                <div class="stat-top">
                  <span class="ico ico--gold" aria-hidden="true"><Award /></span>
                  <span class="stat-tag stat-tag--green">Participation</span>
                </div>
                <div class="stat-body">
                  <span class="stat-label">Turnout Rate</span>
                  <strong class="stat-value">{{ turnoutRate }}</strong>
                  <p class="stat-desc">AY {{ currentAcademicYear }}</p>
                </div>
              </article>
            </section>

            <!-- Waiting Card if voting has not ended -->
            <section v-if="!isVotingEnded" class="pe-card">
              <div class="pe-empty">
                <div class="pe-empty-ico" aria-hidden="true"><Trophy /></div>
                <template v-if="currentPhase === 'pre-election'">
                  <h3>Filing of Candidacy in Progress</h3>
                  <p>Candidacy applications are being reviewed and processed.</p>
                </template>
                <template v-else-if="currentPhase === 'voting'">
                  <h3>Voting Still in Progress</h3>
                  <p>The election winners will be announced after the voting process ends.</p>
                </template>
                <template v-else>
                  <h3>Results Not Yet Available</h3>
                  <p>Election results will be displayed once the voting process has ended.</p>
                </template>

                <div class="pe-wait-box">
                  <p class="pe-wait-title">
                    <Clock aria-hidden="true" />
                    <span>Please wait until:</span>
                  </p>
                  <ul>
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
                    <template v-else>
                      <li>An election is configured</li>
                      <li>The voting phase completes</li>
                      <li>Results are calculated and published</li>
                    </template>
                  </ul>
                </div>
              </div>
            </section>

            <!-- Elected Winners Section -->
            <section v-else class="pe-card" aria-labelledby="pe-winners-heading">
              <header class="pe-card-head">
                <div class="pe-head-left">
                  <span class="ico ico--gold" aria-hidden="true"><Award /></span>
                  <div>
                    <h2 id="pe-winners-heading">Elected Student Council Members</h2>
                    <p class="pe-sub">
                      {{ results.filter(r => r.candidates.some(c => c.isWinner)).length }} positions filled
                    </p>
                  </div>
                </div>

                <button
                  v-if="props.userRole === 'admin' || props.userRole === 'principal'"
                  type="button"
                  @click="handleDownloadReport"
                  class="pe-btn pe-btn--gold"
                >
                  <Download aria-hidden="true" />
                  <span>Download Report</span>
                </button>
              </header>

              <div v-if="results.length === 0" class="pe-empty">
                <div class="pe-empty-ico" aria-hidden="true"><Trophy /></div>
                <h3>No Results Available</h3>
                <p>No votes have been cast yet, or there are no approved candidates in the ballot.</p>
                <div class="pe-wait-box pe-wait-box--blue">
                  <p class="pe-wait-title">To see results, make sure:</p>
                  <ul>
                    <li>Candidates have been approved and added to the ballot</li>
                    <li>Students have cast their votes during the voting phase</li>
                    <li>You are in the Result phase</li>
                  </ul>
                </div>
              </div>

              <div v-else class="pe-winners-grid">
                <template v-for="result in results" :key="result.position">
                  <article
                    v-for="winner in result.candidates.filter(c => c.isWinner)"
                    :key="winner.id"
                    class="pe-winner-card"
                  >
                    <div class="pe-winner-ribbon" aria-hidden="true"></div>
                    <span class="pe-winner-seal" aria-hidden="true"><Award /></span>

                    <div class="pe-winner-body">
                      <div class="pe-winner-avatar-wrap">
                        <ImageWithFallback :src="winner.photo" :alt="winner.name" class="pe-winner-avatar" />
                        <span class="pe-winner-trophy" aria-hidden="true"><Trophy /></span>
                      </div>

                      <h3>{{ winner.name }}</h3>
                      <p v-if="winner.partyName" class="pe-winner-party">{{ winner.partyName }}</p>
                      <span class="pe-pos-pill">{{ result.position }}</span>

                      <div class="pe-winner-metrics">
                        <div>
                          <strong>{{ winner.votes }}</strong>
                          <span>Votes</span>
                        </div>
                        <i aria-hidden="true"></i>
                        <div>
                          <strong class="pe-pct-green">{{ winner.percentage }}%</strong>
                          <span>Share</span>
                        </div>
                      </div>
                    </div>
                  </article>
                </template>
              </div>
            </section>

            <!-- Per-position Tallies -->
            <div v-if="isVotingEnded && results.length > 0" class="pe-pos-stack">
              <section v-for="result in results" :key="result.position" class="pe-card">
                <header class="pe-card-head">
                  <div class="pe-head-left">
                    <span class="ico ico--blue ico--sm" aria-hidden="true"><Trophy /></span>
                    <div>
                      <h2>{{ result.position }}</h2>
                      <p class="pe-sub">{{ result.candidates.length }} candidate(s)</p>
                    </div>
                  </div>
                  <span v-if="result.candidates.length === 1" class="pe-badge pe-badge--amber">Unopposed</span>
                </header>

                <div
                  v-if="result.candidates.length === 1 && result.candidates[0].percentageOfTotalPopulation"
                  class="pe-rule-note"
                >
                  <strong>Unopposed Candidate Rule:</strong> This candidate is running unopposed and needs 85% of total registered voters to win (currently has {{ result.candidates[0].percentageOfTotalPopulation }}%).
                </div>

                <div class="pe-cand-list">
                  <div
                    v-for="(candidate, index) in sortedCandidates(result.candidates)"
                    :key="candidate.id"
                    :class="['pe-cand-row', candidate.isWinner ? 'pe-cand-row--winner' : candidate.isTied ? 'pe-cand-row--tied' : '']"
                  >
                    <div class="pe-cand-main">
                      <span :class="['pe-rank', index === 0 ? 'pe-rank--1' : index === 1 ? 'pe-rank--2' : index === 2 ? 'pe-rank--3' : '']">
                        {{ index + 1 }}
                      </span>
                      <ImageWithFallback
                        :src="candidate.photo"
                        :alt="candidate.name"
                        :class="['pe-cand-avatar', { 'pe-cand-avatar--winner': candidate.isWinner }]"
                      />
                      <div class="min-w-0 flex-1">
                        <div class="pe-cand-title-row">
                          <span class="pe-cand-name">{{ candidate.name }}</span>
                          <span v-if="candidate.isWinner" class="pe-status pe-status--winner">
                            <Trophy aria-hidden="true" /> Winner
                          </span>
                          <span v-else-if="candidate.isTied" class="pe-status pe-status--tied">
                            <Scale aria-hidden="true" /> Tied
                          </span>
                          <span v-else-if="candidate.isUnopposed && candidate.percentageOfTotalPopulation" class="pe-status pe-status--dnq">
                            <X aria-hidden="true" /> DNQ
                          </span>
                          <span v-else-if="!candidate.isUnopposed" class="pe-status pe-status--lose">
                            Lose
                          </span>
                        </div>
                        <p class="pe-cand-party">{{ candidate.partyName || 'Independent' }}</p>
                      </div>
                    </div>

                    <div class="pe-cand-tally">
                      <div class="pe-bar-wrap">
                        <div class="pe-bar-track">
                          <div
                            :class="['pe-bar-fill', candidate.isWinner ? 'pe-bar-fill--winner' : candidate.isTied ? 'pe-bar-fill--tied' : '']"
                            :style="{ width: `${candidate.percentage}%` }"
                          ></div>
                        </div>
                        <span class="pe-pct-val">{{ candidate.percentage }}%</span>
                      </div>

                      <div class="pe-votes-col">
                        <strong>{{ candidate.votes }}</strong>
                        <span>votes</span>
                      </div>

                      <button
                        v-if="candidate.isTied && canPublishResults && currentPhase === 'post-election'"
                        type="button"
                        @click="handleResolveTie(candidate.id, candidate.name, result.position)"
                        class="pe-tie-btn"
                      >
                        <Award aria-hidden="true" />
                        <span>Set Winner</span>
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </template>

          <!-- Archive Current Election Card -->
          <section v-if="props.userRole === 'admin' && canSeeResults" class="pe-card" aria-labelledby="pe-archive-heading">
            <header class="pe-card-head">
              <div class="pe-head-left">
                <span class="ico ico--red" aria-hidden="true"><Archive /></span>
                <div>
                  <h2 id="pe-archive-heading">Archive Current Election</h2>
                  <p class="pe-sub">Preserve official results and reset the workspace for a new election cycle</p>
                </div>
              </div>
            </header>

            <div class="pe-archive-action-body">
              <div class="pe-danger-note">
                <span class="pe-danger-ico" aria-hidden="true"><AlertTriangle /></span>
                <div>
                  <p class="pe-danger-title">Irreversible Action</p>
                  <p class="pe-danger-desc">
                    Archiving will <strong>permanently reset</strong> all vote data, candidates, election configuration, and active audit logs. Both official results and the election's audit trail will be automatically saved to the archive before clearing. <strong>This cannot be undone.</strong>
                  </p>
                </div>
              </div>

              <button type="button" @click="showArchiveModal = true" class="pe-btn pe-btn--danger">
                <Archive aria-hidden="true" />
                <span>Archive This Election</span>
              </button>
            </div>
          </section>
        </template>
      </template>
    </div>

    <!-- Archive Modal -->
    <BaseModal v-model:open="showArchiveModal" maxWidth="md" :preventClose="isArchiving">
      <template #header>
        <div class="pe-modal-head">
          <div class="pe-modal-head-left">
            <span class="pe-modal-head-ico" aria-hidden="true"><Archive /></span>
            <div>
              <h2>Archive Election</h2>
              <p>Preserve tally & reset cycle</p>
            </div>
          </div>
          <button
            type="button"
            @click="showArchiveModal = false"
            :disabled="isArchiving"
            aria-label="Close modal"
            class="pe-modal-close"
          >
            <X aria-hidden="true" />
          </button>
        </div>
      </template>

      <template #default>
        <div class="pe-modal-body">
          <div class="pe-modal-warn pe-modal-warn--red">
            <AlertTriangle class="pe-modal-warn-ico" aria-hidden="true" />
            <p>
              <strong>Warning:</strong> This will permanently clear all current vote data, candidates, election config, and active audit logs. Both the results and this election's audit logs will be automatically saved to the archive before clearing.
            </p>
          </div>

          <div class="pe-field">
            <label for="pe-archive-title" class="pe-label">Archive Title</label>
            <input
              id="pe-archive-title"
              type="text"
              v-model="archiveTitle"
              placeholder="e.g., 2026–2027 CeSA Council Election"
              class="pe-input"
            />
          </div>
        </div>
      </template>

      <template #footer>
        <div class="pe-modal-foot">
          <button
            type="button"
            @click="showArchiveModal = false"
            :disabled="isArchiving"
            class="pe-modal-btn pe-modal-btn--ghost"
          >
            Cancel
          </button>
          <button
            type="button"
            @click="handleArchiveElection"
            :disabled="isArchiving"
            class="pe-modal-btn pe-modal-btn--brand"
          >
            <Save aria-hidden="true" />
            <span>{{ isArchiving ? 'Archiving…' : 'Save & Archive' }}</span>
          </button>
        </div>
      </template>
    </BaseModal>

    <!-- Resolve Tie Confirmation Modal -->
    <BaseModal :open="showResolveTieModal && !!resolvingTieCandidate" @update:open="!$event && (showResolveTieModal = false)" maxWidth="md">
      <template #header v-if="resolvingTieCandidate">
        <div class="pe-modal-head">
          <div class="pe-modal-head-left">
            <span class="pe-modal-head-ico" aria-hidden="true"><Award /></span>
            <div>
              <h2>Resolve Election Tie</h2>
              <p>{{ resolvingTieCandidate.position }}</p>
            </div>
          </div>
          <button type="button" @click="showResolveTieModal = false" aria-label="Close modal" class="pe-modal-close">
            <X aria-hidden="true" />
          </button>
        </div>
      </template>

      <template #default v-if="resolvingTieCandidate">
        <div class="pe-modal-body">
          <p class="pe-modal-copy">
            You are about to declare <strong>{{ resolvingTieCandidate.name }}</strong> as the official winner for the <strong>{{ resolvingTieCandidate.position }}</strong> position.
          </p>

          <div class="pe-modal-warn pe-modal-warn--amber">
            <AlertTriangle class="pe-modal-warn-ico" aria-hidden="true" />
            <p>
              <strong>Warning:</strong> This action is final and will permanently break the tie in favor of this candidate. Other tied candidates will be marked as lost.
            </p>
          </div>
        </div>
      </template>

      <template #footer v-if="resolvingTieCandidate">
        <div class="pe-modal-foot">
          <button type="button" @click="showResolveTieModal = false" class="pe-modal-btn pe-modal-btn--ghost">
            Cancel
          </button>
          <button type="button" @click="confirmResolveTie" class="pe-modal-btn pe-modal-btn--brand">
            <Award aria-hidden="true" />
            <span>Confirm Winner</span>
          </button>
        </div>
      </template>
    </BaseModal>
  </div>
</template>

<style scoped>
.pe-root {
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

.pe-watermark-sticky {
  position: sticky;
  top: 0;
  height: 0;
  z-index: 0;
  pointer-events: none;
  overflow: visible;
}

.pe-watermark-frame {
  height: calc(100vh - 80px);
  display: grid;
  place-items: center;
  overflow: hidden;
}

.pe-watermark-frame img {
  width: min(56vw, 460px);
  height: min(56vw, 460px);
  max-width: none;
  object-fit: contain;
  opacity: 0.3;
}

.pe-inner {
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

.pe-skel-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

/* Top Bar */
.pe-topbar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px 20px;
}

.pe-topbar h1 {
  margin: 0;
  font-family: var(--head);
  font-weight: 700;
  font-size: 1.45rem;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--fg);
}

.pe-top-sub {
  margin: 4px 0 0;
  font-size: 0.9rem;
  color: var(--muted);
}

.pe-top-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

/* Pill Buttons */
.pe-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 40px;
  padding: 0 18px;
  border-radius: 999px;
  font-family: var(--body);
  font-size: 0.84rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: transform 0.16s ease, background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}

.pe-btn svg {
  width: 15px;
  height: 15px;
  flex: none;
}

.pe-btn--sm {
  min-height: 36px;
  padding: 0 14px;
  font-size: 0.8rem;
}

.pe-btn--brand {
  background: var(--brand);
  border: 0;
  color: #ffffff;
  box-shadow: 0 6px 16px rgba(29, 78, 216, 0.24);
}

.pe-btn--brand:hover {
  background: var(--brand-h);
  transform: translateY(-1px);
}

.pe-btn--ghost {
  background: #ffffff;
  border: 1.5px solid var(--line);
  color: var(--fg);
}

.pe-btn--ghost:hover {
  border-color: var(--brand);
  color: var(--brand);
}

.pe-btn--soft {
  background: var(--soft);
  border: 1px solid #c7d9f8;
  color: var(--brand);
}

.pe-btn--soft:hover {
  background: var(--brand);
  border-color: var(--brand);
  color: #ffffff;
}

.pe-btn--gold {
  background: var(--gold);
  border: 0;
  color: #1a1300;
}

.pe-btn--gold:hover {
  background: #e5aa00;
  transform: translateY(-1px);
}

.pe-btn--ghost-amber {
  background: #ffffff;
  border: 1.5px solid #fde68a;
  color: #92400e;
}

.pe-btn--ghost-amber:hover {
  background: #fffbeb;
}

.pe-btn--danger {
  background: #dc2626;
  border: 0;
  color: #ffffff;
}

.pe-btn--danger:hover {
  background: #b91c1c;
  transform: translateY(-1px);
}

/* Cards & Headers */
.pe-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 22px;
  box-shadow: 0 14px 32px rgba(15, 27, 61, 0.05);
  overflow: hidden;
}

.pe-card-head {
  padding: 18px 22px;
  background: var(--soft);
  border-bottom: 1px solid var(--line);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 18px;
}

.pe-head-left {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}

.pe-card-head h2 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.2rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--fg);
}

.pe-sub {
  margin: 2px 0 0;
  font-size: 0.84rem;
  color: var(--muted);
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
  width: 38px;
  height: 38px;
  border-radius: 11px;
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
  background: var(--soft);
  color: var(--brand);
  border: 1px solid #c7d9f8;
}

.ico--slate {
  background: #f1f5f9;
  color: #475569;
  border: 1px solid var(--line);
}

.ico--red {
  background: #fee2e2;
  color: #dc2626;
}

/* Stat Cards */
.pe-stats-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
}

.stat-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 20px;
  padding: 20px 22px;
  box-shadow: 0 12px 28px rgba(15, 27, 61, 0.05);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.stat-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.stat-tag {
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--soft);
  color: var(--brand);
  font-size: 0.76rem;
  font-weight: 600;
  white-space: nowrap;
}

.stat-tag--green {
  background: #dcfce7;
  color: #15803d;
}

.stat-body {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.stat-label {
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--muted);
}

.stat-value {
  font-family: var(--head);
  font-size: 2rem;
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  color: var(--fg);
}

.stat-desc {
  margin: 4px 0 0;
  font-size: 0.82rem;
  color: var(--muted);
}

/* Status Banners */
.pe-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 18px;
  padding: 14px 18px;
  border-radius: 18px;
  border: 1px solid;
}

.pe-banner--amber {
  background: #fffbeb;
  border-color: #fde68a;
  color: #78350f;
}

.pe-banner--green {
  background: #f0fdf4;
  border-color: #bbf7d0;
  color: #14532d;
}

.pe-banner--blue {
  background: var(--soft);
  border-color: #c7d9f8;
  color: var(--fg);
}

.pe-banner-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  flex: 1;
}

.pe-banner-ico {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  display: grid;
  place-items: center;
  flex: none;
}

.pe-banner-ico svg {
  width: 18px;
  height: 18px;
}

.pe-banner-ico--amber {
  background: var(--gold);
  color: #1a1300;
}

.pe-banner-ico--green {
  background: #16a34a;
  color: #ffffff;
}

.pe-banner-ico--blue {
  background: #ffffff;
  border: 1px solid #c7d9f8;
  color: var(--brand);
}

.pe-banner-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.pe-banner-title {
  margin: 0;
  font-family: var(--head);
  font-size: 0.94rem;
  font-weight: 700;
}

.pe-banner-desc {
  margin: 2px 0 0;
  font-size: 0.82rem;
  line-height: 1.4;
}

.pe-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 700;
  border: 1px solid;
  white-space: nowrap;
}

.pe-badge svg {
  width: 11px;
  height: 11px;
}

.pe-badge--amber {
  background: #fef3c7;
  color: #92400e;
  border-color: #fde68a;
}

.pe-badge--green {
  background: #dcfce7;
  color: #15803d;
  border-color: #bbf7d0;
}

/* Empty & Waiting States */
.pe-empty {
  padding: 52px 24px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.pe-empty-ico {
  width: 56px;
  height: 56px;
  border-radius: 16px;
  background: var(--soft);
  color: var(--brand);
  display: grid;
  place-items: center;
  margin-bottom: 4px;
}

.pe-empty-ico svg {
  width: 26px;
  height: 26px;
}

.pe-empty h3 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.15rem;
  font-weight: 700;
  color: var(--fg);
}

.pe-empty > p {
  margin: 0;
  max-width: 48ch;
  font-size: 0.88rem;
  color: var(--muted);
}

.pe-wait-box {
  margin-top: 14px;
  width: 100%;
  max-width: 440px;
  padding: 16px 18px;
  border-radius: 16px;
  background: #fffbeb;
  border: 1px solid #fde68a;
  color: #78350f;
  text-align: left;
  font-size: 0.84rem;
}

.pe-wait-box--blue {
  background: var(--soft);
  border-color: #c7d9f8;
  color: var(--fg);
}

.pe-wait-title {
  margin: 0 0 8px;
  font-weight: 700;
  display: flex;
  align-items: center;
  gap: 6px;
}

.pe-wait-title svg {
  width: 15px;
  height: 15px;
  flex: none;
}

.pe-wait-box ul {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

/* Archive Cards Grid */
.pe-archive-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
}

.pe-archive-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 20px;
  padding: 20px 22px;
  box-shadow: 0 12px 28px rgba(15, 27, 61, 0.05);
  display: flex;
  flex-direction: column;
  gap: 16px;
  cursor: pointer;
  transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}

.pe-archive-card:hover {
  transform: translateY(-2px);
  border-color: #b7c8e6;
  box-shadow: 0 16px 34px rgba(29, 78, 216, 0.09);
}

.pe-archive-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.pe-archive-top h3 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.05rem;
  font-weight: 700;
  color: var(--fg);
}

.pe-archive-date {
  margin: 4px 0 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.8rem;
  color: var(--muted);
}

.pe-archive-date svg {
  width: 14px;
  height: 14px;
}

.pe-archive-stats {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.pe-archive-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.84rem;
}

.pe-archive-row dt {
  color: var(--muted);
}

.pe-archive-row dd {
  margin: 0;
  font-weight: 700;
  color: var(--fg);
  font-variant-numeric: tabular-nums;
}

.pe-archive-rate {
  color: #15803d !important;
}

.pe-archive-foot {
  margin: 0;
  padding-top: 12px;
  border-top: 1px solid #e7edf7;
  font-size: 0.78rem;
  color: var(--muted);
}

/* Winners Grid */
.pe-winners-grid {
  padding: 22px;
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
}

.pe-winner-card {
  position: relative;
  border: 1px solid var(--line);
  border-radius: 18px;
  background: #ffffff;
  overflow: hidden;
  transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}

.pe-winner-card:hover {
  transform: translateY(-2px);
  border-color: var(--gold);
  box-shadow: 0 14px 28px rgba(15, 27, 61, 0.08);
}

.pe-winner-ribbon {
  height: 4px;
  background: var(--gold);
}

.pe-winner-seal {
  position: absolute;
  top: 16px;
  right: 16px;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: var(--gold);
  color: #1a1300;
  display: grid;
  place-items: center;
}

.pe-winner-seal svg {
  width: 17px;
  height: 17px;
}

.pe-winner-body {
  padding: 20px 18px 18px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.pe-winner-avatar-wrap {
  position: relative;
  width: 88px;
  height: 88px;
  margin-bottom: 14px;
}

.pe-winner-avatar {
  width: 88px;
  height: 88px;
  border-radius: 50%;
  object-fit: cover;
  border: 3px solid var(--soft);
  box-shadow: 0 8px 18px rgba(15, 27, 61, 0.12);
}

.pe-winner-trophy {
  position: absolute;
  right: 0;
  bottom: -2px;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #16a34a;
  color: #ffffff;
  border: 2px solid #ffffff;
  display: grid;
  place-items: center;
}

.pe-winner-trophy svg {
  width: 13px;
  height: 13px;
}

.pe-winner-body h3 {
  margin: 0 0 4px;
  font-family: var(--head);
  font-size: 1rem;
  font-weight: 700;
  color: var(--fg);
}

.pe-winner-party {
  margin: 0 0 8px;
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--muted);
}

.pe-pos-pill {
  display: inline-flex;
  align-items: center;
  padding: 4px 12px;
  border-radius: 999px;
  background: var(--soft);
  border: 1px solid #c7d9f8;
  color: var(--brand);
  font-size: 0.74rem;
  font-weight: 700;
  margin-bottom: 14px;
}

.pe-winner-metrics {
  width: 100%;
  padding-top: 12px;
  border-top: 1px solid #e7edf7;
  display: flex;
  align-items: center;
  justify-content: space-around;
}

.pe-winner-metrics > div {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.pe-winner-metrics strong {
  font-family: var(--head);
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--brand);
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}

.pe-pct-green {
  color: #15803d !important;
}

.pe-winner-metrics span {
  font-size: 0.72rem;
  color: var(--muted);
  margin-top: 2px;
}

.pe-winner-metrics i {
  width: 1px;
  height: 28px;
  background: var(--line);
}

/* Per-Position Breakdown */
.pe-pos-stack {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.pe-rule-note {
  margin: 16px 22px 0;
  padding: 12px 16px;
  border-radius: 14px;
  background: var(--soft);
  border: 1px solid #c7d9f8;
  font-size: 0.82rem;
  color: var(--fg);
  line-height: 1.45;
}

.pe-cand-list {
  padding: 18px 22px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.pe-cand-row {
  padding: 14px 16px;
  border-radius: 16px;
  border: 1px solid var(--line);
  background: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 12px;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

.pe-cand-row:hover {
  border-color: #b7c8e6;
}

.pe-cand-row--winner {
  background: #f0fdf4;
  border-color: #bbf7d0;
}

.pe-cand-row--tied {
  background: #fffbeb;
  border-color: #fde68a;
}

.pe-cand-main {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  flex: 1;
}

.pe-rank {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--soft);
  color: var(--brand);
  font-family: var(--head);
  font-size: 0.78rem;
  font-weight: 700;
  display: grid;
  place-items: center;
  flex: none;
  font-variant-numeric: tabular-nums;
}

.pe-rank--1 {
  background: var(--gold);
  color: #1a1300;
}

.pe-rank--2 {
  background: #e2e8f0;
  color: #334155;
}

.pe-rank--3 {
  background: #fed7aa;
  color: #9a3412;
}

.pe-cand-avatar {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid var(--line);
  flex: none;
}

.pe-cand-avatar--winner {
  border-color: #22c55e;
}

.pe-cand-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.pe-cand-name {
  font-family: var(--head);
  font-size: 0.96rem;
  font-weight: 700;
  color: var(--fg);
  line-height: 1.2;
}

.pe-cand-party {
  margin: 2px 0 0;
  font-size: 0.78rem;
  color: var(--muted);
}

.pe-status {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 0.7rem;
  font-weight: 700;
  border: 1px solid;
  white-space: nowrap;
}

.pe-status svg {
  width: 11px;
  height: 11px;
}

.pe-status--winner {
  background: #dcfce7;
  color: #15803d;
  border-color: #86efac;
}

.pe-status--tied {
  background: #fef3c7;
  color: #92400e;
  border-color: #fde68a;
}

.pe-status--dnq {
  background: #fef2f2;
  color: #dc2626;
  border-color: #fecaca;
}

.pe-status--lose {
  background: #f1f5f9;
  color: #64748b;
  border-color: var(--line);
}

.pe-cand-tally {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}

.pe-bar-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
  min-width: 140px;
}

.pe-bar-track {
  flex: 1;
  height: 8px;
  border-radius: 999px;
  background: #e7edf7;
  overflow: hidden;
}

.pe-bar-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--brand);
  transition: width 0.7s ease-out;
}

.pe-bar-fill--winner {
  background: #16a34a;
}

.pe-bar-fill--tied {
  background: #d97706;
}

.pe-pct-val {
  min-width: 3rem;
  text-align: right;
  font-size: 0.84rem;
  font-weight: 700;
  color: var(--fg);
  font-variant-numeric: tabular-nums;
}

.pe-votes-col {
  display: flex;
  align-items: baseline;
  gap: 4px;
  min-width: 68px;
  justify-content: flex-end;
  font-variant-numeric: tabular-nums;
}

.pe-votes-col strong {
  font-family: var(--head);
  font-size: 1.15rem;
  font-weight: 700;
  color: var(--fg);
}

.pe-votes-col span {
  font-size: 0.74rem;
  color: var(--muted);
}

.pe-tie-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 30px;
  padding: 0 12px;
  border-radius: 999px;
  background: var(--soft);
  border: 1px solid #c7d9f8;
  color: var(--brand);
  font-size: 0.74rem;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.pe-tie-btn:hover {
  background: var(--brand);
  border-color: var(--brand);
  color: #ffffff;
}

.pe-tie-btn svg {
  width: 12px;
  height: 12px;
}

/* Archive Election Card Body */
.pe-archive-action-body {
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
}

.pe-danger-note {
  width: 100%;
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 16px;
  background: #fef2f2;
  border: 1px solid #fecaca;
  color: #991b1b;
}

.pe-danger-ico {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  background: #fee2e2;
  color: #dc2626;
  display: grid;
  place-items: center;
  flex: none;
}

.pe-danger-ico svg {
  width: 16px;
  height: 16px;
}

.pe-danger-title {
  margin: 0 0 2px;
  font-family: var(--head);
  font-size: 0.86rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.pe-danger-desc {
  margin: 0;
  font-size: 0.82rem;
  line-height: 1.5;
}

@media (min-width: 640px) {
  .pe-inner {
    padding: 22px 24px 40px;
  }
  .pe-stats-grid {
    grid-template-columns: repeat(3, 1fr);
    gap: 18px;
  }
  .pe-archive-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .pe-winners-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .pe-cand-row {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
  .pe-cand-tally {
    flex: none;
    min-width: 240px;
  }
}

@media (min-width: 960px) {
  .pe-inner {
    padding: 24px 28px 44px;
  }
  .pe-winners-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}
</style>

<style>
/* PostElection Modals (rendered inside BaseModal Teleport) */
.pe-modal-head {
  background: #1d4ed8;
  color: #ffffff;
  padding: 18px 24px;
  border-bottom: 3px solid #f5b700;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
}

.pe-modal-head-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.pe-modal-head-ico {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: #f5b700;
  color: #1a1300;
  display: grid;
  place-items: center;
  flex: none;
}

.pe-modal-head-ico svg {
  width: 20px;
  height: 20px;
}

.pe-modal-head h2 {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.125rem;
  font-weight: 700;
  color: #ffffff;
  line-height: 1.2;
}

.pe-modal-head p {
  margin: 2px 0 0;
  font-size: 0.78rem;
  color: #dbeafe;
}

.pe-modal-close {
  width: 34px;
  height: 34px;
  border-radius: 999px;
  border: 0;
  background: transparent;
  color: #ffffff;
  display: grid;
  place-items: center;
  cursor: pointer;
  flex: none;
}

.pe-modal-close:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.16);
}

.pe-modal-close svg {
  width: 18px;
  height: 18px;
}

.pe-modal-body {
  padding: 22px 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  color: #0f1b3d;
}

.pe-modal-copy {
  margin: 0;
  font-size: 0.88rem;
  color: #334155;
  line-height: 1.55;
}

.pe-modal-warn {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid;
  font-size: 0.8rem;
  line-height: 1.45;
}

.pe-modal-warn p {
  margin: 0;
}

.pe-modal-warn-ico {
  width: 16px;
  height: 16px;
  flex: none;
  margin-top: 2px;
}

.pe-modal-warn--red {
  background: #fef2f2;
  border-color: #fecaca;
  color: #991b1b;
}

.pe-modal-warn--amber {
  background: #fffbeb;
  border-color: #fde68a;
  color: #78350f;
}

.pe-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.pe-label {
  font-size: 0.82rem;
  font-weight: 600;
  color: #0f1b3d;
}

.pe-input {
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
  transition: border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;
}

.pe-input:focus {
  border-color: #1d4ed8;
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
  background: #ffffff;
}

.pe-modal-foot {
  padding: 14px 24px;
  background: #f8fafc;
  border-top: 1px solid #d5deee;
  display: flex;
  gap: 10px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
}

.pe-modal-btn {
  flex: 1;
  min-height: 42px;
  padding: 0 18px;
  border-radius: 999px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.88rem;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
  transition: background-color 0.16s ease, opacity 0.16s ease;
}

.pe-modal-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.pe-modal-btn svg {
  width: 15px;
  height: 15px;
  flex: none;
}

.pe-modal-btn--brand {
  background: #1d4ed8;
  color: #ffffff;
  border: 0;
}

.pe-modal-btn--brand:hover:not(:disabled) {
  background: #1741b8;
}

.pe-modal-btn--ghost {
  background: #ffffff;
  color: #0f1b3d;
  border: 1.5px solid #d5deee;
}

.pe-modal-btn--ghost:hover:not(:disabled) {
  background: #eef4ff;
}

.pe-badge--blue {
  background: #eef4ff;
  color: #1d4ed8;
  border: 1px solid #d5deee;
}

.pe-audit-empty {
  padding: 24px 20px;
  text-align: center;
  font-size: 0.9rem;
  color: var(--muted, #475569);
}

.pe-audit-list {
  padding: 14px 18px 18px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.pe-audit-row {
  padding: 12px 14px;
  border: 1px solid #e2eaf6;
  border-radius: 14px;
  background: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.pe-audit-row-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.pe-audit-pill {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 0.74rem;
  font-weight: 700;
  white-space: nowrap;
}

.pe-audit-pill--gold {
  background: #fef3c7;
  color: #92400e;
}

.pe-audit-pill--green {
  background: #dcfce7;
  color: #15803d;
}

.pe-audit-pill--red {
  background: #fee2e2;
  color: #b91c1c;
}

.pe-audit-pill--amber {
  background: #ffedd5;
  color: #c2410c;
}

.pe-audit-pill--blue {
  background: #eef4ff;
  color: #1d4ed8;
}

.pe-audit-time {
  font-size: 0.76rem;
  color: #64748b;
  font-variant-numeric: tabular-nums;
}

.pe-audit-desc {
  margin: 0;
  font-size: 0.88rem;
  color: #0f1b3d;
  line-height: 1.45;
}

.pe-audit-actor {
  margin: 0;
  font-size: 0.78rem;
  color: #475569;
}
</style>
