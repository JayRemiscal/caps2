<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { Vote, Lock, User, Shield, Eye, EyeOff, Loader2, AlertCircle, CheckCircle2, Clock, KeyRound, Send, X, CheckCircle, ArrowLeft } from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
import BaseModal from './common/BaseModal.vue';
import { authService } from '../services/authService';
import { studentService } from '../services/studentService';
import { rbacService } from '../services/rbacService';
import { rateLimitService, type RateLimitStatus } from '../services/rateLimitService';
import { emailService } from '../services/emailService';
import { notificationService } from '../services/notificationService';
import { electionService } from '../services/electionService';
import { getAcademicYear, getCopyrightText } from '../utils/academicYear';

type Role = 'voter' | 'admin' | 'teacher' | 'principal' | 'registrar' | 'studentaffair';

interface Props {
  onLogin: (
    role: Role,
    name: string,
    email?: string,
    studentId?: string,
    gradeLevel?: string,
    section?: string,
    userId?: string
  ) => void;
  onBack?: () => void;
}

const props = defineProps<Props>();

const identifier      = ref('');
const password        = ref('');
const showPw          = ref(false);
const error           = ref('');
const isLoading       = ref(false);
const detectedRole    = ref<string | null>(null);
const rateLimitStatus = ref<RateLimitStatus>(rateLimitService.check());

const currentAcademicYear = ref(getAcademicYear());
const copyrightNotice = computed(() => getCopyrightText(new Date(), currentAcademicYear.value));

// Forgot Password Modal State
const showForgotModal = ref(false);
const forgotIdentifier = ref('');
const forgotNotes = ref('');
const isForgotSubmitting = ref(false);
const forgotError = ref('');
const forgotSuccess = ref(false);
const forgotRecipientName = ref('');
const isSubAdminForgot = ref(false);

const openForgotModal = () => {
  if (identifier.value.trim()) {
    forgotIdentifier.value = identifier.value.trim();
  }
  forgotError.value = '';
  forgotSuccess.value = false;
  forgotRecipientName.value = '';
  isSubAdminForgot.value = false;
  showForgotModal.value = true;
};

const closeForgotModal = () => {
  showForgotModal.value = false;
  forgotError.value = '';
  forgotSuccess.value = false;
  forgotNotes.value = '';
  isSubAdminForgot.value = false;
};

