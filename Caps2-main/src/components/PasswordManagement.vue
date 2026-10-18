<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { Shield, User, Lock, CheckCircle, Loader2, Eye, EyeOff, Search, ChevronDown } from 'lucide-vue-next';
import { authService } from '../services/authService';
import { studentService } from '../services/studentService';

const props = defineProps<{
  userRole: 'admin' | 'teacher' | 'principal' | 'registrar' | 'studentaffair';
}>();

const isRegistrar = computed(() => props.userRole === 'registrar');

// Password Management state
const subAdminsList = ref<any[]>([]);
const studentsList = ref<any[]>([]);
const isLoadingSubAdmins = ref(false);
const pwMgmtSearch = ref('');
const roleFilter = ref('all');
const isRoleDropdownOpen = ref(false);
const resetTarget = ref<{id: string; name: string; email: string; type: 'subadmin' | 'student'} | null>(null);
const resetNewPassword = ref('');
const resetConfirmPassword = ref('');
const showResetPw = ref(false);
const isResetting = ref(false);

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

const loadSubAdminsForReset = async () => {
  isLoadingSubAdmins.value = true;
  try {
    if (isRegistrar.value) {
      const students = await studentService.getAll(true);
      studentsList.value = students.filter(s => s.status === 'active');
    } else {
      subAdminsList.value = await authService.getAllSubAdmins(true);
    }
  } catch (e) {
    console.error('Failed to load accounts:', e);
  } finally {
    isLoadingSubAdmins.value = false;
  }
};

onMounted(() => {
  loadSubAdminsForReset();
});

const handleForceReset = async () => {
  if (!resetTarget.value) return;
  if (!resetNewPassword.value || resetNewPassword.value.length < 6) {
    alert('Password must be at least 6 characters.'); return;
  }
  if (resetNewPassword.value !== resetConfirmPassword.value) {
    alert('Passwords do not match.'); return;
  }
  isResetting.value = true;
  try {
    if (resetTarget.value.type === 'student') {
      await authService.forceResetStudentPassword(resetTarget.value.id, resetNewPassword.value);
    } else {
      await authService.forceResetSubAdminPassword(resetTarget.value.id, resetNewPassword.value);
    }
    alert(`✅ Password for "${resetTarget.value.name}" has been reset successfully!`);
    resetTarget.value = null;
    resetNewPassword.value = '';
    resetConfirmPassword.value = '';
  } catch (e: any) {
    alert('❌ Failed to reset password: ' + (e.message || 'Unknown error'));
  } finally {
    isResetting.value = false;
  }
};
</script>

