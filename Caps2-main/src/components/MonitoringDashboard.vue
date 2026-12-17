<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';
import { AlertTriangle, Users, Activity, CheckCircle2 } from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
import { voteService } from '../services/voteService';
import { studentService } from '../services/studentService';
import Skeleton from './ui/skeleton.vue';

const participationData = ref([
  { name: 'Voted', value: 0, color: '#1d4ed8' },
  { name: 'Not Voted', value: 0, color: '#dbeafe' },
]);
const hourlyData = ref<{ hour: string; votes: number }[]>([]);
const alerts = ref<{ id: string; type: string; message: string; time: string }[]>([]);
const totalVoters = ref(0);
const votedCount = ref(0);
const participationRate = ref('0.0');
const activeVotersNow = ref(0);
const isLoading = ref(true);

const numericRate = computed(() => {
  const parsed = parseFloat(participationRate.value);
  return Number.isFinite(parsed) ? Math.min(100, Math.max(0, parsed)) : 0;
});

const maxHourlyVotes = computed(() => {
  let max = 0;
  hourlyData.value.forEach(d => { if (d.votes > max) max = d.votes; });
  return max > 0 ? max : 1;
});

// Pre-computed SVG (x,y) for each data point — handles single-point edge case
const chartPoints = computed(() => {
  const data = hourlyData.value;
  if (data.length === 0) return [];
  const n = data.length;
  return data.map((d, i) => {
    const x = n === 1 ? 298 : 46 + i * (504 / (n - 1));
    const y = 170 - (d.votes / maxHourlyVotes.value) * 160;
    return { x, y, votes: d.votes, hour: d.hour };
  });
});

// Y-axis tick marks — unique integers only, no duplicates
const uniqueYTicks = computed(() => {
  const max = maxHourlyVotes.value;
  const step = Math.max(1, Math.ceil(max / 5));
  const ticks: number[] = [];
  for (let v = 0; v <= max; v += step) ticks.push(v);
  if (ticks[ticks.length - 1] !== max) ticks.push(max);
  return ticks;
});

const loadDashboardData = async () => {
  try {
    // Load all students — force-refresh every call so has_voted is always current
    // (studentService caches for 60s by default, which would make the counter stale)
    const allStudents = await studentService.getAll(true);
    const activeStudents = allStudents.filter(s => !s.status || s.status === 'active');
    totalVoters.value = activeStudents.length;

    // Derive voted count directly from students.hasVoted (always readable, RLS-safe)
    const votedStudents = activeStudents.filter(s => s.hasVoted);
    votedCount.value = votedStudents.length;

    const rate = activeStudents.length > 0
      ? (votedStudents.length / activeStudents.length * 100).toFixed(1)
      : '0.0';
    participationRate.value = rate;

    participationData.value = [
      { name: 'Voted', value: votedStudents.length, color: '#1d4ed8' },
      { name: 'Not Voted', value: activeStudents.length - votedStudents.length, color: '#dbeafe' },
    ];

    // Try to load hourly chart from votes table (may be empty if RLS blocks it — that's OK)
    const now = new Date();
    const currentHour = now.getHours();
    // Always build hour buckets 00:00 → current hour so the chart always has data to render
    const hourlyVotes = new Map<string, number>();
    for (let i = 0; i <= currentHour; i++) {
      hourlyVotes.set(i.toString().padStart(2, '0') + ':00', 0);
    }
    try {
      const votes = await voteService.getAll();
      votes.forEach(vote => {
        const voteDate = new Date(vote.timestamp);
        if (voteDate.toDateString() === now.toDateString()) {
          const hour = voteDate.getHours().toString().padStart(2, '0') + ':00';
          hourlyVotes.set(hour, (hourlyVotes.get(hour) || 0) + 1);
        }
      });
      // Active voters in last 5 min
      const fiveMinutesAgo = now.getTime() - 5 * 60 * 1000;
      activeVotersNow.value = votes.filter(v => new Date(v.timestamp).getTime() >= fiveMinutesAgo).length;
    } catch {
      // votes table not accessible — chart shows zero-count bars, active voters shows 0
      activeVotersNow.value = 0;
    }
    hourlyData.value = Array.from(hourlyVotes.entries()).map(([hour, v]) => ({ hour, votes: v }));

    // Build alerts
    const newAlerts: { id: string; type: string; message: string; time: string }[] = [];
    const currentRate = parseFloat(rate);
    if (votedStudents.length > 0) {
      newAlerts.push({
        id: '1', type: 'success',
        message: `${votedStudents.length} student${votedStudents.length !== 1 ? 's have' : ' has'} cast their vote`,
        time: now.toLocaleTimeString()
      });
    }
    if (currentRate < 30 && votedStudents.length > 0) {
      newAlerts.push({ id: '2', type: 'warning', message: 'Low participation rate detected. Consider extending voting hours.', time: now.toLocaleTimeString() });
    } else if (currentRate >= 50) {
      newAlerts.push({ id: '3', type: 'info', message: 'Good voter turnout! More than half of students have voted.', time: now.toLocaleTimeString() });
    }
    if (votedStudents.length === 0) {
      newAlerts.push({ id: '4', type: 'info', message: 'No votes recorded yet. Waiting for students to cast their votes.', time: now.toLocaleTimeString() });
    }
    alerts.value = newAlerts;
  } catch (error) {
    console.error('Failed to load dashboard data:', error);
  }
};

