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

const expandedIndependent = ref<string | null>(null);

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
  <div class="pld-root">
    <!-- Empty State -->
    <div v-if="parties.length === 0 && independentCandidates.length === 0" class="pld-empty">
      <div class="pld-empty-ico" aria-hidden="true">
        <Users />
      </div>
      <h3>No candidates or parties created yet</h3>
      <p>
        {{ showOnlyApproved
          ? 'Parties will appear here once candidates are approved'
          : 'Presidential candidates can create parties during candidacy application' }}
      </p>
    </div>

    <div v-else class="pld-stack">
      <!-- Official Party Cards -->
      <article
        v-for="party in parties"
        :key="party.name"
        class="pld-card"
      >
        <button
          type="button"
          @click="toggleParty(party.name)"
          :aria-expanded="expandedParty === party.name"
          class="pld-card-head"
        >
          <div class="pld-head-left">
            <span class="pld-ico pld-ico--blue" aria-hidden="true">
              <Users />
            </span>
            <div class="pld-head-copy">
              <h3>{{ party.name }}</h3>
              <div class="pld-head-meta">
                <span class="pld-pill pld-pill--blue pld-num">
                  {{ party.members.length }} {{ party.members.length === 1 ? 'member' : 'members' }}
                </span>
                <span v-if="party.presidentCandidate" class="pld-lead-text">
                  Led by <strong>{{ party.presidentCandidate.fullName }}</strong>
                </span>
              </div>
            </div>
          </div>

          <div class="pld-head-right">
            <span class="pld-toggle-label">
              {{ expandedParty === party.name ? 'Hide Members' : 'Show Members' }}
            </span>
            <span class="pld-chevron-wrap" aria-hidden="true">
              <ChevronUp v-if="expandedParty === party.name" />
              <ChevronDown v-else />
            </span>
          </div>
        </button>

        <!-- Accordion Content -->
        <div
          class="pld-collapse"
          :class="{ 'pld-collapse--open': expandedParty === party.name }"
        >
          <div class="pld-collapse-inner">
            <div class="pld-panel">
              <div class="pld-panel-title">
                <Award aria-hidden="true" />
                <span>Party Members (<span class="pld-num">{{ party.members.length }}</span>)</span>
              </div>

              <div class="pld-member-list">
                <div
                  v-for="member in sortMembers(party.members)"
                  :key="member.id"
                  class="pld-member-card"
                >
                  <div class="pld-member-row">
                    <div class="pld-avatar">
                      <img
                        v-if="member.photoUrl"
                        :src="member.photoUrl"
                        :alt="member.fullName"
                      />
                      <span v-else>{{ member.fullName.charAt(0) }}</span>
                    </div>

                    <div class="pld-member-main">
                      <button
                        type="button"
                        @click="toggleMember(member.id)"
                        :aria-expanded="expandedMember === member.id"
                        class="pld-member-trigger"
                      >
                        <div class="pld-member-top">
                          <div class="pld-member-title-wrap">
                            <h5>{{ member.fullName }}</h5>
                            <div class="pld-member-sub">
                              <span class="pld-pill pld-pill--blue">{{ member.position }}</span>
                              <span class="pld-meta-text pld-num">ID: {{ member.studentId }}</span>
                              <span class="pld-dot-sep" aria-hidden="true">•</span>
                              <span class="pld-meta-text">{{ member.gradeLevel }}</span>
                            </div>
                          </div>
                          <ChevronDown
                            v-if="!hidePlatform && member.platform"
                            :class="['pld-member-chev', { 'pld-member-chev--open': expandedMember === member.id }]"
                            aria-hidden="true"
                          />
                        </div>
                      </button>

                      <!-- Platform Expandable Drawer -->
                      <div
                        v-if="!hidePlatform && member.platform"
                        class="pld-collapse"
                        :class="{ 'pld-collapse--open': expandedMember === member.id }"
                      >
                        <div class="pld-collapse-inner">
                          <div class="pld-platform-box">
                            <div class="pld-platform-head">
                              <BookOpen aria-hidden="true" />
                              <span>Platform</span>
                            </div>
                            <div class="pld-platform-body">
                              <p>{{ member.platform }}</p>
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
      </article>

      <!-- Independent Faction Card -->
      <article
        v-if="independentCandidates.length > 0"
        class="pld-card pld-card--gold"
      >
        <button
          type="button"
          @click="toggleParty('Independent')"
          :aria-expanded="expandedParty === 'Independent'"
          class="pld-card-head pld-card-head--amber"
        >
          <div class="pld-head-left">
            <span class="pld-ico pld-ico--gold" aria-hidden="true">
              <User />
            </span>
            <div class="pld-head-copy">
              <h3>Independent</h3>
              <div class="pld-head-meta">
                <span class="pld-pill pld-pill--amber pld-num">
                  {{ independentCandidates.length }} {{ independentCandidates.length === 1 ? 'candidate' : 'candidates' }}
                </span>
                <span class="pld-lead-text">Individual Candidates</span>
              </div>
            </div>
          </div>

          <div class="pld-head-right">
            <span class="pld-toggle-label">
              {{ expandedParty === 'Independent' ? 'Hide Candidates' : 'Show Candidates' }}
            </span>
            <span class="pld-chevron-wrap pld-chevron-wrap--amber" aria-hidden="true">
              <ChevronUp v-if="expandedParty === 'Independent'" />
              <ChevronDown v-else />
            </span>
          </div>
        </button>

        <div
          class="pld-collapse"
          :class="{ 'pld-collapse--open': expandedParty === 'Independent' }"
        >
          <div class="pld-collapse-inner">
            <div class="pld-panel pld-panel--amber">
              <div class="pld-panel-title pld-panel-title--amber">
                <User aria-hidden="true" />
                <span>Independent Candidates (<span class="pld-num">{{ independentCandidates.length }}</span>)</span>
              </div>

              <div class="pld-member-list">
                <div
                  v-for="member in sortMembers(independentCandidates)"
                  :key="member.id"
                  class="pld-member-card"
                >
                  <div class="pld-member-row">
                    <div class="pld-avatar pld-avatar--gold">
                      <img
                        v-if="member.photoUrl"
                        :src="member.photoUrl"
                        :alt="member.fullName"
                      />
                      <span v-else>{{ member.fullName.charAt(0) }}</span>
                    </div>

                    <div class="pld-member-main">
                      <button
                        type="button"
                        @click="toggleMember(member.id)"
                        :aria-expanded="expandedMember === member.id"
                        class="pld-member-trigger"
                      >
                        <div class="pld-member-top">
                          <div class="pld-member-title-wrap">
                            <h5>{{ member.fullName }}</h5>
                            <div class="pld-member-sub">
                              <span class="pld-pill pld-pill--blue">{{ member.position }}</span>
                              <span class="pld-pill pld-pill--amber">Independent</span>
                              <span class="pld-meta-text pld-num">ID: {{ member.studentId }}</span>
                              <span class="pld-dot-sep" aria-hidden="true">•</span>
                              <span class="pld-meta-text">{{ member.gradeLevel }}</span>
                            </div>
                          </div>
                          <ChevronDown
                            v-if="!hidePlatform && member.platform"
                            :class="['pld-member-chev', { 'pld-member-chev--open': expandedMember === member.id }]"
                            aria-hidden="true"
                          />
                        </div>
                      </button>

                      <!-- Platform Expandable Drawer -->
                      <div
                        v-if="!hidePlatform && member.platform"
                        class="pld-collapse"
                        :class="{ 'pld-collapse--open': expandedMember === member.id }"
                      >
                        <div class="pld-collapse-inner">
                          <div class="pld-platform-box pld-platform-box--amber">
                            <div class="pld-platform-head pld-platform-head--amber">
                              <BookOpen aria-hidden="true" />
                              <span>Platform</span>
                            </div>
                            <div class="pld-platform-body">
                              <p>{{ member.platform }}</p>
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
      </article>
    </div>
  </div>
