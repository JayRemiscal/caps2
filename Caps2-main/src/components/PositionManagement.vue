<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { Plus, Edit, Trash2, Users, Info, Award } from 'lucide-vue-next';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { electionService } from '../services/electionService';
import { candidateService } from '../services/candidateService';
import Skeleton from './ui/skeleton.vue';

interface Position {
  id: string;
  title: string;
  description: string;
  candidateCount: number;
}

const props = withDefaults(defineProps<{
  userRole?: 'admin' | 'teacher' | 'principal';
}>(), {
  userRole: 'admin',
});

const isPrincipal = props.userRole === 'principal';
const isLoading = ref(true);
const positions = ref<Position[]>([]);
const showAddDialog = ref(false);
const editingPosition = ref<Position | null>(null);
const formData = ref({
  title: '',
  description: ''
});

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

// Save positions to Supabase
const savePositions = async (updatedPositions: Position[]) => {
  await electionService.savePositions(updatedPositions.map((p, i) => ({ id: p.id, title: p.title, displayOrder: i })));
  positions.value = updatedPositions;
  window.dispatchEvent(new Event('positionsChanged'));
};

// Handle add position
const handleAddPosition = async () => {
  if (!formData.value.title.trim() || !formData.value.description.trim()) {
    alert('Please fill in all fields');
    return;
  }

  const newPosition: Position = {
    id: Date.now().toString(),
    title: formData.value.title,
    description: formData.value.description,
    candidateCount: 0
  };

  try {
    await savePositions([...positions.value, newPosition]);
    window.dispatchEvent(new Event('positionsUpdated'));
    formData.value = { title: '', description: '' };
    showAddDialog.value = false;
    alert('Position added successfully');
  } catch (err) {
    alert('Failed to add position');
  }
};

// Handle edit position
const handleEditPosition = async () => {
  if (!editingPosition.value || !formData.value.title.trim() || !formData.value.description.trim()) {
    alert('Please fill in all fields');
    return;
  }

  const updatedPositions = positions.value.map(p =>
    p.id === editingPosition.value!.id
      ? { ...p, title: formData.value.title, description: formData.value.description }
      : p
  );

  try {
    await savePositions(updatedPositions);
    window.dispatchEvent(new Event('positionsUpdated'));
    formData.value = { title: '', description: '' };
    editingPosition.value = null;
    alert('Position updated successfully');
  } catch (err) {
    alert('Failed to update position');
  }
};

// Handle delete position
const handleDeletePosition = async (id: string) => {
  const position = positions.value.find(p => p.id === id);
  if (position && position.candidateCount > 0) {
    alert('Cannot delete position with existing candidates');
    return;
  }

  const updatedPositions = positions.value.filter(p => p.id !== id);
  try {
    await savePositions(updatedPositions);
    window.dispatchEvent(new Event('positionsUpdated'));
    alert('Position deleted successfully');
  } catch (err) {
    alert('Failed to delete position');
  }
};

// Open edit dialog
const openEditDialog = (position: Position) => {
  editingPosition.value = position;
  formData.value = {
    title: position.title,
    description: position.description
  };
};
</script>

