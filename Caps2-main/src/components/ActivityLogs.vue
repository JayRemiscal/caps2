<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';
import {
  ClipboardList,
  RefreshCw,
  Search,
  Calendar,
  CheckCircle2,
  XCircle,
  Trash2,
  Scale,
  Eye,
  EyeOff,
  Archive,
  ArrowLeft,
  ShieldCheck,
  UserCheck,
  Send,
  X,
  Info,
  ChevronRight,
} from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
import Skeleton from './ui/skeleton.vue';
import {
  activityLogService,
  type ActivityLog,
  type ArchivedAuditLogBundle,
  type ElectionAuditAction,
} from '../services/activityLogService';
import { electionService } from '../services/electionService';

type AuditFilterKey =
  | 'all'
  | 'schedule'
  | 'candidates'
  | 'APPROVE_CANDIDATE'
  | 'REJECT_CANDIDATE'
  | 'DELETE_CANDIDATE'
  | 'TIE_BREAKER'
  | 'publish';

const emit = defineEmits<{
  navigate: [payload: { module: string; archiveId?: string }];
}>();

const activeTab = ref<'current' | 'archived'>('current');
const selectedArchive = ref<ArchivedAuditLogBundle | null>(null);

const activeLogs = ref<ActivityLog[]>([]);
const archivedBundles = ref<ArchivedAuditLogBundle[]>([]);
const activeElectionTitle = ref<string>('');
const isLoading = ref(true);
const isRefreshing = ref(false);

const searchQuery = ref('');
const activeFilter = ref<AuditFilterKey>('all');

const loadData = async (silent = false) => {
  if (!silent) {
    isLoading.value = true;
  } else {
    isRefreshing.value = true;
  }

  try {
    const [logs, bundles, config] = await Promise.all([
      activityLogService.getAuditLogs(500),
      activityLogService.getArchivedAuditLogBundles(),
      electionService.getConfig().catch(() => null),
    ]);
    activeLogs.value = logs;
    archivedBundles.value = bundles;
    activeElectionTitle.value = config?.electionName || '';

    // Keep selectedArchive synced if open during refresh
    if (selectedArchive.value) {
      const updated = bundles.find(b => b.archiveId === selectedArchive.value?.archiveId) ?? null;
      selectedArchive.value = updated;
    }
  } catch (error) {
    console.error('Failed to load audit logs:', error);
  } finally {
    isLoading.value = false;
    isRefreshing.value = false;
  }
};

const handleRefreshEvent = () => {
  loadData(true);
};

onMounted(() => {
  loadData();
  window.addEventListener('auditLogsUpdated', handleRefreshEvent);
  window.addEventListener('ballotSetupChanged', handleRefreshEvent);
  window.addEventListener('candidatesUpdated', handleRefreshEvent);
  window.addEventListener('resultsPublicationChanged', handleRefreshEvent);
});

onUnmounted(() => {
  window.removeEventListener('auditLogsUpdated', handleRefreshEvent);
  window.removeEventListener('ballotSetupChanged', handleRefreshEvent);
  window.removeEventListener('candidatesUpdated', handleRefreshEvent);
  window.removeEventListener('resultsPublicationChanged', handleRefreshEvent);
});

// Active working set of logs (either current election OR currently opened archive)
const workingLogs = computed<ActivityLog[]>(() => {
  if (activeTab.value === 'archived' && selectedArchive.value) {
    return selectedArchive.value.logs;
  }
  return activeLogs.value;
});

const isPublishAction = (action: string) =>
  action === 'PUBLISH_RESULTS' ||
  action === 'UNPUBLISH_RESULTS' ||
  action === 'PUBLISH_BALLOT' ||
  action === 'UNPUBLISH_BALLOT';

const isCandidateAction = (action: string) =>
  action === 'APPROVE_CANDIDATE' ||
  action === 'REJECT_CANDIDATE' ||
  action === 'DELETE_CANDIDATE';

const countStats = (list: ActivityLog[]) => {
  let schedule = 0;
  let approve = 0;
  let reject = 0;
  let del = 0;
  let tieBreaker = 0;
  let publish = 0;

  for (const l of list) {
    if (l.action === 'CONFIGURE_ELECTION') schedule++;
    else if (l.action === 'APPROVE_CANDIDATE') approve++;
    else if (l.action === 'REJECT_CANDIDATE') reject++;
    else if (l.action === 'DELETE_CANDIDATE') del++;
    else if (l.action === 'TIE_BREAKER') tieBreaker++;
    else if (isPublishAction(l.action)) publish++;
  }

  return {
    schedule,
    approve,
    reject,
    del,
    candidates: approve + reject + del,
    tieBreaker,
    publish,
  };
};

const stats = computed(() => countStats(workingLogs.value));

