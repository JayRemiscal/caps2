<script setup lang="ts">
import { ref, computed, watch, onMounted, nextTick } from 'vue';
import { 
  Shield, 
  User, 
  Lock, 
  KeyRound, 
  CheckCircle, 
  Loader2, 
  Eye, 
  EyeOff, 
  Search, 
  ChevronDown, 
  ChevronLeft, 
  ChevronRight, 
  Clock,
  X 
} from 'lucide-vue-next';
import BaseModal from './common/BaseModal.vue';
import BaseSelect from './common/BaseSelect.vue';
import Skeleton from './ui/skeleton.vue';
import { authService } from '../services/authService';
import { studentService } from '../services/studentService';
import { emailService } from '../services/emailService';
import { notificationService } from '../services/notificationService';
import { rbacService } from '../services/rbacService';

const props = defineProps<{
  userRole: 'admin' | 'teacher' | 'principal' | 'registrar' | 'studentaffair';
}>();

const isRegistrar = computed(() => props.userRole === 'registrar');

// Password Management state
const subAdminsList = ref<any[]>([]);
const studentsList = ref<any[]>([]);
const isLoadingSubAdmins = ref(true);
const pwMgmtSearch = ref('');
const roleFilter = ref('all');

// Reset Password Modal state
const showResetModal = ref(false);
const resetTarget = ref<{ id: string; name: string; email: string; type: 'subadmin' | 'student'; role?: string } | null>(null);
const resetNewPassword = ref('');
const resetConfirmPassword = ref('');
const showResetPw = ref(false);
const showResetConfirmPw = ref(false);
const isResetting = ref(false);

// Pagination state (10 items maximum per page)
const pageSize = 10;
const currentPage = ref(1);

const availableRoles = computed(() => {
  if (isRegistrar.value) return [];
  const roles = new Set(subAdminsList.value.map(s => s.role));
  return Array.from(roles).filter(Boolean).sort();
});

const getRoleBadgeColor = (role: string) => {
  switch (role) {
    case 'teacher': return 'bg-blue-50 text-blue-700 border-blue-200 role-badge-teacher';
    case 'principal': return 'bg-amber-50 text-amber-700 border-amber-200 role-badge-principal';
    case 'registrar': return 'bg-emerald-50 text-emerald-700 border-emerald-200 role-badge-registrar';
    case 'studentaffair': return 'bg-pink-50 text-pink-700 border-pink-200 role-badge-studentaffair';
    default: return 'bg-blue-50 text-blue-700 border-blue-200 role-badge-teacher';
  }
};

const getRoleLabel = (role: string) => {
  switch (role) {
    case 'teacher': return 'Teacher';
    case 'principal': return 'Principal';
    case 'registrar': return 'Registrar';
    case 'studentaffair': return 'Student Affairs';
    default: return role;
  }
};

const filteredSubAdmins = computed(() => {
  const q = pwMgmtSearch.value.toLowerCase();
  if (isRegistrar.value) {
    return studentsList.value.filter(s =>
      s.fullName.toLowerCase().includes(q) ||
      s.studentId.toLowerCase().includes(q) ||
      (s.email || '').toLowerCase().includes(q)
    );
  }
  return subAdminsList.value.filter(s => {
    const matchesSearch = s.fullName.toLowerCase().includes(q) || s.email.toLowerCase().includes(q);
    const matchesRole = roleFilter.value === 'all' || s.role === roleFilter.value;
    return matchesSearch && matchesRole;
  });
});

const totalPages = computed(() => {
  return Math.max(1, Math.ceil(filteredSubAdmins.value.length / pageSize));
});

const paginatedAccounts = computed(() => {
  const start = (currentPage.value - 1) * pageSize;
  return filteredSubAdmins.value.slice(start, start + pageSize);
});

// Reset to page 1 whenever search query or filter changes
watch([pwMgmtSearch, roleFilter], () => {
  currentPage.value = 1;
});

