<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { Vote, Lock, User, Shield, Eye, EyeOff, Loader2, AlertCircle, CheckCircle2, Clock } from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
import { authService } from '../services/authService';
import { studentService } from '../services/studentService';
import { rbacService } from '../services/rbacService';
import { rateLimitService, type RateLimitStatus } from '../services/rateLimitService';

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
}

const props = defineProps<Props>();

const identifier      = ref('');
const password        = ref('');
const showPw          = ref(false);
const error           = ref('');
const isLoading       = ref(false);
const detectedRole    = ref<string | null>(null);
const rateLimitStatus = ref<RateLimitStatus>(rateLimitService.check());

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

onMounted(() => {
  updateRateLimit();
  if (rateLimitStatus.value.isBlocked) {
    startCountdown();
  }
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
        <p class="brand-year">Academic Year 2026–2027</p>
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
                <p class="field-hint">
                  <CheckCircle2 class="hint-icon" />
                  Default password for students is your Student ID
                </p>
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

            <p class="form-footer">© 2026–2027 Mindanao Mission Academy</p>
          </div>
        </div>
      </div>

    </div>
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
.form-error { display: flex; align-items: flex-start; gap: 0.625rem; background: #fef2f2; border: 1.5px solid #fecaca; border-left: 4px solid #dc2626; border-radius: 0.75rem; padding: 0.875rem 1rem; margin-bottom: 1.25rem; color: #dc2626; font-size: 0.875rem; }
.error-icon { width: 1rem; height: 1rem; flex-shrink: 0; margin-top: 1px; }

/* Rate Limit Lockout Banner */
.lockout-banner {
  background: #fffbeb;
  border: 1.5px solid #fde68a;
  border-left: 4px solid #f59e0b;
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

.field-hint { display: flex; align-items: center; gap: 0.3rem; font-size: 0.72rem; color: #6b7280; margin: 0.2rem 0 0; }
.hint-icon  { width: 0.75rem; height: 0.75rem; color: #22c55e; flex-shrink: 0; }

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