const filteredLogs = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return workingLogs.value.filter(log => {
    const matchesCategory = (() => {
      switch (activeFilter.value) {
        case 'all':
          return true;
        case 'schedule':
          return log.action === 'CONFIGURE_ELECTION';
        case 'candidates':
          return isCandidateAction(log.action);
        case 'publish':
          return isPublishAction(log.action);
        default:
          return log.action === activeFilter.value;
      }
    })();

    if (!matchesCategory) return false;
    if (!q) return true;

    const metaLabel = getActionMeta(log.action).label.toLowerCase();
    return (
      log.actor.toLowerCase().includes(q) ||
      log.actorRole.toLowerCase().includes(q) ||
      log.description.toLowerCase().includes(q) ||
      log.action.toLowerCase().includes(q) ||
      metaLabel.includes(q)
    );
  });
});

interface ActionMeta {
  label: string;
  pillClass: string;
  icon: any;
}

const ACTION_META: Record<ElectionAuditAction, ActionMeta> = {
  CONFIGURE_ELECTION: {
    label: 'Configure Election Date',
    pillClass: 'au-pill--gold',
    icon: Calendar,
  },
  APPROVE_CANDIDATE: {
    label: 'Approve Candidate',
    pillClass: 'au-pill--green',
    icon: CheckCircle2,
  },
  REJECT_CANDIDATE: {
    label: 'Reject Candidate',
    pillClass: 'au-pill--rose',
    icon: XCircle,
  },
  DELETE_CANDIDATE: {
    label: 'Delete Candidate',
    pillClass: 'au-pill--red',
    icon: Trash2,
  },
  TIE_BREAKER: {
    label: 'Tie Breaker',
    pillClass: 'au-pill--amber',
    icon: Scale,
  },
  PUBLISH_BALLOT: {
    label: 'Publish Ballot',
    pillClass: 'au-pill--blue',
    icon: Send,
  },
  UNPUBLISH_BALLOT: {
    label: 'Unpublish Ballot',
    pillClass: 'au-pill--slate',
    icon: EyeOff,
  },
  PUBLISH_RESULTS: {
    label: 'Publish Results',
    pillClass: 'au-pill--blue',
    icon: Eye,
  },
  UNPUBLISH_RESULTS: {
    label: 'Unpublish Results',
    pillClass: 'au-pill--slate',
    icon: EyeOff,
  },
};

const getActionMeta = (action: string): ActionMeta => {
  return (
    ACTION_META[action as ElectionAuditAction] ?? {
      label: action.replace(/_/g, ' '),
      pillClass: 'au-pill--slate',
      icon: ClipboardList,
    }
  );
};

const filterChips: { key: AuditFilterKey; label: string }[] = [
  { key: 'all', label: 'All Events' },
  { key: 'schedule', label: 'Election Date' },
  { key: 'APPROVE_CANDIDATE', label: 'Approve' },
  { key: 'REJECT_CANDIDATE', label: 'Reject' },
  { key: 'DELETE_CANDIDATE', label: 'Delete' },
  { key: 'TIE_BREAKER', label: 'Tie Breaker' },
  { key: 'publish', label: 'Publish' },
];

const toggleCardFilter = (key: AuditFilterKey) => {
  activeFilter.value = activeFilter.value === key ? 'all' : key;
};

const switchTab = (tab: 'current' | 'archived') => {
  activeTab.value = tab;
  selectedArchive.value = null;
  searchQuery.value = '';
  activeFilter.value = 'all';
};

const openArchive = (bundle: ArchivedAuditLogBundle) => {
  selectedArchive.value = bundle;
  searchQuery.value = '';
  activeFilter.value = 'all';
};

const closeArchive = () => {
  selectedArchive.value = null;
  searchQuery.value = '';
  activeFilter.value = 'all';
};

const roleLabel = (role: string) => {
  const map: Record<string, string> = {
    admin: 'CeSA Admin',
    principal: 'Principal',
    teacher: 'Teacher',
    registrar: 'Registrar',
    studentaffair: 'Student Affairs',
  };
  return map[role] ?? role;
};

const formatDateParts = (iso: string) => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return { date: iso, time: '' };
  return {
    date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    time: d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
  };
};

const getLogTarget = (log: ActivityLog): { module: string; label: string; archiveId?: string } => {
  if (selectedArchive.value) {
    return {
      module: 'post-election',
      label: 'Archived Election',
      archiveId: selectedArchive.value.archiveId,
    };
  }
  switch (log.action) {
    case 'CONFIGURE_ELECTION':
      return { module: 'election', label: 'Election Setup' };
    case 'APPROVE_CANDIDATE':
    case 'REJECT_CANDIDATE':
    case 'DELETE_CANDIDATE':
      return { module: 'candidate-management', label: 'Candidates' };
    case 'TIE_BREAKER':
    case 'PUBLISH_RESULTS':
    case 'UNPUBLISH_RESULTS':
      return { module: 'post-election', label: 'Results' };
    case 'PUBLISH_BALLOT':
    case 'UNPUBLISH_BALLOT':
      return { module: 'approval', label: 'Ballot Setup' };
    default:
      return { module: 'dashboard', label: 'Dashboard' };
  }
};

const handleRowClick = (log: ActivityLog) => {
  const target = getLogTarget(log);
  emit('navigate', { module: target.module, archiveId: target.archiveId });
};
</script>

