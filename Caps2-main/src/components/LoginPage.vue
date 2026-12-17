<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { Vote, Lock, User, Shield, Eye, EyeOff, Loader2, AlertCircle, Clock, KeyRound, Send, X, CheckCircle, ArrowLeft } from 'lucide-vue-next';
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
    <div class="bg-watermark" aria-hidden="true">
      <img :src="mmaLogo" alt="" />
    </div>

    <header class="login-header">
      <div class="wrap bar">
        <a
          v-if="props.onBack"
          href="#home"
          class="brand"
          aria-label="CeSA Election System, back to home"
          @click.prevent="props.onBack()"
        >
          <img :src="mmaLogo" alt="Mindanao Mission Academy Logo" width="44" height="44" />
          <div>
            <b>CeSA Election Management System</b>
            <span>Mindanao Mission Academy</span>
          </div>
        </a>
        <div v-else class="brand">
          <img :src="mmaLogo" alt="Mindanao Mission Academy Logo" width="44" height="44" />
          <div>
            <b>CeSA Election System</b>
            <span>Mindanao Mission Academy</span>
          </div>
        </div>

        <button
          v-if="props.onBack"
          type="button"
          class="btn sm ghost"
          @click="props.onBack()"
        >
          <ArrowLeft class="btn-ico" aria-hidden="true" />
          <span>Back to Home</span>
        </button>
      </div>
    </header>

    <main class="login-main">
      <div class="wrap login-grid">
        <!-- Left: Context & Trust Pillars (desktop) -->
        <section class="login-info" aria-label="Election Portal Information">
          <span class="ay-pill"><i aria-hidden="true"></i>Academic Year {{ currentAcademicYear }}</span>
          <h1>Sign in to <em>CeSA Election</em></h1>
          <p class="lead">
            Access the Central Student Assembly voting portal, candidacy management, and election dashboards at Mindanao Mission Academy.
          </p>

          <ul class="pillar-list">
            <li>
              <span class="ico" aria-hidden="true"><Vote /></span>
              <div>
                <b>Secure voting</b>
                <span>Your vote is anonymous and securely recorded.</span>
              </div>
            </li>
            <li>
              <span class="ico" aria-hidden="true"><Shield /></span>
              <div>
                <b>Fair &amp; transparent</b>
                <span>Every vote counts equally in our democratic process.</span>
              </div>
            </li>
            <li>
              <span class="ico" aria-hidden="true"><User /></span>
              <div>
                <b>Role-based access</b>
                <span>Each user sees only what their role permits.</span>
              </div>
            </li>
          </ul>
        </section>

        <!-- Right: Sign-In Card -->
        <div class="login-form-col">
          <div class="auth-card">
            <div class="auth-card-top">
              <span class="chip">Portal Sign In</span>
            </div>

            <div class="auth-header">
              <h2>Welcome Back</h2>
              <p class="auth-sub">Sign in with your credentials to continue.</p>
            </div>

            <!-- Rate Limit Lockout Banner -->
            <div v-if="rateLimitStatus.isBlocked" class="lockout-banner" role="alert">
              <div class="lockout-badge">
                <Clock class="lockout-ico" aria-hidden="true" />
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
            <div v-else-if="error" class="form-error" role="alert">
              <AlertCircle class="error-icon" aria-hidden="true" />
              <span>{{ error }}</span>
            </div>

            <form @submit="handleSubmit" class="form-body">
              <!-- Identifier -->
              <div class="field">
                <label class="field-label" for="login-identifier">Email or Student ID</label>
                <div class="field-wrap">
                  <User class="field-icon" aria-hidden="true" />
                  <input
                    id="login-identifier"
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
                <label class="field-label" for="login-password">Password</label>
                <div class="field-wrap">
                  <Lock class="field-icon" aria-hidden="true" />
                  <input
                    id="login-password"
                    v-model="password"
                    :type="showPw ? 'text' : 'password'"
                    class="field-input field-input--pw"
                    placeholder="Enter your password"
                    required
                    autocomplete="current-password"
                    :disabled="isLoading || rateLimitStatus.isBlocked"
                  />
                  <button
                    type="button"
                    class="pw-toggle"
                    :aria-label="showPw ? 'Hide password' : 'Show password'"
                    @click="showPw = !showPw"
                    :disabled="rateLimitStatus.isBlocked"
                  >
                    <EyeOff v-if="showPw" class="pw-toggle-icon" aria-hidden="true" />
                    <Eye v-else class="pw-toggle-icon" aria-hidden="true" />
                  </button>
                </div>

                <div class="field-subtext-row">
                  <button
                    type="button"
                    @click="openForgotModal"
                    class="forgot-link"
                  >
                    Forgot password?
                  </button>
                </div>
              </div>

              <!-- Submit -->
              <button
                type="submit"
                class="btn submit-btn"
                :class="{ 'submit-btn--locked': rateLimitStatus.isBlocked }"
                :disabled="isLoading || rateLimitStatus.isBlocked"
              >
                <Loader2 v-if="isLoading" class="submit-spinner" aria-hidden="true" />
                <Clock v-else-if="rateLimitStatus.isBlocked" class="submit-clock" aria-hidden="true" />
                <span>{{ rateLimitStatus.isBlocked ? `Locked (${rateLimitStatus.formattedWaitTime})` : (isLoading ? 'Signing in…' : 'Sign In') }}</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </main>

    <footer>
      <div class="wrap">
        <a
          v-if="props.onBack"
          href="#home"
          class="brand"
          @click.prevent="props.onBack()"
        >
          <img :src="mmaLogo" alt="Mindanao Mission Academy Logo" width="44" height="44" />
          <div>
            <b>Mindanao Mission Academy</b>
            <span>Central Student Assembly</span>
          </div>
        </a>
        <div v-else class="brand">
          <img :src="mmaLogo" alt="Mindanao Mission Academy Logo" width="44" height="44" />
          <div>
            <b>Mindanao Mission Academy</b>
            <span>Central Student Assembly</span>
          </div>
        </div>
        <span>{{ copyrightNotice }}</span>
      </div>
    </footer>

    <!-- ── Forgot Password Modal ────────────────────────────── -->
    <BaseModal :open="showForgotModal" @update:open="!$event && closeForgotModal()" maxWidth="md">
      <template #header>
        <div class="fp-header">
          <div class="fp-header-left">
            <div class="fp-header-icon">
              <KeyRound class="fp-icon-md" aria-hidden="true" />
            </div>
            <div>
              <h2 class="fp-header-title">Forgot Password</h2>
              <p class="fp-header-sub">Request password reset assistance</p>
            </div>
          </div>
          <button
            type="button"
            @click="closeForgotModal"
            aria-label="Close modal"
            class="fp-close-btn"
          >
            <X class="fp-icon-md" aria-hidden="true" />
          </button>
        </div>
      </template>

      <div class="fp-body">
        <!-- Success State -->
        <div v-if="forgotSuccess" class="fp-success">
          <div class="fp-success-badge">
            <CheckCircle class="fp-icon-lg" aria-hidden="true" />
          </div>
          <div>
            <h3 class="fp-success-title">
              Password Reset Request Submitted!
            </h3>
            <p class="fp-success-desc">
              An official password reset request has been successfully dispatched.
            </p>
          </div>
          <div class="fp-callout">
            <p class="fp-callout-title">What happens next?</p>
            <p>
              Your account will be verified and your password will be reset to your default credentials. Once processed, an automated confirmation email containing your login details will be sent to your registered email address.
            </p>
          </div>
          <button
            type="button"
            @click="closeForgotModal"
            class="fp-btn fp-btn-primary fp-btn-full"
          >
            Return to Sign In
          </button>
        </div>

        <!-- Form State -->
        <form v-else @submit.prevent="handleForgotSubmit" class="fp-form">
          <div class="fp-callout">
            <p class="fp-callout-title">CeSA Account Password Assistance</p>
            <p>Enter your Student ID (for students) or registered school email (for faculty and staff). A password reset request will be automatically dispatched.</p>
          </div>

          <div v-if="forgotError" class="fp-error" role="alert">
            <AlertCircle class="fp-error-icon" aria-hidden="true" />
            <span>{{ forgotError }}</span>
          </div>

          <div class="fp-field">
            <label for="forgot-identifier" class="fp-label">Student ID or Registered Email *</label>
            <div class="fp-input-wrap">
              <User class="fp-input-icon" aria-hidden="true" />
              <input
                id="forgot-identifier"
                v-model="forgotIdentifier"
                type="text"
                class="fp-input fp-input--with-icon"
                placeholder="e.g. 2026017 or student@mma.edu"
                required
                :disabled="isForgotSubmitting"
              />
            </div>
          </div>

          <div class="fp-field">
            <label for="forgot-notes" class="fp-label">Additional Note (Optional)</label>
            <textarea
              id="forgot-notes"
              v-model="forgotNotes"
              rows="2"
              class="fp-input fp-textarea"
              placeholder="e.g. I forgot my custom password and cannot log in."
              :disabled="isForgotSubmitting"
            ></textarea>
          </div>

          <div class="fp-actions">
            <button
              type="button"
              @click="closeForgotModal"
              class="fp-btn fp-btn-ghost"
              :disabled="isForgotSubmitting"
            >
              Cancel
            </button>
            <button
              type="submit"
              class="fp-btn fp-btn-primary"
              :disabled="isForgotSubmitting"
            >
              <Loader2 v-if="isForgotSubmitting" class="fp-icon-sm fp-spin" aria-hidden="true" />
              <Send v-else class="fp-icon-sm" aria-hidden="true" />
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
  --bg: #ffffff;
  --soft: #eef4ff;
  --fg: #0f1b3d;
  --muted: #475569;
  --line: #d5deee;
  --brand: #1d4ed8;
  --brand-h: #1741b8;
  --sky: #2a6fe0;
  --gold: #f5b700;
  --ring: #1d4ed8;
  --head: "Outfit", "Segoe UI", system-ui, sans-serif;
  --body: "Work Sans", "Segoe UI", system-ui, sans-serif;
  box-sizing: border-box;
  padding-top: env(safe-area-inset-top, 0px);
  padding-bottom: env(safe-area-inset-bottom, 0px);
  color-scheme: light;
  margin: 0;
  font-family: var(--body);
  font-size: 1rem;
  line-height: 1.55;
  color: var(--fg);
  background: var(--bg);
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  overflow-x: clip;
  position: relative;
}