onMounted(() => {
  loadDashboardData().finally(() => { isLoading.value = false; });

  window.addEventListener('voteSubmitted', loadDashboardData);
  window.addEventListener('studentsUpdated', loadDashboardData);
  window.addEventListener('votesUpdated', loadDashboardData);

  const interval = setInterval(loadDashboardData, 5000);

  onUnmounted(() => {
    window.removeEventListener('voteSubmitted', loadDashboardData);
    window.removeEventListener('studentsUpdated', loadDashboardData);
    window.removeEventListener('votesUpdated', loadDashboardData);
    clearInterval(interval);
  });
});
</script>

<template>
  <div class="md-root">
    <!-- 30% Opacity School Seal Watermark matching LandingPage -->
    <div class="md-watermark-sticky" aria-hidden="true">
      <div class="md-watermark-frame">
        <img :src="mmaLogo" alt="" />
      </div>
    </div>

    <div class="md-inner">
      <!-- Skeleton -->
      <template v-if="isLoading">
        <div class="md-skel-head">
          <Skeleton height="1.75rem" width="14rem" />
          <Skeleton height="1rem" width="22rem" />
        </div>
        <div class="stats-grid">
          <Skeleton v-for="i in 4" :key="i" height="9rem" />
        </div>
        <div class="charts-grid">
          <Skeleton height="20rem" />
          <Skeleton height="20rem" />
        </div>
      </template>

      <template v-else>
        <!-- Header & Live Indicator -->
        <section class="md-section" aria-labelledby="md-stats-heading">
          <div class="md-head">
            <div>
              <h1 id="md-stats-heading">Live Election Monitoring</h1>
              <p class="md-sub">Real-time ballot casting, voter turnout, and hourly activity across active students.</p>
            </div>
            <div class="live-pill" role="status">
              <i aria-hidden="true"></i>
              <span>Live · Auto-refreshes every 5s</span>
            </div>
          </div>

          <!-- 4 Stat Cards -->
          <div class="stats-grid">
            <article class="stat-card">
              <div class="stat-top">
                <span class="ico ico--gold" aria-hidden="true"><CheckCircle2 /></span>
                <span class="stat-tag">of {{ totalVoters }} voters</span>
              </div>
              <div class="stat-body">
                <span class="stat-label">Total Votes Cast</span>
                <strong class="stat-value">{{ votedCount }}</strong>
                <div
                  class="progress-track"
                  role="progressbar"
                  :aria-valuenow="numericRate"
                  aria-valuemin="0"
                  aria-valuemax="100"
                  aria-label="Votes cast progress"
                >
                  <div class="progress-fill" :style="{ width: `${numericRate}%` }"></div>
                </div>
              </div>
            </article>

            <article class="stat-card">
              <div class="stat-top">
                <span class="ico ico--blue" aria-hidden="true"><Users /></span>
                <span :class="['stat-tag', numericRate >= 50 ? 'stat-tag--green' : 'stat-tag--amber']">
                  {{ numericRate >= 50 ? 'Strong turnout' : 'In progress' }}
                </span>
              </div>
              <div class="stat-body">
                <span class="stat-label">Participation Rate</span>
                <strong class="stat-value">{{ participationRate }}%</strong>
                <p class="stat-desc">Overall voter turnout</p>
              </div>
            </article>

            <article class="stat-card">
              <div class="stat-top">
                <span class="ico ico--blue" aria-hidden="true"><Activity /></span>
                <span class="stat-tag">Last 5 min</span>
              </div>
              <div class="stat-body">
                <span class="stat-label">Active Voters</span>
                <strong class="stat-value">{{ activeVotersNow }}</strong>
                <p class="stat-desc">Recent ballots submitted</p>
              </div>
            </article>

            <article class="stat-card">
              <div class="stat-top">
                <span class="ico ico--amber" aria-hidden="true"><Users /></span>
                <span class="stat-tag">Roster</span>
              </div>
              <div class="stat-body">
                <span class="stat-label">Total Voters</span>
                <strong class="stat-value">{{ totalVoters }}</strong>
                <p class="stat-desc">Registered active students</p>
              </div>
            </article>
          </div>
        </section>

        <!-- Alerts -->
        <section v-if="alerts.length > 0" class="md-alerts" aria-label="Monitoring alerts">
          <div
            v-for="alert in alerts"
            :key="alert.id"
            :class="[
              'md-alert',
              alert.type === 'warning'
                ? 'md-alert--warning'
                : alert.type === 'info'
                  ? 'md-alert--info'
                  : 'md-alert--success'
            ]"
            role="status"
          >
            <span
              :class="[
                'md-alert-ico',
                alert.type === 'warning'
                  ? 'md-alert-ico--warning'
                  : alert.type === 'info'
                    ? 'md-alert-ico--info'
                    : 'md-alert-ico--success'
              ]"
              aria-hidden="true"
            >
              <CheckCircle2 v-if="alert.type === 'success'" />
              <AlertTriangle v-else-if="alert.type === 'warning'" />
              <Activity v-else />
            </span>
            <p class="md-alert-msg">{{ alert.message }}</p>
            <span class="md-alert-time">{{ alert.time }}</span>
          </div>
        </section>

        <!-- Charts -->
        <section class="charts-grid" aria-label="Election charts">
          <!-- Voting Activity by Hour -->
          <article class="surface-card">
            <header class="surface-head">
              <div class="surface-head-left">
                <span class="ico ico--gold ico--sm" aria-hidden="true"><Activity /></span>
                <div>
                  <h2>Voting Activity by Hour</h2>
                  <p class="surface-sub">Hourly ballot submissions today</p>
                </div>
              </div>
            </header>

            <div class="surface-body surface-body--chart">
              <!-- Empty state when no votes have been cast yet -->
              <div v-if="hourlyData.every(d => d.votes === 0)" class="md-empty">
                <div class="md-empty-ico" aria-hidden="true">
                  <Activity />
                </div>
                <h3>No Votes Recorded Yet</h3>
                <p>Activity will appear once students start voting.</p>
              </div>

              <!-- Line Graph -->
              <div v-else class="md-chart-scroll">
                <div class="md-chart-inner">
                  <svg viewBox="0 0 560 200" class="md-line-svg" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none">
                    <defs>
                      <linearGradient id="mdAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#1d4ed8" stop-opacity="0.24" />
                        <stop offset="100%" stop-color="#1d4ed8" stop-opacity="0.02" />
                      </linearGradient>
                    </defs>

                    <!-- Y-axis grid lines -->
                    <template v-for="tick in uniqueYTicks" :key="tick">
                      <line
                        :x1="46"
                        :y1="170 - (tick / maxHourlyVotes) * 160"
                        :x2="550"
                        :y2="170 - (tick / maxHourlyVotes) * 160"
                        stroke="#1d4ed8"
                        stroke-opacity="0.1"
                        stroke-width="1"
                      />
                      <text
                        :x="40"
                        :y="170 - (tick / maxHourlyVotes) * 160 + 4"
                        text-anchor="end"
                        font-size="9"
                        fill="#64748b"
                      >{{ tick }}</text>
                    </template>

                    <!-- X-axis baseline -->
                    <line x1="46" y1="170" x2="550" y2="170" stroke="#d5deee" stroke-width="1.5" />

                    <!-- Filled area under the line -->
                    <polygon
                      v-if="chartPoints.length > 0"
                      :points="chartPoints.length === 1
                        ? `46,170 ${chartPoints[0].x},${chartPoints[0].y} 550,170`
                        : [`${chartPoints[0].x},170`, ...chartPoints.map(p => `${p.x},${p.y}`), `${chartPoints[chartPoints.length - 1].x},170`].join(' ')"
                      fill="url(#mdAreaGrad)"
                    />

                    <!-- Line -->
                    <polyline
                      v-if="chartPoints.length > 0"
                      :points="chartPoints.length === 1
                        ? `46,170 ${chartPoints[0].x},${chartPoints[0].y} 550,170`
                        : chartPoints.map(p => `${p.x},${p.y}`).join(' ')"
                      fill="none"
                      stroke="#1d4ed8"
                      stroke-width="2.5"
                      stroke-linejoin="round"
                      stroke-linecap="round"
                    />

                    <!-- Data point dots + labels -->
                    <template v-for="p in chartPoints" :key="p.hour">
                      <g :transform="`translate(${p.x}, ${p.y})`">
                        <circle v-if="p.votes > 0" r="7" fill="#1d4ed8" fill-opacity="0.14" />
                        <circle r="4" :fill="p.votes > 0 ? '#1d4ed8' : '#cbd5e1'" stroke="#ffffff" stroke-width="1.5" />
                        <text v-if="p.votes > 0" y="-10" text-anchor="middle" font-size="9" font-weight="bold" fill="#0f1b3d">
                          {{ p.votes }}
                        </text>
                      </g>
                      <text
                        :x="p.x"
                        y="185"
                        text-anchor="middle"
                        font-size="8.5"
                        fill="#64748b"
                      >{{ p.hour }}</text>
                    </template>
                  </svg>
                </div>
              </div>
            </div>
          </article>

          <!-- Voter Participation Donut -->
          <article class="surface-card">
            <header class="surface-head">
              <div class="surface-head-left">
                <span class="ico ico--blue ico--sm" aria-hidden="true"><Users /></span>
                <div>
                  <h2>Voter Participation</h2>
                  <p class="surface-sub">Share of eligible voters who submitted ballots</p>
                </div>
              </div>
            </header>

            <div class="surface-body surface-body--donut">
              <div class="md-donut-wrap">
                <svg class="md-donut-svg" viewBox="0 0 100 100" aria-hidden="true">
                  <!-- Background Circle (Not Voted) -->
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    fill="none"
                    stroke="#e7edf7"
                    stroke-width="16"
                  />
                  <!-- Foreground Circle (Voted) -->
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    fill="none"
                    stroke="#1d4ed8"
                    stroke-width="16"
                    stroke-linecap="round"
                    :stroke-dasharray="2 * Math.PI * 40"
                    :stroke-dashoffset="2 * Math.PI * 40 * (1 - (totalVoters > 0 ? votedCount / totalVoters : 0))"
                    class="md-donut-arc"
                  />
                </svg>

                <div class="md-donut-center">
                  <strong class="md-donut-pct">{{ participationRate }}%</strong>
                  <span class="md-donut-lbl">Voted</span>
                </div>
              </div>

              <div class="md-legend">
                <div class="md-legend-item">
                  <span class="md-legend-dot md-legend-dot--voted" aria-hidden="true"></span>
                  <span>Voted (<strong>{{ participationData[0]?.value || 0 }}</strong>)</span>
                </div>
                <div class="md-legend-item">
                  <span class="md-legend-dot md-legend-dot--pending" aria-hidden="true"></span>
                  <span>Not Voted (<strong>{{ participationData[1]?.value || 0 }}</strong>)</span>
                </div>
              </div>
            </div>
          </article>
        </section>
      </template>
    </div>
  </div>
