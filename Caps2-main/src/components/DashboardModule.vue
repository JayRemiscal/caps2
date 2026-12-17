<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';
import { Users, UserCheck, UserX, Award, Vote } from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
import PartyListDisplay from './PartyListDisplay.vue';
import Skeleton from './ui/skeleton.vue';
import { studentService } from '../services/studentService';
import { candidateService } from '../services/candidateService';
import { electionService } from '../services/electionService';
import { getAcademicYear } from '../utils/academicYear';

const students = ref<any[]>([]);
const candidates = ref<any[]>([]);
const positions = ref<string[]>([]);
const currentPhase = ref<'none' | 'pre-election' | 'voting' | 'post-election'>('none');
const academicYear = ref(getAcademicYear());
const isLoading = ref(true);

const loadData = async () => {
  try {
    const allStudents = await studentService.getAll();
    students.value = allStudents.filter((s: any) => s.status === 'active');
  } catch (e) { console.error('Failed to load students:', e); }

  try {
    const allCandidates = await candidateService.getAllCandidates();
    candidates.value = allCandidates;
  } catch (e) { console.error('Failed to load candidates:', e); }

  try {
    const dbPositions = await electionService.getPositions();
    positions.value = dbPositions.map(p => p.title).filter(Boolean);
  } catch (e) { console.error('Failed to load positions:', e); }

  try {
    const config = await electionService.getConfig();
    if (!config) {
      currentPhase.value = 'none';
      isLoading.value = false;
      return;
    }

    if (config.electionName) {
      academicYear.value = getAcademicYear(new Date(), config.electionName);
    }

    const now = new Date();
    const preStart = new Date(config.preElectionStart);
    const preEnd = new Date(config.preElectionEnd);
    const votingStart = new Date(config.votingStart);
    const votingEnd = new Date(config.votingEnd);

    if (now >= preStart && now <= preEnd) {
      currentPhase.value = 'pre-election';
    } else if (now >= votingStart && now <= votingEnd) {
      currentPhase.value = 'voting';
    } else if (now > votingEnd) {
      currentPhase.value = 'post-election';
    } else {
      currentPhase.value = 'none';
    }
  } catch (e) {
    console.error('Failed to determine election phase:', e);
    currentPhase.value = 'none';
  } finally {
    isLoading.value = false;
  }
};

onMounted(() => {
  loadData();
  window.addEventListener('studentsUpdated', loadData);
  window.addEventListener('candidatesUpdated', loadData);
  window.addEventListener('votesUpdated', loadData);
  window.addEventListener('positionsUpdated', loadData);
  window.addEventListener('positionsChanged', loadData);
});

onUnmounted(() => {
  window.removeEventListener('studentsUpdated', loadData);
  window.removeEventListener('candidatesUpdated', loadData);
  window.removeEventListener('votesUpdated', loadData);
  window.removeEventListener('positionsUpdated', loadData);
  window.removeEventListener('positionsChanged', loadData);
});

const activeStudents = computed(() => students.value.length);
const approvedCandidatesCount = computed(() => candidates.value.filter(c => c.status === 'approved').length);
const studentsWhoVoted = computed(() => students.value.filter(s => s.hasVoted).length);
const studentsNotVoted = computed(() => students.value.filter(s => !s.hasVoted).length);
const votingRate = computed(() => activeStudents.value > 0 ? Math.round((studentsWhoVoted.value / activeStudents.value) * 100) : 0);

const phaseLabel = computed(() => {
  switch (currentPhase.value) {
    case 'pre-election': return 'Filing of Candidacy';
    case 'voting': return 'Voting Active';
    case 'post-election': return 'Results Available';
    default: return 'No Active Phase';
  }
});

const positionCounts = computed(() => {
  return positions.value.map(position => ({
    position,
    count: candidates.value.filter(c => c.position === position && c.status === 'approved').length
  }));
});
</script>