.login-root *,
.login-root *::before,
.login-root *::after {
  box-sizing: border-box;
}

.login-root ::selection {
  background: #dbeafe;
  color: var(--fg);
}

.login-root :focus-visible {
  outline: 3px solid var(--ring);
  outline-offset: 3px;
  border-radius: 6px;
}

.bg-watermark {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  pointer-events: none;
  z-index: 0;
  overflow: hidden;
}

.bg-watermark img {
  width: min(68vw, 540px);
  height: min(68vw, 540px);
  max-width: none;
  object-fit: contain;
  opacity: 0.3;
}

.wrap {
  width: 100%;
  max-width: none;
  margin: 0;
  padding: 0 16px;
}

h1,
h2 {
  font-family: var(--head);
  letter-spacing: -0.02em;
  line-height: 1.15;
  margin: 0 0 12px;
}

/* Header matching LandingPage */
.login-header {
  position: sticky;
  top: env(safe-area-inset-top, 0px);
  z-index: 20;
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(8px);
  border-bottom: 3px solid var(--gold);
}

.bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 60px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  text-decoration: none;
  color: var(--fg);
  flex: 1;
  min-width: 0;
}

.brand img {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  object-fit: cover;
  flex: none;
}

.brand b {
  display: block;
  font-family: var(--head);
  font-size: 1.05rem;
  line-height: 1.15;
}

