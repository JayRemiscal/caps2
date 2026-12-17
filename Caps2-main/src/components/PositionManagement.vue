<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { Users, Award } from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
import { electionService } from '../services/electionService';
import { candidateService } from '../services/candidateService';
import Skeleton from './ui/skeleton.vue';

interface Position {
  id: string;
  title: string;
  description: string;
  candidateCount: number;
}

withDefaults(defineProps<{
  userRole?: 'admin' | 'teacher' | 'principal';
}>(), {
  userRole: 'admin',
});

const isLoading = ref(true);
const positions = ref<Position[]>([]);

const totalNominees = computed(() => positions.value.reduce((sum, p) => sum + (p.candidateCount || 0), 0));
const contestedCount = computed(() => positions.value.filter(p => p.candidateCount > 1).length);
const uncontestedCount = computed(() => positions.value.filter(p => p.candidateCount === 1).length);

// Official default positions
const DEFAULT_POSITIONS = [
  { id: '1', title: 'President', description: 'Lead the student body and represent student interests' },
  { id: '2', title: 'Vice President for Religious Affairs', description: 'Oversee religious activities, spiritual programs, and faith-based initiatives' },
  { id: '3', title: 'Vice President for Social Affairs', description: 'Organize social events, student welfare programs, and community engagement' },
  { id: '4', title: 'Vice President for Records', description: 'Manage records, documentation, communications, and meeting minutes' },
  { id: '5', title: 'Vice President for Business and Finance', description: 'Oversee budget, finances, financial reporting, and business operations' },
  { id: '6', title: 'Executive Director for Sports', description: 'Organize sports activities, athletic programs, and physical education events' },
  { id: '7', title: 'Executive Director for Literature, Music and Arts', description: 'Promote literary, musical, and artistic activities and cultural programs' },
  { id: '8', title: 'Executive Director of Publication', description: 'Manage student publications, media content, and information dissemination' },
];

// Load positions from Supabase and sync candidate counts
onMounted(async () => {
  try {
    let dbPositions = await electionService.getPositions();

    // Seed defaults if none exist
    if (dbPositions.length === 0) {
      await electionService.savePositions(DEFAULT_POSITIONS);
      dbPositions = await electionService.getPositions();
    }

    // Get candidates to compute counts
    const candidates = await candidateService.getAllCandidates();

    positions.value = dbPositions.map(p => ({
      id: p.id,
      title: p.title,
      description: DEFAULT_POSITIONS.find(d => d.id === p.id || d.title.toLowerCase() === p.title.toLowerCase())?.description ?? '',
      candidateCount: candidates.filter(
        c => (c.position?.toLowerCase().trim() === p.title?.toLowerCase().trim()) && c.status === 'approved'
      ).length,
    }));
  } catch (error) {
    console.error('Failed to load positions:', error);
    alert('Failed to load positions from database');
  } finally {
    isLoading.value = false;
  }
});
</script>

