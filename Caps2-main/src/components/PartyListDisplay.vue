<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { Users, ChevronDown, ChevronUp, Award, User, BookOpen } from 'lucide-vue-next';
import { candidateService } from '../services/candidateService';
import { partyService } from '../services/partyService';

interface Candidate {
  id: string;
  studentId: string;
  fullName: string;
  gradeLevel: string;
  position: string;
  partyAffiliation?: string;
  platform?: string;
  photoUrl?: string;
  status: 'pending' | 'approved' | 'rejected';
  applicationDate: string;
}

interface Party {
  name: string;
  members: Candidate[];
  presidentCandidate?: Candidate;
}

const props = defineProps<{
  showOnlyApproved?: boolean;
  hidePlatform?: boolean;
}>();

const parties = ref<Party[]>([]);
const independentCandidates = ref<Candidate[]>([]);
const expandedParty = ref<string | null>(null);
const expandedIndependent = ref<string | null>(null);

const loadParties = async () => {
  try {
    // Load all candidates from Supabase
    const allCandidates = await candidateService.getAllCandidates();
    const candidates = props.showOnlyApproved
      ? allCandidates.filter(c => c.status === 'approved')
      : allCandidates.filter(c => c.status !== 'rejected');

    // Load approved parties to get the official party name order
    const dbParties = await partyService.getAllParties();
    const approvedPartyNames = dbParties
      .filter(p => p.status === 'approved')
      .map(p => p.partyName);

    // Group candidates by party affiliation
    const partyMap = new Map<string, Candidate[]>();
    const indeps: Candidate[] = [];

    candidates.forEach(c => {
      const key = c.partyAffiliation || 'Independent';
      if (key === 'Independent') {
        indeps.push(c as unknown as Candidate);
      } else {
        if (!partyMap.has(key)) partyMap.set(key, []);
        partyMap.get(key)!.push(c as unknown as Candidate);
      }
    });

    const partyList: Party[] = [];

    // Add approved parties first (in registration order)
    approvedPartyNames.forEach(name => {
      const members = partyMap.get(name);
      if (members && members.length > 0) {
        partyList.push({
          name,
          members,
          presidentCandidate: members.find(m => m.position === 'President'),
        });
        partyMap.delete(name);
      }
    });

    // Add remaining unapproved parties still with candidates
    partyMap.forEach((members, name) => {
      partyList.push({
        name,
        members,
        presidentCandidate: members.find(m => m.position === 'President'),
      });
    });

    partyList.sort((a, b) => b.members.length - a.members.length);
    parties.value = partyList;
    independentCandidates.value = indeps;
  } catch (error) {
    console.error('Failed to load parties:', error);
    parties.value = [];
  }
};

onMounted(() => {
  loadParties();
  window.addEventListener('candidatesUpdated', loadParties);
  window.addEventListener('partiesUpdated', loadParties);
});

onUnmounted(() => {
  window.removeEventListener('candidatesUpdated', loadParties);
  window.removeEventListener('partiesUpdated', loadParties);
});

const toggleParty = (partyName: string) => {
  expandedParty.value = expandedParty.value === partyName ? null : partyName;
};

const toggleIndependent = (candidateId: string) => {
  expandedIndependent.value = expandedIndependent.value === candidateId ? null : candidateId;
};

const getPositionBadgeColor = (position: string) => {
  const colors: { [key: string]: string } = {
    'President': 'bg-purple-500',
    'Vice President': 'bg-blue-500',
    'Secretary': 'bg-green-500',
    'Treasurer': 'bg-yellow-500',
    'Auditor': 'bg-orange-500',
    'P.R.O': 'bg-pink-500',
    'Grade 7 Representative': 'bg-indigo-500',
    'Grade 8 Representative': 'bg-cyan-500',
    'Grade 9 Representative': 'bg-teal-500',
    'Grade 10 Representative': 'bg-emerald-500',
    'Grade 11 Representative': 'bg-lime-500',
    'Grade 12 Representative': 'bg-amber-500',
  };
  return colors[position] || 'bg-gray-500';
};

const sortMembers = (members: Candidate[]) => {
  const positionOrder = [
    'President',
    'Vice President for Religious Affairs',
    'Vice President for Social Affairs',
    'Vice President for Records',
    'Vice President for Business and Finance',
    'Executive Director for Sports',
    'Executive Director for Literature, Music and Arts',
    'Executive Director of Publication',
  ];
  return [...members].sort((a, b) => {
    const ai = positionOrder.indexOf(a.position);
    const bi = positionOrder.indexOf(b.position);
    // Unknown positions go to the end; within same rank sort alphabetically
    if (ai === bi) return a.fullName.localeCompare(b.fullName);
    if (ai === -1) return 1;
    if (bi === -1) return -1;
    return ai - bi;
  });
};
</script>