.brand span {
  display: none;
  font-size: 0.8rem;
  color: var(--muted);
}

/* Buttons matching LandingPage */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  flex: none;
  white-space: nowrap;
  min-height: 48px;
  padding: 0 22px;
  border-radius: 999px;
  font-family: var(--body);
  font-weight: 600;
  font-size: 1rem;
  border: 0;
  cursor: pointer;
  text-decoration: none;
  background: var(--brand);
  color: #fff;
  box-shadow: 0 6px 18px rgba(29, 78, 216, 0.24);
  transition: transform 0.22s cubic-bezier(0.2, 0.8, 0.2, 1), background-color 0.2s ease, box-shadow 0.22s ease;
}

.btn:hover:not(:disabled) {
  background: var(--brand-h);
  transform: translateY(-2px);
  box-shadow: 0 10px 24px rgba(29, 78, 216, 0.3);
}

.btn:active:not(:disabled) {
  transform: translateY(0);
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn.sm {
  min-height: 42px;
  padding: 0 16px;
  font-size: 0.9rem;
}

.btn.ghost {
  background: #fff;
  color: var(--brand);
  border: 2px solid var(--brand);
  box-shadow: none;
}

.btn.ghost:hover:not(:disabled) {
  background: var(--soft);
  box-shadow: none;
}

.btn-ico {
  width: 16px;
  height: 16px;
  flex: none;
}

/* Main */
.login-main {
  flex: 1 0 auto;
  display: flex;
  align-items: center;
  padding: clamp(12px, 2vh, 24px) 0;
  position: relative;
  z-index: 1;
  background: radial-gradient(900px 480px at 85% 0%, rgba(214, 230, 255, 0.72) 0%, transparent 65%),
    linear-gradient(180deg, rgba(238, 244, 255, 0.75), rgba(255, 255, 255, 0.55));
}

.wrap.login-grid {
  max-width: 1080px;
  margin: 0 auto;
}

.login-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 24px;
  align-items: center;
}