const nextPage = () => {
  if (currentPage.value < totalPages.value) {
    currentPage.value++;
  }
};

const prevPage = () => {
  if (currentPage.value > 1) {
    currentPage.value--;
  }
};

const goToPage = (page: number) => {
  if (page >= 1 && page <= totalPages.value) {
    currentPage.value = page;
  }
};

const visiblePages = computed<(number | string)[]>(() => {
  const total = totalPages.value;
  const current = currentPage.value;
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  if (current <= 4) {
    return [1, 2, 3, 4, 5, '...', total];
  }
  if (current >= total - 3) {
    return [1, '...', total - 4, total - 3, total - 2, total - 1, total];
  }
  return [1, '...', current - 1, current, current + 1, '...', total];
});

const loadSubAdminsForReset = async () => {
  isLoadingSubAdmins.value = true;
  try {
    if (isRegistrar.value) {
      const students = await studentService.getAll(true);
      studentsList.value = students.filter(s => s.status === 'active');
    } else {
      subAdminsList.value = await authService.getAllSubAdmins(true);
    }
    await loadPendingResets();
  } catch (e) {
    console.error('Failed to load accounts:', e);
  } finally {
    isLoadingSubAdmins.value = false;
  }
};

const pendingResetRequests = ref<any[]>([]);
const loadPendingResets = async () => {
  try {
    if (isRegistrar.value) {
      pendingResetRequests.value = await notificationService.getStudentPasswordResetRequests();
    } else {
      pendingResetRequests.value = await notificationService.getSubAdminPasswordResetRequests();
    }
  } catch {}
};

const hasPendingReset = (account: any) => {
  const targetId = isRegistrar.value ? account.studentId : account.id;
  const targetEmail = account.email?.toLowerCase();
  return pendingResetRequests.value.some(r => 
    !r.isRead && (
      r.relatedId === targetId || 
      (targetEmail && r.relatedId?.toLowerCase() === targetEmail)
    )
  );
};

onMounted(() => {
  loadSubAdminsForReset();
});

let savedSearchBeforeModal = '';

watch(showResetModal, (isOpen) => {
  if (isOpen) {
    savedSearchBeforeModal = pwMgmtSearch.value;
  } else {
    if (savedSearchBeforeModal !== undefined && pwMgmtSearch.value !== savedSearchBeforeModal) {
      pwMgmtSearch.value = savedSearchBeforeModal;
    }
  }
});

watch(pwMgmtSearch, (newVal) => {
  if (showResetModal.value && newVal !== savedSearchBeforeModal) {
    nextTick(() => {
      pwMgmtSearch.value = savedSearchBeforeModal;
    });
  }
});

const openResetModal = (account: any) => {
  savedSearchBeforeModal = pwMgmtSearch.value;
  resetTarget.value = {
    id: isRegistrar.value ? account.studentId : account.id,
    name: account.fullName,
    email: account.email || account.studentId,
    type: isRegistrar.value ? 'student' : 'subadmin',
    role: account.role
  };
  resetNewPassword.value = '';
  resetConfirmPassword.value = '';
  showResetPw.value = false;
  showResetConfirmPw.value = false;
  showResetModal.value = true;

  // Protect background table from browser autofill
  setTimeout(() => {
    if (showResetModal.value) {
      if (pwMgmtSearch.value !== savedSearchBeforeModal) {
        pwMgmtSearch.value = savedSearchBeforeModal;
      }
      resetNewPassword.value = '';
      resetConfirmPassword.value = '';
    }
  }, 50);
  setTimeout(() => {
    if (showResetModal.value) {
      if (pwMgmtSearch.value !== savedSearchBeforeModal) {
        pwMgmtSearch.value = savedSearchBeforeModal;
      }
    }
  }, 150);
};

