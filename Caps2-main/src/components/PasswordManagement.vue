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
  <div class="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
    <!-- Header -->
    <div class="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-[#003399]">Password Management</h1>
        <p class="text-gray-500 text-sm mt-1">Force reset passwords for {{ isRegistrar ? 'students' : 'sub-admins' }}.</p>
      </div>
    </div>

    <div class="bg-white rounded-2xl shadow-sm border border-gray-100">
      <!-- PASSWORD MANAGEMENT CONTENT -->
      <div class="p-6 space-y-4">
        <!-- Reset sub-admin password form -->
        <div v-if="resetTarget" class="space-y-4 max-w-2xl mx-auto py-4">
          <div class="flex items-center gap-3 p-3 bg-purple-50 border border-purple-200 rounded-xl">
            <div class="w-9 h-9 bg-purple-100 rounded-full flex items-center justify-center flex-shrink-0">
              <User class="w-4 h-4 text-purple-700" />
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
          <div class="flex gap-3 pt-4">
            <button @click="resetTarget = null; resetNewPassword = ''; resetConfirmPassword = ''" class="flex-1 py-3 rounded-xl border-2 border-gray-200 text-gray-600 hover:bg-gray-50 font-semibold transition-colors">Cancel</button>
            <button
              @click="handleForceReset"
              :disabled="isResetting || !resetNewPassword || resetNewPassword !== resetConfirmPassword"
              class="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-semibold disabled:opacity-50 transition-colors"
            >
              <Loader2 v-if="isResetting" class="w-4 h-4 animate-spin" />
              <Lock v-else class="w-4 h-4" />
              {{ isResetting ? 'Resetting...' : 'Reset Password' }}
            </button>
          </div>
        </div>

        <!-- Sub-admin list -->
        <div v-else class="space-y-4">
          <!-- Search bar -->
          <div class="flex flex-col sm:flex-row gap-3 w-full">
            <div class="relative flex-1 w-full min-w-0">
              <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#003399]" />
              <input
                v-model="pwMgmtSearch"
                type="text"
                class="w-full border-2 border-[#66CCFF] focus:border-[#003399] rounded-xl px-4 py-3 outline-none text-sm pl-10 bg-[#F0F8FF] placeholder-gray-400 transition-colors"
                :placeholder="isRegistrar ? 'Search by name or student ID...' : 'Search by name or email...'"
              />
            </div>
            
            <div v-if="!isRegistrar" class="flex-1 w-full min-w-0 relative">
              <button 
                @click="isRoleDropdownOpen = !isRoleDropdownOpen"
                class="w-full flex items-center justify-between border-2 border-[#66CCFF] rounded-xl px-4 py-3 outline-none text-sm bg-[#F0F8FF] text-gray-700 transition-colors cursor-pointer font-medium"
                :class="{ 'border-[#003399]': isRoleDropdownOpen }"
              >
                <span class="uppercase truncate pr-2">{{ roleFilter === 'all' ? 'All Roles' : roleFilter }}</span>
                <span class="transform transition-transform duration-300 ease-in-out flex items-center justify-center shrink-0" :class="{ 'rotate-180': isRoleDropdownOpen }">
                  <ChevronDown class="w-5 h-5 text-[#003399]" />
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
                  class="absolute z-20 w-full mt-2 bg-white rounded-xl shadow-lg border border-[#66CCFF] py-2 overflow-hidden"
                >
                  <button 
                    @click="roleFilter = 'all'; isRoleDropdownOpen = false"
                    class="w-full text-left px-4 py-2.5 text-sm transition-colors uppercase font-medium"
                    :class="roleFilter === 'all' ? 'bg-[#003399] text-white' : 'text-gray-700 hover:bg-[#F0F8FF] hover:text-[#003399]'"
                  >
                    All Roles
                  </button>
                  <button 
                    v-for="role in availableRoles" 
                    :key="role" 
                    @click="roleFilter = role; isRoleDropdownOpen = false"
                    class="w-full text-left px-4 py-2.5 text-sm transition-colors uppercase font-medium"
                    :class="roleFilter === role ? 'bg-[#003399] text-white' : 'text-gray-700 hover:bg-[#F0F8FF] hover:text-[#003399]'"
                  >
                    {{ role }}
                  </button>
                </div>
              </transition>
              
              <!-- Transparent overlay to close dropdown -->
              <div 
                v-if="isRoleDropdownOpen" 
                @click="isRoleDropdownOpen = false" 
                class="fixed inset-0 z-10"
              ></div>
            </div>
          </div>

          <!-- Loading -->
          <div v-if="isLoadingSubAdmins" class="text-center py-12 text-gray-400">
            <Loader2 class="w-8 h-8 mx-auto animate-spin text-[#003399] opacity-50" />
            <p class="text-sm mt-2">Loading accounts...</p>
          </div>

          <!-- List -->
          <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            <div
              v-for="sa in filteredSubAdmins"
              :key="sa.id"
              class="flex items-center justify-between p-4 rounded-xl border-2 border-transparent hover:border-purple-300 hover:bg-purple-50 bg-gray-50 transition-all cursor-pointer group shadow-sm"
              @click="resetTarget = { id: isRegistrar ? sa.studentId : sa.id, name: sa.fullName, email: sa.email || sa.studentId, type: isRegistrar ? 'student' : 'subadmin' }; resetNewPassword = ''; resetConfirmPassword = ''; showResetPw = false"
            >
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 bg-gradient-to-br from-[#003399] to-[#0044CC] group-hover:from-purple-600 group-hover:to-purple-500 rounded-full flex items-center justify-center transition-colors flex-shrink-0">
                  <User class="w-5 h-5 text-white" />
                </div>
                <div>
                  <p class="text-sm font-bold text-gray-800">{{ sa.fullName }}</p>
                  <div class="flex flex-col gap-0.5 mt-0.5">
                    <!-- Registrar view: show student ID + grade -->
                    <template v-if="isRegistrar">
                      <span class="text-xs text-gray-500"><span class="font-semibold text-green-700 bg-green-100 px-1 rounded">{{ sa.studentId }}</span></span>
                      <span class="text-xs text-gray-400">Grade {{ sa.gradeLevel }} · {{ sa.section }}</span>
                    </template>
                    <!-- Admin view: show role + email -->
                    <template v-else>
                      <span class="text-xs text-gray-500"><span class="font-semibold text-blue-700 bg-blue-100 px-1 rounded uppercase">{{ sa.role }}</span></span>
                      <span class="text-xs text-gray-400 truncate max-w-[180px]">{{ sa.email }}</span>
                    </template>
                  </div>
                </div>
              </div>
              <div class="flex items-center gap-1.5 text-gray-300 group-hover:text-purple-500 transition-colors flex-shrink-0">
                <Lock class="w-5 h-5" />
              </div>
            </div>
            <div v-if="filteredSubAdmins.length === 0" class="col-span-full text-center py-12 text-gray-400 bg-gray-50 rounded-xl border border-dashed border-gray-200">
              <Shield class="w-12 h-12 mx-auto mb-3 opacity-20" />
              <p class="text-sm">{{ isRegistrar ? 'No students found.' : 'No sub-admins found.' }}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