/* Left info column (desktop) */
.login-info {
  display: none;
  flex-direction: column;
  align-items: flex-start;
}

.ay-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 14px;
  border-radius: 999px;
  background: #fff;
  border: 1px solid var(--line);
  color: var(--brand);
  font-weight: 600;
  font-size: 0.875rem;
}

.ay-pill i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--gold);
  display: inline-block;
}

.login-info h1 {
  font-size: clamp(1.85rem, 3.2vw, 2.75rem);
  font-weight: 700;
  margin: 12px 0 8px;
  color: #0b2a8a;
}

.login-info h1 em {
  font-style: normal;
  color: var(--sky);
}

.lead {
  font-size: 0.98rem;
  color: var(--muted);
  max-width: 34em;
  margin: 0 0 16px;
}

.pillar-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 10px;
  width: 100%;
  max-width: 440px;
}

.pillar-list li {
  display: flex;
  align-items: center;
  gap: 14px;
}

.pillar-list .ico {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  background: var(--gold);
  color: #1a1300;
  display: grid;
  place-items: center;
  flex: none;
}

.pillar-list .ico svg {
  width: 21px;
  height: 21px;
  display: block;
  flex: none;
}

.pillar-list b {
  display: block;
  font-family: var(--head);
  font-size: 1.02rem;
  line-height: 1.25;
  color: var(--fg);
  margin-bottom: 2px;
}

.pillar-list li > div > span {
  display: block;
  font-size: 0.9rem;
  color: var(--muted);
  line-height: 1.4;
}

/* Sign-In Card matching LandingPage .ballot / .card */
.login-form-col {
  width: 100%;
}