<template>
  <div class="pm-root">
    <!-- 30% Opacity School Seal Watermark matching LandingPage -->
    <div class="pm-watermark-sticky" aria-hidden="true">
      <div class="pm-watermark-frame">
        <img :src="mmaLogo" alt="" />
      </div>
    </div>

    <div class="pm-inner">
      <!-- Skeleton loading state -->
      <div v-if="isLoading" class="pm-card pm-skeleton">
        <div class="flex items-center gap-4">
          <Skeleton height="2.75rem" width="2.75rem" />
          <div class="flex-1 space-y-2">
            <Skeleton height="1.5rem" width="30%" />
            <Skeleton height="1rem" width="50%" />
          </div>
        </div>
        <Skeleton height="2.5rem" />
        <Skeleton height="3rem" :count="8" />
      </div>

      <section v-else class="pm-card" aria-labelledby="pm-heading">
        <!-- Header with Live Stat Pills -->
        <header class="pm-head">
          <div class="pm-head-left">
            <span class="ico ico--gold" aria-hidden="true"><Award /></span>
            <div class="min-w-0">
              <h1 id="pm-heading">Council Positions</h1>
              <p class="pm-sub">Official positions and candidate nomination distribution</p>
            </div>
          </div>

          <div class="pm-pills">
            <span class="pm-pill pm-pill--brand">
              <Users aria-hidden="true" />
              <span>{{ totalNominees }} Total {{ totalNominees === 1 ? 'Nominee' : 'Nominees' }}</span>
            </span>
            <span v-if="uncontestedCount > 0" class="pm-pill pm-pill--amber">
              <i aria-hidden="true"></i>
              <span>{{ uncontestedCount }} Uncontested</span>
            </span>
            <span v-if="contestedCount > 0" class="pm-pill pm-pill--green">
              <i aria-hidden="true"></i>
              <span>{{ contestedCount }} Contested</span>
            </span>
          </div>
        </header>

        <!-- Desktop Table (640px and up) -->
        <div class="pm-table-wrap">
          <table class="pm-table">
            <thead>
              <tr>
                <th scope="col" class="col-title">Title</th>
                <th scope="col" class="col-desc">Role &amp; Responsibilities</th>
                <th scope="col" class="col-status">Status</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="positions.length === 0">
                <td colspan="3" class="pm-empty">No positions found.</td>
              </tr>
              <tr v-else v-for="position in positions" :key="position.id">
                <td class="col-title">
                  <div class="pm-title-cell">
                    <span class="pm-dot" aria-hidden="true"></span>
                    <span class="pm-title-text">{{ position.title }}</span>
                  </div>
                </td>
                <td class="col-desc">
                  <p class="pm-desc-text">
                    {{ position.description || 'Standard student council position responsibilities.' }}
                  </p>
                </td>
                <td class="col-status">
                  <span v-if="position.candidateCount > 1" class="status-pill status-pill--contested">
                    <i aria-hidden="true"></i>
                    <span>Contested</span>
                    <b>({{ position.candidateCount }})</b>
                  </span>
                  <span v-else-if="position.candidateCount === 1" class="status-pill status-pill--uncontested">
                    <i aria-hidden="true"></i>
                    <span>Uncontested</span>
                  </span>
                  <span v-else class="status-pill status-pill--empty">
                    <i aria-hidden="true"></i>
                    <span>0 candidates</span>
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Mobile List (below 640px) -->
        <div class="pm-mobile-list">
          <p v-if="positions.length === 0" class="pm-empty">No positions found.</p>
          <article v-for="position in positions" :key="position.id" class="pm-mobile-item">
            <div class="pm-mobile-top">
              <div class="pm-title-cell">
                <span class="pm-dot" aria-hidden="true"></span>
                <span class="pm-title-text">{{ position.title }}</span>
              </div>

              <span v-if="position.candidateCount > 1" class="status-pill status-pill--contested">
                <i aria-hidden="true"></i>
                <span>Contested</span>
                <b>({{ position.candidateCount }})</b>
              </span>
              <span v-else-if="position.candidateCount === 1" class="status-pill status-pill--uncontested">
                <i aria-hidden="true"></i>
                <span>Uncontested</span>
              </span>
              <span v-else class="status-pill status-pill--empty">
                <i aria-hidden="true"></i>
                <span>0 candidates</span>
              </span>
            </div>

            <p class="pm-mobile-desc">
              {{ position.description || 'Standard student council position responsibilities.' }}
            </p>
          </article>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.pm-root {
  --bg: #ffffff;
  --soft: #eef4ff;
  --fg: #0f1b3d;
  --muted: #475569;
  --line: #d5deee;
  --brand: #1d4ed8;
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

.pm-watermark-sticky {
  position: sticky;
  top: 0;
  height: 0;
  z-index: 0;
  pointer-events: none;
  overflow: visible;
}

.pm-watermark-frame {
  height: calc(100vh - 80px);
  display: grid;
  place-items: center;
  overflow: hidden;
}

.pm-watermark-frame img {
  width: min(56vw, 460px);
  height: min(56vw, 460px);
  max-width: none;
  object-fit: contain;
  opacity: 0.3;
}

.pm-inner {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: none;
  margin: 0;
  padding: 20px 16px 32px;
}

.pm-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 22px;
  box-shadow: 0 14px 32px rgba(15, 27, 61, 0.05);
  overflow: hidden;
}

