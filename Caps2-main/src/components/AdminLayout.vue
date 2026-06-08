<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { authService } from '../services/authService';
import { compressImage } from '../utils/imageUtils';
import { rbacService } from '../services/rbacService';
import { 
  LayoutDashboard, 
  Settings, 
  List, 
  Users, 
  UserCheck, 
  BarChart3,
  User,
  LogOut,
  X,
  Shield,
  Menu,
  Eye,
  EyeOff,
  Edit2,
  Lock,
  Activity,
  Bell,
  ChevronRight,
  ArrowLeft,
  Save,
  CheckCircle,
  Loader2,
  Upload,
  Camera
} from 'lucide-vue-next';

interface Props {
  activeModule: string;
  userName: string;
  userEmail?: string;
  userRole?: 'admin' | 'teacher' | 'principal' | 'registrar' | 'studentaffair';
  userId?: string; // sub_admins.id for non-admin roles
  organizationName?: string;
  electionPhase?: string;
}

const props = withDefaults(defineProps<Props>(), {
  userRole: 'admin',
  organizationName: 'Mindanao Mission Academy',
  electionPhase: 'No Active Election',
});

const emit = defineEmits<{
  moduleChange: [module: string];
  logout: [];
  nameUpdated: [newName: string];
}>();

const showUserMenu = ref(false);
const isMobileMenuOpen = ref(false);
const activeSettingsView = ref<'menu' | 'profile' | 'edit-profile' | 'change-password' | 'activity' | 'notifications'>('menu');

// Local override for display name — updates immediately after save without waiting for prop cycle
const localDisplayName = ref('');
const displayName = computed(() => localDisplayName.value || props.userName);
// Keep in sync when parent userName prop changes (e.g. after re-login)
watch(() => props.userName, (newVal) => { localDisplayName.value = newVal; }, { immediate: true });

// Edit profile state
const editName = ref('');
const isSavingName = ref(false);

// Change password state
const currentPassword = ref('');
const newPassword = ref('');
const confirmPassword = ref('');
const showCurrentPw = ref(false);
const showNewPw = ref(false);
const showConfirmPw = ref(false);
const isSavingPassword = ref(false);

// Profile photo (stored in localStorage per email)
const profilePhoto = ref('');
const photoInput = ref<HTMLInputElement | null>(null);
const loadPhoto = () => {
  if (props.userEmail) {
    profilePhoto.value = localStorage.getItem(`profile_photo_${props.userEmail}`) ?? '';
  }
};
const handlePhotoChange = async (e: Event) => {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { alert('Photo must be under 5 MB'); return; }
  try {
    profilePhoto.value = await compressImage(file, 200, 0.75);
  } catch {
    alert('Failed to process image');
  }
};

// Notification selection — only one active at a time; click active to deselect
const selectedNotif = ref<'system' | 'email' | 'candidacy' | null>('system');
const toggleNotif = (key: 'system' | 'email' | 'candidacy') => {
  selectedNotif.value = selectedNotif.value === key ? null : key;
};

const openSettings = () => {
  activeSettingsView.value = 'menu';
  loadPhoto();
  showUserMenu.value = true;
};
const closeSettings = () => {
  showUserMenu.value = false;
  activeSettingsView.value = 'menu';
};
const goBack = () => { activeSettingsView.value = 'menu'; };

const isMainAdmin = computed(() => props.userRole === 'admin');
const isPrincipal = computed(() => props.userRole === 'principal');
const isTeacher = computed(() => props.userRole === 'teacher');
const isRegistrar = computed(() => props.userRole === 'registrar');
const isStudentAffair = computed(() => props.userRole === 'studentaffair');

const getRoleDisplayName = computed(() => rbacService.getRoleLabel(props.userRole));

const phaseColor = computed(() => {
  switch (props.electionPhase) {
    case 'Filing of Candidacy':
      return 'bg-blue-500 text-white';
    case 'Voting':
      return 'bg-green-500 text-white';
    case 'Result':
      return 'bg-purple-500 text-white';
    case 'Election Not Started':
      return 'bg-gray-500 text-white';
    case 'Between Phases':
      return 'bg-amber-500 text-white';
    default:
      return 'bg-red-500 text-white';
  }
});