<template>
  <div class="dash-root">
    <!-- 30% Opacity School Seal Watermark matching LandingPage -->
    <div class="dash-watermark-sticky" aria-hidden="true">
      <div class="dash-watermark-frame">
        <img :src="mmaLogo" alt="" />
      </div>
    </div>

    <div class="dash-inner">
      <!-- Skeleton loading state -->
      <template v-if="isLoading">
        <div class="dash-head">
          <div class="space-y-2">
            <Skeleton height="2rem" width="14rem" />
            <Skeleton height="1rem" width="22rem" />
          </div>
          <Skeleton height="2.25rem" width="10rem" />
        </div>
        <div class="stats-grid">
          <Skeleton v-for="i in 3" :key="i" height="9rem" />
        </div>
        <Skeleton height="18rem" />
      </template>

      <!-- Dashboard content -->
      <template v-else>
        <!-- Voting Statistics Header + Metrics -->
        <section class="dash-section" aria-labelledby="dash-stats-heading">
          <div class="dash-head">
            <div>
              <h2 id="dash-stats-heading">Voting Statistics</h2>
              <p class="dash-sub">Live voter turnout and ballot activity across registered students.</p>
            </div>
            <div class="dash-pills">
              <span class="ay-pill"><i aria-hidden="true"></i>AY {{ academicYear }}</span>
              <span :class="['phase-chip', `phase-chip--${currentPhase}`]">{{ phaseLabel }}</span>
            </div>
          </div>

          <div class="stats-grid">
            <!-- Total Voters -->
            <article class="stat-card">
              <div class="stat-top">
                <span class="ico ico--gold" aria-hidden="true"><Users /></span>
                <span class="stat-tag">Roster</span>
              </div>
              <div class="stat-body">
                <span class="stat-label">Total Voters</span>
                <strong class="stat-value">{{ activeStudents }}</strong>
                <p class="stat-desc">
                  {{ activeStudents === 1 ? 'Registered active student' : 'Registered active students' }}
                </p>
              </div>
            </article>

            <!-- Ballots Cast -->
            <article class="stat-card">
              <div class="stat-top">
                <span class="ico ico--blue" aria-hidden="true"><UserCheck /></span>
                <span class="stat-tag stat-tag--green">{{ votingRate }}% turnout</span>
              </div>
              <div class="stat-body">
                <span class="stat-label">Ballots Cast</span>
                <strong class="stat-value">{{ studentsWhoVoted }}</strong>
                <div class="progress-track" role="progressbar" :aria-valuenow="votingRate" aria-valuemin="0" aria-valuemax="100" aria-label="Voter turnout percentage">
                  <div class="progress-fill" :style="{ width: `${votingRate}%` }"></div>
                </div>
              </div>
            </article>

            <!-- Yet to Vote -->
            <article class="stat-card">
              <div class="stat-top">
                <span class="ico ico--amber" aria-hidden="true"><UserX /></span>
                <span class="stat-tag stat-tag--amber">{{ 100 - votingRate }}% remaining</span>
              </div>
              <div class="stat-body">
                <span class="stat-label">Yet to Vote</span>
                <strong class="stat-value">{{ studentsNotVoted }}</strong>
                <p class="stat-desc">
                  {{ studentsNotVoted === 1 ? 'Student pending ballot' : 'Students pending ballot' }}
                </p>
              </div>
            </article>
          </div>
        </section>

        <!-- Approved Candidates by Position -->
        <section class="surface-card" aria-labelledby="dash-positions-heading">
          <header class="surface-head">
            <div class="surface-head-left">
              <span class="ico ico--gold ico--sm" aria-hidden="true"><Vote /></span>
              <div>
                <h2 id="dash-positions-heading">Approved Candidates by Position</h2>
                <p class="surface-sub">Distribution across council offices</p>
              </div>
            </div>
            <span class="count-pill">
              {{ approvedCandidatesCount }} Total {{ approvedCandidatesCount === 1 ? 'Nominee' : 'Nominees' }}
            </span>
          </header>

          <div v-if="positionCounts.length === 0" class="empty-positions">
            No council positions configured yet.
          </div>

          <div v-else class="pos-list">
            <div
              v-for="(item, index) in positionCounts"
              :key="`position-${item.position}-${index}`"
              class="pos-row"
            >
              <div class="pos-main">
                <span class="pos-name">{{ item.position }}</span>
                <span v-if="item.count > 1" class="status-pill status-pill--contested">
                  Contested ({{ item.count }})
                </span>
                <span v-else-if="item.count === 1" class="status-pill status-pill--uncontested">
                  Uncontested
                </span>
              </div>

              <span :class="['nominee-pill', { 'nominee-pill--empty': item.count === 0 }]">
                <b>{{ item.count }}</b>
                <span>{{ item.count === 1 ? 'candidate' : 'candidates' }}</span>
              </span>
            </div>
          </div>
        </section>

        <!-- Party List Display -->
        <section class="dash-section" aria-labelledby="dash-party-heading">
          <div class="dash-head">
            <div class="surface-head-left">
              <span class="ico ico--blue ico--sm" aria-hidden="true"><Award /></span>
              <div>
                <h2 id="dash-party-heading">Party List Display</h2>
                <p class="dash-sub">Approved party slates and independent nominees</p>
              </div>
            </div>
          </div>

          <div class="party-wrap">
            <PartyListDisplay :showOnlyApproved="true" :candidates="candidates" />
          </div>
        </section>
      </template>
    </div>
  </div>
</template>

<style scoped>
.dash-root {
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

.dash-watermark-sticky {
  position: sticky;
  top: 0;
  height: 0;
  z-index: 0;
  pointer-events: none;
  overflow: visible;
}

.dash-watermark-frame {
  height: calc(100vh - 80px);
  display: grid;
  place-items: center;
  overflow: hidden;
}

.dash-watermark-frame img {
  width: min(56vw, 460px);
  height: min(56vw, 460px);
  max-width: none;
  object-fit: contain;
  opacity: 0.3;
}

.dash-inner {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: none;
  margin: 0;
  padding: 18px 16px 28px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.dash-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.dash-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px 20px;
}

.dash-head h2,
.surface-head h2 {
  margin: 0;
  font-family: var(--head);
  font-weight: 700;
  font-size: 1.35rem;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--fg);
}