.auth-card {
  background: rgba(255, 255, 255, 0.97);
  border: 1px solid var(--line);
  border-radius: 22px;
  padding: 20px;
  box-shadow: 0 24px 60px rgba(29, 78, 216, 0.14);
  max-width: 440px;
  width: 100%;
  margin: 0 auto;
}

.auth-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}

.chip {
  padding: 4px 12px;
  border-radius: 999px;
  background: var(--soft);
  color: var(--brand);
  font-weight: 600;
  font-size: 0.8rem;
}

.auth-header {
  margin-bottom: 12px;
}

.auth-header h2 {
  font-size: 1.48rem;
  font-weight: 700;
  color: var(--fg);
  margin-bottom: 4px;
}

.auth-sub {
  margin: 0;
  color: var(--muted);
  font-size: 0.92rem;
}

/* Error & Lockout */
.form-error {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 14px;
  padding: 12px 14px;
  margin-bottom: 18px;
  color: #b91c1c;
  font-size: 0.88rem;
  line-height: 1.45;
}

.error-icon {
  width: 18px;
  height: 18px;
  flex: none;
  margin-top: 2px;
}

.lockout-banner {
  background: #fffbeb;
  border: 1px solid #fde68a;
  border-radius: 14px;
  padding: 14px 16px;
  margin-bottom: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.lockout-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #b45309;
}

.lockout-ico {
  width: 15px;
  height: 15px;
}

.lockout-title {
  font-family: var(--head);
  font-size: 0.98rem;
  font-weight: 700;
  color: #92400e;
  margin: 0;
}

.lockout-desc {
  font-size: 0.82rem;
  color: #78350f;
  margin: 0;
  line-height: 1.4;
}

.lockout-timer-box {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  background: rgba(245, 183, 0, 0.2);
  border: 1px solid rgba(217, 119, 6, 0.35);
  padding: 5px 10px;
  border-radius: 8px;
  width: fit-content;
}

.lockout-timer-label {
  font-size: 0.75rem;
  color: #92400e;
  font-weight: 600;
}

.lockout-timer-val {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.9rem;
  font-weight: 700;
  color: #78350f;
}

/* Form fields */
.form-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.field-label {
  font-size: 0.88rem;
  font-weight: 600;
  color: var(--fg);
}

.field-wrap {
  position: relative;
}

.field-icon {
  position: absolute;
  left: 14px;
  top: 50%;
  transform: translateY(-50%);
  width: 18px;
  height: 18px;
  color: var(--muted);
  pointer-events: none;
  transition: color 0.15s ease;
}

.field-wrap:focus-within .field-icon {
  color: var(--brand);
}

.field-input {
  width: 100%;
  min-height: 44px;
  padding: 9px 14px 9px 42px;
  border: 1.5px solid var(--line);
  border-radius: 14px;
  font-family: var(--body);
  font-size: 0.98rem;
  color: var(--fg);
  caret-color: var(--brand);
  background: #f8fafc;
  outline: none;
  transition: border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;
}

.field-input::placeholder {
  color: #64748b;
  opacity: 0.85;
}

.field-input:focus {
  border-color: var(--brand);
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.15);
  background: #fff;
}

.field-input:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.field-input--pw {
  padding-right: 46px;
}

.field-input--pw::-ms-reveal,
.field-input--pw::-ms-clear,
.field-input--pw::-webkit-contacts-auto-fill-button,
.field-input--pw::-webkit-credentials-auto-fill-button {
  display: none !important;
}

.pw-toggle {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  width: 34px;
  height: 34px;
  background: none;
  border: 0;
  cursor: pointer;
  color: var(--muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  transition: color 0.15s ease, background-color 0.15s ease;
}

.pw-toggle:hover:not(:disabled) {
  color: var(--brand);
  background: var(--soft);
}

.pw-toggle-icon {
  width: 18px;
  height: 18px;
}

.field-subtext-row {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  margin-top: 2px;
}

.forgot-link {
  font-family: var(--body);
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--brand);
  background: none;
  border: 0;
  padding: 2px 0;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 3px;
  white-space: nowrap;
}

