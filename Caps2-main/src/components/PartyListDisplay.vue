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
  previewMode?: boolean;
}>();

const parties = ref<Party[]>([]);
const independentCandidates = ref<Candidate[]>([]);
const expandedParty = ref<string | null>(null);
const expandedIndependent = ref<string | null>(null);

const MOCK_PARTIES: Party[] = [
  {
    name: 'Alay Puso',
    presidentCandidate: {
      id: 'm1', studentId: '2024-0001', fullName: 'Maria Santos',
      gradeLevel: 'Grade 12', position: 'President',
      partyAffiliation: 'Alay Puso',
      platform: 'Strengthen student welfare programs, improve school facilities, and foster a culture of academic excellence and community service.',
      status: 'approved', applicationDate: '2024-01-15',
    },
    members: [
      { id: 'm1', studentId: '2024-0001', fullName: 'Maria Santos', gradeLevel: 'Grade 12', position: 'President', partyAffiliation: 'Alay Puso', platform: 'Strengthen student welfare programs, improve school facilities, and foster a culture of academic excellence and community service.', status: 'approved', applicationDate: '2024-01-15' },
      { id: 'm2', studentId: '2024-0002', fullName: 'John Cruz', gradeLevel: 'Grade 11', position: 'Vice President for Religious Affairs', partyAffiliation: 'Alay Puso', platform: 'Promote spiritual growth and faith-based activities for every student in the academy.', status: 'approved', applicationDate: '2024-01-15' },
      { id: 'm3', studentId: '2024-0003', fullName: 'Ana Reyes', gradeLevel: 'Grade 12', position: 'Vice President for Social Affairs', partyAffiliation: 'Alay Puso', platform: 'Create inclusive events that celebrate diversity and build a stronger school community.', status: 'approved', applicationDate: '2024-01-15' },
      { id: 'm4', studentId: '2024-0004', fullName: 'Carlos Mendoza', gradeLevel: 'Grade 11', position: 'Vice President for Records', partyAffiliation: 'Alay Puso', platform: 'Ensure accurate and transparent record-keeping for all student council activities.', status: 'approved', applicationDate: '2024-01-15' },
      { id: 'm5', studentId: '2024-0005', fullName: 'Sophia Tan', gradeLevel: 'Grade 10', position: 'Vice President for Business and Finance', partyAffiliation: 'Alay Puso', platform: 'Maximize budget utilization for student programs and extracurricular activities.', status: 'approved', applicationDate: '2024-01-15' },
      { id: 'm6', studentId: '2024-0006', fullName: 'Luis Garcia', gradeLevel: 'Grade 11', position: 'Executive Director for Sports', partyAffiliation: 'Alay Puso', platform: 'Expand intramural sports and fitness programs accessible to all grade levels.', status: 'approved', applicationDate: '2024-01-15' },
    ],
  },
  {
    name: 'Bagong Ligaya',
    presidentCandidate: {
      id: 'b1', studentId: '2024-0010', fullName: 'David Lee',
      gradeLevel: 'Grade 12', position: 'President',
      partyAffiliation: 'Bagong Ligaya',
      platform: 'Champion student rights, modernize school communication, and advocate for a greener, more sustainable campus.',
      status: 'approved', applicationDate: '2024-01-16',
    },
    members: [
      { id: 'b1', studentId: '2024-0010', fullName: 'David Lee', gradeLevel: 'Grade 12', position: 'President', partyAffiliation: 'Bagong Ligaya', platform: 'Champion student rights, modernize school communication, and advocate for a greener, more sustainable campus.', status: 'approved', applicationDate: '2024-01-16' },
      { id: 'b2', studentId: '2024-0011', fullName: 'Sofia Gomez', gradeLevel: 'Grade 11', position: 'Vice President for Religious Affairs', partyAffiliation: 'Bagong Ligaya', platform: 'Organize interfaith dialogues and spiritual retreats to unite students in faith.', status: 'approved', applicationDate: '2024-01-16' },
      { id: 'b3', studentId: '2024-0012', fullName: 'James Torres', gradeLevel: 'Grade 12', position: 'Executive Director for Sports', partyAffiliation: 'Bagong Ligaya', platform: 'Build a competitive sports culture while keeping health and fun as top priorities.', status: 'approved', applicationDate: '2024-01-16' },
      { id: 'b4', studentId: '2024-0013', fullName: 'Patricia Lim', gradeLevel: 'Grade 10', position: 'Executive Director for Literature, Music and Arts', partyAffiliation: 'Bagong Ligaya', platform: 'Establish art exhibitions, open mic nights, and creative writing workshops schoolwide.', status: 'approved', applicationDate: '2024-01-16' },
    ],
  },
];

const MOCK_INDEPENDENTS: Candidate[] = [
  { id: 'i1', studentId: '2024-0020', fullName: 'Elena Villanueva', gradeLevel: 'Grade 11', position: 'Vice President for Business and Finance', platform: 'Transparent budgeting and student-driven fund allocation for school events.', status: 'approved', applicationDate: '2024-01-17' },
];

