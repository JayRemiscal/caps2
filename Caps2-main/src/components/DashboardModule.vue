<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';
import { Users, UserCheck, UserX, GraduationCap, Award, CheckCircle2, Clock, XCircle, Vote, Vote as VoteIcon, TrendingUp, Calendar } from 'lucide-vue-next';
import PageHeader from './ui/page-header.vue';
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
      <!-- Header -->
      <PageHeader
        title="Election Dashboard"
        description="Overview of Student Council Election System • Academic Year 2026-2027 • Mindanao Mission Academy"
        :icon="TrendingUp"
      />

      <!-- Voting Statistics -->
      <div>
        <SectionHeader 
          title="Voting Statistics" 
          :icon="Vote"
          variant="compact"
        />
        <div class="grid grid-cols-3 gap-2 sm:gap-6">
          <StatsCard
            title="Total Voters"
            :value="activeStudents"
            :icon="Users"
            color="blue"
            :description="`${activeStudents === 1 ? 'Registered student' : 'Registered students'}`"
          />
          <StatsCard
            title="Voted"
            :value="studentsWhoVoted"
            :icon="UserCheck"
            color="green"
            :description="`${votingRate}% turnout`"
          />
          <StatsCard
            title="Not Voted Yet"
            :value="studentsNotVoted"
            :icon="UserX"
            color="red"
            :description="`${100 - votingRate}% remaining`"
          />
        </div>
      </div>

      <!-- Position Breakdown -->
      <div class="bg-white rounded-2xl shadow-lg border-2 border-[#003399]/20 p-6 sm:p-8">
        <SectionHeader 
          title="Approved Candidates by Position" 
          :icon="Award"
          variant="compact"
        />
        <div class="space-y-4">
          <div v-for="(item, index) in positionCounts" :key="`position-${item.position}-${index}`" class="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow group">
            <div class="flex justify-between items-start mb-3 gap-4">
              <!-- Position Title -->
              <div class="flex-1">
                <h4 class="text-gray-900 font-bold text-sm sm:text-base leading-snug group-hover:text-[#003399] transition-colors">
                  {{ item.position }}
                </h4>
              </div>
              <!-- Count Badge -->
              <div class="flex-shrink-0 text-right">
                <span class="text-sm sm:text-base font-extrabold" :class="item.count === 0 ? 'text-gray-400' : 'text-[#003399]'">{{ item.count }}</span>
              </div>
            </div>
            
            <!-- Progress Bar -->
            <div class="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
              <div 
                class="h-full rounded-full transition-all duration-700 ease-out"
                :class="item.count === 0 ? 'bg-transparent' : 'bg-gradient-to-r from-[#003399] to-[#3377ff]'"
                :style="{ width: `${item.count > 0 ? Math.min((item.count / 5) * 100, 100) : 0}%` }"
              ></div>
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
        <PartyListDisplay :showOnlyApproved="false" :previewMode="true" />
      </div>
      </template>
    </div>
  </div>
</template>