.forgot-link:hover {
  color: var(--brand-h);
}

.submit-btn {
  width: 100%;
  min-height: 46px;
  margin-top: 2px;
}

.submit-btn--locked {
  background: #b45309;
  box-shadow: 0 6px 18px rgba(180, 83, 9, 0.25);
}

.submit-spinner,
.submit-clock {
  width: 18px;
  height: 18px;
  flex: none;
}

.submit-spinner {
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

/* Footer matching LandingPage */
footer {
  position: relative;
  z-index: 1;
  background: rgba(255, 255, 255, 0.9);
  border-top: 1px solid var(--line);
  padding: 10px 0;
  color: var(--muted);
  font-size: 0.84rem;
}

footer .wrap {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 24px;
  align-items: center;
  justify-content: space-between;
}

footer .brand {
  flex: 0 1 auto;
}

footer .brand img {
  width: 34px;
  height: 34px;
}

footer .brand b {
  font-size: 0.95rem;
}

footer .brand span {
  display: block;
}

@media (min-width: 640px) {
  .wrap {
    padding: 0 24px;
  }
  .brand span {
    display: block;
  }
  .auth-card {
    padding: 22px 26px;
  }
}

@media (min-width: 900px) {
  .wrap {
    padding: 0 36px;
  }
  .login-main {
    padding: clamp(12px, 2vh, 20px) 0;
  }
  .login-grid {
    grid-template-columns: minmax(0, 1.12fr) minmax(0, 0.88fr);
    gap: clamp(32px, 4vw, 64px);
  }
  .login-info {
    display: flex;
  }
  .auth-card {
    margin: 0 0 0 auto;
  }
}

@media (min-width: 1200px) {
  .wrap {
    padding: 0 48px;
  }
}

@media (max-height: 700px) and (min-width: 900px) {
  .bar {
    min-height: 54px;
  }
  .brand img {
    width: 36px;
    height: 36px;
  }
  .login-main {
    padding: 8px 0;
  }
  .login-info h1 {
    font-size: clamp(1.7rem, 2.8vw, 2.3rem);
    margin: 8px 0 6px;
  }
  .lead {
    font-size: 0.92rem;
    margin-bottom: 12px;
  }
  .pillar-list {
    gap: 8px;
  }
  .pillar-list .ico {
    width: 38px;
    height: 38px;
  }
  .auth-card {
    padding: 16px 22px;
  }
  .auth-header {
    margin-bottom: 10px;
  }
  .auth-header h2 {
    font-size: 1.35rem;
  }
  .form-body {
    gap: 10px;
  }
  .field-input {
    min-height: 40px;
  }
  .submit-btn {
    min-height: 42px;
  }
  footer {
    padding: 8px 0;
  }
}

@media (max-width: 390px) {
  .brand b {
    font-size: 0.95rem;
  }
  .btn.sm {
    padding: 0 12px;
    font-size: 0.82rem;
  }
  .auth-card {
    padding: 22px 18px;
    border-radius: 20px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .login-root * {
    transition-duration: 0.01ms !important;
  }
}
</style>

<style>
html:has(.login-root) {
  scrollbar-gutter: auto;
  overflow-x: clip;
}

/* Forgot Password Modal (rendered inside BaseModal Teleport) */
.fp-header {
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

.fp-header-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.fp-header-icon {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: #f5b700;
  color: #1a1300;
  display: grid;
  place-items: center;
  flex: none;
}

.fp-header-title {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.125rem;
  font-weight: 700;
  line-height: 1.2;
  color: #ffffff;
}

.fp-header-sub {
  margin: 2px 0 0;
  font-size: 0.78rem;
  color: #dbeafe;
}

.fp-close-btn {
  width: 36px;
  height: 36px;
  border-radius: 999px;
  border: 0;
  background: transparent;
  color: #ffffff;
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: background-color 0.15s ease;
  flex: none;
}

.fp-close-btn:hover {
  background: rgba(255, 255, 255, 0.16);
}

.fp-icon-sm {
  width: 16px;
  height: 16px;
  flex: none;
}

.fp-icon-md {
  width: 20px;
  height: 20px;
  flex: none;
}

.fp-icon-lg {
  width: 32px;
  height: 32px;
  flex: none;
}

.fp-body {
  padding: 24px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  color: #0f1b3d;
}

.fp-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.fp-callout {
  background: #eef4ff;
  border: 1px solid #d5deee;
  border-radius: 14px;
  padding: 14px;
  font-size: 0.8rem;
  color: #475569;
  line-height: 1.5;
  text-align: left;
}

.fp-callout p {
  margin: 0;
}

.fp-callout-title {
  font-weight: 600;
  color: #1d4ed8;
  margin-bottom: 4px !important;
}

.fp-error {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 12px 14px;
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 12px;
  color: #b91c1c;
  font-size: 0.8rem;
  line-height: 1.45;
}

.fp-error-icon {
  width: 16px;
  height: 16px;
  flex: none;
  margin-top: 2px;
}

.fp-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.fp-label {
  font-size: 0.8rem;
  font-weight: 600;
  color: #0f1b3d;
}

.fp-input-wrap {
  position: relative;
}

.fp-input-icon {
  position: absolute;
  left: 14px;
  top: 50%;
  transform: translateY(-50%);
  width: 16px;
  height: 16px;
  color: #475569;
  pointer-events: none;
}

.fp-input {
  width: 100%;
  padding: 10px 14px;
  border: 1.5px solid #d5deee;
  border-radius: 12px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.9rem;
  color: #0f1b3d;
  background: #f8fafc;
  outline: none;
  transition: border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;
  box-sizing: border-box;
}

.fp-input--with-icon {
  padding-left: 40px;
}

.fp-input::placeholder {
  color: #64748b;
  opacity: 0.85;
}

.fp-input:focus {
  border-color: #1d4ed8;
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.15);
  background: #ffffff;
}

.fp-input:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.fp-textarea {
  resize: none;
  min-height: 68px;
}

.fp-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-top: 4px;
}

.fp-btn {
  flex: 1;
  min-height: 44px;
  padding: 0 18px;
  border-radius: 999px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.9rem;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
  transition: background-color 0.18s ease, transform 0.18s ease, box-shadow 0.18s ease;
}

.fp-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.fp-btn-ghost {
  background: #ffffff;
  color: #0f1b3d;
  border: 1.5px solid #d5deee;
}

.fp-btn-ghost:hover:not(:disabled) {
  background: #eef4ff;
}

.fp-btn-primary {
  background: #1d4ed8;
  color: #ffffff;
  border: 0;
  box-shadow: 0 6px 16px rgba(29, 78, 216, 0.24);
}

.fp-btn-primary:hover:not(:disabled) {
  background: #1741b8;
  transform: translateY(-1px);
}

.fp-btn-full {
  width: 100%;
  flex: none;
}

.fp-success {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 16px;
  padding: 8px 0;
}

.fp-success-badge {
  width: 56px;
  height: 56px;
  border-radius: 999px;
  background: #dcfce7;
  color: #15803d;
  border: 1px solid #bbf7d0;
  display: grid;
  place-items: center;
}

.fp-success-title {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.15rem;
  font-weight: 700;
  color: #0f1b3d;
}

.fp-success-desc {
  margin: 4px 0 0;
  font-size: 0.88rem;
  color: #475569;
  line-height: 1.5;
}

.fp-spin {
  animation: fpSpin 0.8s linear infinite;
}

@keyframes fpSpin {
  to {
    transform: rotate(360deg);
  }
}
</style>