const closeResetModal = () => {
  showResetModal.value = false;
  resetTarget.value = null;
  resetNewPassword.value = '';
  resetConfirmPassword.value = '';
  showResetPw.value = false;
  showResetConfirmPw.value = false;
};

const targetDefaultPassword = computed(() => {
  if (!resetTarget.value) return 'password123';
  if (resetTarget.value.type === 'student') {
    return resetTarget.value.id;
  }
  return 'password123';
});

const handleForceReset = async () => {
  if (!resetTarget.value) return;
  const defaultPw = targetDefaultPassword.value;
  isResetting.value = true;
  try {
    if (resetTarget.value.type === 'student') {
      await authService.forceResetStudentPassword(resetTarget.value.id, defaultPw);

      // Notify student back via email and in-app notification
      try {
        if (resetTarget.value.email && resetTarget.value.email.includes('@')) {
          await emailService.sendPasswordResetConfirmationToStudent(
            resetTarget.value.name,
            resetTarget.value.id,
            resetTarget.value.email,
            defaultPw
          );
        }
        await notificationService.create({
          id: 'pwd-reset-' + Date.now(),
          recipientType: 'student',
          recipientId: resetTarget.value.id,
          title: 'Password Reset Completed',
          message: `Your password has been reset to default by the Registrar. Your temporary password is: ${defaultPw}. Please log in and update it in your profile if you wish.`,
          isRead: false,
          notificationType: 'password_reset_completed',
          relatedId: resetTarget.value.id,
        });
        await notificationService.markPasswordResetRequestsAsRead(resetTarget.value.id);
        await loadPendingResets();
      } catch (notifErr) {
        console.warn('Failed to dispatch student reset notification:', notifErr);
      }
    } else {
      await authService.forceResetSubAdminPassword(resetTarget.value.id, defaultPw);

      // Notify sub-admin back via email and in-app notification
      try {
        const roleLabel = rbacService.getRoleLabel(resetTarget.value.role as any) || resetTarget.value.role || 'Sub-Admin';
        if (resetTarget.value.email && resetTarget.value.email.includes('@')) {
          await emailService.sendPasswordResetConfirmationToSubAdmin(
            resetTarget.value.name,
            roleLabel,
            resetTarget.value.email,
            defaultPw
          );
        }
        await notificationService.create({
          id: 'pwd-reset-subadmin-' + Date.now(),
          recipientType: 'admin',
          recipientId: resetTarget.value.id,
          title: 'Password Reset Completed',
          message: `Your account password has been reset to default by the System Administrator. Your temporary password is: ${defaultPw}. Please log in and update it in your profile if you wish.`,
          isRead: false,
          notificationType: 'password_reset_completed',
          relatedId: resetTarget.value.id,
        });
        await notificationService.markPasswordResetRequestsAsRead(resetTarget.value.id);
        if (resetTarget.value.email) {
          await notificationService.markPasswordResetRequestsAsRead(resetTarget.value.email);
        }
        await loadPendingResets();
      } catch (notifErr) {
        console.warn('Failed to dispatch sub-admin reset notification:', notifErr);
      }
    }
    alert(`✅ Password for "${resetTarget.value.name}" has been reset to default (${defaultPw})! An automated email notification has been dispatched.`);
    closeResetModal();
  } catch (e: any) {
    alert('❌ Failed to reset password: ' + (e.message || 'Unknown error'));
  } finally {
    isResetting.value = false;
  }
};
</script>