</template>

<style scoped>
.pld-root {
  --fg: #0f1b3d;
  --muted: #475569;
  --line: #d5deee;
  --soft: #eef4ff;
  --brand: #1d4ed8;
  --brand-h: #1741b8;
  --gold: #f5b700;
  --head: "Outfit", "Segoe UI", system-ui, sans-serif;
  --body: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-family: var(--body);
  color: var(--fg);
}

.pld-num {
  font-variant-numeric: tabular-nums;
}

.pld-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* Empty State */
.pld-empty {
  padding: 40px 20px;
  border-radius: 18px;
  background: #f8fafc;
  border: 1px solid var(--line);
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.pld-empty-ico {
  width: 52px;
  height: 52px;
  border-radius: 15px;
  background: var(--soft);
  color: var(--brand);
  display: grid;
  place-items: center;
  margin-bottom: 4px;
}

.pld-empty-ico svg {
  width: 24px;
  height: 24px;
}

.pld-empty h3 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.05rem;
  font-weight: 700;
  color: var(--fg);
}

.pld-empty p {
  margin: 0;
  font-size: 0.85rem;
  color: var(--muted);
}

/* Party Card */
.pld-card {
  background: #ffffff;
  border: 1px solid var(--line);
  border-radius: 18px;
  overflow: hidden;
  box-shadow: 0 8px 22px rgba(15, 27, 61, 0.04);
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.pld-card:hover {
  border-color: #b7c9ee;
  box-shadow: 0 12px 28px rgba(29, 78, 216, 0.08);
}

.pld-card--gold {
  border-color: #fde68a;
}

.pld-card--gold:hover {
  border-color: #f5b700;
}

.pld-card-head {
  width: 100%;
  padding: 16px 20px;
  border: 0;
  background: #ffffff;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.16s ease;
}

.pld-card-head:hover {
  background: var(--soft);
}

.pld-card-head--amber:hover {
  background: #fffbeb;
}

.pld-head-left {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
  flex: 1;
}

.pld-ico {
  width: 44px;
  height: 44px;
  border-radius: 13px;
  display: grid;
  place-items: center;
  flex: none;
}

.pld-ico svg {
  width: 21px;
  height: 21px;
}

.pld-ico--blue {
  background: var(--soft);
  border: 1px solid #c7d9f8;
  color: var(--brand);
}

.pld-ico--gold {
  background: var(--gold);
  color: #1a1300;
}

.pld-head-copy {
  min-width: 0;
  flex: 1;
}

.pld-head-copy h3 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.08rem;
  font-weight: 700;
  color: var(--fg);
  line-height: 1.2;
}