const handleForgotSubmit = async () => {
  const clean = forgotIdentifier.value.trim();
  if (!clean) {
    forgotError.value = 'Please enter your Student ID or registered email address.';
    return;
  }

  isForgotSubmitting.value = true;
  forgotError.value = '';
  isSubAdminForgot.value = false;

  try {
    // 1. Look up student in students table
    let student = await studentService.getById(clean);
    if (!student) {
      student = await studentService.getByEmail(clean.toLowerCase());
    }

    let targetName = '';
    let targetId = clean;
    let targetEmail = '';
    let targetGrade = '';
    let targetSection = '';
    let isSubAdmin = false;
    let subAdminRole = '';
    let subAdminObj: any = null;

    if (student) {
      targetName = student.fullName;
      targetId = student.studentId;
      targetEmail = student.email || '';
      targetGrade = student.gradeLevel || '';
      targetSection = student.currentSection || student.section || '';
    } else {
      // Check sub-admins / faculty accounts
      const subAdmins = await authService.getAllSubAdmins(true);
      const subAdmin = subAdmins.find(
        a => a.email?.toLowerCase() === clean.toLowerCase() ||
             (a as any).username?.toLowerCase() === clean.toLowerCase()
      );
      if (subAdmin) {
        isSubAdmin = true;
        subAdminObj = subAdmin;
        targetName = subAdmin.fullName;
        targetId = subAdmin.id || subAdmin.email || clean;
        targetEmail = subAdmin.email || '';
        subAdminRole = subAdmin.role || 'Staff';
        targetGrade = 'Faculty / Staff';
        targetSection = subAdmin.role?.toUpperCase() || 'Staff';
      }
    }

    if (!targetName) {
      forgotError.value = `No account found matching "${clean}". Please verify your Student ID or email, or contact support.`;
      isForgotSubmitting.value = false;
      return;
    }

    if (isSubAdmin) {
      isSubAdminForgot.value = true;
      const roleLabel = rbacService.getRoleLabel(subAdminRole as any) || subAdminRole;
      forgotRecipientName.value = `${targetName} (${roleLabel})`;

      // 2. Dispatch email to Main Admin via SES Edge Function
      await emailService.sendPasswordResetRequestToAdmin(
        targetName,
        roleLabel,
        targetEmail,
        forgotNotes.value.trim()
      );

      // 3. Dispatch in-app notification to Main Admin
      try {
        const notifId = typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : 'subadmin-pwd-' + Date.now();
        const noteMsg = forgotNotes.value.trim()
          ? `Notes: "${forgotNotes.value.trim()}"`
          : 'Requested a password reset for administrative access.';
        await notificationService.create({
          id: notifId,
          recipientType: 'admin',
          recipientId: 'admin',
          title: 'Sub-Admin Password Reset Request',
          message: noteMsg,
          isRead: false,
          notificationType: 'subadmin_password_reset_request',
          relatedId: subAdminObj?.id || targetId,
        });
      } catch (notifErr) {
        console.warn('In-app notification dispatch fallback:', notifErr);
      }
    } else {
      isSubAdminForgot.value = false;
      forgotRecipientName.value = `${targetName} (#${targetId})`;

      // 2. Dispatch email to Registrar via SES Edge Function
      await emailService.sendPasswordResetRequestToRegistrar(
        targetName,
        targetId,
        targetGrade,
        targetSection,
        targetEmail,
        forgotNotes.value.trim()
      );

      // 3. Dispatch in-app notification to Registrars
      try {
        const notifId = typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : 'pwd-' + Date.now();
        await notificationService.create({
          id: notifId,
          recipientType: 'admin',
          recipientId: 'registrar',
          title: 'Student Password Reset Request',
          message: `${targetName} (#${targetId}) requested a password reset. Please review in Password Management.`,
          isRead: false,
          notificationType: 'password_reset_request',
          relatedId: targetId,
        });
      } catch (notifErr) {
        console.warn('In-app notification dispatch fallback:', notifErr);
      }
    }

    forgotSuccess.value = true;
  } catch (err: any) {
    console.error('Password reset request error:', err);
    forgotError.value = err?.message || 'Failed to submit password reset request. Please check your internet connection and try again.';
  } finally {
    isForgotSubmitting.value = false;
  }
};

let countdownTimer: ReturnType<typeof setInterval> | null = null;

const updateRateLimit = () => {
  rateLimitStatus.value = rateLimitService.check();
  if (!rateLimitStatus.value.isBlocked && countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
    if (error.value.includes('locked')) {
      error.value = '';
    }
  }
};

const startCountdown = () => {
  if (countdownTimer) clearInterval(countdownTimer);
  countdownTimer = setInterval(() => {
    updateRateLimit();
  }, 1000);
};

onMounted(async () => {
  updateRateLimit();
  if (rateLimitStatus.value.isBlocked) {
    startCountdown();
  }
  try {
    const config = await electionService.getConfig();
    if (config?.electionName) {
      currentAcademicYear.value = getAcademicYear(new Date(), config.electionName);
    }
  } catch (_) {}
});

onUnmounted(() => {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
});

const handleFailedAttempt = (customMsg: string) => {
  const status = rateLimitService.recordFailure();
  rateLimitStatus.value = status;
  if (status.isBlocked) {
    error.value = `Too many failed login attempts (10 of 10 reached). Access is locked for 15 minutes. Please try again in ${status.formattedWaitTime}.`;
    startCountdown();
  } else {
    if (status.remainingAttempts <= 3) {
      error.value = `${customMsg} (${status.remainingAttempts} attempt${status.remainingAttempts !== 1 ? 's' : ''} left before a 15-minute lockout)`;
    } else {
      error.value = customMsg;
    }
  }
};