/** All possible admin sidebar items — filtered by RBAC at runtime. */
const ALL_MENU_ITEMS = [
  // Role-specific dashboards — appear first for their respective roles
  { id: 'teacher-dashboard',        label: 'Teacher Dashboard',             icon: LayoutDashboard },
  { id: 'registrar-dashboard',      label: 'Registrar Dashboard',           icon: LayoutDashboard },
  { id: 'studentaffair-dashboard',  label: 'Student Affairs Dashboard',     icon: LayoutDashboard },
  { id: 'core-header',              label: 'CORE',        isHeader: true },
  { id: 'dashboard',                label: 'Dashboard',            icon: LayoutDashboard },
  { id: 'election',                 label: 'Election Setup',        icon: Settings },
  { id: 'positions',                label: 'Positions',             icon: List },
  { id: 'candidate-management',     label: 'Candidates',            icon: Users },
  { id: 'student-management',       label: 'Students',              icon: UserCheck },
  { id: 'management-header',        label: 'MANAGEMENT', isHeader: true },
  { id: 'sub-admin-management',     label: 'Sub-Admins',            icon: Shield },
  { id: 'monitoring-header',        label: 'MONITORING', isHeader: true },
  { id: 'monitoring',               label: 'Live Dashboard',        icon: BarChart3 },
  { id: 'post-election',            label: 'Results',               icon: BarChart3 },
];

const menuItems = computed(() => {
  const role = props.userRole;
  const filtered: typeof ALL_MENU_ITEMS = [];
  let lastWasHeader = false;

  for (const item of ALL_MENU_ITEMS) {
    if (item.isHeader) {
      // Defer adding the header until we know there's at least one visible item after it
      lastWasHeader = true;
      filtered.push(item);
      continue;
    }
    if (rbacService.canAccessModule(role, item.id)) {
      lastWasHeader = false;
      filtered.push(item);
    }
  }

  // Remove any trailing header with no items after it
  while (filtered.length > 0 && filtered[filtered.length - 1].isHeader) {
    filtered.pop();
  }
  // Remove consecutive headers (header immediately followed by another header)
  return filtered.filter((item, i) => {
    if (!item.isHeader) return true;
    const next = filtered[i + 1];
    return next && !next.isHeader;
  });
});

// ── Save profile name ──────────────────────────────────────────────
const saveProfile = async () => {
  const trimmed = editName.value.trim();
  if (!trimmed) {
    alert('Name cannot be empty.');
    return;
  }
  isSavingName.value = true;
  try {
    if (isMainAdmin.value) {
      // Admin account — update by email
      if (!props.userEmail) throw new Error('No email found for admin account.');
      await authService.updateAdminName(props.userEmail, trimmed);
    } else {
      // Sub-admin — update by id
      if (!props.userId) throw new Error('No user ID found for this account.');
      await authService.updateSubAdminName(props.userId, trimmed);
    }
    localDisplayName.value = trimmed;
    emit('nameUpdated', trimmed);
    if (profilePhoto.value && props.userEmail) {
      localStorage.setItem(`profile_photo_${props.userEmail}`, profilePhoto.value);
    }
    alert('Profile updated successfully!');
    activeSettingsView.value = 'menu';
  } catch (err: any) {
    console.error('[Account Settings] saveProfile error:', err);
    alert(err?.message ?? 'Failed to update profile name.');
  } finally {
    isSavingName.value = false;
  }
};

// ── Change password ────────────────────────────────────────────────
const changePassword = async () => {
  if (!currentPassword.value) {
    alert('Please enter your current password.');
    return;
  }
  if (newPassword.value.length < 6) {
    alert('New password must be at least 6 characters.');
    return;
  }
  if (newPassword.value !== confirmPassword.value) {
    alert('New passwords do not match.');
    return;
  }
  isSavingPassword.value = true;
  try {
    if (isMainAdmin.value) {
      if (!props.userEmail) throw new Error('No email found for admin account.');
      await authService.updateAdminPassword(props.userEmail, currentPassword.value, newPassword.value);
    } else {
      if (!props.userId) throw new Error('No user ID found for this account.');
      await authService.updateSubAdminPassword(props.userId, currentPassword.value, newPassword.value);
    }
    currentPassword.value = '';
    newPassword.value = '';
    confirmPassword.value = '';
    alert('Password changed successfully!');
    activeSettingsView.value = 'menu';
  } catch (err: any) {
    console.error('[Account Settings] changePassword error:', err);
    alert(err?.message ?? 'Failed to change password.');
  } finally {
    isSavingPassword.value = false;
  }
};
</script>