<template>
  <div class="au-root">
    <!-- 30% Opacity School Seal Watermark matching LandingPage -->
    <div class="au-watermark-sticky" aria-hidden="true">
      <div class="au-watermark-frame">
        <img :src="mmaLogo" alt="" />
      </div>
    </div>

    <div class="au-inner">
      <!-- Skeleton Loading -->
      <template v-if="isLoading">
        <div class="au-topbar">
          <div class="space-y-2">
            <Skeleton height="2rem" width="14rem" />
            <Skeleton height="1rem" width="24rem" />
          </div>
          <Skeleton height="2.6rem" width="16rem" />
        </div>
        <div class="au-stats-grid">
          <Skeleton v-for="i in 4" :key="i" height="8.5rem" />
        </div>
        <Skeleton height="22rem" />
      </template>

      <template v-else>
        <!-- Top Page Bar matching PostElectionModule / LandingPage -->
        <header class="au-topbar">
          <div class="min-w-0">
            <div class="au-title-row">
              <h1>
                <template v-if="activeTab === 'archived' && selectedArchive">
                  {{ selectedArchive.electionTitle }}
                </template>
                <template v-else-if="activeTab === 'archived'">
                  Archived Audit Logs
                </template>
                <template v-else>
                  Election Audit Logs
                </template>
              </h1>

              <span v-if="activeTab === 'current' && activeElectionTitle" class="au-chip">
                {{ activeElectionTitle }}
              </span>
              <span v-else-if="activeTab === 'archived' && selectedArchive" class="au-chip au-chip--amber">
                Archived Record
              </span>
            </div>

            <p class="au-top-sub">
              <template v-if="activeTab === 'archived' && selectedArchive">
                {{ selectedArchive.academicYear ? `AY ${selectedArchive.academicYear} · ` : '' }}{{ selectedArchive.electionDate }} · Automatically preserved on election archive
              </template>
              <template v-else-if="activeTab === 'archived'">
                Audit trails automatically archived alongside completed elections
              </template>
              <template v-else>
                Official oversight trail of election schedule changes, candidate decisions, tie breakers, and publications
              </template>
            </p>
          </div>

          <div class="au-top-actions">
            <div v-if="!selectedArchive" class="au-tabs" role="tablist" aria-label="Audit log scope">
              <button
                type="button"
                role="tab"
                :aria-selected="activeTab === 'current'"
                @click="switchTab('current')"
                :class="['au-tab', { 'au-tab--active': activeTab === 'current' }]"
              >
                <ShieldCheck aria-hidden="true" />
                <span>Current Election</span>
                <span class="au-tab-count">{{ activeLogs.length }}</span>
              </button>
              <button
                type="button"
                role="tab"
                :aria-selected="activeTab === 'archived'"
                @click="switchTab('archived')"
                :class="['au-tab', { 'au-tab--active': activeTab === 'archived' }]"
              >
                <Archive aria-hidden="true" />
                <span>Archived</span>
                <span class="au-tab-count">{{ archivedBundles.length }}</span>
              </button>
            </div>

            <button
              v-if="selectedArchive"
              type="button"
              @click="closeArchive"
              class="au-btn au-btn--ghost"
            >
              <ArrowLeft aria-hidden="true" />
              <span>Back to Archives</span>
            </button>

            <button
              type="button"
              @click="loadData(true)"
              :disabled="isRefreshing"
              class="au-btn au-btn--brand"
            >
              <RefreshCw :class="{ 'au-spin': isRefreshing }" aria-hidden="true" />
              <span>{{ isRefreshing ? 'Refreshing…' : 'Refresh' }}</span>
            </button>
          </div>
        </header>

        <!-- ── ARCHIVED ELECTIONS LIST VIEW ── -->
        <template v-if="activeTab === 'archived' && !selectedArchive">
          <section v-if="archivedBundles.length === 0" class="au-card">
            <div class="au-empty">
              <span class="au-empty-ico" aria-hidden="true"><Archive /></span>
              <h3>No Archived Audit Logs Yet</h3>
              <p>
                When you archive a completed election in the <strong>Results</strong> module, all audit logs for that election are automatically archived and preserved here.
              </p>
            </div>
          </section>

          <div v-else class="au-archive-grid">
            <article
              v-for="bundle in archivedBundles"
              :key="bundle.archiveId"
              class="au-archive-card"
              @click="openArchive(bundle)"
            >
              <div class="au-archive-top">
                <div class="min-w-0">
                  <div class="au-archive-title-row">
                    <h3>{{ bundle.electionTitle }}</h3>
                    <span v-if="bundle.academicYear" class="au-chip au-chip--sm">
                      AY {{ bundle.academicYear }}
                    </span>
                  </div>
                  <p class="au-archive-date">
                    <Calendar aria-hidden="true" />
                    <span>{{ bundle.electionDate || formatDateParts(bundle.archivedAt).date }}</span>
                  </p>
                </div>

                <button
                  type="button"
                  @click.stop="openArchive(bundle)"
                  class="au-btn au-btn--soft au-btn--sm"
                >
                  <Eye aria-hidden="true" />
                  <span>Inspect</span>
                </button>
              </div>

              <div class="au-archive-pills">
                <span class="au-mini-stat au-mini-stat--gold">
                  <strong>{{ countStats(bundle.logs).schedule }}</strong> Schedule
                </span>
                <span class="au-mini-stat au-mini-stat--green">
                  <strong>{{ countStats(bundle.logs).candidates }}</strong> Candidates
                </span>
                <span class="au-mini-stat au-mini-stat--amber">
                  <strong>{{ countStats(bundle.logs).tieBreaker }}</strong> Tie Breaker
                </span>
                <span class="au-mini-stat au-mini-stat--blue">
                  <strong>{{ countStats(bundle.logs).publish }}</strong> Publish
                </span>
              </div>

              <footer class="au-archive-foot">
                <span>
                  <strong>{{ bundle.logs.length }}</strong> archived audit {{ bundle.logs.length === 1 ? 'entry' : 'entries' }}
                </span>
                <span>{{ bundle.totalVotes }} votes · {{ bundle.turnoutRate }} turnout</span>
              </footer>
            </article>
          </div>
        </template>

        <!-- ── CURRENT ELECTION OR SELECTED ARCHIVE AUDIT DETAIL VIEW ── -->
        <template v-else>
          <!-- 4 Interactive KPI Stat Cards matching DashboardModule / LandingPage -->
          <section class="au-stats-grid" aria-label="Audit log summary by category">
            <button
              type="button"
              @click="toggleCardFilter('schedule')"
              :class="['stat-card', { 'stat-card--active': activeFilter === 'schedule' }]"
            >
              <div class="stat-top">
                <span class="ico ico--gold" aria-hidden="true"><Calendar /></span>
                <span class="stat-tag">Configure Date</span>
              </div>
              <div class="stat-body">
                <span class="stat-label">Election Schedule</span>
                <strong class="stat-value">{{ stats.schedule }}</strong>
                <p class="stat-desc">Date &amp; timeline updates</p>
              </div>
            </button>

            <button
              type="button"
              @click="toggleCardFilter('candidates')"
              :class="['stat-card', { 'stat-card--active': activeFilter === 'candidates' || activeFilter === 'APPROVE_CANDIDATE' || activeFilter === 'REJECT_CANDIDATE' || activeFilter === 'DELETE_CANDIDATE' }]"
            >
              <div class="stat-top">
                <span class="ico ico--blue" aria-hidden="true"><UserCheck /></span>
                <span class="stat-tag stat-tag--green">{{ stats.approve }}✓ · {{ stats.reject }}✕ · {{ stats.del }} del</span>
              </div>
              <div class="stat-body">
                <span class="stat-label">Candidate Decisions</span>
                <strong class="stat-value">{{ stats.candidates }}</strong>
                <p class="stat-desc">Approvals, rejections &amp; deletions</p>
              </div>
            </button>

            <button
              type="button"
              @click="toggleCardFilter('TIE_BREAKER')"
              :class="['stat-card', { 'stat-card--active': activeFilter === 'TIE_BREAKER' }]"
            >
              <div class="stat-top">
                <span class="ico ico--amber" aria-hidden="true"><Scale /></span>
                <span class="stat-tag stat-tag--amber">Resolution</span>
              </div>
              <div class="stat-body">
                <span class="stat-label">Tie Breakers</span>
                <strong class="stat-value">{{ stats.tieBreaker }}</strong>
                <p class="stat-desc">Official tie-breaking rulings</p>
              </div>
            </button>

            <button
              type="button"
              @click="toggleCardFilter('publish')"
              :class="['stat-card', { 'stat-card--active': activeFilter === 'publish' }]"
            >
              <div class="stat-top">
                <span class="ico ico--green" aria-hidden="true"><Eye /></span>
                <span class="stat-tag">Ballot &amp; Results</span>
              </div>
              <div class="stat-body">
                <span class="stat-label">Publications</span>
                <strong class="stat-value">{{ stats.publish }}</strong>
                <p class="stat-desc">Publish &amp; unpublish actions</p>
              </div>
            </button>
          </section>

          <!-- Main Audit Surface Card -->
          <section class="au-card" aria-labelledby="au-table-heading">
            <header class="au-card-head">
              <div class="au-head-left">
                <span class="ico ico--gold ico--sm" aria-hidden="true">
                  <Archive v-if="selectedArchive" />
                  <ClipboardList v-else />
                </span>
                <div>
                  <h2 id="au-table-heading">
                    {{ selectedArchive ? 'Archived Election Audit Trail' : 'Active Election Audit Trail' }}
                  </h2>
                  <p class="au-card-sub">
                    {{ selectedArchive
                      ? `Preserved snapshot · ${selectedArchive.totalVotes} total votes (${selectedArchive.turnoutRate} turnout)`
                      : 'Chronological record of high-impact administrative actions for the current cycle'
                    }}
                  </p>
                </div>
              </div>

              <span class="count-pill">
                {{ filteredLogs.length }} of {{ workingLogs.length }} {{ workingLogs.length === 1 ? 'entry' : 'entries' }}
              </span>
            </header>

            <!-- Auto-archive notice bar (Current Election view) -->
            <div v-if="!selectedArchive" class="au-notice-bar">
              <span class="au-notice-ico" aria-hidden="true"><Info /></span>
              <p>
                <strong>Automatic Election Archiving:</strong> When you archive the active election in <strong>Results</strong>, all audit logs recorded below are automatically archived with that election and this log resets cleanly for the next cycle.
              </p>
            </div>

            <!-- Search & Category Filter Pills -->
            <div class="au-toolbar">
              <div class="au-search-wrap">
                <Search class="au-search-ico" aria-hidden="true" />
                <input
                  v-model="searchQuery"
                  type="text"
                  placeholder="Search by admin, candidate, action, or event details…"
                  class="au-search-input"
                  aria-label="Search audit logs"
                />
                <button
                  v-if="searchQuery"
                  type="button"
                  @click="searchQuery = ''"
                  class="au-search-clear"
                  aria-label="Clear search"
                >
                  <X aria-hidden="true" />
                </button>
              </div>

              <div class="au-filter-pills" role="group" aria-label="Filter by audit event type">
                <button
                  v-for="chip in filterChips"
                  :key="chip.key"
                  type="button"
                  @click="activeFilter = chip.key"
                  :class="['au-filter-pill', { 'au-filter-pill--active': activeFilter === chip.key }]"
                >
                  {{ chip.label }}
                </button>
              </div>
            </div>

            <!-- Empty State -->
            <div v-if="filteredLogs.length === 0" class="au-empty">
              <span class="au-empty-ico" aria-hidden="true"><ClipboardList /></span>
              <h3>{{ workingLogs.length === 0 ? 'No Audit Entries Yet' : 'No Matching Entries' }}</h3>
              <p v-if="workingLogs.length === 0">
                {{ selectedArchive
                  ? 'No critical election audit entries were recorded before this election was archived.'
                  : 'Critical actions — configuring election dates, approving/rejecting/deleting candidates, resolving tie breakers, and publishing ballots or results — will appear here automatically.'
                }}
              </p>
              <p v-else>
                Try adjusting your search query or switching the event filter above.
              </p>
              <button
                v-if="searchQuery || activeFilter !== 'all'"
                type="button"
                @click="searchQuery = ''; activeFilter = 'all'"
                class="au-btn au-btn--soft au-btn--sm"
              >
                Reset Filters
              </button>
            </div>

            <!-- Audit Entries Table -->
            <div v-else class="au-table-wrap">
              <table class="au-table">
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Event Details</th>
                    <th>Performed By</th>
                    <th>Timestamp</th>
                    <th class="au-th-go"><span class="sr-only">Open</span></th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="(log, idx) in filteredLogs"
                    :key="`${log.id}-${idx}`"
                    class="au-row-clickable"
                    role="button"
                    tabindex="0"
                    :title="`Open ${getLogTarget(log).label}`"
                    :aria-label="`${getActionMeta(log.action).label}: ${log.description}. Open ${getLogTarget(log).label}`"
                    @click="handleRowClick(log)"
                    @keydown.enter="handleRowClick(log)"
                    @keydown.space.prevent="handleRowClick(log)"
                  >
                    <td class="au-col-action">
                      <span :class="['au-pill', getActionMeta(log.action).pillClass]">
                        <component :is="getActionMeta(log.action).icon" aria-hidden="true" />
                        <span>{{ getActionMeta(log.action).label }}</span>
                      </span>
                    </td>

                    <td class="au-col-desc">
                      <p class="au-desc-text">{{ log.description }}</p>
                      <span class="au-target-hint">
                        Go to {{ getLogTarget(log).label }}
                      </span>
                    </td>

                    <td class="au-col-actor">
                      <div class="au-actor-cell">
                        <span class="au-actor-name">{{ log.actor }}</span>
                        <span class="au-role-tag">{{ roleLabel(log.actorRole) }}</span>
                      </div>
                    </td>

                    <td class="au-col-time">
                      <div class="au-time-cell">
                        <span class="au-time-date">{{ formatDateParts(log.createdAt).date }}</span>
                        <span class="au-time-clock">{{ formatDateParts(log.createdAt).time }}</span>
                      </div>
                    </td>

                    <td class="au-col-go" aria-hidden="true">
                      <span class="au-go-arrow">
                        <ChevronRight />
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </template>
      </template>
    </div>
  </div>
