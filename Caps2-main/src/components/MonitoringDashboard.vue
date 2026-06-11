<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';
import { AlertTriangle, Users, Activity, CheckCircle2, BarChart3 } from 'lucide-vue-next';
import PageContainer from './ui/page-container.vue';
import PageHeader from './ui/page-header.vue';
import StatsCard from './ui/stats-card.vue';
import SectionHeader from './ui/section-header.vue';
import InfoCard from './ui/info-card.vue';
import { voteService } from '../services/voteService';
import { studentService } from '../services/studentService';
import Skeleton from './ui/skeleton.vue';

interface Vote {
  voterId: string;
  votes: Record<string, string>;
  timestamp: string;
}

const participationData = ref([
  { name: 'Voted', value: 0, color: '#003399' },
  { name: 'Not Voted', value: 0, color: '#E0F0FF' },
]);
const hourlyData = ref<{ hour: string; votes: number }[]>([]);
const alerts = ref<{ id: string; type: string; message: string; time: string }[]>([]);
const totalVoters = ref(0);
const votedCount = ref(0);
const participationRate = ref('0.0');
const activeVotersNow = ref(0);
const isLoading = ref(true);

const maxHourlyVotes = computed(() => {
  let max = 0;
  hourlyData.value.forEach(d => { if(d.votes > max) max = d.votes; });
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
      { name: 'Voted', value: votedStudents.length, color: '#003399' },
      { name: 'Not Voted', value: activeStudents.length - votedStudents.length, color: '#E0F0FF' },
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
  <PageContainer>
    <!-- Skeleton -->
    <div v-if="isLoading" class="space-y-6">
      <div class="space-y-2"><Skeleton height="2rem" width="45%" /><Skeleton height="1rem" width="60%" /></div>
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6"><Skeleton v-for="i in 4" :key="i" height="7rem" /></div>
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-8"><Skeleton height="18rem" /><Skeleton height="18rem" /></div>
    </div>
    <template v-else>
    <PageHeader
      title="Live Monitoring Dashboard"
      description="Real-time election monitoring and analytics"
      :icon="BarChart3"
    />

    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
      <StatsCard
        title="Total Votes Cast"
        :value="votedCount"
        :icon="CheckCircle2"
        color="blue"
        :description="`out of ${totalVoters} voters`"
      />
      <StatsCard
        title="Participation Rate"
        :value="`${participationRate}%`"
        :icon="Users"
        color="green"
        description="Voter turnout"
      />
      <StatsCard
        title="Active Voters"
        :value="activeVotersNow"
        :icon="Activity"
        color="sky"
        description="Voted in last 5 min"
      />
      <StatsCard
        title="Total Voters"
        :value="totalVoters"
        :icon="Users"
        color="purple"
        description="Registered voters"
      />
    </div>

    <!-- Alerts -->
    <div v-if="alerts.length > 0" class="mb-8 space-y-4">
      <InfoCard
        v-for="alert in alerts"
        :key="alert.id"
        :variant="alert.type === 'warning' ? 'warning' : alert.type === 'info' ? 'info' : 'success'"
        :icon="AlertTriangle"
      >
        <div class="flex items-start justify-between gap-4">
          <p>{{ alert.message }}</p>
          <span class="text-xs whitespace-nowrap opacity-75">{{ alert.time }}</span>
        </div>
      </InfoCard>
    </div>

    <!-- Charts -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
      <!-- Voting Activity by Hour (Custom HTML Bar Chart) -->
      <div class="bg-white rounded-2xl shadow-lg border-2 border-[#003399]/20 p-8 flex flex-col">
        <SectionHeader
          title="Voting Activity by Hour"
          :icon="Activity"
          variant="compact"
        />
        <!-- Empty state when no votes have been cast yet -->
        <div v-if="hourlyData.every(d => d.votes === 0)" class="flex-1 mt-4 flex flex-col items-center justify-center h-64 text-center">
          <div class="w-16 h-16 rounded-full bg-blue-50 border-2 border-[#003399]/20 flex items-center justify-center mb-4">
            <Activity class="w-8 h-8 text-[#003399]/40" />
          </div>
          <p class="text-[#003399] font-semibold text-sm">No votes recorded yet</p>
          <p class="text-gray-400 text-xs mt-1">Activity will appear once students start voting</p>
        </div>
        <!-- Line Graph -->
        <div v-else class="flex-1 mt-2 w-full overflow-x-auto">
          <div class="min-w-[560px] relative">
            <svg viewBox="0 0 560 200" class="w-full h-56" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none">
              <defs>
                <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#003399" stop-opacity="0.25"/>
                  <stop offset="100%" stop-color="#003399" stop-opacity="0.02"/>
                </linearGradient>
              </defs>

              <!-- Y-axis grid lines (unique integer ticks) -->
              <template v-for="tick in uniqueYTicks" :key="tick">
                <line
                  :x1="46" :y1="170 - (tick / maxHourlyVotes) * 160"
                  :x2="550" :y2="170 - (tick / maxHourlyVotes) * 160"
                  stroke="#003399" stroke-opacity="0.08" stroke-width="1"
                />
                <text
                  :x="40" :y="170 - (tick / maxHourlyVotes) * 160 + 4"
                  text-anchor="end" font-size="9" fill="#94a3b8"
                >{{ tick }}</text>
              </template>

              <!-- X-axis baseline -->
              <line x1="46" y1="170" x2="550" y2="170" stroke="#003399" stroke-opacity="0.15" stroke-width="1.5"/>

              <!-- Filled area under the line -->
              <polygon
                v-if="chartPoints.length > 0"
                :points="chartPoints.length === 1
                  ? `46,170 ${chartPoints[0].x},${chartPoints[0].y} 550,170`
                  : [`${chartPoints[0].x},170`, ...chartPoints.map(p => `${p.x},${p.y}`), `${chartPoints[chartPoints.length - 1].x},170`].join(' ')"
                fill="url(#areaGrad)"
              />

              <!-- Line -->
              <polyline
                v-if="chartPoints.length > 0"
                :points="chartPoints.length === 1
                  ? `46,170 ${chartPoints[0].x},${chartPoints[0].y} 550,170`
                  : chartPoints.map(p => `${p.x},${p.y}`).join(' ')"
                fill="none"
                stroke="#003399"
                stroke-width="2.5"
                stroke-linejoin="round"
                stroke-linecap="round"
              />

              <!-- Data point dots + labels -->
              <template v-for="p in chartPoints" :key="p.hour">
                <g :transform="`translate(${p.x}, ${p.y})`">
                  <!-- Outer glow ring -->
                  <circle v-if="p.votes > 0" r="7" fill="#003399" fill-opacity="0.12"/>
                  <!-- Dot -->
                  <circle r="4" :fill="p.votes > 0 ? '#003399' : '#cbd5e1'" stroke="white" stroke-width="1.5"/>
                  <!-- Vote count above dot -->
                  <text v-if="p.votes > 0" y="-10" text-anchor="middle" font-size="9" font-weight="bold" fill="#003399">
                    {{ p.votes }}
                  </text>
                </g>
                <!-- X-axis hour label -->
                <text
                  :x="p.x"
                  y="185"
                  text-anchor="middle"
                  font-size="8.5"
                  fill="#94a3b8"
                >{{ p.hour }}</text>
              </template>
            </svg>
          </div>
        </div>
      </div>

      <!-- Voter Participation (Custom Progress Ring representation) -->
      <div class="bg-white rounded-2xl shadow-lg border-2 border-[#003399]/20 p-8 flex flex-col items-center">
        <SectionHeader
          title="Voter Participation"
          :icon="Users"
          variant="compact"
          class="self-start w-full"
        />
        
        <div class="relative w-64 h-64 mt-4 flex items-center justify-center">
            <svg class="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                <!-- Background Circle (Not Voted) -->
                <circle 
                  cx="50" cy="50" r="40" 
                  fill="none" stroke="#E0F0FF" stroke-width="20" 
                />
                <!-- Foreground Circle (Voted) -->
                <circle 
                  cx="50" cy="50" r="40" 
                  fill="none" stroke="#003399" stroke-width="20"
                  :stroke-dasharray="2 * Math.PI * 40"
                  :stroke-dashoffset="2 * Math.PI * 40 * (1 - (totalVoters > 0 ? votedCount / totalVoters : 0))"
                  class="transition-all duration-1000 ease-out"
                />
            </svg>
            <div class="absolute inset-0 flex flex-col items-center justify-center">
                <span class="text-3xl font-bold text-[#003399]">{{ participationRate }}%</span>
                <span class="text-sm text-gray-500">Voted</span>
            </div>
        </div>

        <div class="mt-8 flex justify-center gap-6 w-full">
          <div class="flex items-center gap-2">
            <div class="w-4 h-4 rounded-full bg-[#003399]"></div>
            <span class="text-sm text-gray-600">Voted ({{ participationData[0]?.value || 0 }})</span>
          </div>
          <div class="flex items-center gap-2">
            <div class="w-4 h-4 rounded-full bg-[#E0F0FF]"></div>
            <span class="text-sm text-gray-600">Not Voted ({{ participationData[1]?.value || 0 }})</span>
          </div>
        </div>
      </div>
    </div>
    </template>
  </PageContainer>
</template>