.pm-skeleton {
  padding: 28px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* Header */
.pm-head {
  padding: 18px 22px;
  background: var(--soft);
  border-bottom: 1px solid var(--line);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px 20px;
}

.pm-head-left {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}

.ico {
  width: 44px;
  height: 44px;
  border-radius: 13px;
  display: grid;
  place-items: center;
  flex: none;
}

.ico svg {
  width: 21px;
  height: 21px;
}

.ico--gold {
  background: var(--gold);
  color: #1a1300;
}

.pm-head h1 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--fg);
}

.pm-sub {
  margin: 3px 0 0;
  font-size: 0.84rem;
  color: var(--muted);
}

.pm-pills {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.pm-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 0.78rem;
  font-weight: 600;
  white-space: nowrap;
}

.pm-pill svg {
  width: 14px;
  height: 14px;
  flex: none;
}

.pm-pill i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: none;
}

.pm-pill--brand {
  background: #ffffff;
  border: 1px solid var(--line);
  color: var(--brand);
  font-weight: 700;
}

.pm-pill--amber {
  background: #fef3c7;
  border: 1px solid #fde68a;
  color: #92400e;
}

.pm-pill--amber i {
  background: #d97706;
}

.pm-pill--green {
  background: #dcfce7;
  border: 1px solid #bbf7d0;
  color: #15803d;
}

.pm-pill--green i {
  background: #16a34a;
}

/* Desktop Table */
.pm-table-wrap {
  display: none;
  overflow-x: auto;
}

.pm-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

.pm-table thead tr {
  background: rgba(238, 244, 255, 0.52);
  border-bottom: 1px solid var(--line);
}

.pm-table th {
  padding: 12px 16px;
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
}

.pm-table th:first-child,
.pm-table td:first-child {
  padding-left: 22px;
}

.pm-table th:last-child,
.pm-table td:last-child {
  padding-right: 22px;
}

.pm-table tbody tr {
  border-bottom: 1px solid #e7edf7;
  transition: background-color 0.16s ease;
}

.pm-table tbody tr:last-child {
  border-bottom: 0;
}

.pm-table tbody tr:hover {
  background: rgba(238, 244, 255, 0.52);
}

.pm-table td {
  padding: 14px 16px;
  vertical-align: top;
}

.col-title {
  width: 28%;
  min-width: 195px;
}

.col-desc {
  width: 46%;
}

.col-status {
  width: 26%;
  text-align: right;
}

.pm-title-cell {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
}

.pm-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--brand);
  margin-top: 6px;
  flex: none;
}

.pm-title-text {
  font-family: var(--head);
  font-weight: 700;
  font-size: 0.94rem;
  line-height: 1.35;
  color: var(--fg);
}

.pm-desc-text {
  margin: 0;
  font-size: 0.85rem;
  line-height: 1.5;
  color: var(--muted);
}

.pm-empty {
  padding: 40px 20px;
  text-align: center;
  color: var(--muted);
  font-size: 0.88rem;
}

/* Status Pills */
.status-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 11px;
  border-radius: 999px;
  font-size: 0.76rem;
  font-weight: 600;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.status-pill i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex: none;
}

.status-pill b {
  font-family: var(--head);
  font-weight: 700;
}

.status-pill--contested {
  background: #dcfce7;
  color: #15803d;
  border: 1px solid #bbf7d0;
}

.status-pill--contested i {
  background: #16a34a;
}

.status-pill--uncontested {
  background: #fef3c7;
  color: #92400e;
  border: 1px solid #fde68a;
}

.status-pill--uncontested i {
  background: #d97706;
}

.status-pill--empty {
  background: #f8fafc;
  color: var(--muted);
  border: 1px solid var(--line);
}

.status-pill--empty i {
  background: #94a3b8;
}

/* Mobile List */
.pm-mobile-list {
  display: flex;
  flex-direction: column;
}

.pm-mobile-item {
  padding: 16px 18px;
  border-bottom: 1px solid #e7edf7;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.pm-mobile-item:last-child {
  border-bottom: 0;
}

.pm-mobile-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.pm-mobile-desc {
  margin: 0;
  padding-left: 18px;
  font-size: 0.82rem;
  line-height: 1.48;
  color: var(--muted);
}

@media (min-width: 640px) {
  .pm-inner {
    padding: 22px 24px 36px;
  }
  .pm-table-wrap {
    display: block;
  }
  .pm-mobile-list {
    display: none;
  }
}

@media (min-width: 960px) {
  .pm-inner {
    padding: 24px 28px 40px;
  }
}
</style>