const handleSubmit = async (e: Event) => {
  e.preventDefault();
  updateRateLimit();

  if (rateLimitStatus.value.isBlocked) {
    error.value = `Too many failed login attempts. Access is locked. Please wait ${rateLimitStatus.value.formattedWaitTime} before trying again.`;
    startCountdown();
    return;
  }

  error.value = '';
  detectedRole.value = null;
  isLoading.value = true;

  const id = identifier.value.trim();
  const pw = password.value;

  try {
    const adminName = await authService.loginAdmin(id, pw);
    if (adminName !== null) {
      rateLimitService.recordSuccess();
      updateRateLimit();
      detectedRole.value = rbacService.getRoleLabel('admin');
      props.onLogin('admin', adminName, id);
      return;
    }

    const subAdmin = await authService.loginSubAdmin(id, pw);
    if (subAdmin) {
      rateLimitService.recordSuccess();
      updateRateLimit();
      detectedRole.value = rbacService.getRoleLabel(subAdmin.role);
      props.onLogin(subAdmin.role as Role, subAdmin.fullName, subAdmin.email, undefined, subAdmin.gradeLevel, subAdmin.section, subAdmin.id);
      return;
    }

    const student = await studentService.getById(id);
    if (student) {
      if (student.status !== 'active') {
        error.value = 'Your account is inactive. Please contact the administrator.';
        return;
      }
      const passwordOk = await authService.loginStudent(id, pw);
      if (!passwordOk) {
        handleFailedAttempt('Incorrect password. Default password is your Student ID.');
        return;
      }
      rateLimitService.recordSuccess();
      updateRateLimit();
      detectedRole.value = rbacService.getRoleLabel('voter');
      props.onLogin('voter', student.fullName, student.email, student.studentId, student.gradeLevel, student.section);
      return;
    }

    handleFailedAttempt('Account not found. Please check your credentials and try again.');
  } catch (err) {
    console.error('Login error:', err);
    error.value = 'System error. Please try again or contact the administrator.';
  } finally {
    isLoading.value = false;
  }
};
</script>