<template>
  <div class="p-2 sm:p-8">

    <div class="bg-white border-2 border-[#003399]/20 p-3 sm:p-8 shadow-xl rounded-2xl w-full space-y-4 sm:space-y-6">
      <!-- Header -->
      <div class="flex items-center gap-3 sm:gap-4">
        <div class="w-9 h-9 sm:w-16 sm:h-16 flex-shrink-0 rounded-xl flex items-center justify-center shadow-lg" style="background: linear-gradient(135deg, #003399, #0044CC);">
          <Lock class="w-4 h-4 sm:w-8 sm:h-8 text-white" />
        </div>
        <div class="min-w-0">
          <h2 class="text-[#003399] text-lg sm:text-3xl font-bold leading-tight">Password Management</h2>
          <p class="text-gray-500 text-xs sm:text-base leading-snug">
            Force reset passwords for {{ isRegistrar ? 'students' : 'sub-admins' }}
          </p>
        </div>
      </div>
      <!-- Gradient divider -->
      <div class="h-0.5 bg-gradient-to-r from-[#003399] via-[#66CCFF] to-[#FFCC33] rounded-full"></div>

      <!-- Content -->
      <div class="space-y-4">
        <!-- Reset password form -->
        <div v-if="resetTarget" class="space-y-4 max-w-2xl mx-auto py-4">
          <div class="flex items-center gap-3 p-4 rounded-xl" style="background:#f5f3ff; border: 1px solid #c4b5fd;">
            <div class="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 shadow-md" style="background: linear-gradient(135deg, #9333ea, #7c3aed);">
              <User class="w-5 h-5 text-white" />
            </div>
            <div>
              <p class="text-sm font-bold text-gray-800">{{ resetTarget.name }}</p>
              <p class="text-xs text-gray-500">{{ resetTarget.email }}</p>
            </div>
          </div>
          <p class="text-xs text-gray-400">Enter a new password for this account. The user will need to use it to log in.</p>
          <div>
            <label class="text-sm font-medium text-gray-600 mb-1 block">New Password</label>
            <div class="relative">
              <input v-model="resetNewPassword" :type="showResetPw ? 'text' : 'password'" class="w-full border-2 border-[#66CCFF] focus:border-[#003399] rounded-xl px-4 py-3 outline-none transition-colors pr-12" placeholder="Min. 6 characters" />
              <button type="button" @click="showResetPw = !showResetPw" class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                <EyeOff v-if="showResetPw" class="w-4 h-4" />
                <Eye v-else class="w-4 h-4" />
              </button>
            </div>
          </div>
          <div>
            <label class="text-sm font-medium text-gray-600 mb-1 block">Confirm Password</label>
            <input v-model="resetConfirmPassword" type="password" class="w-full border-2 border-[#66CCFF] focus:border-[#003399] rounded-xl px-4 py-3 outline-none transition-colors" placeholder="Confirm new password" />
            <p v-if="resetConfirmPassword && resetNewPassword !== resetConfirmPassword" class="text-xs text-red-500 mt-1">Passwords do not match</p>
            <p v-else-if="resetConfirmPassword && resetNewPassword === resetConfirmPassword" class="text-xs text-green-600 mt-1 flex items-center gap-1"><CheckCircle class="w-3 h-3" /> Passwords match</p>
          </div>
          <div class="flex flex-row gap-3 pt-4">
            <button @click="resetTarget = null; resetNewPassword = ''; resetConfirmPassword = ''" class="flex-1 py-3 rounded-xl border-2 border-gray-200 text-gray-600 hover:bg-gray-50 font-semibold transition-colors">Cancel</button>
            <button
              @click="handleForceReset"
              :disabled="isResetting || !resetNewPassword || resetNewPassword !== resetConfirmPassword"
              class="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-white font-semibold transition-all shadow-md disabled:opacity-40"
              style="background: linear-gradient(to right, #9333ea, #7c3aed);"
            >
              <Loader2 v-if="isResetting" class="w-4 h-4 animate-spin" />
              <Lock v-else class="w-4 h-4" />
              {{ isResetting ? 'Saving...' : 'Save Changes' }}
            </button>
          </div>
        </div>

        <!-- Account list -->
        <div v-else class="space-y-4">
          <!-- Search bar -->
          <div class="flex flex-col sm:flex-row gap-2 w-full">
            <div class="relative flex-1 w-full min-w-0">
              <Search class="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
              <input
                v-model="pwMgmtSearch"
                type="text"
                class="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm bg-gray-50 focus:bg-white focus:border-[#003399] focus:ring-2 focus:ring-[#003399]/15 transition-all outline-none"
                :placeholder="isRegistrar ? 'Search by name or student ID...' : 'Search by name or email...'"
              />
            </div>
            
            <div v-if="!isRegistrar" class="flex-1 w-full min-w-0 relative">
              <button 
                @click="isRoleDropdownOpen = !isRoleDropdownOpen"
                class="w-full flex items-center justify-between border border-gray-200 rounded-xl px-4 py-2.5 outline-none text-sm bg-gray-50 hover:bg-white text-gray-700 transition-colors cursor-pointer font-medium"
                :class="{ 'border-[#003399] bg-white': isRoleDropdownOpen }"
              >
                <span class="truncate pr-2">{{ roleFilter === 'all' ? 'All Roles' : getRoleLabel(roleFilter) }}</span>
                <span class="transform transition-transform duration-300 ease-in-out flex items-center justify-center shrink-0" :class="{ 'rotate-180': isRoleDropdownOpen }">
                  <ChevronDown class="w-4 h-4 text-gray-500" />
                </span>
              </button>
              
              <transition 
                enter-active-class="transition-all duration-300 ease-out origin-top" 
                enter-from-class="opacity-0 scale-y-95 -translate-y-2" 
                enter-to-class="opacity-100 scale-y-100 translate-y-0" 
                leave-active-class="transition-all duration-200 ease-in origin-top" 
                leave-from-class="opacity-100 scale-y-100 translate-y-0" 
                leave-to-class="opacity-0 scale-y-95 -translate-y-2"
              >
                <div 
                  v-if="isRoleDropdownOpen" 
                  class="absolute z-20 w-full mt-2 bg-white rounded-xl shadow-xl border border-gray-200 py-1.5 overflow-hidden"
                >
                  <button 
                    @click="roleFilter = 'all'; isRoleDropdownOpen = false"
                    class="w-full text-left px-4 py-2.5 text-sm transition-colors font-medium"
                    :class="roleFilter === 'all' ? 'bg-[#003399] text-white' : 'text-gray-700 hover:bg-gray-50 hover:text-[#003399]'"
                  >All Roles</button>
                  <button 
                    v-for="role in availableRoles" 
                    :key="role" 
                    @click="roleFilter = role; isRoleDropdownOpen = false"
                    class="w-full text-left px-4 py-2.5 text-sm transition-colors font-medium"
                    :class="roleFilter === role ? 'bg-[#003399] text-white' : 'text-gray-700 hover:bg-gray-50 hover:text-[#003399]'"
                  >{{ getRoleLabel(role) }}</button>
                </div>
              </transition>
              
              <!-- Close overlay -->
              <div v-if="isRoleDropdownOpen" @click="isRoleDropdownOpen = false" class="fixed inset-0 z-10"></div>
            </div>
          </div>

          <!-- Loading -->
          <div v-if="isLoadingSubAdmins" class="flex flex-col items-center justify-center py-16 text-gray-400">
            <Loader2 class="w-8 h-8 animate-spin text-[#003399] opacity-50 mb-2" />
            <p class="text-sm">Loading accounts...</p>
          </div>

          <!-- Account Cards -->
          <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <button
              v-for="sa in filteredSubAdmins"
              :key="sa.id"
              class="flex items-center justify-between px-3 py-2.5 rounded-lg border border-[#66CCFF]/40 hover:bg-[#F0F8FF] bg-[#F8FBFF] transition-colors cursor-pointer group text-left"
              @click="resetTarget = { id: isRegistrar ? sa.studentId : sa.id, name: sa.fullName, email: sa.email || sa.studentId, type: isRegistrar ? 'student' : 'subadmin' }; resetNewPassword = ''; resetConfirmPassword = ''; showResetPw = false"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div class="w-9 h-9 rounded-xl flex items-center justify-center transition-all flex-shrink-0 shadow-sm" style="background: linear-gradient(135deg, #003399, #0044CC);">
                  <User class="w-4 h-4 text-white" />
                </div>
                <div class="min-w-0">
                  <p class="text-sm font-bold text-[#003399] leading-tight truncate">{{ sa.fullName }}</p>
                  <div class="flex flex-col gap-0.5 mt-0.5">
                    <!-- Registrar view: show student ID + grade -->
                    <template v-if="isRegistrar">
                      <span class="text-xs"><span class="font-semibold text-[#003399] bg-blue-100/60 px-1.5 py-0.2 rounded">#{{ sa.studentId }}</span></span>
                      <span class="text-xs text-gray-400 mt-0.5 leading-snug">{{ sa.gradeLevel }} · {{ sa.section }}</span>
                    </template>
                    <!-- Admin view: show role + email -->
                    <template v-else>
                      <div>
                        <span :class="`inline-flex px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-bold border shadow-xs ${getRoleBadgeColor(sa.role)}`">
                          {{ getRoleLabel(sa.role) }}
                        </span>
                      </div>
                      <span class="text-xs text-gray-400 mt-0.5 leading-snug truncate max-w-[160px]">{{ sa.email }}</span>
                    </template>
                  </div>
                </div>
              </div>
              <div class="flex items-center gap-1.5 text-gray-300 group-hover:text-[#003399] transition-colors flex-shrink-0 ml-2">
                <Lock class="w-3.5 h-3.5" />
              </div>
            </button>
            <div v-if="filteredSubAdmins.length === 0" class="col-span-full flex flex-col items-center justify-center py-16 text-gray-400">
              <div class="w-14 h-14 rounded-full bg-purple-50 flex items-center justify-center mb-3">
                <Shield class="w-7 h-7 text-purple-300" />
              </div>
              <p class="text-sm font-medium">{{ isRegistrar ? 'No students found.' : 'No sub-admins found.' }}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>

</template>