</template>

<style scoped>
.au-root {
  --bg: #ffffff;
  --soft: #eef4ff;
  --fg: #0f1b3d;
  --muted: #475569;
  --line: #d5deee;
  --brand: #1d4ed8;
  --brand-h: #1741b8;
  --sky: #2a6fe0;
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

.au-watermark-sticky {
  position: sticky;
  top: 0;
  height: 0;
  z-index: 0;
  pointer-events: none;
  overflow: visible;
}

.au-watermark-frame {
  height: calc(100vh - 80px);
  display: grid;
  place-items: center;
  overflow: hidden;
}

.au-watermark-frame img {
  width: min(56vw, 460px);
  height: min(56vw, 460px);
  max-width: none;
  object-fit: contain;
  opacity: 0.3;
}

.au-inner {
  position: relative;
  z-index: 1;
  width: 100%;
  padding: 18px 16px 32px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

/* Top Bar */
.au-topbar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14px 20px;
}

.au-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.au-topbar h1 {
  margin: 0;
  font-family: var(--head);
  font-weight: 700;
  font-size: 1.5rem;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--fg);
}

.au-top-sub {
  margin: 5px 0 0;
  font-size: 0.9rem;
  color: var(--muted);
}

.au-top-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

/* Chips & Tabs */
.au-chip {
  display: inline-flex;
  align-items: center;
  padding: 4px 12px;
  border-radius: 999px;
  background: var(--soft);
  border: 1px solid var(--line);
  color: var(--brand);
  font-size: 0.78rem;
  font-weight: 600;
  white-space: nowrap;
}

