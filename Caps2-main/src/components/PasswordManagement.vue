<script setup lang="ts">
import { ref, computed, watch, onMounted, nextTick } from 'vue';
import {
  Shield,
  User,
  KeyRound,
  Loader2,
  Search,
  ChevronLeft,
  ChevronRight,
  Clock,
  X
} from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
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

const getRoleSlug = (role?: string) => {
  switch (role) {
    case 'teacher':
    case 'principal':
    case 'registrar':
    case 'studentaffair':
      return role;
    default:
      return 'teacher';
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

const totalAccounts = computed(() =>
  isRegistrar.value ? studentsList.value.length : subAdminsList.value.length
);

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

const pendingResetCount = computed(() => {
  const list = isRegistrar.value ? studentsList.value : subAdminsList.value;
  return list.filter(hasPendingReset).length;
});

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
    alert(`Password for "${resetTarget.value.name}" has been reset to default (${defaultPw}). An automated email notification has been dispatched.`);
    closeResetModal();
  } catch (e: any) {
    alert('Failed to reset password: ' + (e.message || 'Unknown error'));
  } finally {
    isResetting.value = false;
  }
};
</script>

<template>
  <div class="pm-root">
    <!-- 30% Opacity School Seal Watermark matching LandingPage -->
    <div class="pm-watermark-sticky" aria-hidden="true">
      <div class="pm-watermark-frame">
        <img :src="mmaLogo" alt="" />
      </div>
    </div>

    <div class="pm-inner">
      <!-- Directory Card: Header, Filters, Account List & Pagination -->
      <section class="pm-card" aria-labelledby="pm-heading">
        <header class="pm-card-head">
          <div class="pm-head-left">
            <span class="ico ico--gold" aria-hidden="true"><KeyRound /></span>
            <div class="min-w-0">
              <h1 id="pm-heading">{{ isRegistrar ? 'Student Password Recovery' : 'Password Management' }}</h1>
              <p class="pm-sub">
                <template v-if="isLoadingSubAdmins">Loading active accounts…</template>
                <template v-else>
                  {{ filteredSubAdmins.length }} of {{ totalAccounts }} {{ isRegistrar ? 'active students' : 'sub-admin accounts' }} shown
                </template>
              </p>
            </div>
          </div>

          <div v-if="!isLoadingSubAdmins && pendingResetCount > 0" class="pm-pending-summary" role="status">
            <Clock aria-hidden="true" />
            <span>{{ pendingResetCount }} {{ pendingResetCount === 1 ? 'reset request' : 'reset requests' }}</span>
          </div>
        </header>

        <!-- Search & Role Filter Strip -->
        <div class="pm-controls">
          <div class="pm-search-wrap">
            <Search class="pm-search-ico" aria-hidden="true" />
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
              :placeholder="isRegistrar ? 'Search by name or student ID…' : 'Search by name or email…'"
              :aria-label="isRegistrar ? 'Search students' : 'Search sub-admins'"
              class="pm-search-input"
            />
          </div>

          <div v-if="!isRegistrar" class="pm-role-select">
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
              className="py-2 font-medium bg-white text-[#0f1b3d]"
            />
          </div>
        </div>

        <!-- Skeleton Loading State -->
        <div v-if="isLoadingSubAdmins" class="pm-skeleton-wrap">
          <div class="pm-skeleton-desktop">
            <div class="pm-skeleton-head">
              <Skeleton width="7rem" height="0.875rem" />
              <Skeleton width="5rem" height="0.875rem" />
              <Skeleton width="6rem" height="0.875rem" />
              <Skeleton width="5rem" height="0.875rem" />
            </div>
            <div v-for="i in 6" :key="i" class="pm-skeleton-row">
              <div class="pm-skeleton-user">
                <Skeleton width="2.25rem" height="2.25rem" className="rounded-full flex-shrink-0" />
                <div class="pm-skeleton-lines">
                  <Skeleton width="9.5rem" height="0.875rem" />
                  <Skeleton width="6.5rem" height="0.75rem" />
                </div>
              </div>
              <Skeleton width="5rem" height="1.5rem" className="rounded-full" />
              <Skeleton width="5.5rem" height="0.875rem" />
              <Skeleton width="7.5rem" height="2.125rem" className="rounded-full" />
            </div>
          </div>

          <div class="pm-skeleton-mobile">
            <div v-for="i in 5" :key="i" class="pm-skeleton-mcard">
              <div class="pm-skeleton-mtop">
                <Skeleton width="8.5rem" height="1rem" />
                <Skeleton width="4rem" height="1.25rem" className="rounded-full" />
              </div>
              <Skeleton width="11rem" height="0.75rem" />
              <div class="pm-skeleton-mtop">
                <Skeleton width="5rem" height="0.75rem" />
                <Skeleton width="4.5rem" height="1.75rem" className="rounded-full" />
              </div>
            </div>
          </div>
        </div>

        <!-- Empty State -->
        <div v-else-if="filteredSubAdmins.length === 0" class="pm-empty">
          <div class="pm-empty-ico" aria-hidden="true">
            <Shield />
          </div>
          <h3>{{ isRegistrar ? 'No Students Found' : 'No Sub-Admins Found' }}</h3>
          <p>
            {{ isRegistrar ? 'No student records match your search criteria.' : 'No sub-admin accounts match your search or role filter.' }}
          </p>
        </div>

        <!-- Table & Mobile View -->
        <div v-else>
          <!-- Desktop Table (640px and up) -->
          <div class="pm-table-wrap">
            <table class="pm-table">
              <thead>
                <tr>
                  <th scope="col">{{ isRegistrar ? 'Student' : 'Sub-Admin' }}</th>
                  <th scope="col">{{ isRegistrar ? 'Grade & Section' : 'Role' }}</th>
                  <th scope="col">Date Created</th>
                  <th scope="col" class="th-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="account in paginatedAccounts" :key="account.id">
                  <td>
                    <div class="pm-user-cell">
                      <span class="pm-avatar" aria-hidden="true"><User /></span>
                      <div class="min-w-0">
                        <div class="pm-name-row">
                          <p class="pm-user-name">{{ account.fullName }}</p>
                          <span v-if="hasPendingReset(account)" class="pm-pending-pill">
                            <Clock aria-hidden="true" />
                            <span>Reset Requested</span>
                          </span>
                        </div>
                        <p class="pm-user-email">
                          {{ isRegistrar ? (account.email || `#${account.studentId}`) : account.email }}
                        </p>
                      </div>
                    </div>
                  </td>

                  <td>
                    <span v-if="isRegistrar" class="pm-role-pill pm-role-pill--student">
                      Grade {{ account.gradeLevel }} · {{ account.section }}
                    </span>
                    <span v-else :class="['pm-role-pill', `pm-role-pill--${getRoleSlug(account.role)}`]">
                      {{ getRoleLabel(account.role) }}
                    </span>
                  </td>

                  <td class="pm-date-cell">
                    {{ account.createdAt ? new Date(account.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Oct 20, 2026' }}
                  </td>

                  <td class="td-right">
                    <button
                      type="button"
                      @click="openResetModal(account)"
                      class="pm-reset-btn"
                      :aria-label="`Reset password for ${account.fullName}`"
                    >
                      <KeyRound aria-hidden="true" />
                      <span>Reset Password</span>
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Mobile Cards (below 640px) -->
          <div class="pm-mobile-list">
            <article v-for="account in paginatedAccounts" :key="account.id" class="pm-mobile-card">
              <div class="pm-mobile-main">
                <div class="pm-mobile-top">
                  <span class="pm-user-name">{{ account.fullName }}</span>
                  <span v-if="hasPendingReset(account)" class="pm-pending-pill">
                    <Clock aria-hidden="true" />
                    <span>Reset Requested</span>
                  </span>
                  <span v-if="isRegistrar" class="pm-role-pill pm-role-pill--student">
                    Grade {{ account.gradeLevel }} · {{ account.section }}
                  </span>
                  <span v-else :class="['pm-role-pill', `pm-role-pill--${getRoleSlug(account.role)}`]">
                    {{ getRoleLabel(account.role) }}
                  </span>
                </div>

                <p class="pm-user-email">
                  {{ isRegistrar ? (account.email || `#${account.studentId}`) : account.email }}
                </p>

                <p class="pm-mobile-date">
                  {{ account.createdAt ? new Date(account.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Oct 20, 2026' }}
                </p>
              </div>

              <button
                type="button"
                @click="openResetModal(account)"
                class="pm-reset-btn pm-reset-btn--sm"
                :aria-label="`Reset password for ${account.fullName}`"
              >
                <KeyRound aria-hidden="true" />
                <span>Reset</span>
              </button>
            </article>
          </div>

          <!-- Pagination Bar -->
          <nav
            v-if="filteredSubAdmins.length > pageSize"
            class="pm-pagination"
            aria-label="Accounts pagination"
          >
            <p class="pm-page-summary">
              Showing
              <strong>{{ (currentPage - 1) * pageSize + 1 }}</strong>
              to
              <strong>{{ Math.min(currentPage * pageSize, filteredSubAdmins.length) }}</strong>
              of
              <strong>{{ filteredSubAdmins.length }}</strong>
              {{ isRegistrar ? 'students' : 'accounts' }}
            </p>

            <div class="pm-page-controls">
              <button
                type="button"
                @click="prevPage"
                :disabled="currentPage === 1"
                class="pm-page-nav"
              >
                <ChevronLeft aria-hidden="true" />
                <span>Prev</span>
              </button>

              <div class="pm-page-numbers">
                <button
                  v-for="(p, idx) in visiblePages"
                  :key="idx"
                  type="button"
                  @click="typeof p === 'number' && goToPage(p)"
                  :disabled="p === '...'"
                  :aria-current="p === currentPage ? 'page' : undefined"
                  :class="[
                    'pm-page-num',
                    p === currentPage ? 'pm-page-num--active' : p === '...' ? 'pm-page-num--dots' : ''
                  ]"
                >
                  {{ p }}
                </button>
              </div>

              <button
                type="button"
                @click="nextPage"
                :disabled="currentPage === totalPages"
                class="pm-page-nav"
              >
                <span>Next</span>
                <ChevronRight aria-hidden="true" />
              </button>
            </div>
          </nav>
        </div>
      </section>
    </div>

    <!-- Reset Password Modal -->
    <BaseModal
      :open="showResetModal && !!resetTarget"
      @update:open="!$event && closeResetModal()"
      maxWidth="md"
    >
      <template #header v-if="resetTarget">
        <div class="pm-modal-head">
          <div class="pm-modal-head-left">
            <span class="pm-modal-head-ico" aria-hidden="true"><KeyRound /></span>
            <div>
              <h2>Reset Password</h2>
              <p>Reset to default credentials</p>
            </div>
          </div>
          <button type="button" @click="closeResetModal" aria-label="Close modal" class="pm-modal-close">
            <X aria-hidden="true" />
          </button>
        </div>
      </template>

      <template #default v-if="resetTarget">
        <div class="pm-modal-body">
          <!-- Account Summary Card -->
          <div class="pm-detail-hero">
            <span class="pm-detail-avatar" aria-hidden="true"><User /></span>
            <div class="min-w-0 flex-1">
              <h3>{{ resetTarget.name }}</h3>
              <p class="pm-detail-email">{{ resetTarget.email }}</p>
            </div>
            <span
              v-if="resetTarget.role"
              :class="['pm-role-pill', `pm-role-pill--${getRoleSlug(resetTarget.role)}`]"
            >
              {{ getRoleLabel(resetTarget.role) }}
            </span>
            <span v-else-if="resetTarget.type === 'student'" class="pm-role-pill pm-role-pill--student">
              Student
            </span>
          </div>

          <p class="pm-modal-copy">
            <template v-if="resetTarget.type === 'student'">
              The student's password will be reset to their Student ID (<code class="pm-code">{{ targetDefaultPassword }}</code>). An automated confirmation email containing their credentials will be dispatched to <strong>{{ resetTarget.email }}</strong>.
            </template>
            <template v-else>
              The administrator's password will be reset to their default password (<code class="pm-code">{{ targetDefaultPassword }}</code>). An automated confirmation email containing their credentials will be dispatched to <strong>{{ resetTarget.email }}</strong>.
            </template>
          </p>

          <!-- Notification Dispatch Info Box -->
          <div class="pm-modal-notice">
            <Shield class="pm-modal-notice-ico" aria-hidden="true" />
            <span>The user can immediately sign in with this default password and update it in their profile settings.</span>
          </div>
        </div>
      </template>

      <template #footer v-if="resetTarget">
        <div class="pm-modal-foot">
          <button
            type="button"
            @click="closeResetModal"
            :disabled="isResetting"
            class="pm-modal-btn pm-modal-btn--ghost"
          >
            Cancel
          </button>
          <button
            type="button"
            @click="handleForceReset"
            :disabled="isResetting"
            class="pm-modal-btn pm-modal-btn--brand"
          >
            <Loader2 v-if="isResetting" class="pm-spin" aria-hidden="true" />
            <KeyRound v-else aria-hidden="true" />
            <span>{{ isResetting ? 'Resetting…' : 'Confirm Reset' }}</span>
          </button>
        </div>
      </template>
    </BaseModal>
  </div>
</template>

<style scoped>
.pm-root {
  --bg: #ffffff;
  --soft: #eef4ff;
  --fg: #0f1b3d;
  --muted: #475569;
  --line: #d5deee;
  --brand: #1d4ed8;
  --brand-h: #1741b8;
  --gold: #f5b700;
  --head: "Outfit", "Segoe UI", system-ui, sans-serif;
  --body: "Work Sans", "Segoe UI", system-ui, sans-serif;
  position: relative;
  min-height: 100%;
  font-family: var(--body);
  color: var(--fg);
  background: radial-gradient(900px 420px at 88% 0%, rgba(214, 230, 255, 0.72) 0%, transparent 65%),
    linear-gradient(180deg, rgba(238, 244, 255, 0.78), rgba(255, 255, 255, 0.65));
}

.pm-watermark-sticky {
  position: sticky;
  top: 0;
  height: 0;
  z-index: 0;
  pointer-events: none;
  overflow: visible;
}

.pm-watermark-frame {
  height: calc(100vh - 80px);
  display: grid;
  place-items: center;
  overflow: hidden;
}

.pm-watermark-frame img {
  width: min(56vw, 460px);
  height: min(56vw, 460px);
  max-width: none;
  object-fit: contain;
  opacity: 0.3;
}

.pm-inner {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: none;
  margin: 0;
  padding: 20px 16px 32px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.pm-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 22px;
  box-shadow: 0 14px 32px rgba(15, 27, 61, 0.05);
  overflow: hidden;
}

.pm-card-head {
  padding: 18px 22px;
  background: var(--soft);
  border-bottom: 1px solid var(--line);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 18px;
}

.pm-head-left {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}

.ico {
  width: 44px;
  height: 44px;
  border-radius: 13px;
  display: grid;
  place-items: center;
  flex: none;
}

.ico svg {
  width: 21px;
  height: 21px;
}

.ico--gold {
  background: var(--gold);
  color: #1a1300;
}

.pm-card-head h1 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--fg);
}

.pm-sub {
  margin: 3px 0 0;
  font-size: 0.84rem;
  color: var(--muted);
}

.pm-pending-summary {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 999px;
  background: #fffbeb;
  border: 1px solid #fde68a;
  color: #92400e;
  font-size: 0.78rem;
  font-weight: 700;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.pm-pending-summary svg {
  width: 14px;
  height: 14px;
  flex: none;
}

/* Search & Filter Strip */
.pm-controls {
  padding: 14px 22px;
  background: #ffffff;
  border-bottom: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.pm-search-wrap {
  position: relative;
  flex: 1;
}

.pm-search-ico {
  position: absolute;
  left: 14px;
  top: 50%;
  transform: translateY(-50%);
  width: 16px;
  height: 16px;
  color: var(--muted);
  pointer-events: none;
}

.pm-search-input {
  width: 100%;
  min-height: 40px;
  padding: 8px 14px 8px 40px;
  border: 1.5px solid var(--line);
  border-radius: 12px;
  background: #f8fafc;
  color: var(--fg);
  font-family: var(--body);
  font-size: 0.88rem;
  outline: none;
  box-sizing: border-box;
  transition: border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;
}

.pm-search-input::placeholder {
  color: #64748b;
  opacity: 0.85;
}

.pm-search-input:focus {
  border-color: var(--brand);
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
  background: #ffffff;
}

.pm-role-select {
  width: 100%;
}

/* Skeleton State */
.pm-skeleton-wrap {
  padding: 20px 22px;
}

.pm-skeleton-desktop {
  display: none;
  flex-direction: column;
  gap: 14px;
}

.pm-skeleton-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--line);
}

.pm-skeleton-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid #eef3fb;
}

.pm-skeleton-row:last-child {
  border-bottom: 0;
}

.pm-skeleton-user {
  display: flex;
  align-items: center;
  gap: 12px;
}

.pm-skeleton-lines {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.pm-skeleton-mobile {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.pm-skeleton-mcard {
  border: 1px solid var(--line);
  border-radius: 16px;
  padding: 12px 14px;
  background: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.pm-skeleton-mtop {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

/* Empty State */
.pm-empty {
  padding: 56px 24px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.pm-empty-ico {
  width: 56px;
  height: 56px;
  border-radius: 16px;
  background: var(--soft);
  color: var(--brand);
  display: grid;
  place-items: center;
  margin-bottom: 6px;
}

.pm-empty-ico svg {
  width: 26px;
  height: 26px;
}

.pm-empty h3 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--fg);
}

.pm-empty p {
  margin: 0;
  font-size: 0.86rem;
  color: var(--muted);
}

/* Desktop Table */
.pm-table-wrap {
  display: none;
  overflow-x: auto;
}

.pm-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

.pm-table thead tr {
  background: rgba(238, 244, 255, 0.52);
  border-bottom: 1px solid var(--line);
}

.pm-table th {
  padding: 12px 16px;
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
  white-space: nowrap;
}

.pm-table th:first-child,
.pm-table td:first-child {
  padding-left: 22px;
}

.pm-table th:last-child,
.pm-table td:last-child {
  padding-right: 22px;
}

.th-right,
.td-right {
  text-align: right;
}

.pm-table tbody tr {
  border-bottom: 1px solid #e7edf7;
  transition: background-color 0.14s ease;
}

.pm-table tbody tr:last-child {
  border-bottom: 0;
}

.pm-table tbody tr:hover {
  background: rgba(238, 244, 255, 0.5);
}

.pm-table td {
  padding: 14px 16px;
  vertical-align: middle;
}

.pm-user-cell {
  display: flex;
  align-items: center;
  gap: 12px;
}

.pm-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: var(--soft);
  border: 1px solid var(--line);
  color: var(--brand);
  display: grid;
  place-items: center;
  flex: none;
}

.pm-avatar svg {
  width: 16px;
  height: 16px;
}

.pm-name-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.pm-user-name {
  margin: 0;
  font-family: var(--head);
  font-weight: 700;
  font-size: 0.94rem;
  color: var(--fg);
  line-height: 1.25;
}

.pm-user-email {
  margin: 2px 0 0;
  font-size: 0.8rem;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pm-pending-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 9px;
  border-radius: 999px;
  background: #fef3c7;
  border: 1px solid #fde68a;
  color: #92400e;
  font-size: 0.68rem;
  font-weight: 700;
  white-space: nowrap;
}

.pm-pending-pill svg {
  width: 11px;
  height: 11px;
  flex: none;
}

.pm-date-cell {
  font-size: 0.82rem;
  color: var(--muted);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.pm-reset-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 14px;
  border-radius: 999px;
  background: var(--soft);
  border: 1px solid #c7d9f8;
  color: var(--brand);
  font-family: var(--body);
  font-size: 0.78rem;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease, transform 0.16s ease;
}

.pm-reset-btn svg {
  width: 14px;
  height: 14px;
  flex: none;
}

.pm-reset-btn:hover {
  background: var(--brand);
  border-color: var(--brand);
  color: #ffffff;
  transform: translateY(-1px);
}

.pm-reset-btn:focus-visible {
  outline: 2px solid var(--brand);
  outline-offset: 2px;
}

.pm-reset-btn--sm {
  min-height: 32px;
  padding: 0 12px;
  font-size: 0.74rem;
  flex: none;
}

/* Mobile Cards */
.pm-mobile-list {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.pm-mobile-card {
  border: 1px solid var(--line);
  border-radius: 16px;
  padding: 12px 14px;
  background: #ffffff;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

.pm-mobile-card:hover {
  border-color: #b7c8e6;
  background: rgba(238, 244, 255, 0.35);
}

.pm-mobile-main {
  flex: 1;
  min-width: 0;
}

.pm-mobile-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.pm-mobile-date {
  margin: 4px 0 0;
  font-size: 0.72rem;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

/* Pagination */
.pm-pagination {
  padding: 14px 22px 18px;
  border-top: 1px solid var(--line);
  background: #ffffff;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.pm-page-summary {
  margin: 0;
  font-size: 0.8rem;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.pm-page-summary strong {
  color: var(--fg);
  font-weight: 700;
}

.pm-page-controls {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 6px;
}

.pm-page-nav {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 34px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: #ffffff;
  color: var(--fg);
  font-family: var(--body);
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.pm-page-nav svg {
  width: 14px;
  height: 14px;
}

.pm-page-nav:hover:not(:disabled) {
  border-color: var(--brand);
  color: var(--brand);
  background: var(--soft);
}

.pm-page-nav:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.pm-page-numbers {
  display: flex;
  align-items: center;
  gap: 4px;
}

.pm-page-num {
  min-width: 34px;
  height: 34px;
  padding: 0 8px;
  border-radius: 10px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--muted);
  font-family: var(--body);
  font-size: 0.78rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.pm-page-num:hover:not(:disabled):not(.pm-page-num--active) {
  background: var(--soft);
  color: var(--brand);
}

.pm-page-num--active {
  background: var(--brand);
  color: #ffffff;
  border-color: var(--brand);
}

.pm-page-num--dots {
  cursor: default;
  color: var(--muted);
}

@media (min-width: 640px) {
  .pm-inner {
    padding: 22px 24px 36px;
  }
  .pm-controls {
    flex-direction: row;
    align-items: center;
  }
  .pm-role-select {
    width: 196px;
    flex: none;
  }
  .pm-skeleton-desktop {
    display: flex;
  }
  .pm-skeleton-mobile {
    display: none;
  }
  .pm-table-wrap {
    display: block;
  }
  .pm-mobile-list {
    display: none;
  }
  .pm-pagination {
    flex-direction: row;
  }
}

@media (min-width: 960px) {
  .pm-inner {
    padding: 24px 28px 40px;
  }
}
</style>

<style>
/* Shared Role Pills + Reset Modal (rendered inside BaseModal Teleport) */
.pm-role-pill {
  display: inline-flex;
  align-items: center;
  padding: 3px 11px;
  border-radius: 999px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.74rem;
  font-weight: 700;
  border: 1px solid;
  white-space: nowrap;
}

.pm-role-pill--teacher,
.pm-role-pill--student {
  background: #eef4ff;
  color: #1d4ed8;
  border-color: #c7d9f8;
}

.pm-role-pill--principal {
  background: #fef3c7;
  color: #92400e;
  border-color: #fde68a;
}

.pm-role-pill--registrar {
  background: #dcfce7;
  color: #15803d;
  border-color: #bbf7d0;
}

.pm-role-pill--studentaffair {
  background: #fce7f3;
  color: #9d174d;
  border-color: #fbcfe8;
}

.pm-modal-head {
  background: #1d4ed8;
  color: #ffffff;
  padding: 18px 24px;
  border-bottom: 3px solid #f5b700;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
}

.pm-modal-head-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.pm-modal-head-ico {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: #f5b700;
  color: #1a1300;
  display: grid;
  place-items: center;
  flex: none;
}

.pm-modal-head-ico svg {
  width: 20px;
  height: 20px;
}

.pm-modal-head h2 {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.125rem;
  font-weight: 700;
  color: #ffffff;
  line-height: 1.2;
}

.pm-modal-head p {
  margin: 2px 0 0;
  font-size: 0.78rem;
  color: #dbeafe;
}

.pm-modal-close {
  width: 34px;
  height: 34px;
  border-radius: 999px;
  border: 0;
  background: transparent;
  color: #ffffff;
  display: grid;
  place-items: center;
  cursor: pointer;
  flex: none;
}

.pm-modal-close:hover {
  background: rgba(255, 255, 255, 0.16);
}

.pm-modal-close svg {
  width: 18px;
  height: 18px;
}

.pm-modal-body {
  padding: 22px 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  color: #0f1b3d;
}

.pm-detail-hero {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  background: #eef4ff;
  border: 1px solid #d5deee;
  border-radius: 16px;
}

.pm-detail-avatar {
  width: 42px;
  height: 42px;
  border-radius: 12px;
  background: #1d4ed8;
  color: #ffffff;
  display: grid;
  place-items: center;
  flex: none;
}

.pm-detail-avatar svg {
  width: 20px;
  height: 20px;
}

.pm-detail-hero h3 {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 0.98rem;
  font-weight: 700;
  color: #0f1b3d;
  line-height: 1.25;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pm-detail-email {
  margin: 2px 0 0;
  font-size: 0.78rem;
  color: #475569;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pm-modal-copy {
  margin: 0;
  font-size: 0.84rem;
  color: #334155;
  line-height: 1.55;
}

.pm-modal-copy strong {
  color: #0f1b3d;
}

.pm-code {
  display: inline-block;
  padding: 1px 7px;
  border-radius: 6px;
  background: #eef4ff;
  border: 1px solid #d5deee;
  color: #1d4ed8;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.8rem;
  font-weight: 700;
}

.pm-modal-notice {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 14px;
  background: #fffbeb;
  border: 1px solid #fde68a;
  color: #78350f;
  font-size: 0.8rem;
  line-height: 1.45;
}

.pm-modal-notice-ico {
  width: 16px;
  height: 16px;
  color: #b45309;
  flex: none;
  margin-top: 2px;
}

.pm-modal-foot {
  padding: 14px 24px;
  background: #f8fafc;
  border-top: 1px solid #d5deee;
  display: flex;
  gap: 10px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
}

.pm-modal-btn {
  flex: 1;
  min-height: 42px;
  padding: 0 18px;
  border-radius: 999px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.88rem;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
  transition: background-color 0.16s ease, opacity 0.16s ease;
}

.pm-modal-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.pm-modal-btn svg {
  width: 15px;
  height: 15px;
  flex: none;
}

.pm-modal-btn--brand {
  background: #1d4ed8;
  color: #ffffff;
  border: 0;
}

.pm-modal-btn--brand:hover:not(:disabled) {
  background: #1741b8;
}

.pm-modal-btn--ghost {
  background: #ffffff;
  color: #0f1b3d;
  border: 1.5px solid #d5deee;
}

.pm-modal-btn--ghost:hover:not(:disabled) {
  background: #eef4ff;
}

@keyframes pm-spin-anim {
  to {
    transform: rotate(360deg);
  }
}

.pm-spin {
  animation: pm-spin-anim 0.9s linear infinite;
}
</style>