.dash-sub,
.surface-sub {
  margin: 4px 0 0;
  font-size: 0.9rem;
  color: var(--muted);
}

.dash-pills {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.ay-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 13px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid var(--line);
  color: var(--brand);
  font-weight: 600;
  font-size: 0.82rem;
}

.ay-pill i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--gold);
  display: inline-block;
}

.phase-chip {
  display: inline-flex;
  align-items: center;
  padding: 5px 13px;
  border-radius: 999px;
  font-size: 0.82rem;
  font-weight: 600;
  background: var(--soft);
  color: var(--brand);
  border: 1px solid var(--line);
}

.phase-chip--voting {
  background: #dcfce7;
  color: #15803d;
  border-color: #bbf7d0;
}

.phase-chip--pre-election {
  background: var(--soft);
  color: var(--brand);
  border-color: var(--line);
}

.phase-chip--post-election {
  background: #fef3c7;
  color: #92400e;
  border-color: #fde68a;
}

/* Stat Cards matching LandingPage .card + .ico */
.stats-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
}

.stat-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 20px;
  padding: 16px 18px;
  box-shadow: 0 12px 28px rgba(15, 27, 61, 0.05);
  display: flex;
  flex-direction: column;
  gap: 10px;
  transition: transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1), border-color 0.2s ease, box-shadow 0.2s ease;
}

.stat-card:hover {
  transform: translateY(-2px);
  border-color: #b7c8e6;
  box-shadow: 0 16px 34px rgba(29, 78, 216, 0.09);
}

.stat-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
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

.stat-tag {
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--soft);
  color: var(--brand);
  font-size: 0.78rem;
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
  gap: 4px;
}

.stat-label {
  font-size: 0.85rem;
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
  margin: 4px 0 0;
  font-size: 0.82rem;
  color: var(--muted);
}

.progress-track {
  margin-top: 8px;
  width: 100%;
  height: 7px;
  border-radius: 999px;
  background: var(--soft);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--brand);
  transition: width 0.35s cubic-bezier(0.2, 0.8, 0.2, 1);
}

/* Position Breakdown Surface Card */
.surface-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 22px;
  box-shadow: 0 14px 32px rgba(15, 27, 61, 0.05);
  overflow: hidden;
}

.surface-head {
  padding: 14px 20px;
  background: var(--soft);
  border-bottom: 1px solid var(--line);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 16px;
}

.surface-head-left {
  display: flex;
  align-items: center;
  gap: 14px;
}

.count-pill {
  padding: 6px 14px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid var(--line);
  color: var(--brand);
  font-size: 0.82rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.empty-positions {
  padding: 32px 22px;
  text-align: center;
  color: var(--muted);
  font-size: 0.92rem;
}

.pos-list {
  padding: 14px 18px;
  display: grid;
  grid-template-columns: 1fr;
  gap: 10px;
}

.pos-row {
  padding: 11px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border: 1px solid #e7edf7;
  border-radius: 14px;
  background: #ffffff;
  transition: background-color 0.16s ease, border-color 0.16s ease;
}

.pos-row:hover {
  background: rgba(238, 244, 255, 0.55);
  border-color: #c7d9f8;
}

.pos-main {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
  min-width: 0;
}

.pos-name {
  font-weight: 600;
  font-size: 0.95rem;
  color: var(--fg);
}

.status-pill {
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 600;
  white-space: nowrap;
}

.status-pill--contested {
  background: #dcfce7;
  color: #15803d;
}

.status-pill--uncontested {
  background: #fef3c7;
  color: #92400e;
}

.nominee-pill {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  padding: 5px 12px;
  border-radius: 999px;
  background: var(--soft);
  border: 1px solid var(--line);
  color: var(--brand);
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  flex: none;
}

.nominee-pill b {
  font-family: var(--head);
  font-size: 0.95rem;
  font-weight: 700;
}

.nominee-pill span {
  font-size: 0.76rem;
  color: var(--muted);
  font-weight: 500;
}

.nominee-pill--empty {
  background: #f8fafc;
  color: var(--muted);
}

.nominee-pill--empty b {
  color: var(--muted);
}

/* Scope PartyListDisplay cards to match LandingPage aesthetic */
.party-wrap :deep(> div > div > div) {
  border-radius: 20px;
  border-width: 1px;
  border-color: var(--line);
  box-shadow: 0 12px 28px rgba(15, 27, 61, 0.05);
}

@media (min-width: 640px) {
  .dash-inner {
    padding: 20px 24px 32px;
    gap: 20px;
  }
  .stats-grid {
    grid-template-columns: repeat(3, 1fr);
    gap: 16px;
  }
}

@media (min-width: 840px) {
  .pos-list {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px 14px;
    padding: 16px 20px;
  }
}

@media (min-width: 960px) {
  .dash-inner {
    padding: 22px 28px 36px;
  }
  .stats-grid {
    gap: 18px;
  }
}
</style>