.au-chip--sm {
  padding: 3px 9px;
  font-size: 0.72rem;
}

.au-chip--amber {
  background: #fef3c7;
  border-color: #fde68a;
  color: #92400e;
}

.au-tabs {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.92);
  border: 1px solid var(--line);
  box-shadow: 0 6px 18px rgba(15, 27, 61, 0.04);
}

.au-tab {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 36px;
  padding: 0 14px;
  border-radius: 999px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-family: var(--body);
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
}

.au-tab svg {
  width: 15px;
  height: 15px;
  flex: none;
}

.au-tab:hover:not(.au-tab--active) {
  color: var(--fg);
  background: rgba(238, 244, 255, 0.7);
}

.au-tab--active {
  background: var(--brand);
  color: #ffffff;
  box-shadow: 0 4px 12px rgba(29, 78, 216, 0.22);
}

.au-tab-count {
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  background: rgba(15, 27, 61, 0.08);
  color: inherit;
}

.au-tab--active .au-tab-count {
  background: rgba(255, 255, 255, 0.22);
  color: #ffffff;
}

/* Buttons matching LandingPage pill aesthetic */
.au-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 40px;
  padding: 0 18px;
  border-radius: 999px;
  font-family: var(--body);
  font-size: 0.86rem;
  font-weight: 600;
  cursor: pointer;
  border: 1.5px solid transparent;
  transition: background-color 0.16s ease, border-color 0.16s ease, transform 0.15s ease, opacity 0.15s ease;
}