<template>
  <div class="space-y-4">
    <!-- ── Filters Bar (matching SubAdminManagement exactly) ── -->
    <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-3">
      <div class="flex flex-col sm:flex-row gap-2">
        <!-- Search Input -->
        <div class="relative flex-1">
          <Search class="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
          <input
            v-model="pwMgmtSearch"
            type="search"
            name="subadmin_password_search_filter"
            id="subadmin_password_search_filter"
            autocomplete="off"
            autocorrect="off"
            autocapitalize="off"
            spellcheck="false"
            :readonly="showResetModal"
            :placeholder="isRegistrar ? 'Search by name or student ID...' : 'Search by name or email...'"
            class="w-full pl-11 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm bg-gray-50 focus:bg-white focus:border-[#003399] focus:ring-2 focus:ring-[#003399]/15 transition-all outline-none"
          />
        </div>
        
        <!-- Role Filter Dropdown (matching SubAdminManagement) -->
        <div v-if="!isRegistrar" class="sm:w-44 flex-shrink-0">
          <BaseSelect
            v-model="roleFilter"
            :options="[
              { value: 'all', label: 'All Roles' },
              { value: 'teacher', label: 'Teacher' },
              { value: 'principal', label: 'Principal' },
              { value: 'registrar', label: 'Registrar' },
              { value: 'studentaffair', label: 'Student Affairs' }
            ]"
            variant="gray"
            rounded="rounded-xl"
            className="py-2.5 font-medium bg-gray-50 text-gray-700"
          />
        </div>
      </div>
    </div>

    <!-- ── Account Table Card (matching SubAdminManagement) ── -->
    <div class="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden pb-4">
      
      <!-- Skeleton Loading State -->
      <div v-if="isLoadingSubAdmins" class="p-4 sm:p-6 space-y-4">
        <!-- Desktop Table Skeleton (sm and up) -->
        <div class="hidden sm:block space-y-4">
          <div class="flex items-center justify-between pb-3 border-b-2 border-[#FFCC33]/50">
            <Skeleton width="6rem" height="1rem" />
            <Skeleton width="4rem" height="1rem" />
            <Skeleton width="5rem" height="1rem" />
            <Skeleton width="4rem" height="1rem" />
          </div>
          <div v-for="i in 6" :key="i" class="flex items-center justify-between py-3 border-b border-gray-100 last:border-0">
            <div class="flex items-center gap-3">
              <Skeleton width="2rem" height="2rem" className="rounded-full flex-shrink-0" />
              <div class="space-y-1.5">
                <Skeleton width="9rem" height="0.875rem" />
                <Skeleton width="6rem" height="0.75rem" />
              </div>
            </div>
            <Skeleton width="4.5rem" height="1.5rem" className="rounded-full" />
            <Skeleton width="5rem" height="0.875rem" />
            <Skeleton width="6rem" height="2rem" className="rounded-xl" />
          </div>
        </div>

        <!-- Mobile Card Skeletons (below sm) -->
        <div class="sm:hidden space-y-2.5">
          <div v-for="i in 5" :key="i" class="border border-[#66CCFF]/30 rounded-lg p-3 bg-[#F8FBFF] space-y-2">
            <div class="flex items-center justify-between gap-2">
              <Skeleton width="8rem" height="1rem" />
              <Skeleton width="3.5rem" height="1.25rem" className="rounded-full" />
            </div>
            <Skeleton width="11rem" height="0.75rem" />
            <div class="flex items-center justify-between pt-1">
              <Skeleton width="5rem" height="0.75rem" />
              <Skeleton width="5rem" height="1.75rem" className="rounded-lg" />
            </div>
          </div>
        </div>
      </div>

      <!-- Empty State -->
      <div v-else-if="filteredSubAdmins.length === 0" class="flex flex-col items-center justify-center py-20 px-8 text-center">
        <div class="w-16 h-16 rounded-full bg-blue-50 flex items-center justify-center mb-4 border border-blue-100 mx-auto">
          <Shield class="w-8 h-8 text-[#003399]/40 translate-y-0.5" />
        </div>
        <h3 class="text-lg font-bold text-gray-800 mb-1">
          {{ isRegistrar ? 'No Students Found' : 'No Sub-Admins Found' }}
        </h3>
        <p class="text-gray-400 text-sm">
          {{ isRegistrar ? 'No student records match your search criteria.' : 'No sub-admin accounts match your search criteria.' }}
        </p>
      </div>

      <!-- Table View -->
      <div v-else class="w-full">
        <!-- Desktop Table (sm and up) -->
        <div class="hidden sm:block overflow-x-auto p-4 sm:p-6">
          <table class="w-full">
            <thead>
              <tr class="border-b-2 border-[#FFCC33]">
                <th class="text-left text-[#003399] pb-3 pr-4 font-semibold uppercase text-xs tracking-wide">
                  {{ isRegistrar ? 'Student' : 'Sub-Admin' }}
                </th>
                <th class="text-left text-[#003399] pb-3 pr-4 font-semibold uppercase text-xs tracking-wide">
                  {{ isRegistrar ? 'Grade & Section' : 'Role' }}
                </th>
                <th class="text-left text-[#003399] pb-3 pr-4 font-semibold uppercase text-xs tracking-wide">
                  Date Created
                </th>
                <th class="text-right text-[#003399] pb-3 pl-4 font-semibold uppercase text-xs tracking-wide">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#66CCFF]/20">
              <tr 
                v-for="account in paginatedAccounts" 
                :key="account.id" 
                class="hover:bg-[#F0F8FF] transition-colors"
              >
                <!-- Avatar + Name + Subtitle -->
                <td class="py-3 pr-4">
                  <div class="flex items-center gap-3">
                    <div class="w-8 h-8 rounded-full bg-gradient-to-br from-[#003399] to-[#66CCFF] flex items-center justify-center flex-shrink-0 text-white shadow-xs">
                      <User class="w-4 h-4" />
                    </div>
                    <div class="min-w-0">
                      <div class="flex items-center gap-2">
                        <p class="text-[#003399] font-bold text-sm leading-tight truncate">{{ account.fullName }}</p>
                        <span
                          v-if="hasPendingReset(account)"
                          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200"
                        >
                          <Clock class="w-3 h-3" /> Reset Requested
                        </span>
                      </div>
                      <p class="text-gray-400 text-xs mt-0.5 truncate">
                        {{ isRegistrar ? (account.email || `#${account.studentId}`) : account.email }}
                      </p>
                    </div>
                  </div>
                </td>

                <!-- Role Badge / Student Grade -->
                <td class="py-3 pr-4">
                  <template v-if="isRegistrar">
                    <span class="inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold border shadow-xs bg-blue-50 text-blue-700 border-blue-200">
                      Grade {{ account.gradeLevel }} · {{ account.section }}
                    </span>
                  </template>
                  <template v-else>
                    <span :class="`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold border shadow-xs ${getRoleBadgeColor(account.role)}`">
                      {{ getRoleLabel(account.role) }}
                    </span>
                  </template>
                </td>

                <!-- Date Created -->
                <td class="py-3 pr-4 text-xs text-gray-500 whitespace-nowrap">
                  {{ account.createdAt ? new Date(account.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Oct 20, 2026' }}
                </td>

                <!-- Actions Column -->
                <td class="py-3 pl-4 text-right">
                  <div class="flex items-center justify-end gap-1.5">
                    <button
                      @click="openResetModal(account)"
                      class="btn-action-key p-1.5 px-3 rounded-lg border transition-all shadow-xs flex items-center gap-1.5 text-xs font-semibold"
                      title="Reset Password"
                    >
                      <KeyRound class="w-3.5 h-3.5" />
                      <span>Reset Password</span>
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Mobile Cards (below sm) -->
        <div class="sm:hidden space-y-2 p-2.5">
          <div
            v-for="account in paginatedAccounts"
            :key="account.id"
            class="border border-[#66CCFF]/40 rounded-lg px-3 py-2.5 bg-[#F8FBFF] hover:bg-[#F0F8FF] transition-colors"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0 flex-1">
                <!-- Name & Badge -->
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="text-[#003399] font-bold text-sm leading-tight truncate">{{ account.fullName }}</span>
                  <span
                    v-if="hasPendingReset(account)"
                    class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200"
                  >
                    <Clock class="w-2.5 h-2.5" /> Reset Requested
                  </span>
                  <span 
                    v-if="!isRegistrar"
                    :class="`inline-flex px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-bold border shadow-xs ${getRoleBadgeColor(account.role)}`"
                  >
                    {{ getRoleLabel(account.role) }}
                  </span>
                  <span 
                    v-else
                    class="inline-flex px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-bold border shadow-xs bg-blue-50 text-blue-700 border-blue-200"
                  >
                    Grade {{ account.gradeLevel }} · {{ account.section }}
                  </span>
                </div>

                <!-- Email / Student ID -->
                <p class="text-gray-400 text-xs mt-0.5 leading-snug truncate">
                  {{ isRegistrar ? (account.email || `#${account.studentId}`) : account.email }}
                </p>

                <!-- Date Created -->
                <div class="mt-1 flex items-center gap-2 text-xs">
                  <span class="text-[10px] text-gray-400">
                    {{ account.createdAt ? new Date(account.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Oct 20, 2026' }}
                  </span>
                </div>
              </div>

              <!-- Action button -->
              <div class="flex gap-1.5 flex-shrink-0 ml-1 items-center">
                <button
                  @click="openResetModal(account)"
                  class="btn-action-key p-1.5 px-2.5 rounded-lg border transition-all shadow-xs flex items-center gap-1 text-[11px] font-semibold"
                  title="Reset Password"
                >
                  <KeyRound class="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Pagination Bar -->
        <div
          v-if="filteredSubAdmins.length > pageSize"
          class="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 sm:p-6 border-t border-gray-100"
        >
          <p class="text-xs text-gray-500 font-medium">
            Showing
            <span class="font-bold text-gray-800">{{ (currentPage - 1) * pageSize + 1 }}</span>
            to
            <span class="font-bold text-gray-800">{{ Math.min(currentPage * pageSize, filteredSubAdmins.length) }}</span>
            of
            <span class="font-bold text-gray-800">{{ filteredSubAdmins.length }}</span>
            {{ isRegistrar ? 'students' : 'accounts' }}
          </p>

          <div class="flex items-center gap-1.5 flex-wrap justify-center">
            <!-- Previous Button -->
            <button
              @click="prevPage"
              :disabled="currentPage === 1"
              class="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 hover:text-[#003399] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-gray-600 transition-colors shadow-xs"
            >
              <ChevronLeft class="w-4 h-4" />
              <span>Prev</span>
            </button>

            <!-- Page numbers -->
            <div class="flex items-center gap-1">
              <button
                v-for="(p, idx) in visiblePages"
                :key="idx"
                @click="typeof p === 'number' && goToPage(p)"
                :disabled="p === '...'"
                :class="[
                  'min-w-[32px] h-8 px-2 rounded-lg text-xs font-semibold transition-all flex items-center justify-center',
                  p === currentPage
                    ? 'bg-[#003399] text-white shadow-xs'
                    : p === '...'
                      ? 'text-gray-400 cursor-default'
                      : 'text-gray-600 hover:bg-gray-100 hover:text-[#003399]'
                ]"
              >
                {{ p }}
              </button>
            </div>

            <!-- Next Button -->
            <button
              @click="nextPage"
              :disabled="currentPage === totalPages"
              class="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 hover:text-[#003399] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-gray-600 transition-colors shadow-xs"
            >
              <span>Next</span>
              <ChevronRight class="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- ── Reset Password Modal ── -->
    <BaseModal 
      :open="showResetModal && !!resetTarget" 
      @update:open="!$event && closeResetModal()" 
      maxWidth="md"
    >
      <template v-if="resetTarget">
        <!-- Modal Header -->
        <div class="sticky top-0 bg-gradient-to-r from-[#003399] to-[#0044CC] px-6 py-4 flex items-center justify-between rounded-t-2xl">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center text-white">
              <KeyRound class="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 class="text-white font-bold text-lg">Reset Password</h2>
              <p class="text-blue-200 text-xs">Reset to default password</p>
            </div>
          </div>
          <button @click="closeResetModal" class="p-2 hover:bg-white/20 rounded-lg transition-colors text-white">
            <X class="w-5 h-5 text-white" />
          </button>
        </div>

        <!-- Modal Body -->
        <div class="p-6 space-y-4">
          <!-- Account Summary Card -->
          <div class="flex items-center justify-between p-4 rounded-xl bg-[#F0F8FF] border border-[#66CCFF]/40">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-10 h-10 rounded-full bg-gradient-to-br from-[#003399] to-[#66CCFF] flex items-center justify-center text-white flex-shrink-0 shadow-sm">
                <User class="w-5 h-5 text-white" />
              </div>
              <div class="min-w-0">
                <p class="text-sm font-bold text-[#003399] leading-tight truncate">{{ resetTarget.name }}</p>
                <p class="text-xs text-gray-500 mt-0.5 truncate">{{ resetTarget.email }}</p>
              </div>
            </div>
            <span v-if="resetTarget.role" :class="`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold border shadow-xs ${getRoleBadgeColor(resetTarget.role)}`">
              {{ getRoleLabel(resetTarget.role) }}
            </span>
            <span v-else-if="resetTarget.type === 'student'" class="inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold border shadow-xs bg-blue-50 text-blue-700 border-blue-200">
              Student
            </span>
          </div>

          <p class="text-xs text-slate-600 leading-relaxed">
            <template v-if="resetTarget.type === 'student'">
              The student's password will be reset to their default Student ID (<code class="bg-slate-100 px-1.5 py-0.5 rounded font-mono font-bold text-[#003399]">{{ targetDefaultPassword }}</code>). An automated confirmation email containing their credentials will be dispatched to <strong>{{ resetTarget.email }}</strong>.
            </template>
            <template v-else>
              The administrator's password will be reset to their default password (<code class="bg-slate-100 px-1.5 py-0.5 rounded font-mono font-bold text-[#003399]">{{ targetDefaultPassword }}</code>). An automated confirmation email containing their credentials will be dispatched to <strong>{{ resetTarget.email }}</strong>.
            </template>
          </p>

          <!-- Notification Dispatch Info Box -->
          <div class="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800 flex items-start gap-2">
            <Shield class="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
            <span>The user will immediately use this default password to log in and can update it in their profile settings.</span>
          </div>

          <!-- Modal Action Buttons -->
          <div class="flex items-center gap-3 pt-2">
            <button 
              @click="closeResetModal" 
              class="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 text-sm font-semibold transition-colors"
              :disabled="isResetting"
            >
              Cancel
            </button>
            <button
              @click="handleForceReset"
              :disabled="isResetting"
              class="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-white text-sm font-semibold transition-all shadow-md disabled:opacity-40"
              style="background: linear-gradient(135deg, #003399, #0044CC);"
            >
              <Loader2 v-if="isResetting" class="w-4 h-4 animate-spin" />
              <KeyRound v-else class="w-4 h-4" />
              <span>{{ isResetting ? 'Resetting…' : 'Confirm Reset' }}</span>
            </button>
          </div>
        </div>
      </template>
    </BaseModal>
  </div>
</template>

<style scoped>
/* Key / Reset Action Button Style matching SubAdminManagement theme */
.btn-action-key {
  background-color: rgba(102, 204, 255, 0.15);
  color: #003399;
  border-color: #66ccff;
}

.btn-action-key:hover {
  background-color: #003399 !important;
  color: #ffffff !important;
  border-color: #003399 !important;
}

.btn-action-key:hover :deep(svg),
.btn-action-key:hover svg {
  color: #ffffff !important;
  stroke: #ffffff !important;
}
</style>
