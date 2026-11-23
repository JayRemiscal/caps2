<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';
import { Users, UserCheck, UserX, GraduationCap, Award, CheckCircle2, Clock, XCircle, Vote, Vote as VoteIcon, TrendingUp, Calendar } from 'lucide-vue-next';
import StatsCard from './ui/stats-card.vue';
import SectionHeader from './ui/section-header.vue';
import PartyListDisplay from './PartyListDisplay.vue';
import Skeleton from './ui/skeleton.vue';
import { studentService } from '../services/studentService';
import { candidateService } from '../services/candidateService';
import { electionService } from '../services/electionService';
import { voteService } from '../services/voteService';

const students = ref<any[]>([]);
const candidates = ref<any[]>([]);
const positions = ref<string[]>([]);
const currentPhase = ref<'none' | 'pre-election' | 'voting' | 'post-election'>('none');
const isLoading = ref(true);

const loadData = async () => {
  try {
    // Load active students
    const allStudents = await studentService.getAll();
    students.value = allStudents.filter((s: any) => s.status === 'active');
  } catch (e) { console.error('Failed to load students:', e); }

  try {
    // Load candidates
    const allCandidates = await candidateService.getAllCandidates();
    candidates.value = allCandidates;
  } catch (e) { console.error('Failed to load candidates:', e); }

  try {
    // Load positions
    const dbPositions = await electionService.getPositions();
    positions.value = dbPositions.map(p => p.title).filter(Boolean);
  } catch (e) { console.error('Failed to load positions:', e); }

  try {
    // Determine current election phase
    const config = await electionService.getConfig();
    if (!config) { currentPhase.value = 'none'; isLoading.value = false; return; }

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

  onUnmounted(() => {
    window.removeEventListener('studentsUpdated', loadData);
    window.removeEventListener('candidatesUpdated', loadData);
    window.removeEventListener('votesUpdated', loadData);
    window.removeEventListener('positionsUpdated', loadData);
    window.removeEventListener('positionsChanged', loadData);
  });
});

const totalStudents = computed(() => students.value.length);
const activeStudents = computed(() => students.value.length);

const approvedCandidatesCount = computed(() => candidates.value.filter(c => c.status === 'approved').length);

const studentsWhoVoted = computed(() => students.value.filter(s => s.hasVoted).length);
const studentsNotVoted = computed(() => students.value.filter(s => !s.hasVoted).length);

const votingRate = computed(() => activeStudents.value > 0 ? Math.round((studentsWhoVoted.value / activeStudents.value) * 100) : 0);

const positionCounts = computed(() => {
  return positions.value.map(position => ({
    position,
    count: candidates.value.filter(c => c.position === position && c.status === 'approved').length
  }));
});
</script>

<template>
  <div class="p-2 sm:p-8">
    <div class="max-w-7xl mx-auto space-y-8">

      <!-- Skeleton loading state -->
      <template v-if="isLoading">
        <div class="space-y-3">
          <Skeleton height="2.5rem" width="40%" />
          <Skeleton height="1rem" width="60%" />
        </div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Skeleton v-for="i in 3" :key="i" height="7rem" />
        </div>
        <div class="space-y-3">
          <Skeleton height="2rem" width="30%" />
          <Skeleton height="4rem" :count="4" />
        </div>
      </template>

      <!-- Actual content -->
      <template v-else>

      <!-- Voting Statistics -->
      <div>
        <SectionHeader 
          title="Voting Statistics" 
          :icon="Vote"
          variant="compact"
        />

        <div class="dashboard-stats-grid grid grid-cols-3 gap-3 sm:gap-6">
          <StatsCard
            title="Total Voters"
            :value="activeStudents"
            :icon="Users"
            color="blue"
            :description="`${activeStudents === 1 ? 'Registered student' : 'Registered students'}`"
          />
          <StatsCard
            title="Ballots Cast"
            :value="studentsWhoVoted"
            :icon="UserCheck"
            color="green"
            :description="`${votingRate}% turnout`"
          />
          <StatsCard
            title="Yet to Vote"
            :value="studentsNotVoted"
            :icon="UserX"
            color="orange"
            :description="`${100 - votingRate}% remaining`"
          />
        </div>
      </div>

      <!-- Position Breakdown (Clean Divided List: No Nested Cards, No Artificial Limits) -->
      <div class="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        <div class="px-5 py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2 bg-gray-50/50">
          <div>
            <h3 class="font-bold text-gray-900 text-sm sm:text-base">Approved Candidates by Position</h3>
            <p class="text-xs text-gray-500 mt-0.5">Distribution across council offices</p>
          </div>
          <span class="text-xs bg-[#003399]/10 text-[#003399] font-bold px-2.5 py-1 rounded-full">
            {{ approvedCandidatesCount }} Total {{ approvedCandidatesCount === 1 ? 'Nominee' : 'Nominees' }}
          </span>
        </div>

        <div class="divide-y divide-gray-100">
          <div 
            v-for="(item, index) in positionCounts" 
            :key="`position-${item.position}-${index}`" 
            class="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-gray-50/70 transition-colors"
          >
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-sm font-semibold text-gray-800 leading-snug">{{ item.position }}</span>
                <span 
                  v-if="item.count > 1"
                  class="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full font-medium"
                >
                  Contested ({{ item.count }})
                </span>
                <span 
                  v-else-if="item.count === 1"
                  class="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full font-medium"
                >
                  Uncontested
                </span>
              </div>
            </div>

            <!-- Clean Count Pill (No limit, honest data) -->
            <div class="flex-shrink-0 text-right">
              <span 
                :class="[
                  'inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-bold text-sm font-mono border',
                  item.count > 0 
                    ? 'bg-blue-50 text-[#003399] border-blue-100' 
                    : 'bg-gray-50 text-gray-400 border-gray-200'
                ]"
              >
                <span>{{ item.count }}</span>
                <span class="text-[11px] font-normal" :class="item.count > 0 ? 'text-gray-500' : 'text-gray-400'">
                  {{ item.count === 1 ? 'candidate' : 'candidates' }}
                </span>
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- Party List Display -->
      <div>
        <SectionHeader 
          title="Party List Display" 
          :icon="Award"
          variant="compact"
        />
        <PartyListDisplay :showOnlyApproved="true" :candidates="candidates" />
      </div>
      </template>
    </div>
  </div>
</template>