.au-btn svg {
  width: 15px;
  height: 15px;
  flex: none;
}

.au-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.au-btn--brand {
  background: var(--brand);
  color: #ffffff;
  box-shadow: 0 6px 16px rgba(29, 78, 216, 0.2);
}

.au-btn--brand:hover:not(:disabled) {
  background: var(--brand-h);
}

.au-btn--ghost {
  background: #ffffff;
  color: var(--fg);
  border-color: var(--line);
}

.au-btn--ghost:hover:not(:disabled) {
  background: var(--soft);
  border-color: #b7c8e6;
}

.au-btn--soft {
  background: var(--soft);
  color: var(--brand);
  border-color: #c7d9f8;
}

.au-btn--soft:hover:not(:disabled) {
  background: #dfeaff;
}

.au-btn--sm {
  min-height: 34px;
  padding: 0 13px;
  font-size: 0.8rem;
}

.au-spin {
  animation: au-spin 0.9s linear infinite;
}

@keyframes au-spin {
  to {
    transform: rotate(360deg);
  }
}

/* 4 Stat Cards matching DashboardModule */
.au-stats-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 14px;
}

.stat-card {
  width: 100%;
  text-align: left;
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 20px;
  padding: 16px 18px;
  box-shadow: 0 12px 28px rgba(15, 27, 61, 0.05);
  display: flex;
  flex-direction: column;
  gap: 10px;
  cursor: pointer;
  font-family: var(--body);
  transition: transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1), border-color 0.2s ease, box-shadow 0.2s ease;
}

.stat-card:hover {
  transform: translateY(-2px);
  border-color: #b7c8e6;
  box-shadow: 0 16px 34px rgba(29, 78, 216, 0.09);
}

.stat-card--active {
  border-color: var(--brand);
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14), 0 14px 30px rgba(29, 78, 216, 0.1);
}

.stat-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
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
  width: 20px;
  height: 20px;
  display: block;
}

.ico--gold {
  background: var(--gold);
  color: #1a1300;
}

.ico--blue {
  background: var(--soft);
  color: var(--brand);
}

.ico--amber {
  background: #fef3c7;
  color: #b45309;
}

.ico--green {
  background: #dcfce7;
  color: #15803d;
}

.stat-tag {
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--soft);
  color: var(--brand);
  font-size: 0.74rem;
  font-weight: 600;
  white-space: nowrap;
}