<template>
  <div class="flex min-h-screen bg-gradient-to-br from-white to-[#F0F8FF]">
    
    <!-- Mobile Overlay -->
    <div 
      v-if="isMobileMenuOpen" 
      @click="isMobileMenuOpen = false"
      @touchstart="isMobileMenuOpen = false" 
      class="fixed inset-0 bg-black/50 z-40 lg:hidden backdrop-blur-sm cursor-pointer"
    ></div>

    <!-- Sidebar -->
    <aside :class="[
      'fixed inset-y-0 left-0 z-50 h-screen w-[240px] flex-shrink-0 bg-gradient-to-b from-[#003399] to-[#0044CC] border-r-4 border-[#FFCC33] flex flex-col shadow-2xl overflow-y-auto transition-transform duration-300 ease-in-out',
      isMobileMenuOpen ? 'translate-x-0' : 'mobile-sidebar-hide lg:translate-x-0'
    ]">
      <!-- Logo -->
      <div class="h-20 flex items-center justify-between lg:justify-center border-b-4 border-[#FFCC33] px-4 bg-white/10 flex-shrink-0 gap-2">
        <h1 class="text-white font-bold text-sm sm:text-lg leading-tight flex-1">CeSA Election System</h1>
        <button @click.stop="isMobileMenuOpen = false" @touchstart.stop="isMobileMenuOpen = false" class="lg:hidden p-2 text-white/70 hover:text-white hover:bg-white/10 rounded-lg transition-colors flex-shrink-0 cursor-pointer">
          <X class="w-7 h-7 pointer-events-none" />
        </button>
      </div>

      <!-- Navigation -->
      <nav class="flex-1 p-4">
        <ul class="space-y-1">
          <li v-for="(item, index) in menuItems" :key="item.id" :class="[item.isHeader && (index !== 0 ? 'mt-6 px-4 py-2' : 'mt-0 px-4 py-2')]">
            <span v-if="item.isHeader" class="text-xs font-bold text-[#FFCC33] tracking-widest">{{ item.label }}</span>
            <button
              v-else
              @click="emit('moduleChange', item.id); isMobileMenuOpen = false"
              :class="[
                'w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-all font-semibold',
                activeModule === item.id 
                  ? 'bg-white text-[#003399] shadow-lg' 
                  : 'text-white hover:text-[#FFCC33] hover:bg-white/10'
              ]"
            >
              <component :is="item.icon" class="w-5 h-5 flex-shrink-0" />
              <span>{{ item.label }}</span>
            </button>
          </li>
        </ul>
      </nav>

      <!-- Account Section -->
      <div class="p-4 border-t-2 border-white/20">
        <button
          @click="openSettings()"
          class="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-white hover:bg-white/10 transition-all"
        >
          <div class="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center flex-shrink-0">
            <User class="w-5 h-5" />
          </div>
          <div class="flex-1 text-left">
            <p class="text-sm font-semibold">{{ displayName }}</p>
            <p class="text-xs text-white/70">{{ getRoleDisplayName }}</p>
          </div>
        </button>
      </div>
    </aside>

    <!-- Main Content -->
    <div class="flex-1 flex flex-col min-w-0 desktop-content-margin overflow-x-hidden">
      <!-- Top Bar -->
      <header class="sticky top-0 z-30 h-20 bg-white border-b-4 border-[#FFCC33] shadow-md flex items-center justify-between px-4 md:px-8">
        <div class="flex items-center gap-3">
          <button 
            @click="isMobileMenuOpen = true" 
            class="lg:hidden p-2 -ml-2 text-[#003399] hover:bg-gray-100 rounded-lg transition-colors"
          >
            <Menu class="w-6 h-6" />
          </button>
          <div>
            <h2 class="text-[#003399] text-lg md:text-2xl font-bold line-clamp-1">{{ organizationName }}</h2>
            <div class="flex items-center gap-2 mt-1">
              <span :class="['px-3 py-1 rounded-full text-xs font-semibold', phaseColor]">
                {{ electionPhase }}
              </span>
            </div>
          </div>
        </div>
        
        <button
          @click="emit('logout')"
          class="flex items-center gap-2 px-4 py-2 bg-white hover:bg-red-50 text-gray-700 hover:text-red-700 rounded-lg border-2 border-gray-300 hover:border-red-300 transition-all shadow-md"
        >
          <LogOut class="w-4 h-4" />
          Logout
        </button>
      </header>

      <!-- Content Area -->
      <main class="flex-1 overflow-auto">
        <slot></slot>
      </main>
    </div>

    <!-- Account Settings Modal -->
    <div v-if="showUserMenu" class="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div class="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-[#66CCFF]/30 overflow-hidden">
        
        <!-- Header -->
        <div class="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-[#003399] to-[#0044CC]">
          <div class="flex items-center gap-2">
            <button v-if="activeSettingsView !== 'menu'" @click="goBack()" class="p-1.5 hover:bg-white/20 rounded-lg transition-colors mr-1">
              <ArrowLeft class="w-4 h-4 text-white" />
            </button>
            <h3 class="text-white text-lg font-bold">
              {{ activeSettingsView === 'menu' ? 'Account Settings' :
                 activeSettingsView === 'profile' ? 'View Profile' :
                 activeSettingsView === 'edit-profile' ? 'Edit Profile' :
                 activeSettingsView === 'change-password' ? 'Change Password' :
                 activeSettingsView === 'activity' ? 'Activity Logs' : 'Notification Settings' }}
            </h3>
          </div>
          <button @click="closeSettings()" class="p-2 hover:bg-white/20 rounded-lg transition-colors">
            <X class="w-5 h-5 text-white" />
          </button>
        </div>

        <!-- MAIN MENU -->
        <div v-if="activeSettingsView === 'menu'" class="p-4">
          <!-- Profile summary -->
          <div class="flex items-center gap-4 px-3 py-4 mb-2">
            <div class="w-14 h-14 rounded-full overflow-hidden flex-shrink-0 border-2 border-[#66CCFF] shadow">
              <img v-if="profilePhoto" :src="profilePhoto" alt="Profile" class="w-full h-full object-cover" />
              <div v-else class="w-full h-full bg-gradient-to-br from-[#003399] to-[#0044CC] flex items-center justify-center">
                <User class="w-7 h-7 text-white" />
              </div>
            </div>
            <div>
              <p class="text-[#003399] font-bold text-base">{{ displayName }}</p>
              <p class="text-sm text-gray-500">{{ getRoleDisplayName }}</p>
              <p v-if="userEmail" class="text-xs text-gray-400">{{ userEmail }}</p>
            </div>
          </div>

          <!-- Menu items -->
          <div class="space-y-1">
            <button @click="activeSettingsView = 'profile'" class="w-full flex items-center justify-between px-4 py-3 rounded-xl hover:bg-[#F0F8FF] transition-colors group">
              <div class="flex items-center gap-3">
                <div class="w-9 h-9 bg-blue-50 rounded-lg flex items-center justify-center group-hover:bg-blue-100 transition-colors">
                  <Eye class="w-4 h-4 text-[#003399]" />
                </div>
                <span class="text-gray-700 font-medium">View Profile</span>
              </div>
              <ChevronRight class="w-4 h-4 text-gray-400" />
            </button>

            <button @click="editName = displayName; activeSettingsView = 'edit-profile'" class="w-full flex items-center justify-between px-4 py-3 rounded-xl hover:bg-[#F0F8FF] transition-colors group">
              <div class="flex items-center gap-3">
                <div class="w-9 h-9 bg-green-50 rounded-lg flex items-center justify-center group-hover:bg-green-100 transition-colors">
                  <Edit2 class="w-4 h-4 text-green-600" />
                </div>
                <span class="text-gray-700 font-medium">Edit Profile / Name</span>
              </div>
              <ChevronRight class="w-4 h-4 text-gray-400" />
            </button>

            <button @click="currentPassword = ''; newPassword = ''; confirmPassword = ''; activeSettingsView = 'change-password'" class="w-full flex items-center justify-between px-4 py-3 rounded-xl hover:bg-[#F0F8FF] transition-colors group">
              <div class="flex items-center gap-3">
                <div class="w-9 h-9 bg-yellow-50 rounded-lg flex items-center justify-center group-hover:bg-yellow-100 transition-colors">
                  <Lock class="w-4 h-4 text-yellow-600" />
                </div>
                <span class="text-gray-700 font-medium">Change Password</span>
              </div>
              <ChevronRight class="w-4 h-4 text-gray-400" />
            </button>

            <button @click="activeSettingsView = 'activity'" class="w-full flex items-center justify-between px-4 py-3 rounded-xl hover:bg-[#F0F8FF] transition-colors group">
              <div class="flex items-center gap-3">
                <div class="w-9 h-9 bg-purple-50 rounded-lg flex items-center justify-center group-hover:bg-purple-100 transition-colors">
                  <Activity class="w-4 h-4 text-purple-600" />
                </div>
                <span class="text-gray-700 font-medium">Activity Logs</span>
              </div>
              <ChevronRight class="w-4 h-4 text-gray-400" />
            </button>

            <button @click="activeSettingsView = 'notifications'" class="w-full flex items-center justify-between px-4 py-3 rounded-xl hover:bg-[#F0F8FF] transition-colors group">
              <div class="flex items-center gap-3">
                <div class="w-9 h-9 bg-orange-50 rounded-lg flex items-center justify-center group-hover:bg-orange-100 transition-colors">
                  <Bell class="w-4 h-4 text-orange-500" />
                </div>
                <span class="text-gray-700 font-medium">Notification Settings</span>
              </div>
              <ChevronRight class="w-4 h-4 text-gray-400" />
            </button>

            <div class="pt-2 border-t border-gray-100 mt-2">
              <button @click="emit('logout')" class="w-full flex items-center justify-between px-4 py-3 rounded-xl hover:bg-red-50 transition-colors group">
                <div class="flex items-center gap-3">
                  <div class="w-9 h-9 bg-red-50 rounded-lg flex items-center justify-center group-hover:bg-red-100 transition-colors">
                    <LogOut class="w-4 h-4 text-red-500" />
                  </div>
                  <span class="text-red-600 font-medium">Sign Out</span>
                </div>
              </button>
            </div>
          </div>
        </div>

        <!-- VIEW PROFILE -->
        <div v-else-if="activeSettingsView === 'profile'" class="p-6 space-y-4">
          <div class="flex justify-center">
            <div class="w-24 h-24 rounded-full overflow-hidden border-4 border-[#66CCFF] shadow-lg">
              <img v-if="profilePhoto" :src="profilePhoto" alt="Profile" class="w-full h-full object-cover" />
              <div v-else class="w-full h-full bg-gradient-to-br from-[#003399] to-[#0044CC] flex items-center justify-center">
                <User class="w-12 h-12 text-white" />
              </div>
            </div>
          </div>
          <div class="space-y-3">
            <div class="bg-gray-50 rounded-xl px-4 py-3">
              <p class="text-xs text-gray-400 mb-1">Full Name</p>
              <p class="text-gray-800 font-semibold">{{ displayName }}</p>
            </div>
            <div class="bg-gray-50 rounded-xl px-4 py-3">
              <p class="text-xs text-gray-400 mb-1">Role</p>
              <p class="text-gray-800 font-semibold">{{ getRoleDisplayName }}</p>
            </div>
            <div v-if="userEmail" class="bg-gray-50 rounded-xl px-4 py-3">
              <p class="text-xs text-gray-400 mb-1">Email Address</p>
              <p class="text-gray-800 font-semibold">{{ userEmail }}</p>
            </div>
          </div>
        </div>

        <!-- EDIT PROFILE -->
        <div v-else-if="activeSettingsView === 'edit-profile'" class="p-6 space-y-4">
          <!-- Photo Upload -->
          <div class="flex flex-col items-center gap-3">
            <div class="relative w-24 h-24 rounded-full overflow-hidden border-4 border-[#66CCFF] shadow-lg">
              <img v-if="profilePhoto" :src="profilePhoto" alt="Profile" class="w-full h-full object-cover" />
              <div v-else class="w-full h-full bg-gradient-to-br from-[#003399] to-[#0044CC] flex items-center justify-center">
                <User class="w-12 h-12 text-white" />
              </div>
              <button
                @click="photoInput?.click()"
                class="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity rounded-full"
              >
                <Camera class="w-7 h-7 text-white" />
              </button>
            </div>
            <input ref="photoInput" type="file" accept="image/*" class="hidden" @change="handlePhotoChange" />
            <button
              @click="photoInput?.click()"
              class="flex items-center gap-2 px-4 py-2 text-sm bg-[#F0F8FF] text-[#003399] border-2 border-[#66CCFF] rounded-xl hover:bg-[#e0f0ff] transition-colors font-semibold"
            >
              <Upload class="w-4 h-4" />
              {{ profilePhoto ? 'Change Photo' : 'Upload Photo' }}
            </button>
            <p class="text-xs text-gray-400">Max 2 MB · JPG, PNG, or WEBP</p>
          </div>

          <div class="space-y-3">
            <div>
              <label class="text-sm font-medium text-gray-600 mb-1 block">Display Name</label>
              <input v-model="editName" type="text" class="w-full border-2 border-[#66CCFF] focus:border-[#003399] rounded-xl px-4 py-3 outline-none transition-colors" placeholder="Enter your name" />
            </div>
            <div v-if="userEmail">
              <label class="text-sm font-medium text-gray-600 mb-1 block">Email Address</label>
              <input :value="userEmail" disabled type="text" class="w-full border-2 border-gray-200 rounded-xl px-4 py-3 outline-none bg-gray-50 text-gray-400 cursor-not-allowed" />
              <p class="text-xs text-gray-400 mt-1">Email cannot be changed here</p>
            </div>
          </div>
          <button
            @click="saveProfile"
            :disabled="isSavingName"
            class="w-full flex items-center justify-center gap-2 px-4 py-3 bg-[#003399] text-white rounded-xl hover:bg-[#002266] disabled:opacity-60 disabled:cursor-not-allowed transition-colors font-semibold"
          >
            <Loader2 v-if="isSavingName" class="w-4 h-4 animate-spin" />
            <Save v-else class="w-4 h-4" />
            {{ isSavingName ? 'Saving...' : 'Save Changes' }}
          </button>
        </div>

        <!-- CHANGE PASSWORD -->
        <div v-else-if="activeSettingsView === 'change-password'" class="p-6 space-y-4">
          <div class="space-y-3">
            <div>
              <label class="text-sm font-medium text-gray-600 mb-1 block">Current Password</label>
              <div class="relative">
                <input v-model="currentPassword" :type="showCurrentPw ? 'text' : 'password'" class="w-full border-2 border-[#66CCFF] focus:border-[#003399] rounded-xl px-4 py-3 outline-none transition-colors pr-12" placeholder="Enter current password" />
                <button type="button" @click="showCurrentPw = !showCurrentPw" class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  <EyeOff v-if="showCurrentPw" class="w-4 h-4" />
                  <Eye v-else class="w-4 h-4" />
                </button>
              </div>
            </div>
            <div>
              <label class="text-sm font-medium text-gray-600 mb-1 block">New Password</label>
              <div class="relative">
                <input v-model="newPassword" :type="showNewPw ? 'text' : 'password'" class="w-full border-2 border-[#66CCFF] focus:border-[#003399] rounded-xl px-4 py-3 outline-none transition-colors pr-12" placeholder="Enter new password" />
                <button type="button" @click="showNewPw = !showNewPw" class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  <EyeOff v-if="showNewPw" class="w-4 h-4" />
                  <Eye v-else class="w-4 h-4" />
                </button>
              </div>
            </div>
            <div>
              <label class="text-sm font-medium text-gray-600 mb-1 block">Confirm New Password</label>
              <div class="relative">
                <input v-model="confirmPassword" :type="showConfirmPw ? 'text' : 'password'" class="w-full border-2 border-[#66CCFF] focus:border-[#003399] rounded-xl px-4 py-3 outline-none transition-colors pr-12" placeholder="Confirm new password" />
                <button type="button" @click="showConfirmPw = !showConfirmPw" class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  <EyeOff v-if="showConfirmPw" class="w-4 h-4" />
                  <Eye v-else class="w-4 h-4" />
                </button>
              </div>
              <p v-if="confirmPassword && newPassword !== confirmPassword" class="text-xs text-red-500 mt-1">Passwords do not match</p>
              <p v-else-if="confirmPassword && newPassword === confirmPassword" class="text-xs text-green-600 mt-1 flex items-center gap-1"><CheckCircle class="w-3 h-3" /> Passwords match</p>
            </div>
          </div>
          <button
            @click="changePassword"
            :disabled="isSavingPassword"
            class="w-full flex items-center justify-center gap-2 px-4 py-3 bg-[#003399] text-white rounded-xl hover:bg-[#002266] disabled:opacity-60 disabled:cursor-not-allowed transition-colors font-semibold"
          >
            <Loader2 v-if="isSavingPassword" class="w-4 h-4 animate-spin" />
            <Lock v-else class="w-4 h-4" />
            {{ isSavingPassword ? 'Updating...' : 'Update Password' }}
          </button>
        </div>

        <!-- ACTIVITY LOGS -->
        <div v-else-if="activeSettingsView === 'activity'" class="p-6">
          <div class="space-y-3">
            <div class="flex items-start gap-3 p-3 bg-gray-50 rounded-xl">
              <div class="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                <LogOut class="w-4 h-4 text-blue-600" />
              </div>
              <div>
                <p class="text-sm font-medium text-gray-700">Logged in</p>
                <p class="text-xs text-gray-400">Today, {{ new Date().toLocaleTimeString() }}</p>
              </div>
            </div>
            <div class="text-center py-8 text-gray-400">
              <Activity class="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p class="text-sm">Full activity history coming soon</p>
            </div>
          </div>
        </div>

        <!-- NOTIFICATION SETTINGS -->
        <div v-else-if="activeSettingsView === 'notifications'" class="p-6 space-y-3">
          <p class="text-xs text-gray-400 mb-1">Select one notification type (tap again to deselect)</p>

          <button
            type="button"
            @click="toggleNotif('system')"
            :class="['w-full flex items-center justify-between p-4 rounded-xl border-2 transition-all text-left', selectedNotif === 'system' ? 'bg-[#F0F8FF] border-[#003399]' : 'bg-gray-50 border-transparent hover:border-gray-200']"
          >
            <div>
              <p :class="['text-sm font-medium', selectedNotif === 'system' ? 'text-[#003399]' : 'text-gray-700']">System Notifications</p>
              <p class="text-xs text-gray-400">Election updates and alerts</p>
            </div>
            <div :class="['w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all', selectedNotif === 'system' ? 'border-[#003399] bg-[#003399]' : 'border-gray-300 bg-white']"
            >
              <div v-if="selectedNotif === 'system'" class="w-2 h-2 bg-white rounded-full"></div>
            </div>
          </button>

          <button
            type="button"
            @click="toggleNotif('email')"
            :class="['w-full flex items-center justify-between p-4 rounded-xl border-2 transition-all text-left', selectedNotif === 'email' ? 'bg-[#F0F8FF] border-[#003399]' : 'bg-gray-50 border-transparent hover:border-gray-200']"
          >
            <div>
              <p :class="['text-sm font-medium', selectedNotif === 'email' ? 'text-[#003399]' : 'text-gray-700']">Email Notifications</p>
              <p class="text-xs text-gray-400">Get notified via email</p>
            </div>
            <div :class="['w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all', selectedNotif === 'email' ? 'border-[#003399] bg-[#003399]' : 'border-gray-300 bg-white']"
            >
              <div v-if="selectedNotif === 'email'" class="w-2 h-2 bg-white rounded-full"></div>
            </div>
          </button>

          <button
            type="button"
            @click="toggleNotif('candidacy')"
            :class="['w-full flex items-center justify-between p-4 rounded-xl border-2 transition-all text-left', selectedNotif === 'candidacy' ? 'bg-[#F0F8FF] border-[#003399]' : 'bg-gray-50 border-transparent hover:border-gray-200']"
          >
            <div>
              <p :class="['text-sm font-medium', selectedNotif === 'candidacy' ? 'text-[#003399]' : 'text-gray-700']">Candidacy Alerts</p>
              <p class="text-xs text-gray-400">New applications submitted</p>
            </div>
            <div :class="['w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all', selectedNotif === 'candidacy' ? 'border-[#003399] bg-[#003399]' : 'border-gray-300 bg-white']"
            >
              <div v-if="selectedNotif === 'candidacy'" class="w-2 h-2 bg-white rounded-full"></div>
            </div>
          </button>
        </div>

      </div>
    </div>
  </div>
</template>

<style scoped>
@media (max-width: 1023px) {
  .mobile-sidebar-hide {
    transform: translateX(-100%) !important;
  }
}
@media (min-width: 1024px) {
  .desktop-content-margin {
    margin-left: 240px !important;
  }
}
</style>
