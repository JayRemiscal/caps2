<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { ClipboardList, RefreshCw, Search, LogIn, LogOut, UserPlus, Trash2, Settings, XCircle, Trophy, Archive } from 'lucide-vue-next';
import { activityLogService, type ActivityLog, type ActivityAction } from '../services/activityLogService';

const logs = ref<ActivityLog[]>([]);
const isLoading = ref(true);
const searchQuery = ref('');
const filterAction = ref<'all' | ActivityAction>('all');

const loadLogs = async () => {
  isLoading.value = true;
  try {
    logs.value = await activityLogService.getLogs(500);
  } catch (e) {
    console.error('Failed to load activity logs', e);
  } finally {
    isLoading.value = false;
  }
};

onMounted(loadLogs);

const filteredLogs = computed(() => {
  return logs.value.filter(log => {
    const q = searchQuery.value.toLowerCase();
    const matchesSearch =
      !q ||
      log.actor.toLowerCase().includes(q) ||
      log.description.toLowerCase().includes(q) ||
      log.action.toLowerCase().includes(q);
    const matchesAction = filterAction.value === 'all' || log.action === filterAction.value;
    return matchesSearch && matchesAction;
  });
});

const actionMeta: Record<ActivityAction, { label: string; color: string; icon: any }> = {
  // Auth
  LOGIN:                  { label: 'Login',               color: 'bg-green-100 text-green-700 border-green-300',    icon: LogIn },
  LOGOUT:                 { label: 'Logout',              color: 'bg-gray-100 text-gray-600 border-gray-300',       icon: LogOut },
  // Sub-admin
  CREATE_SUBADMIN:        { label: 'Create Account',      color: 'bg-blue-100 text-blue-700 border-blue-300',       icon: UserPlus },
  EDIT_SUBADMIN:          { label: 'Edit Account',        color: 'bg-sky-100 text-sky-700 border-sky-300',          icon: Settings },
  DELETE_SUBADMIN:        { label: 'Delete Account',      color: 'bg-red-100 text-red-700 border-red-300',          icon: Trash2 },
  // Student CRUD
  ADD_STUDENT:            { label: 'Add Student',         color: 'bg-emerald-100 text-emerald-700 border-emerald-300', icon: UserPlus },
  EDIT_STUDENT:           { label: 'Edit Student',        color: 'bg-sky-100 text-sky-700 border-sky-300',          icon: Settings },
  DELETE_STUDENT:         { label: 'Delete Student',      color: 'bg-red-100 text-red-700 border-red-300',          icon: Trash2 },
  DELETE_ALL_STUDENTS:    { label: 'Delete All Students', color: 'bg-red-200 text-red-800 border-red-400',          icon: Trash2 },
  BULK_IMPORT_STUDENTS:   { label: 'Bulk Import',         color: 'bg-teal-100 text-teal-700 border-teal-300',       icon: UserPlus },
  // Candidacy
  APPROVE_CANDIDATE:      { label: 'Approve Candidate',   color: 'bg-green-100 text-green-700 border-green-300',    icon: Trophy },
  REJECT_CANDIDATE:       { label: 'Reject Candidate',    color: 'bg-red-100 text-red-700 border-red-300',          icon: XCircle },
  APPLY_CANDIDACY:        { label: 'Apply Candidacy',     color: 'bg-blue-100 text-blue-700 border-blue-300',       icon: UserPlus },
  WITHDRAW_CANDIDACY:     { label: 'Withdraw Candidacy',  color: 'bg-orange-100 text-orange-700 border-orange-300', icon: XCircle },
  DELETE_CANDIDATE:       { label: 'Delete Candidate',    color: 'bg-red-100 text-red-700 border-red-300',          icon: Trash2 },
  // Positions
  ADD_POSITION:           { label: 'Add Position',        color: 'bg-indigo-100 text-indigo-700 border-indigo-300', icon: UserPlus },
  EDIT_POSITION:          { label: 'Edit Position',       color: 'bg-sky-100 text-sky-700 border-sky-300',          icon: Settings },
  DELETE_POSITION:        { label: 'Delete Position',     color: 'bg-red-100 text-red-700 border-red-300',          icon: Trash2 },
  // Election
  CONFIGURE_ELECTION:     { label: 'Configure Election',  color: 'bg-amber-100 text-amber-700 border-amber-300',    icon: Settings },
  CANCEL_ELECTION:        { label: 'Cancel Election',     color: 'bg-red-100 text-red-700 border-red-300',          icon: XCircle },
  // Results
  PUBLISH_RESULTS:        { label: 'Publish Results',     color: 'bg-purple-100 text-purple-700 border-purple-300', icon: Trophy },
  ARCHIVE_ELECTION:       { label: 'Archive Election',    color: 'bg-slate-100 text-slate-700 border-slate-300',    icon: Archive },
  // Recommendations
  SUBMIT_RECOMMENDATION:  { label: 'Submit Recommendation', color: 'bg-cyan-100 text-cyan-700 border-cyan-300',    icon: UserPlus },
  UPDATE_RECOMMENDATION:  { label: 'Update Recommendation', color: 'bg-sky-100 text-sky-700 border-sky-300',       icon: Settings },
  // Voting
  CAST_VOTE:              { label: 'Cast Vote',           color: 'bg-violet-100 text-violet-700 border-violet-300', icon: Trophy },
};