const loadParties = async () => {
  // Preview mode: use mock data instead of Supabase
  if (props.previewMode) {
    parties.value = MOCK_PARTIES;
    independentCandidates.value = MOCK_INDEPENDENTS;
    return;
  }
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

// Per-member platform expansion
const expandedMember = ref<string | null>(null);
const toggleMember = (id: string) => {
  expandedMember.value = expandedMember.value === id ? null : id;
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
            <div class="flex items-start gap-3 sm:gap-4">
              <!-- Photo -->
              <div class="flex-shrink-0">
                <img
                  v-if="member.photoUrl"
                  :src="member.photoUrl"
                  :alt="member.fullName"
                  class="w-12 h-12 sm:w-16 sm:h-16 rounded-lg object-cover border-2 border-[#66CCFF]"
                />
                <div v-else class="w-12 h-12 sm:w-16 sm:h-16 bg-gradient-to-br from-[#66CCFF] to-[#003399] rounded-lg flex items-center justify-center">
                  <span class="text-white text-base sm:text-xl font-bold">
                    {{ member.fullName.charAt(0) }}
                  </span>
                </div>
              </div>

              <!-- Member Info -->
              <div class="flex-1 min-w-0 overflow-hidden">
                <!-- Clickable header row -->
                <button
                  @click="toggleMember(member.id)"
                  class="w-full text-left focus:outline-none"
                >
                  <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                      <h5 class="text-[#003399] font-bold text-sm sm:text-base break-words leading-snug">{{ member.fullName }}</h5>
                      <p class="text-gray-500 text-xs mt-0.5">{{ member.position }}</p>
                    </div>
                    <ChevronDown
                      :class="['w-4 h-4 text-[#003399] flex-shrink-0 mt-1 transition-transform duration-300', expandedMember === member.id ? 'rotate-180' : '']"
                    />
                  </div>
                  <div class="flex items-center gap-3 mt-1 text-xs text-gray-500">
                    <span>ID: {{ member.studentId }}</span>
                    <span>•</span>
                    <span>{{ member.gradeLevel }}</span>
                  </div>
                </button>

                <!-- Platform dropdown -->
                <div
                  v-if="!hidePlatform && member.platform"
                  class="grid transition-all duration-300 ease-in-out"
                  :style="{ gridTemplateRows: expandedMember === member.id ? '1fr' : '0fr', opacity: expandedMember === member.id ? 1 : 0 }"
                >
                  <div class="overflow-hidden min-h-0">
                    <div class="mt-3 rounded-xl overflow-hidden border border-[#66CCFF]/40">
                      <div class="px-3 py-1.5 flex items-center gap-2 border-b border-[#66CCFF]/30 bg-[#F0F8FF]">
                        <svg xmlns="http://www.w3.org/2000/svg" class="w-3 h-3 text-[#003399] flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                        <p class="text-[10px] text-[#003399] uppercase font-bold tracking-widest">Platform</p>
                      </div>
                      <div class="bg-[#F8FBFF] px-3 py-2.5">
                        <p class="text-sm text-gray-700 break-words leading-relaxed">{{ member.platform }}</p>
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
        class="bg-white border-2 border-[#66CCFF]/20 rounded-lg p-4 hover:border-[#003399] transition-all"
      >
        <div class="flex items-start gap-3 sm:gap-4">
          <!-- Photo -->
          <div class="flex-shrink-0">
            <img
              v-if="candidate.photoUrl"
              :src="candidate.photoUrl"
              :alt="candidate.fullName"
              class="w-12 h-12 sm:w-16 sm:h-16 rounded-lg object-cover border-2 border-[#66CCFF]"
            />
            <div v-else class="w-12 h-12 sm:w-16 sm:h-16 bg-gradient-to-br from-[#66CCFF] to-[#003399] rounded-lg flex items-center justify-center">
              <span class="text-white text-base sm:text-xl font-bold">
                {{ candidate.fullName.charAt(0) }}
              </span>
            </div>
          </div>

          <!-- Candidate Info -->
          <div class="flex-1 min-w-0 overflow-hidden">
            <!-- Clickable header row -->
            <button
              @click="toggleMember(candidate.id)"
              class="w-full text-left focus:outline-none"
            >
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <h5 class="text-[#003399] font-bold text-sm sm:text-base break-words leading-snug">{{ candidate.fullName }}</h5>
                  <p class="text-gray-500 text-xs mt-0.5">{{ candidate.position }}</p>
                </div>
                <ChevronDown
                  :class="['w-4 h-4 text-[#003399] flex-shrink-0 mt-1 transition-transform duration-300', expandedMember === candidate.id ? 'rotate-180' : '']"
                />
              </div>
              <div class="flex items-center gap-3 mt-1 text-xs text-gray-500">
                <span>ID: {{ candidate.studentId }}</span>
                <span>•</span>
                <span>{{ candidate.gradeLevel }}</span>
              </div>
            </button>

            <!-- Platform dropdown -->
            <div
              v-if="!hidePlatform && candidate.platform"
              class="grid transition-all duration-300 ease-in-out"
              :style="{ gridTemplateRows: expandedMember === candidate.id ? '1fr' : '0fr', opacity: expandedMember === candidate.id ? 1 : 0 }"
            >
              <div class="overflow-hidden min-h-0">
                <div class="mt-3 rounded-xl overflow-hidden border border-[#66CCFF]/40">
                  <div class="px-3 py-1.5 flex items-center gap-2 border-b border-[#66CCFF]/30 bg-[#F0F8FF]">
                    <svg xmlns="http://www.w3.org/2000/svg" class="w-3 h-3 text-[#003399] flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                    <p class="text-[10px] text-[#003399] uppercase font-bold tracking-widest">Platform</p>
                  </div>
                  <div class="bg-[#F8FBFF] px-3 py-2.5">
                    <p class="text-sm text-gray-700 break-words leading-relaxed">{{ candidate.platform }}</p>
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
</template>