.stat-tag--green {
  background: #dcfce7;
  color: #15803d;
}

.stat-tag--amber {
  background: #fef3c7;
  color: #92400e;
}

.stat-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.stat-label {
  font-size: 0.84rem;
  font-weight: 600;
  color: var(--muted);
}

.stat-value {
  font-family: var(--head);
  font-size: 1.75rem;
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  color: var(--fg);
}

.stat-desc {
  margin: 2px 0 0;
  font-size: 0.8rem;
  color: var(--muted);
}

/* Main Surface Card */
.au-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 22px;
  box-shadow: 0 14px 32px rgba(15, 27, 61, 0.05);
  overflow: hidden;
}

.au-card-head {
  padding: 15px 20px;
  background: var(--soft);
  border-bottom: 1px solid var(--line);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 16px;
}

.au-head-left {
  display: flex;
  align-items: center;
  gap: 14px;
}

.au-card-head h2 {
  margin: 0;
  font-family: var(--head);
  font-weight: 700;
  font-size: 1.2rem;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--fg);
}

.au-card-sub {
  margin: 3px 0 0;
  font-size: 0.85rem;
  color: var(--muted);
}

.count-pill {
  padding: 6px 14px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid var(--line);
  color: var(--brand);
  font-size: 0.8rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

/* Notice Strip */
.au-notice-bar {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 12px 20px;
  background: #f8fbff;
  border-bottom: 1px solid #e6eefb;
}

.au-notice-ico {
  width: 28px;
  height: 28px;
  border-radius: 9px;
  background: var(--soft);
  color: var(--brand);
  display: grid;
  place-items: center;
  flex: none;
  margin-top: 1px;
}

.au-notice-ico svg {
  width: 15px;
  height: 15px;
}

.au-notice-bar p {
  margin: 0;
  font-size: 0.84rem;
  line-height: 1.48;
  color: var(--muted);
}

.au-notice-bar strong {
  color: var(--fg);
}

/* Search & Filter Toolbar */
.au-toolbar {
  padding: 16px 20px;
  border-bottom: 1px solid #e7edf7;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.au-search-wrap {
  position: relative;
  width: 100%;
  max-width: 480px;
}

.au-search-ico {
  position: absolute;
  left: 14px;
  top: 50%;
  transform: translateY(-50%);
  width: 16px;
  height: 16px;
  color: #64748b;
  pointer-events: none;
}

.au-search-input {
  width: 100%;
  min-height: 42px;
  padding: 8px 36px 8px 40px;
  border-radius: 14px;
  border: 1.5px solid var(--line);
  background: #f8fafc;
  color: var(--fg);
  font-family: var(--body);
  font-size: 0.88rem;
  outline: none;
  transition: border-color 0.16s ease, box-shadow 0.16s ease, background-color 0.16s ease;
}

.au-search-input:focus {
  border-color: var(--brand);
  background: #ffffff;
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.12);
}

.au-search-clear {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 0;
  background: #e2e8f0;
  color: var(--fg);
  display: grid;
  place-items: center;
  cursor: pointer;
}

.au-search-clear svg {
  width: 13px;
  height: 13px;
}

.au-filter-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.au-filter-pill {
  padding: 6px 13px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: #ffffff;
  color: var(--muted);
  font-family: var(--body);
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.au-filter-pill:hover:not(.au-filter-pill--active) {
  background: var(--soft);
  border-color: #b7c8e6;
  color: var(--brand);
}

.au-filter-pill--active {
  background: var(--brand);
  border-color: var(--brand);
  color: #ffffff;
}

/* Audit Table */
.au-table-wrap {
  overflow-x: auto;
}

.au-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.88rem;
}

.au-table thead tr {
  background: #f8fbff;
  border-bottom: 1px solid var(--line);
}

.au-table th {
  padding: 12px 18px;
  text-align: left;
  font-family: var(--head);
  font-size: 0.74rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
  white-space: nowrap;
}

.au-table tbody tr {
  border-bottom: 1px solid #edf2fa;
  transition: background-color 0.15s ease;
}

.au-table tbody tr:last-child {
  border-bottom: 0;
}

.au-table tbody tr:hover {
  background: rgba(238, 244, 255, 0.72);
}

.au-row-clickable {
  cursor: pointer;
}

.au-row-clickable:focus-visible {
  outline: 2px solid var(--brand);
  outline-offset: -2px;
  background: rgba(238, 244, 255, 0.85);
}

.au-target-hint {
  display: inline-block;
  margin-top: 4px;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--brand);
  opacity: 0.75;
  transition: opacity 0.15s ease;
}