<template>
  <div class="space-y-8 pb-4">
    <div v-if="parties.length === 0 && independentCandidates.length === 0" class="bg-gradient-to-br from-white to-[#F0F8FF] border-2 border-[#66CCFF]/30 p-8 rounded-xl shadow-md">
      <div class="text-center py-8">
      <Users class="w-16 h-16 text-gray-300 mx-auto mb-4" />
      <p class="text-gray-500 text-lg">No candidates or parties created yet</p>
      <p class="text-gray-400 text-sm mt-2">
        {{ showOnlyApproved 
          ? 'Parties will appear here once candidates are approved'
          : 'Presidential candidates can create parties during candidacy application' }}
      </p>
    </div>
  </div>

  <div v-else class="space-y-4">
    <div 
      v-for="party in parties" 
      :key="party.name"
      class="bg-white border-2 border-[#66CCFF]/30 overflow-hidden shadow-md hover:shadow-xl transition-all rounded-xl"
    >
      <!-- Party Header -->
      <button
        @click="toggleParty(party.name)"
        class="w-full p-4 sm:p-6 flex items-center justify-between hover:bg-[#F0F8FF] transition-colors focus:outline-none gap-3"
      >
        <div class="flex items-center gap-3 sm:gap-4 flex-1 min-w-0">
          <div class="w-10 h-10 sm:w-12 sm:h-12 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-lg flex-shrink-0 flex items-center justify-center shadow-md">
            <Users class="w-5 h-5 sm:w-6 sm:h-6 text-white" />
          </div>
          <div class="text-left min-w-0">
            <h3 class="text-base sm:text-xl font-bold text-[#003399] break-words">{{ party.name }}</h3>
            <p class="text-xs sm:text-sm text-gray-600">
              {{ party.members.length }} {{ party.members.length === 1 ? 'member' : 'members' }}
              <span v-if="party.presidentCandidate" class="ml-2 text-purple-600 font-semibold">
                • Led by {{ party.presidentCandidate.fullName }}
              </span>
            </p>
          </div>
        </div>
        <div class="flex items-center gap-2 flex-shrink-0">
          <span class="text-xs sm:text-sm text-gray-500 hidden sm:block">
            {{ expandedParty === party.name ? 'Hide Members' : 'Show Members' }}
          </span>
          <ChevronUp v-if="expandedParty === party.name" class="w-5 h-5 text-[#003399]" />
          <ChevronDown v-else class="w-5 h-5 text-[#003399]" />
        </div>
      </button>

      <!-- Party Members List -->
      <div class="grid transition-all duration-500 ease-in-out" :style="{ gridTemplateRows: expandedParty === party.name ? '1fr' : '0fr', opacity: expandedParty === party.name ? 1 : 0 }">
        <div class="overflow-hidden min-h-0">
          <div class="border-t-2 border-[#66CCFF]/30 bg-gradient-to-br from-[#F0F8FF] to-white p-6">
            <div class="mb-4">
              <h4 class="text-[#003399] font-bold flex items-center gap-2 mb-4">
            <Award class="w-5 h-5" />
            Party Members ({{ party.members.length }})
          </h4>
        </div>

        <!-- Sort members by position priority -->
        <div class="grid gap-4">
          <div
            v-for="member in sortMembers(party.members)"
            :key="member.id"
            class="bg-white border-2 border-[#66CCFF]/20 rounded-lg p-4 hover:border-[#003399] transition-all"
          >
            <div class="flex items-start gap-4">
              <!-- Photo -->
              <div class="flex-shrink-0">
                <img
                  v-if="member.photoUrl"
                  :src="member.photoUrl"
                  :alt="member.fullName"
                  class="w-16 h-16 rounded-lg object-cover border-2 border-[#66CCFF]"
                />
                <div v-else class="w-16 h-16 bg-gradient-to-br from-[#66CCFF] to-[#003399] rounded-lg flex items-center justify-center">
                  <span class="text-white text-xl font-bold">
                    {{ member.fullName.charAt(0) }}
                  </span>
                </div>
              </div>

              <!-- Member Info -->
              <div class="flex-1">
                <div class="flex items-start justify-between gap-2 mb-2 flex-wrap">
                  <div class="min-w-0">
                    <h5 class="text-[#003399] font-bold text-base sm:text-lg break-words">{{ member.fullName }}</h5>
                    <p class="text-gray-600 text-xs sm:text-sm">Student ID: {{ member.studentId }}</p>
                  </div>
                  <span :class="`${getPositionBadgeColor(member.position)} text-white text-xs px-2 sm:px-3 py-1 rounded-full font-semibold flex-shrink-0`">
                    {{ member.position }}
                  </span>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm mb-2">
                  <div>
                    <span class="text-gray-500">Grade Level:</span>
                    <span class="text-gray-700 font-semibold ml-2">{{ member.gradeLevel }}</span>
                  </div>
                  <div>
                    <span class="text-gray-500">Status:</span>
                    <span :class="['ml-2 font-semibold',
                      member.status === 'approved' ? 'text-green-600' :
                      member.status === 'pending' ? 'text-yellow-600' :
                      'text-red-600'
                    ]">
                      {{ member.status.charAt(0).toUpperCase() + member.status.slice(1) }}
                    </span>
                  </div>
                </div>

                <div v-if="!hidePlatform && member.platform" class="mt-2 p-3 bg-[#F0F8FF] rounded-lg border border-[#66CCFF]/30">
                  <p class="text-xs text-gray-500 uppercase font-semibold mb-1">Platform</p>
                  <p class="text-sm text-gray-700 line-clamp-2">{{ member.platform }}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
    </div>
  </div>

  <!-- Independent Candidates Section -->
    <div v-if="independentCandidates.length > 0" class="space-y-4 pt-4 border-t border-gray-100">
      <div class="flex items-center gap-2 mb-4">
        <div class="w-7 h-7 bg-[#003399]/10 rounded-lg flex items-center justify-center">
          <User class="w-4 h-4 text-[#003399]" />
        </div>
        <h3 class="text-[#003399] font-bold text-base">
          Independent Candidates
        </h3>
      </div>
    <div class="space-y-4">
      <div 
        v-for="candidate in sortMembers(independentCandidates)" 
        :key="candidate.id"
        class="bg-white border-2 border-[#66CCFF]/30 overflow-hidden shadow-md hover:shadow-xl transition-all rounded-xl"
      >
        <!-- Independent Header (Accordion Toggle) -->
        <button
          @click="toggleIndependent(candidate.id)"
          class="w-full p-4 sm:p-6 flex items-center justify-between hover:bg-[#F0F8FF] transition-colors focus:outline-none gap-3"
        >
          <div class="flex items-center gap-3 sm:gap-4 flex-1 min-w-0">
            <!-- Avatar -->
            <div class="flex-shrink-0">
              <img
                v-if="candidate.photoUrl"
                :src="candidate.photoUrl"
                :alt="candidate.fullName"
                class="w-10 h-10 sm:w-12 sm:h-12 rounded-lg object-cover border-2 border-[#66CCFF]"
              />
              <div v-else class="w-10 h-10 sm:w-12 sm:h-12 bg-gradient-to-br from-[#66CCFF] to-[#003399] rounded-lg flex items-center justify-center shadow-md">
                <span class="text-white text-lg font-bold">
                  {{ candidate.fullName.charAt(0) }}
                </span>
              </div>
            </div>
            
            <div class="text-left min-w-0">
              <h3 class="text-base sm:text-xl font-bold text-[#003399] break-words">{{ candidate.fullName }}</h3>
              <p class="text-xs sm:text-sm text-gray-600">
                Running for <span class="font-semibold text-[#003399]">{{ candidate.position }}</span>
              </p>
            </div>
          </div>
          <div class="flex items-center gap-2 flex-shrink-0">
            <span :class="['text-xs sm:text-sm font-semibold px-2 sm:px-3 py-1 rounded-full shadow-sm hidden sm:inline-block',
              candidate.status === 'approved' ? 'bg-green-100 text-green-700' :
              candidate.status === 'pending' ? 'bg-amber-100 text-amber-700' :
              'bg-red-100 text-red-700'
            ]">
              {{ candidate.status.charAt(0).toUpperCase() + candidate.status.slice(1) }}
            </span>
            <ChevronUp v-if="expandedIndependent === candidate.id" class="w-5 h-5 text-[#003399]" />
            <ChevronDown v-else class="w-5 h-5 text-[#003399]" />
          </div>
        </button>

        <!-- Independent Details List (Expanded Content) -->
        <div class="grid transition-all duration-500 ease-in-out" :style="{ gridTemplateRows: expandedIndependent === candidate.id ? '1fr' : '0fr', opacity: expandedIndependent === candidate.id ? 1 : 0 }">
          <div class="overflow-hidden min-h-0">
            <div class="border-t-2 border-[#66CCFF]/30 bg-gradient-to-br from-[#F0F8FF] to-white p-6">
              
              <div class="flex-1">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm mb-4">
                  <div>
                    <span class="text-gray-500">Student ID:</span>
                    <span class="text-gray-700 font-semibold ml-2">{{ candidate.studentId }}</span>
                  </div>
                  <div>
                    <span class="text-gray-500">Grade Level:</span>
                    <span class="text-gray-700 font-semibold ml-2">{{ candidate.gradeLevel }}</span>
                  </div>
                  <!-- Mobile status (visible only on small screens since it's hidden in the header) -->
                  <div class="sm:hidden">
                    <span class="text-gray-500">Status:</span>
                    <span :class="['ml-2 font-semibold',
                      candidate.status === 'approved' ? 'text-green-600' :
                      candidate.status === 'pending' ? 'text-yellow-600' :
                      'text-red-600'
                    ]">
                      {{ candidate.status.charAt(0).toUpperCase() + candidate.status.slice(1) }}
                    </span>
                  </div>
                </div>

                <div v-if="!hidePlatform && candidate.platform" class="mt-2 p-4 bg-white rounded-lg border border-[#66CCFF]/30 shadow-sm">
                  <p class="text-xs text-[#003399] uppercase font-bold mb-2 flex items-center gap-2">
                    <BookOpen class="w-4 h-4" /> Platform
                  </p>
                  <p class="text-sm text-gray-700 whitespace-pre-wrap">{{ candidate.platform }}</p>
                </div>
              </div>

            </div>
          </div>
        </div>
      </div>
      </div>
    </div>
  </div>
</template>