const roleBadge = (role: string) => {
  const map: Record<string, string> = {
    admin:         'bg-[#003399] text-white',
    principal:     'bg-amber-500 text-white',
    teacher:       'bg-blue-500 text-white',
    registrar:     'bg-green-600 text-white',
    studentaffair: 'bg-pink-500 text-white',
  };
  return map[role] ?? 'bg-gray-400 text-white';
};

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  });
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] rounded-2xl shadow-lg p-4 sm:p-6 text-white flex items-center justify-between">
      <div class="flex items-center gap-3">
        <ClipboardList class="w-8 h-8" />
        <div>
        <h2 class="text-lg sm:text-2xl font-bold">Activity Logs</h2>
          <p class="text-[#99DDFF] text-sm mt-0.5">Admin action history — all major events are recorded here</p>
        </div>
      </div>
      <button
        @click="loadLogs"
        :disabled="isLoading"
        class="flex items-center gap-2 px-4 py-2.5 bg-white/20 hover:bg-white/30 rounded-xl transition-all font-semibold disabled:opacity-50"
      >
        <RefreshCw :class="['w-4 h-4', isLoading && 'animate-spin']" />
        Refresh
      </button>
    </div>

    <!-- Stats -->
    <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
      <div v-for="action in (['LOGIN','CREATE_SUBADMIN','CONFIGURE_ELECTION','CANCEL_ELECTION'] as ActivityAction[])" :key="action"
           class="bg-white rounded-xl border border-gray-200 shadow-sm p-4 flex items-center gap-3">
        <div :class="`w-10 h-10 rounded-lg flex items-center justify-center border ${actionMeta[action].color}`">
          <component :is="actionMeta[action].icon" class="w-5 h-5" />
        </div>
        <div>
          <p class="text-xs text-gray-500 font-semibold uppercase tracking-wide">{{ actionMeta[action].label }}</p>
          <p class="text-2xl font-bold text-gray-800">{{ logs.filter(l => l.action === action).length }}</p>
        </div>
      </div>
    </div>

    <!-- Filters -->
    <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div class="relative">
          <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
          <input
            v-model="searchQuery"
            placeholder="Search by actor, action, or description..."
            class="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:border-[#003399]"
          />
        </div>
        <select v-model="filterAction" class="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:border-[#003399]">
          <option value="all">All Actions</option>
          <option v-for="(meta, key) in actionMeta" :key="key" :value="key">{{ meta.label }}</option>
        </select>
      </div>
    </div>

    <!-- Table -->
    <div class="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      <!-- Loading -->
      <div v-if="isLoading" class="p-12 text-center">
        <RefreshCw class="w-8 h-8 text-[#003399] animate-spin mx-auto mb-3" />
        <p class="text-gray-500">Loading activity logs…</p>
      </div>

      <!-- Empty -->
      <div v-else-if="filteredLogs.length === 0" class="p-12 text-center">
        <ClipboardList class="w-14 h-14 text-gray-300 mx-auto mb-3" />
        <h3 class="text-gray-700 mb-1">No logs found</h3>
        <p class="text-gray-400 text-sm">Admin activity will appear here once recorded.</p>
      </div>

      <!-- Log table -->
      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="bg-gradient-to-r from-[#003399] to-[#0044CC]">
            <tr>
              <th class="text-left py-3 px-4 text-white font-semibold uppercase text-xs tracking-wide">Timestamp</th>
              <th class="text-left py-3 px-4 text-white font-semibold uppercase text-xs tracking-wide">Actor</th>
              <th class="text-left py-3 px-4 text-white font-semibold uppercase text-xs tracking-wide">Action</th>
              <th class="hidden sm:table-cell text-left py-3 px-4 text-white font-semibold uppercase text-xs tracking-wide">Description</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="log in filteredLogs"
              :key="log.id"
              class="border-b border-gray-100 hover:bg-[#F0F8FF] transition-colors"
            >
              <!-- Timestamp -->
              <td class="py-3 px-4 text-gray-500 whitespace-nowrap text-xs">
                {{ formatDate(log.createdAt) }}
              </td>

              <!-- Actor -->
              <td class="py-3 px-4">
                <div class="flex flex-col gap-1">
                  <span class="font-semibold text-[#003399]">{{ log.actor }}</span>
                  <span :class="`inline-flex w-fit px-2 py-0.5 rounded-md text-xs font-bold ${roleBadge(log.actorRole)}`">
                    {{ log.actorRole }}
                  </span>
                </div>
              </td>

              <!-- Action badge -->
              <td class="py-3 px-4">
                <span
                  v-if="actionMeta[log.action as ActivityAction]"
                  :class="`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border ${actionMeta[log.action as ActivityAction].color}`"
                >
                  <component :is="actionMeta[log.action as ActivityAction].icon" class="w-3 h-3" />
                  {{ actionMeta[log.action as ActivityAction].label }}
                </span>
                <span v-else class="text-gray-400 text-xs">{{ log.action }}</span>
              </td>

              <!-- Description -->
              <td class="hidden sm:table-cell py-3 px-4 text-gray-700">{{ log.description }}</td>
            </tr>
          </tbody>
        </table>

        <!-- Footer count -->
        <div class="px-4 py-3 bg-gray-50 border-t border-gray-100 text-xs text-gray-400">
          Showing {{ filteredLogs.length }} of {{ logs.length }} entries
        </div>
      </div>
    </div>
  </div>
</template>
