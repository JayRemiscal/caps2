<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { Plus, Edit, Trash2, Users, Info } from 'lucide-vue-next';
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
      description: DEFAULT_POSITIONS.find(d => d.id === p.id)?.description ?? '',
      candidateCount: candidates.filter(c => c.position === p.title && c.status === 'approved').length,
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
  <div class="p-2 sm:p-8">
    <!-- Skeleton -->
    <div v-if="isLoading" class="bg-white border-2 border-[#003399]/20 p-4 sm:p-8 shadow-xl rounded-2xl space-y-4">
      <div class="flex items-center gap-3 sm:gap-4">
        <Skeleton height="2.5rem" width="2.5rem" />
        <div class="flex-1 space-y-2"><Skeleton height="1.5rem" width="50%" /><Skeleton height="1rem" width="70%" /></div>
      </div>
      <Skeleton height="2.5rem" />
      <Skeleton height="3rem" :count="8" />
    </div>
    <div v-else class="bg-white border-2 border-[#003399]/20 p-3 sm:p-8 shadow-xl rounded-2xl w-full">
      <!-- Header -->
      <div class="flex items-center gap-3 sm:gap-4 mb-3 sm:mb-8">
        <div class="w-9 h-9 sm:w-16 sm:h-16 flex-shrink-0 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-xl flex items-center justify-center shadow-lg">
          <Users class="w-4 h-4 sm:w-8 sm:h-8 text-white" />
        </div>
        <div class="min-w-0">
          <h2 class="text-[#003399] text-lg sm:text-3xl font-bold leading-tight">Position Management</h2>
          <p class="text-gray-500 text-xs sm:text-base leading-snug">View official positions and candidate counts for the election</p>
        </div>
      </div>
      <!-- Divider (mobile only) -->
      <div class="sm:hidden h-0.5 bg-gradient-to-r from-[#003399] via-[#66CCFF] to-[#FFCC33] rounded-full mb-3"></div>

      <!-- Desktop Table (sm and up) -->
      <div class="hidden sm:block overflow-x-auto">
        <table class="w-full">
          <thead>
            <tr class="border-b-2 border-[#FFCC33]">
              <th class="text-left text-[#003399] pb-4 pr-6 font-semibold uppercase text-sm tracking-wide">Position Title</th>
              <th class="text-left text-[#003399] pb-4 pr-6 font-semibold uppercase text-sm tracking-wide">Description</th>
              <th class="text-left text-[#003399] pb-4 pr-6 font-semibold uppercase text-sm tracking-wide">Candidates</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="positions.length === 0">
              <td colspan="3" class="text-center text-gray-500 py-12">No positions found.</td>
            </tr>
            <tr v-else v-for="position in positions" :key="position.id" class="border-b border-[#66CCFF]/30 hover:bg-[#F0F8FF] transition-colors">
              <td class="text-[#003399] font-semibold py-5 pr-6">{{ position.title }}</td>
              <td class="text-gray-600 py-5 pr-6">{{ position.description }}</td>
              <td class="py-5 pr-6">
                <div class="flex items-center gap-2 text-[#003399]">
                  <Users class="w-4 h-4" />
                  <span class="font-semibold">{{ position.candidateCount }}</span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Mobile Cards (below sm) -->
      <div class="sm:hidden space-y-2">
        <p v-if="positions.length === 0" class="text-center text-gray-500 py-8">No positions found.</p>
        <div
          v-for="position in positions"
          :key="position.id"
          class="border border-[#66CCFF]/40 rounded-lg px-3 py-2.5 bg-[#F8FBFF] hover:bg-[#F0F8FF] transition-colors"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-[#003399] font-bold text-sm leading-tight">{{ position.title }}</span>
            <div class="flex items-center gap-1 text-[#003399] flex-shrink-0">
              <Users class="w-3 h-3" />
              <span class="font-semibold text-xs">{{ position.candidateCount }}</span>
            </div>
          </div>
          <p class="text-gray-400 text-xs mt-0.5 leading-snug">{{ position.description }}</p>
        </div>
      </div>
    </div>

    <!-- Add Position Dialog -->
    <Dialog :open="showAddDialog" @update:open="showAddDialog = $event">
      <DialogContent class="bg-white border-2 border-[#003399]/30 text-gray-900">
        <DialogHeader>
          <DialogTitle class="text-[#003399] text-xl font-bold">Add New Position</DialogTitle>
          <DialogDescription class="text-gray-600">
            Create a new position for the election
          </DialogDescription>
        </DialogHeader>
        
        <div class="space-y-4 pt-4">
          <div>
            <label for="title" class="text-[#003399] font-semibold block mb-2">Position Title</label>
            <input
              id="title"
              v-model="formData.title"
              placeholder="e.g., President"
              class="w-full h-10 px-3 py-2 bg-white border-2 border-[#66CCFF] rounded-md text-gray-900 focus:outline-none focus:ring-4 focus:ring-[#66CCFF]/30 focus:border-[#003399]"
            />
          </div>
          
          <div>
            <label for="description" class="text-[#003399] font-semibold block mb-2">Description</label>
            <textarea
              id="description"
              v-model="formData.description"
              placeholder="Describe the role and responsibilities..."
              rows="3"
              class="w-full px-3 py-2 bg-white border-2 border-[#66CCFF] rounded-md text-gray-900 focus:outline-none focus:ring-4 focus:ring-[#66CCFF]/30 focus:border-[#003399]"
            ></textarea>
          </div>
          
          <div class="flex gap-3 pt-4">
            <button
              @click="showAddDialog = false"
              class="flex-1 px-4 py-2 rounded-md font-medium bg-gray-100 hover:bg-gray-200 text-gray-700 transition-colors focus:outline-none focus:ring-2 focus:ring-gray-300"
            >
              Cancel
            </button>
            <button
              @click="handleAddPosition"
              class="flex-1 px-4 py-2 rounded-md font-bold bg-gradient-to-r from-[#003399] to-[#0044CC] hover:from-[#002266] hover:to-[#003399] text-white transition-all focus:outline-none focus:ring-2 focus:ring-[#003399]"
            >
              Add Position
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>

    <!-- Edit Position Dialog -->
    <Dialog :open="editingPosition !== null" @update:open="(open) => {
      if (!open) {
        editingPosition = null;
        formData = { title: '', description: '' };
      }
    }">
      <DialogContent class="bg-white border-2 border-[#003399]/30 text-gray-900">
        <DialogHeader>
          <DialogTitle class="text-[#003399] text-xl font-bold">Edit Position</DialogTitle>
          <DialogDescription class="text-gray-600">
            Update position details
          </DialogDescription>
        </DialogHeader>
        
        <div class="space-y-4 pt-4">
          <div>
            <label for="edit-title" class="text-[#003399] font-semibold block mb-2">Position Title</label>
            <input
              id="edit-title"
              v-model="formData.title"
              placeholder="e.g., President"
              class="w-full h-10 px-3 py-2 bg-white border-2 border-[#66CCFF] rounded-md text-gray-900 focus:outline-none focus:ring-4 focus:ring-[#66CCFF]/30 focus:border-[#003399]"
            />
          </div>
          
          <div>
            <label for="edit-description" class="text-[#003399] font-semibold block mb-2">Description</label>
            <textarea
              id="edit-description"
              v-model="formData.description"
              placeholder="Describe the role and responsibilities..."
              rows="3"
              class="w-full px-3 py-2 bg-white border-2 border-[#66CCFF] rounded-md text-gray-900 focus:outline-none focus:ring-4 focus:ring-[#66CCFF]/30 focus:border-[#003399]"
            ></textarea>
          </div>
          
          <div class="flex gap-3 pt-4">
            <button
              @click="() => {
                editingPosition = null;
                formData = { title: '', description: '' };
              }"
              class="flex-1 px-4 py-2 rounded-md font-medium bg-gray-100 hover:bg-gray-200 text-gray-700 transition-colors focus:outline-none focus:ring-2 focus:ring-gray-300"
            >
              Cancel
            </button>
            <button
              @click="handleEditPosition"
              class="flex-1 px-4 py-2 rounded-md font-bold bg-gradient-to-r from-[#003399] to-[#0044CC] hover:from-[#002266] hover:to-[#003399] text-white transition-all focus:outline-none focus:ring-2 focus:ring-[#003399]"
            >
              Update Position
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  </div>
</template>