.au-row-clickable:hover .au-target-hint,
.au-row-clickable:focus-visible .au-target-hint {
  opacity: 1;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.au-th-go,
.au-col-go {
  width: 48px;
  padding-left: 6px !important;
  padding-right: 16px !important;
  vertical-align: middle !important;
  text-align: right;
}

.au-go-arrow {
  display: inline-grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 999px;
  background: transparent;
  color: #64748b;
  transition: background-color 0.16s ease, color 0.16s ease, transform 0.16s ease;
}

.au-go-arrow svg {
  width: 16px;
  height: 16px;
}

.au-row-clickable:hover .au-go-arrow,
.au-row-clickable:focus-visible .au-go-arrow {
  background: var(--soft);
  color: var(--brand);
  transform: translateX(3px);
}

.au-table td {
  padding: 14px 18px;
  vertical-align: top;
}

.au-col-action {
  width: 210px;
  white-space: nowrap;
}

.au-col-desc {
  min-width: 260px;
}

.au-desc-text {
  margin: 0;
  color: var(--fg);
  line-height: 1.5;
  font-weight: 500;
}

.au-col-actor {
  width: 185px;
  white-space: nowrap;
}

.au-actor-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.au-actor-name {
  font-weight: 600;
  color: var(--fg);
  font-size: 0.86rem;
}

.au-role-tag {
  display: inline-flex;
  width: fit-content;
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--soft);
  color: var(--brand);
  font-size: 0.72rem;
  font-weight: 600;
}

.au-col-time {
  width: 150px;
  white-space: nowrap;
}

.au-time-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-variant-numeric: tabular-nums;
}

.au-time-date {
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--fg);
}

.au-time-clock {
  font-size: 0.76rem;
  color: var(--muted);
}

/* Action Badges */
.au-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  border-radius: 999px;
  font-size: 0.76rem;
  font-weight: 700;
  border: 1px solid transparent;
}

.au-pill svg {
  width: 13px;
  height: 13px;
  flex: none;
}

.au-pill--gold {
  background: #fef3c7;
  border-color: #fde68a;
  color: #92400e;
}

.au-pill--green {
  background: #dcfce7;
  border-color: #bbf7d0;
  color: #15803d;
}

.au-pill--rose {
  background: #ffe4e6;
  border-color: #fecdd3;
  color: #be123c;
}

.au-pill--red {
  background: #fee2e2;
  border-color: #fecaca;
  color: #b91c1c;
}

.au-pill--amber {
  background: #ffedd5;
  border-color: #fed7aa;
  color: #c2410c;
}

.au-pill--blue {
  background: var(--soft);
  border-color: #c7d9f8;
  color: var(--brand);
}

.au-pill--slate {
  background: #f1f5f9;
  border-color: #cbd5e1;
  color: #475569;
}

/* Empty State */
.au-empty {
  padding: 48px 24px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.au-empty-ico {
  width: 56px;
  height: 56px;
  border-radius: 16px;
  background: var(--soft);
  color: var(--brand);
  display: grid;
  place-items: center;
  margin-bottom: 4px;
}

.au-empty-ico svg {
  width: 26px;
  height: 26px;
}

.au-empty h3 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.15rem;
  font-weight: 700;
  color: var(--fg);
}

.au-empty p {
  margin: 0;
  max-width: 460px;
  font-size: 0.88rem;
  line-height: 1.55;
  color: var(--muted);
}

/* Archived Elections Grid */
.au-archive-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
}

.au-archive-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 20px;
  padding: 20px;
  box-shadow: 0 12px 28px rgba(15, 27, 61, 0.05);
  display: flex;
  flex-direction: column;
  gap: 14px;
  cursor: pointer;
  transition: transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1), border-color 0.2s ease, box-shadow 0.2s ease;
}

.au-archive-card:hover {
  transform: translateY(-3px);
  border-color: #b7c8e6;
  box-shadow: 0 18px 36px rgba(29, 78, 216, 0.11);
}

.au-archive-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.au-archive-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.au-archive-card h3 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.12rem;
  font-weight: 700;
  color: var(--fg);
}

.au-archive-date {
  margin: 6px 0 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.82rem;
  color: var(--muted);
}

.au-archive-date svg {
  width: 14px;
  height: 14px;
  color: var(--brand);
}

.au-archive-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.au-mini-stat {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 999px;
  font-size: 0.76rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.au-mini-stat--gold {
  background: #fef3c7;
  color: #92400e;
}

.au-mini-stat--green {
  background: #dcfce7;
  color: #15803d;
}

.au-mini-stat--amber {
  background: #ffedd5;
  color: #c2410c;
}

.au-mini-stat--blue {
  background: var(--soft);
  color: var(--brand);
}

.au-archive-foot {
  padding-top: 12px;
  border-top: 1px solid #e7edf7;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 0.8rem;
  color: var(--muted);
}

.au-archive-foot strong {
  color: var(--fg);
}

@media (min-width: 640px) {
  .au-inner {
    padding: 20px 24px 36px;
    gap: 20px;
  }
  .au-stats-grid {
    grid-template-columns: repeat(2, 1fr);
    gap: 16px;
  }
  .au-archive-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (min-width: 1024px) {
  .au-inner {
    padding: 22px 28px 40px;
  }
  .au-stats-grid {
    grid-template-columns: repeat(4, 1fr);
    gap: 16px;
  }
  .au-toolbar {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }
}
</style>