.pld-head-meta {
  margin-top: 5px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.pld-lead-text {
  font-size: 0.8rem;
  color: var(--muted);
}

.pld-lead-text strong {
  color: var(--brand);
  font-weight: 600;
}

.pld-head-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
}

.pld-toggle-label {
  display: none;
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--muted);
}

@media (min-width: 640px) {
  .pld-toggle-label {
    display: inline;
  }
}

.pld-chevron-wrap {
  width: 32px;
  height: 32px;
  border-radius: 999px;
  background: var(--soft);
  color: var(--brand);
  display: grid;
  place-items: center;
}

.pld-chevron-wrap--amber {
  background: #fef3c7;
  color: #92400e;
}

.pld-chevron-wrap svg {
  width: 17px;
  height: 17px;
}

/* Collapse animation */
.pld-collapse {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition: grid-template-rows 0.35s ease, opacity 0.28s ease;
}

.pld-collapse--open {
  grid-template-rows: 1fr;
  opacity: 1;
}

.pld-collapse-inner {
  overflow: hidden;
  min-height: 0;
}

.pld-panel {
  border-top: 1px solid var(--line);
  background: #f8fafc;
  padding: 16px 20px;
}

.pld-panel--amber {
  border-top-color: #fde68a;
  background: #fffdf5;
}

.pld-panel-title {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 12px;
  font-family: var(--head);
  font-size: 0.92rem;
  font-weight: 700;
  color: var(--fg);
}

.pld-panel-title svg {
  width: 16px;
  height: 16px;
  color: var(--brand);
}

.pld-panel-title--amber svg {
  color: #b45309;
}

.pld-member-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.pld-member-card {
  background: #ffffff;
  border: 1px solid var(--line);
  border-radius: 15px;
  padding: 13px 15px;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

.pld-member-card:hover {
  border-color: #93c5fd;
  box-shadow: 0 6px 16px rgba(15, 27, 61, 0.04);
}

.pld-member-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.pld-avatar {
  width: 48px;
  height: 48px;
  border-radius: 13px;
  background: var(--brand);
  color: #ffffff;
  font-family: var(--head);
  font-size: 1.08rem;
  font-weight: 700;
  display: grid;
  place-items: center;
  overflow: hidden;
  border: 1.5px solid #c7d9f8;
  flex: none;
}

.pld-avatar--gold {
  background: var(--gold);
  color: #1a1300;
  border-color: #fde68a;
}

.pld-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.pld-member-main {
  min-width: 0;
  flex: 1;
}

.pld-member-trigger {
  width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  text-align: left;
  cursor: pointer;
}

.pld-member-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.pld-member-title-wrap {
  min-width: 0;
}

.pld-member-title-wrap h5 {
  margin: 0;
  font-family: var(--head);
  font-size: 0.96rem;
  font-weight: 700;
  color: var(--fg);
  line-height: 1.25;
}

.pld-member-sub {
  margin-top: 5px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.pld-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 700;
  border: 1px solid;
  white-space: nowrap;
}

.pld-pill--blue {
  background: var(--soft);
  border-color: #c7d9f8;
  color: var(--brand);
}

.pld-pill--amber {
  background: #fef3c7;
  border-color: #fde68a;
  color: #92400e;
}

.pld-meta-text {
  font-size: 0.76rem;
  color: var(--muted);
}

.pld-dot-sep {
  font-size: 0.76rem;
  color: #94a3b8;
}

.pld-member-chev {
  width: 17px;
  height: 17px;
  color: var(--brand);
  flex: none;
  margin-top: 2px;
  transition: transform 0.25s ease;
}

.pld-member-chev--open {
  transform: rotate(180deg);
}

/* Platform Box */
.pld-platform-box {
  margin-top: 11px;
  border-radius: 12px;
  border: 1px solid #c7d9f8;
  overflow: hidden;
}

.pld-platform-box--amber {
  border-color: #fde68a;
}

.pld-platform-head {
  padding: 7px 12px;
  background: var(--soft);
  border-bottom: 1px solid #c7d9f8;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--brand);
}

.pld-platform-head--amber {
  background: #fffbeb;
  border-bottom-color: #fde68a;
  color: #92400e;
}

.pld-platform-head svg {
  width: 13px;
  height: 13px;
  flex: none;
}

.pld-platform-body {
  padding: 10px 12px;
  background: #ffffff;
}

.pld-platform-body p {
  margin: 0;
  font-size: 0.84rem;
  line-height: 1.55;
  color: #334155;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
