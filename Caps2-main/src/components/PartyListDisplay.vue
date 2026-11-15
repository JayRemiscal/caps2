<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from 'vue';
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

const props = withDefaults(defineProps<{
  showOnlyApproved?: boolean;
  hidePlatform?: boolean;
  previewMode?: boolean;
  candidates?: any[];
}>(), {
  showOnlyApproved: true,
});

const parties = ref<Party[]>([]);
const independentCandidates = ref<Candidate[]>([]);
const expandedParty = ref<string | null>(null);

const MOCK_PARTIES: Party[] = [];
const MOCK_INDEPENDENTS: Candidate[] = [];

const processCandidates = async (allCandidates: any[]) => {
  if (!allCandidates || allCandidates.length === 0) {
    parties.value = [];
    independentCandidates.value = [];
    return;
  }

  const normalized: Candidate[] = allCandidates.map((c: any) => ({
    id: c.id,
    studentId: c.studentId || c.student_id,
    fullName: c.fullName || c.full_name,
    gradeLevel: c.gradeLevel || c.grade_level,
    position: c.position || c.positionApplying || c.position_applying,
    partyAffiliation: c.partyAffiliation || c.party_affiliation,
    platform: c.platform || c.platformStatement || c.platform_statement || c.reasonForJoining || c.reason_for_joining,
    photoUrl: c.photoUrl || c.photo_url || c.photo,
    status: c.status,
    applicationDate: c.applicationDate || c.application_date || c.submittedDate || c.submitted_date || new Date().toISOString(),
  }));

  const isOnlyApproved = props.showOnlyApproved !== false;
  const filteredCandidates = isOnlyApproved
    ? normalized.filter(c => String(c.status || '').toLowerCase() === 'approved')
    : normalized.filter(c => String(c.status || '').toLowerCase() !== 'rejected');

  // Load approved parties to get the official party name order
  let approvedPartyNames: string[] = [];
  try {
    const dbParties = await partyService.getAllParties();
    approvedPartyNames = dbParties
      .filter(p => p.status === 'approved')
      .map(p => p.partyName);
  } catch {
    approvedPartyNames = [];
  }

  // Group candidates by party affiliation
  const partyMap = new Map<string, Candidate[]>();
  const indeps: Candidate[] = [];

  filteredCandidates.forEach(c => {
    const partyName = (c.partyAffiliation || '').trim();
    if (!partyName || partyName.toLowerCase() === 'independent') {
      indeps.push(c);
    } else {
      if (!partyMap.has(partyName)) partyMap.set(partyName, []);
      partyMap.get(partyName)!.push(c);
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

  // Add remaining parties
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
};

const loadParties = async () => {
  // If candidates were passed from parent, use them
  if (props.candidates && props.candidates.length > 0) {
    await processCandidates(props.candidates);
    return;
  }

  // Preview mode: use mock data only if populated
  if (props.previewMode && (MOCK_PARTIES.length > 0 || MOCK_INDEPENDENTS.length > 0)) {
    parties.value = MOCK_PARTIES;
    independentCandidates.value = MOCK_INDEPENDENTS;
    return;
  }

  try {
    // 1. Try candidates table
    let allCandidates = (await candidateService.getAllCandidates(true)) as any[];

    // 2. Fallback to candidacy_applications if candidates table is empty
    if (!allCandidates || allCandidates.length === 0) {
      try {
        const apps = await candidateService.getAllApplications(true);
        allCandidates = apps;
      } catch (err) {
        console.error('Failed to load fallback applications:', err);
      }
    }

    await processCandidates(allCandidates || []);
  } catch (error) {
    console.error('Failed to load parties:', error);
    parties.value = [];
    independentCandidates.value = [];
  }
};

watch(() => props.candidates, (newVal) => {
  if (newVal) {
    processCandidates(newVal);
  }
}, { deep: true });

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

    <!-- ── Independent Faction Card ── -->
    <div
      v-if="independentCandidates.length > 0"
      class="bg-white border-2 border-amber-300/60 overflow-hidden shadow-md hover:shadow-xl transition-all rounded-xl"
    >
      <!-- Independent Header -->
      <button
        @click="toggleParty('Independent')"
        class="w-full p-4 sm:p-6 flex items-center justify-between hover:bg-amber-50/50 transition-colors focus:outline-none gap-3"
      >
        <div class="flex items-center gap-3 sm:gap-4 flex-1 min-w-0">
          <div class="w-10 h-10 sm:w-12 sm:h-12 bg-gradient-to-br from-amber-500 to-amber-600 rounded-lg flex-shrink-0 flex items-center justify-center shadow-md">
            <User class="w-5 h-5 sm:w-6 sm:h-6 text-white" />
          </div>
          <div class="text-left min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <h3 class="text-base sm:text-xl font-bold text-amber-900 break-words">Independent</h3>
              <span class="text-[10px] font-bold px-2 py-0.5 bg-amber-100 text-amber-800 border border-amber-300 rounded-full">
                Non-Affiliated
              </span>
            </div>
            <p class="text-xs sm:text-sm text-gray-600 mt-0.5">
              {{ independentCandidates.length }} {{ independentCandidates.length === 1 ? 'candidate' : 'candidates' }}
              <span class="ml-1 text-amber-700 font-medium">• Individual Candidates</span>
            </p>
          </div>
        </div>
        <div class="flex items-center gap-2 flex-shrink-0">
          <span class="text-xs sm:text-sm text-gray-500 hidden sm:block">
            {{ expandedParty === 'Independent' ? 'Hide Candidates' : 'Show Candidates' }}
          </span>
          <ChevronUp v-if="expandedParty === 'Independent'" class="w-5 h-5 text-amber-700" />
          <ChevronDown v-else class="w-5 h-5 text-amber-700" />
        </div>
      </button>

      <!-- Independent Members List -->
      <div
        class="grid transition-all duration-500 ease-in-out"
        :style="{ gridTemplateRows: expandedParty === 'Independent' ? '1fr' : '0fr', opacity: expandedParty === 'Independent' ? 1 : 0 }"
      >
        <div class="overflow-hidden min-h-0">
          <div class="border-t-2 border-amber-200/60 bg-gradient-to-br from-amber-50/40 to-white p-6">
            <div class="mb-4">
              <h4 class="text-amber-900 font-bold flex items-center gap-2 mb-4">
                <User class="w-5 h-5 text-amber-600" />
                Independent Candidates ({{ independentCandidates.length }})
              </h4>
            </div>

            <!-- Sort members by position priority -->
            <div class="grid gap-4">
              <div
                v-for="member in sortMembers(independentCandidates)"
                :key="member.id"
                class="bg-white border-2 border-amber-200/60 rounded-lg p-4 hover:border-amber-400 transition-all shadow-xs"
              >
                <div class="flex items-start gap-3 sm:gap-4">
                  <!-- Photo -->
                  <div class="flex-shrink-0">
                    <img
                      v-if="member.photoUrl"
                      :src="member.photoUrl"
                      :alt="member.fullName"
                      class="w-12 h-12 sm:w-16 sm:h-16 rounded-lg object-cover border-2 border-amber-300"
                    />
                    <div v-else class="w-12 h-12 sm:w-16 sm:h-16 bg-gradient-to-br from-amber-400 to-amber-600 rounded-lg flex items-center justify-center">
                      <span class="text-white text-base sm:text-xl font-bold">
                        {{ member.fullName.charAt(0) }}
                      </span>
                    </div>
                  </div>

                  <!-- Member Info -->
                  <div class="flex-1 min-w-0 overflow-hidden">
                    <button
                      @click="toggleMember(member.id)"
                      class="w-full text-left focus:outline-none"
                    >
                      <div class="flex items-start justify-between gap-2">
                        <div class="min-w-0">
                          <h5 class="text-[#003399] font-bold text-sm sm:text-base break-words leading-snug">{{ member.fullName }}</h5>
                          <div class="flex items-center gap-2 mt-0.5">
                            <span class="text-xs font-semibold px-2 py-0.5 bg-blue-50 text-[#003399] rounded border border-blue-200">
                              {{ member.position }}
                            </span>
                            <span class="text-[10px] text-amber-800 font-medium px-1.5 py-0.5 bg-amber-50 rounded border border-amber-200">
                              Independent
                            </span>
                          </div>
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
                        <div class="mt-3 rounded-xl overflow-hidden border border-amber-200">
                          <div class="px-3 py-1.5 flex items-center gap-2 border-b border-amber-200/60 bg-amber-50/60">
                            <BookOpen class="w-3.5 h-3.5 text-amber-700 flex-shrink-0" />
                            <p class="text-[10px] text-amber-800 uppercase font-bold tracking-widest">Platform</p>
                          </div>
                          <div class="bg-amber-50/20 px-3 py-2.5">
                            <p class="text-sm text-gray-700 break-words leading-relaxed whitespace-pre-wrap">{{ member.platform }}</p>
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
</div>
</template>