<template>
  <div class="p-3 sm:p-6 lg:p-8">
    <div class="w-full max-w-7xl mx-auto space-y-4">

      <!-- Skeleton loading state -->
      <div v-if="isLoading" class="bg-white border border-slate-200 p-6 sm:p-8 shadow-xs rounded-2xl space-y-4">
        <div class="flex items-center gap-4">
          <Skeleton height="2.5rem" width="2.5rem" />
          <div class="flex-1 space-y-2">
            <Skeleton height="1.5rem" width="30%" />
            <Skeleton height="1rem" width="50%" />
          </div>
        </div>
        <Skeleton height="2.5rem" />
        <Skeleton height="3rem" :count="8" />
      </div>

      <div v-else class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden w-full">
        <!-- Executive Header with Live Stat Badges -->
        <div class="px-5 sm:px-6 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/60">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-xl bg-blue-50 text-[#003399] flex items-center justify-center flex-shrink-0 border border-blue-100">
              <Award class="w-4.5 h-4.5 text-[#003399]" />
            </div>
            <div class="min-w-0">
              <h1 class="text-slate-900 text-base sm:text-lg font-bold leading-tight">Council Positions</h1>
              <p class="text-slate-500 text-xs mt-0.5">Official positions and candidate nomination distribution</p>
            </div>
          </div>

          <!-- Summary Badges -->
          <div class="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-50 text-[#003399] border border-blue-200 shadow-xs">
              <Users class="w-3.5 h-3.5 text-[#003399]" />
              <span>{{ totalNominees }} Total {{ totalNominees === 1 ? 'Nominee' : 'Nominees' }}</span>
            </span>
            <span v-if="uncontestedCount > 0" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
              <span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
              <span>{{ uncontestedCount }} Uncontested</span>
            </span>
            <span v-if="contestedCount > 0" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
              <span>{{ contestedCount }} Contested</span>
            </span>
          </div>
        </div>

        <!-- Desktop Table (sm and up) -->
        <div class="hidden sm:block overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="bg-slate-50/75 border-b border-slate-200 text-slate-600 text-[11px] font-bold uppercase tracking-wider">
                <th scope="col" class="py-2.5 pl-5 sm:pl-6 pr-4 w-[28%] min-w-[190px]">Title</th>
                <th scope="col" class="py-2.5 px-4 w-[42%]">Role &amp; Responsibilities</th>
                <th scope="col" class="py-2.5 pr-5 sm:pr-6 pl-4 w-[30%]">Status</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-if="positions.length === 0">
                <td colspan="3" class="text-center text-slate-400 py-10 text-xs">No positions found.</td>
              </tr>
              <tr 
                v-else 
                v-for="position in positions" 
                :key="position.id" 
                class="hover:bg-slate-50/70 transition-colors group"
              >
                <!-- Position Title -->
                <td class="py-2.5 pl-5 sm:pl-6 pr-4 align-top">
                  <div class="flex items-start gap-2">
                    <span class="w-1.5 h-1.5 rounded-full bg-[#003399] mt-1.5 flex-shrink-0"></span>
                    <div>
                      <span class="text-slate-900 font-bold text-xs sm:text-sm leading-snug block">
                        {{ position.title }}
                      </span>
                    </div>
                  </div>
                </td>

                <!-- Description -->
                <td class="py-2.5 px-4 align-top">
                  <p class="text-slate-600 text-xs leading-relaxed">
                    {{ position.description || 'Standard student council position responsibilities.' }}
                  </p>
                </td>

                <!-- Status & Nominee Count -->
                <td class="py-2.5 pr-5 sm:pr-6 pl-4 align-top">
                  <span 
                    v-if="position.candidateCount > 1"
                    class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200"
                  >
                    <span class="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                    <span>Contested</span>
                    <span class="font-mono font-bold">({{ position.candidateCount }})</span>
                  </span>
                  <span 
                    v-else-if="position.candidateCount === 1"
                    class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200"
                  >
                    <span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                    <span>Uncontested</span>
                  </span>
                  <span 
                    v-else
                    class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium text-slate-400 bg-slate-100 border border-slate-200/60"
                  >
                    <span class="w-1.5 h-1.5 rounded-full bg-slate-300"></span>
                    <span>0 candidates</span>
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Mobile Cards (below sm) -->
        <div class="sm:hidden divide-y divide-slate-100">
          <p v-if="positions.length === 0" class="text-center text-slate-400 py-8 text-xs">No positions found.</p>
          <div
            v-for="position in positions"
            :key="position.id"
            class="p-3.5 space-y-1 hover:bg-slate-50 transition-colors"
          >
            <div class="flex items-start justify-between gap-2.5">
              <div class="flex items-start gap-2 min-w-0 flex-1">
                <span class="w-1.5 h-1.5 rounded-full bg-[#003399] mt-1.5 flex-shrink-0"></span>
                <span class="text-slate-900 font-bold text-xs sm:text-sm leading-snug">{{ position.title }}</span>
              </div>
              <span 
                v-if="position.candidateCount > 1"
                class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 flex-shrink-0"
              >
                <span class="w-1 h-1 rounded-full bg-emerald-600"></span>
                <span>Contested</span>
                <span class="font-mono font-bold">({{ position.candidateCount }})</span>
              </span>
              <span 
                v-else-if="position.candidateCount === 1"
                class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 flex-shrink-0"
              >
                <span class="w-1 h-1 rounded-full bg-amber-500"></span>
                <span>Uncontested</span>
              </span>
              <span 
                v-else
                class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium text-slate-400 bg-slate-100 border border-slate-200/60 flex-shrink-0"
              >
                <span class="w-1 h-1 rounded-full bg-slate-300"></span>
                <span>0 candidates</span>
              </span>
            </div>
            <p class="text-slate-500 text-xs leading-relaxed pl-3.5">{{ position.description }}</p>
          </div>
        </div>

      </div>
    </div>
  </div>
</template>