<template>
  <div class="login-root">
    <!-- Animated background orbs -->
    <div class="orb orb-1"></div>
    <div class="orb orb-2"></div>
    <div class="orb orb-3"></div>

    <div class="login-grid">

      <!-- Left: Branding (desktop only) -->
      <div class="login-brand">
        <div class="brand-logo-wrap">
          <img :src="mmaLogo" alt="MMA Logo" class="brand-logo" />
        </div>
        <div>
          <h1 class="brand-title">CeSA Election<br/>System</h1>
          <p class="brand-sub">Central Student Assembly · Mindanao Mission Academy</p>
        </div>
        <div class="brand-divider"></div>
        <div class="brand-features">
          <div class="brand-feature">
            <div class="feat-icon"><Vote class="feat-svg" /></div>
            <div>
              <p class="feat-title">Secure Voting</p>
              <p class="feat-desc">Your vote is anonymous and securely recorded</p>
            </div>
          </div>
          <div class="brand-feature">
            <div class="feat-icon"><Shield class="feat-svg" /></div>
            <div>
              <p class="feat-title">Fair &amp; Transparent</p>
              <p class="feat-desc">Every vote counts equally in our democratic process</p>
            </div>
          </div>
          <div class="brand-feature">
            <div class="feat-icon"><User class="feat-svg" /></div>
            <div>
              <p class="feat-title">Role-Based Access</p>
              <p class="feat-desc">Each user sees only what their role permits</p>
            </div>
          </div>
        </div>
        <p class="brand-year">Academic Year {{ currentAcademicYear }}</p>
      </div>

      <!-- Right: Login Form -->
      <div class="login-form-col">
        <!-- Mobile logo -->
        <div class="mobile-logo">
          <div class="mobile-logo-ring">
            <img :src="mmaLogo" alt="MMA Logo" class="mobile-logo-img" />
          </div>
          <div>
            <h1 class="mobile-logo-title">CeSA Election System</h1>
            <p class="mobile-logo-sub">Mindanao Mission Academy</p>
          </div>
        </div>

        <div class="form-card">
          <!-- Shimmer accent bar -->
          <div class="card-accent-bar"></div>

          <div class="card-body">
            <div class="form-header">
              <h2 class="form-title">Welcome Back</h2>
              <p class="form-sub">Sign in with your credentials to continue</p>
            </div>

            <!-- Rate Limit Lockout Banner -->
            <div v-if="rateLimitStatus.isBlocked" class="lockout-banner">
              <div class="lockout-badge">
                <Clock class="w-4 h-4 animate-pulse text-amber-700" />
                <span>Rate Limit Lockout</span>
              </div>
              <p class="lockout-title">Too Many Failed Attempts</p>
              <p class="lockout-desc">
                For security, login is locked for 15 minutes after 10 failed attempts.
              </p>
              <div class="lockout-timer-box">
                <span class="lockout-timer-label">Please wait:</span>
                <span class="lockout-timer-val">{{ rateLimitStatus.formattedWaitTime }}</span>
              </div>
            </div>

            <!-- Error -->
            <div v-else-if="error" class="form-error">
              <AlertCircle class="error-icon" />
              <span>{{ error }}</span>
            </div>

            <form @submit="handleSubmit" class="form-body">
              <!-- Identifier -->
              <div class="field">
                <label class="field-label">Email or Student ID</label>
                <div class="field-wrap">
                  <User class="field-icon" />
                  <input
                    v-model="identifier"
                    type="text"
                    class="field-input"
                    placeholder="Enter your email or Student ID"
                    required
                    autocomplete="username"
                    :disabled="isLoading || rateLimitStatus.isBlocked"
                  />
                </div>
              </div>

              <!-- Password -->
              <div class="field">
                <label class="field-label">Password</label>
                <div class="field-wrap">
                  <Lock class="field-icon" />
                  <input
                    v-model="password"
                    :type="showPw ? 'text' : 'password'"
                    class="field-input field-input--pw"
                    placeholder="Enter your password"
                    required
                    autocomplete="current-password"
                    :disabled="isLoading || rateLimitStatus.isBlocked"
                  />
                  <button type="button" class="pw-toggle" @click="showPw = !showPw" tabindex="-1" :disabled="rateLimitStatus.isBlocked">
                    <EyeOff v-if="showPw" class="pw-toggle-icon" />
                    <Eye v-else class="pw-toggle-icon" />
                  </button>
                </div>
                <div class="field-subtext-row">
                  <p class="field-hint">
                    <CheckCircle2 class="hint-icon" />
                    <span>Default password for students is your Student ID</span>
                  </p>
                  <button
                    type="button"
                    @click="openForgotModal"
                    class="forgot-link"
                    tabindex="-1"
                  >
                    Forgot password?
                  </button>
                </div>
              </div>

              <!-- Submit -->
              <button
                type="submit"
                class="submit-btn"
                :class="{ 'submit-btn--locked': rateLimitStatus.isBlocked }"
                :disabled="isLoading || rateLimitStatus.isBlocked"
              >
                <Loader2 v-if="isLoading" class="submit-spinner" />
                <Clock v-else-if="rateLimitStatus.isBlocked" class="w-4 h-4 text-white" />
                <span>{{ rateLimitStatus.isBlocked ? `Locked (${rateLimitStatus.formattedWaitTime})` : (isLoading ? 'Signing in…' : 'Sign In') }}</span>
              </button>
            </form>

            <div class="mt-4 flex flex-col items-center gap-2">
              <button
                v-if="props.onBack"
                type="button"
                @click="props.onBack"
                class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#003399] hover:text-[#002266] hover:underline transition-colors cursor-pointer bg-transparent border-0 p-1"
              >
                <ArrowLeft class="w-3.5 h-3.5" />
                Back to Home
              </button>
              <p class="form-footer" style="margin-top: 0">{{ copyrightNotice }}</p>
            </div>
          </div>
        </div>
      </div>

    </div>

    <!-- ── Forgot Password Modal ────────────────────────────── -->
    <BaseModal :open="showForgotModal" @update:open="!$event && closeForgotModal()" maxWidth="md">
      <template #header>
        <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] text-white px-6 py-5 rounded-t-2xl flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
              <KeyRound class="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 class="text-lg font-bold">Forgot Password</h2>
              <p class="text-blue-200 text-xs">Request password reset assistance</p>
            </div>
          </div>
          <button
            type="button"
            @click="closeForgotModal"
            class="p-2 hover:bg-white/20 rounded-lg transition-colors text-white"
          >
            <X class="w-5 h-5" />
          </button>
        </div>
      </template>

      <div class="p-6">
        <!-- Success State -->
        <div v-if="forgotSuccess" class="text-center py-4 space-y-4">
          <div class="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto border border-emerald-200 shadow-sm">
            <CheckCircle class="w-8 h-8" />
          </div>
          <div>
            <h3 class="text-slate-900 font-extrabold text-lg">
              Password Reset Request Submitted!
            </h3>
            <p class="text-slate-600 text-sm mt-1 leading-relaxed">
              An official password reset request has been successfully dispatched.
            </p>
          </div>
          <div class="bg-blue-50/80 border border-blue-200/80 rounded-xl p-3.5 text-xs text-slate-700 leading-relaxed text-left">
            <p class="font-semibold text-[#003399] mb-1">What happens next?</p>
            <p>
              Your account will be verified and your password will be reset to your default credentials. Once processed, an automated confirmation email containing your login details will be sent to your registered email address.
            </p>
          </div>
          <button
            type="button"
            @click="closeForgotModal"
            class="w-full py-2.5 px-4 bg-[#003399] hover:bg-[#002266] text-white font-bold rounded-xl text-sm transition-all shadow-sm"
          >
            Return to Sign In
          </button>
        </div>

        <!-- Form State -->
        <form v-else @submit.prevent="handleForgotSubmit" class="space-y-4">
          <div class="bg-blue-50/70 border border-blue-200/80 rounded-xl p-3.5 text-xs text-slate-700 leading-relaxed">
            <p class="font-semibold text-[#003399] mb-0.5">CeSA Account Password Assistance</p>
            <p>Enter your Student ID (for students) or registered school email (for faculty and staff). A password reset request will be automatically dispatched.</p>
          </div>

          <div v-if="forgotError" class="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-600 flex items-start gap-2">
            <AlertCircle class="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span class="leading-relaxed">{{ forgotError }}</span>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Student ID or Registered Email *</label>
            <div class="relative">
              <User class="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              <input
                v-model="forgotIdentifier"
                type="text"
                class="w-full pl-10 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:border-[#003399] focus:ring-2 focus:ring-[#003399]/15 outline-none transition-all"
                placeholder="e.g. 2026017 or student@mma.edu"
                required
                :disabled="isForgotSubmitting"
              />
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Additional Note (Optional)</label>
            <textarea
              v-model="forgotNotes"
              rows="2"
              class="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:border-[#003399] focus:ring-2 focus:ring-[#003399]/15 outline-none transition-all resize-none"
              placeholder="e.g. I forgot my custom password and cannot log in."
              :disabled="isForgotSubmitting"
            ></textarea>
          </div>

          <div class="flex items-center gap-2 pt-2">
            <button
              type="button"
              @click="closeForgotModal"
              class="flex-1 py-2.5 px-4 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition-all"
              :disabled="isForgotSubmitting"
            >
              Cancel
            </button>
            <button
              type="submit"
              class="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 bg-[#003399] hover:bg-[#002266] text-white font-bold rounded-xl text-sm transition-all shadow-sm disabled:opacity-50"
              :disabled="isForgotSubmitting"
            >
              <Loader2 v-if="isForgotSubmitting" class="w-4 h-4 animate-spin" />
              <Send v-else class="w-4 h-4" />
              <span>{{ isForgotSubmitting ? 'Submitting…' : 'Submit' }}</span>
            </button>
          </div>
        </form>
      </div>
    </BaseModal>
  </div>