</template>

<style scoped>
.md-root {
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

.md-watermark-sticky {
  position: sticky;
  top: 0;
  height: 0;
  z-index: 0;
  pointer-events: none;
  overflow: visible;
}

.md-watermark-frame {
  height: calc(100vh - 80px);
  display: grid;
  place-items: center;
  overflow: hidden;
}

.md-watermark-frame img {
  width: min(56vw, 460px);
  height: min(56vw, 460px);
  max-width: none;
  object-fit: contain;
  opacity: 0.3;
}

.md-inner {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: none;
  margin: 0;
  padding: 20px 16px 32px;
  display: flex;
  flex-direction: column;
  gap: 22px;
}

.md-skel-head {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.md-section {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.md-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px 20px;
}

.md-head h1 {
  margin: 0;
  font-family: var(--head);
  font-weight: 700;
  font-size: 1.35rem;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--fg);
}

.md-sub {
  margin: 4px 0 0;
  font-size: 0.9rem;
  color: var(--muted);
}

.live-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 14px;
  border-radius: 999px;
  background: #dcfce7;
  border: 1px solid #bbf7d0;
  color: #15803d;
  font-size: 0.8rem;
  font-weight: 700;
  white-space: nowrap;
}

.live-pill i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #16a34a;
  display: inline-block;
  animation: md-pulse 1.8s ease-in-out infinite;
}

@keyframes md-pulse {
  0%, 100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.45;
    transform: scale(0.85);
  }
}

/* Stat Cards */
.stats-grid {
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
  font-size: 0.76rem;
  font-weight: 600;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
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

/* Alerts */
.md-alerts {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.md-alert {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 18px;
  border-radius: 16px;
  border: 1px solid;
  background: rgba(255, 255, 255, 0.96);
}

.md-alert--success {
  background: #f0fdf4;
  border-color: #bbf7d0;
  color: #14532d;
}

.md-alert--warning {
  background: #fffbeb;
  border-color: #fde68a;
  color: #78350f;
}

.md-alert--info {
  background: var(--soft);
  border-color: #c7d9f8;
  color: var(--fg);
}

.md-alert-ico {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  flex: none;
}

.md-alert-ico svg {
  width: 17px;
  height: 17px;
}

.md-alert-ico--success {
  background: #dcfce7;
  color: #15803d;
}

.md-alert-ico--warning {
  background: #fef3c7;
  color: #b45309;
}

.md-alert-ico--info {
  background: #ffffff;
  border: 1px solid #c7d9f8;
  color: var(--brand);
}

.md-alert-msg {
  margin: 0;
  flex: 1;
  font-size: 0.86rem;
  font-weight: 500;
  line-height: 1.4;
}

.md-alert-time {
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--muted);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

/* Charts Surface Grid */
.charts-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 20px;
}

.surface-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 22px;
  box-shadow: 0 14px 32px rgba(15, 27, 61, 0.05);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.surface-head {
  padding: 18px 22px;
  background: var(--soft);
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.surface-head-left {
  display: flex;
  align-items: center;
  gap: 14px;
}

.surface-head h2 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.12rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--fg);
}