</template>

<style scoped>
.login-root {
  min-height: 100vh;
  background: linear-gradient(135deg, #001a66 0%, #003399 45%, #0055cc 80%, #0077ee 100%);
  display: flex; align-items: center; justify-content: center;
  padding: 1.5rem; overflow: hidden; position: relative;
}

/* Animated orbs */
.orb { position: absolute; border-radius: 50%; filter: blur(70px); pointer-events: none; animation: float 14s ease-in-out infinite; }
.orb-1 { width: 520px; height: 520px; background: radial-gradient(circle, #66ccff, transparent); top: -180px; left: -120px; opacity: 0.22; animation-delay: 0s; }
.orb-2 { width: 380px; height: 380px; background: radial-gradient(circle, #ffcc33, transparent); bottom: -100px; right: -80px; opacity: 0.14; animation-delay: -5s; }
.orb-3 { width: 300px; height: 300px; background: radial-gradient(circle, #aa88ff, transparent); top: 50%; left: 55%; opacity: 0.10; animation-delay: -9s; }
@keyframes float { 0%,100% { transform: translateY(0) scale(1); } 50% { transform: translateY(-40px) scale(1.07); } }

/* Grid */
.login-grid { width: 100%; max-width: 68rem; display: grid; grid-template-columns: 1fr; gap: 2rem; align-items: center; position: relative; z-index: 1; }
@media (min-width: 1024px) { .login-grid { grid-template-columns: 1fr 1fr; } }

/* Brand */
.login-brand { display: none; color: white; }
@media (min-width: 1024px) { .login-brand { display: flex; flex-direction: column; gap: 1.5rem; } }

.brand-logo-wrap { width: 7rem; height: 7rem; background: rgba(255,255,255,0.12); border: 2px solid rgba(255,255,255,0.25); border-radius: 50%; padding: 0.5rem; box-shadow: 0 8px 32px rgba(0,0,0,0.25), 0 0 0 5px rgba(255,204,51,0.18); }
.brand-logo { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }
.brand-title { font-size: 2.5rem; font-weight: 900; margin: 0; line-height: 1.15; letter-spacing: -0.02em; }
.brand-sub   { color: #99ddff; margin: 0.25rem 0 0; font-size: 0.875rem; }
.brand-divider { height: 3px; background: linear-gradient(to right, #ffcc33, #66ccff 60%, transparent); border-radius: 9999px; width: 75%; }
.brand-features { background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14); backdrop-filter: blur(12px); border-radius: 1.25rem; padding: 1.5rem; display: flex; flex-direction: column; gap: 1.25rem; }
.brand-feature  { display: flex; gap: 1rem; align-items: flex-start; }
.feat-icon { width: 2.25rem; height: 2.25rem; background: #ffcc33; border-radius: 0.625rem; display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: 0 4px 12px rgba(255,204,51,0.35); }
.feat-svg  { width: 1.1rem; height: 1.1rem; color: #003399; }
.feat-title { font-weight: 700; font-size: 0.875rem; margin: 0 0 0.15rem; }
.feat-desc  { font-size: 0.78rem; color: #99ddff; margin: 0; line-height: 1.4; }
.brand-year { font-size: 0.75rem; color: rgba(255,255,255,0.4); text-align: center; }

/* Mobile logo */
.mobile-logo { display: flex; align-items: center; gap: 1rem; margin-bottom: 1.5rem; }
@media (min-width: 1024px) { .mobile-logo { display: none; } }
.mobile-logo-ring { width: 4.5rem; height: 4.5rem; border-radius: 50%; border: 2px solid rgba(255,255,255,0.3); padding: 3px; flex-shrink: 0; box-shadow: 0 0 0 3px rgba(255,204,51,0.22); }
.mobile-logo-img   { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; }
.mobile-logo-title { font-size: 1.05rem; font-weight: 800; color: white; margin: 0; }
.mobile-logo-sub   { font-size: 0.72rem; color: #99ddff; margin: 0.1rem 0 0; }

/* Card */
.login-form-col { width: 100%; }
.form-card {
  background: rgba(255,255,255,0.97);
  backdrop-filter: blur(20px);
  border-radius: 1.75rem;
  box-shadow: 0 32px 80px -12px rgba(0,0,60,0.5), 0 0 0 1px rgba(255,255,255,0.4);
  overflow: hidden;
}
.card-accent-bar {
  height: 5px;
  background: linear-gradient(90deg, #003399, #66ccff, #ffcc33, #66ccff, #003399);
  background-size: 300% 100%;
  animation: shimmer 4s linear infinite;
}
@keyframes shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
.card-body { padding: 2.25rem; }

/* Small phones → ultra-narrow (down to 200px) */
@media (max-width: 479px) {
  .login-root { padding: 0.75rem; }
  .card-body { padding: 1.25rem; }
  .form-card { border-radius: 1.25rem; }
  .form-title { font-size: 1.5rem; }
  .mobile-logo { gap: 0.75rem; margin-bottom: 1rem; }
  .mobile-logo-ring { width: 3.5rem; height: 3.5rem; }
  .field-subtext-row { flex-wrap: wrap; gap: 0.35rem; }
}
@media (max-width: 319px) {
  .login-root { padding: 0.5rem; }
  .card-body { padding: 0.875rem; }
  .form-card { border-radius: 1rem; }
  .form-header { margin-bottom: 1rem; }
  .form-title { font-size: 1.2rem; }
  .form-sub { font-size: 0.75rem; }
  .mobile-logo { flex-direction: column; text-align: center; }
  .mobile-logo-ring { width: 3rem; height: 3rem; }
  .mobile-logo-title { font-size: 0.9rem; }
  .orb { display: none; }
}

.form-header  { margin-bottom: 1.75rem; }
.form-title   { font-size: 1.85rem; font-weight: 900; color: #003399; margin: 0 0 0.25rem; letter-spacing: -0.02em; }
.form-sub     { color: #6b7280; font-size: 0.875rem; margin: 0; }

/* Error */
.form-error { display: flex; align-items: flex-start; gap: 0.625rem; background: #fef2f2; border: 1px solid #fecaca; border-radius: 0.75rem; padding: 0.875rem 1rem; margin-bottom: 1.25rem; color: #dc2626; font-size: 0.875rem; }
.error-icon { width: 1rem; height: 1rem; flex-shrink: 0; margin-top: 1px; }

/* Rate Limit Lockout Banner */
.lockout-banner {
  background: #fffbeb;
  border: 1px solid #fde68a;
  border-radius: 0.875rem;
  padding: 1rem 1.15rem;
  margin-bottom: 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  animation: pulseLockout 2s infinite ease-in-out;
}
@keyframes pulseLockout {
  0%, 100% { box-shadow: 0 0 0 0 rgba(245, 158, 11, 0); }
  50% { box-shadow: 0 0 0 4px rgba(245, 158, 11, 0.15); }
}
.lockout-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.72rem;
  font-weight: 800;
  text-transform: uppercase;
  color: #b45309;
  letter-spacing: 0.04em;
}
.lockout-title {
  font-size: 0.95rem;
  font-weight: 800;
  color: #92400e;
  margin: 0;
}
.lockout-desc {
  font-size: 0.78rem;
  color: #78350f;
  margin: 0;
  line-height: 1.35;
}
.lockout-timer-box {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.4rem;
  background: rgba(245, 158, 11, 0.15);
  border: 1px solid rgba(245, 158, 11, 0.3);
  padding: 0.35rem 0.65rem;
  border-radius: 0.5rem;
  width: fit-content;
}
.lockout-timer-label {
  font-size: 0.72rem;
  color: #92400e;
  font-weight: 600;
}
.lockout-timer-val {
  font-family: monospace;
  font-size: 0.875rem;
  font-weight: 800;
  color: #78350f;
}

.submit-btn--locked {
  background: linear-gradient(135deg, #d97706, #b45309) !important;
  box-shadow: 0 4px 15px rgba(180, 83, 9, 0.3) !important;
}

/* Form */
.form-body { display: flex; flex-direction: column; gap: 1.25rem; }
.field      { display: flex; flex-direction: column; gap: 0.375rem; }
.field-label { font-size: 0.75rem; font-weight: 700; color: #374151; text-transform: uppercase; letter-spacing: 0.05em; }
.field-subtext-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-top: 0.25rem;
}
.field-hint { display: flex; align-items: center; gap: 0.3rem; font-size: 0.72rem; color: #6b7280; margin: 0; }
.hint-icon  { width: 0.75rem; height: 0.75rem; color: #22c55e; flex-shrink: 0; }
.forgot-link {
  font-size: 0.75rem;
  font-weight: 600;
  color: #0044cc;
  background: none;
  border: none;
  cursor: pointer;
  padding: 0;
  transition: color 0.15s ease;
  text-decoration: underline;
  text-underline-offset: 2px;
  white-space: nowrap;
}
.forgot-link:hover { color: #002266; }

.field-wrap  { position: relative; }
.field-icon  { position: absolute; left: 0.875rem; top: 50%; transform: translateY(-50%); width: 1rem; height: 1rem; color: #9ca3af; pointer-events: none; transition: color 0.15s; }
.field-wrap:focus-within .field-icon { color: #003399; }
.field-input {
  width: 100%; padding: 0.8rem 1rem 0.8rem 2.75rem;
  border: 2px solid #e5e7eb; border-radius: 0.875rem;
  font-size: 0.9rem; outline: none; background: #f9fafb;
  transition: border-color 0.2s, box-shadow 0.2s, background 0.2s;
  box-sizing: border-box; color: #111827;
}
.field-input::placeholder { color: #d1d5db; }
.field-input:focus { border-color: #003399; box-shadow: 0 0 0 4px rgba(0,51,153,0.1); background: white; }
.field-input--pw { padding-right: 3rem; }
.field-input--pw::-ms-reveal,
.field-input--pw::-ms-clear,
.field-input--pw::-webkit-contacts-auto-fill-button,
.field-input--pw::-webkit-credentials-auto-fill-button { display: none !important; }

.pw-toggle      { position: absolute; right: 0.875rem; top: 50%; transform: translateY(-50%); background: none; border: none; cursor: pointer; padding: 0.25rem; color: #9ca3af; transition: color 0.15s; display: flex; align-items: center; border-radius: 0.375rem; }
.pw-toggle:hover { color: #003399; }
.pw-toggle-icon  { width: 1rem; height: 1rem; }

/* Submit */
.submit-btn {
  width: 100%; padding: 0.9rem;
  background: linear-gradient(135deg, #003399, #0044cc);
  color: white; font-weight: 800; font-size: 1rem;
  border: none; border-radius: 0.875rem; cursor: pointer;
  display: flex; align-items: center; justify-content: center; gap: 0.5rem;
  box-shadow: 0 4px 20px rgba(0,51,153,0.4);
  transition: transform 0.15s, box-shadow 0.15s, opacity 0.15s;
  margin-top: 0.5rem; letter-spacing: 0.01em;
}
.submit-btn:hover:not(:disabled) { transform: translateY(-2px); box-shadow: 0 8px 28px rgba(0,51,153,0.5); }
.submit-btn:active:not(:disabled){ transform: translateY(0); }
.submit-btn:disabled { opacity: 0.6; cursor: not-allowed; }
.submit-spinner { width: 1.1rem; height: 1.1rem; animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

.form-footer { text-align: center; font-size: 0.72rem; color: #9ca3af; margin: 1.75rem 0 0; }
</style>

<style>
html:has(.login-root) { scrollbar-gutter: auto; overflow: hidden; }
</style>