.surface-sub {
  margin: 2px 0 0;
  font-size: 0.82rem;
  color: var(--muted);
}

.surface-body {
  padding: 22px;
  flex: 1;
  display: flex;
  flex-direction: column;
}

.surface-body--chart {
  justify-content: center;
  min-height: 290px;
}

.surface-body--donut {
  align-items: center;
  justify-content: center;
  gap: 24px;
  min-height: 290px;
}

.md-empty {
  padding: 28px 16px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.md-empty-ico {
  width: 56px;
  height: 56px;
  border-radius: 16px;
  background: var(--soft);
  color: var(--brand);
  display: grid;
  place-items: center;
  margin-bottom: 4px;
}

.md-empty-ico svg {
  width: 26px;
  height: 26px;
}

.md-empty h3 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.05rem;
  font-weight: 700;
  color: var(--fg);
}

.md-empty p {
  margin: 0;
  font-size: 0.84rem;
  color: var(--muted);
}

.md-chart-scroll {
  width: 100%;
  overflow-x: auto;
}

.md-chart-inner {
  min-width: 520px;
}

.md-line-svg {
  width: 100%;
  height: 224px;
  display: block;
}

/* Donut Chart */
.md-donut-wrap {
  position: relative;
  width: 210px;
  height: 210px;
  display: grid;
  place-items: center;
}

.md-donut-svg {
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
}

.md-donut-arc {
  transition: stroke-dashoffset 0.8s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.md-donut-center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
}

.md-donut-pct {
  font-family: var(--head);
  font-size: 2rem;
  font-weight: 700;
  line-height: 1.05;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  color: var(--fg);
}

.md-donut-lbl {
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--muted);
}

.md-legend {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px 24px;
}

.md-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 0.85rem;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.md-legend-item strong {
  color: var(--fg);
  font-weight: 700;
}

.md-legend-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  flex: none;
}

.md-legend-dot--voted {
  background: var(--brand);
}

.md-legend-dot--pending {
  background: #e7edf7;
  border: 1px solid var(--line);
}

@media (min-width: 640px) {
  .md-inner {
    padding: 22px 24px 36px;
  }
  .stats-grid {
    grid-template-columns: repeat(2, 1fr);
    gap: 18px;
  }
}

@media (min-width: 960px) {
  .md-inner {
    padding: 24px 28px 40px;
  }
  .stats-grid {
    grid-template-columns: repeat(4, 1fr);
    gap: 18px;
  }
  .charts-grid {
    grid-template-columns: repeat(2, 1fr);
    gap: 20px;
  }
}
</style>
