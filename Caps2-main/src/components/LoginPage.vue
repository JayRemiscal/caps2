<script setup lang="ts">
import { ref } from 'vue';
import { Vote, Lock, User, Shield, Eye, EyeOff, Loader2, AlertCircle } from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
import { authService } from '../services/authService';
import { studentService } from '../services/studentService';
import { rbacService } from '../services/rbacService';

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

const identifier = ref('');   // accepts email OR student ID
const password   = ref('');
const showPw     = ref(false);
const error      = ref('');
const isLoading  = ref(false);
const detectedRole = ref<string | null>(null); // shown after successful auth attempt

const handleSubmit = async (e: Event) => {
  e.preventDefault();
  error.value = '';
  detectedRole.value = null;
  isLoading.value = true;

  const id  = identifier.value.trim();
  const pw  = password.value;

  try {
    // ── 1. Try main admin ──────────────────────────────────────────
    const adminName = await authService.loginAdmin(id, pw);
    if (adminName !== null) {
      detectedRole.value = rbacService.getRoleLabel('admin');
      props.onLogin('admin', adminName, id);
      return;
    }

    // ── 2. Try sub-admin (teacher / principal / registrar / SA) ────
    const subAdmin = await authService.loginSubAdmin(id, pw);
    if (subAdmin) {
      detectedRole.value = rbacService.getRoleLabel(subAdmin.role);
      props.onLogin(
        subAdmin.role as Role,
        subAdmin.fullName,
        subAdmin.email,
        undefined,
        subAdmin.gradeLevel,
        subAdmin.section,
        subAdmin.id
      );
      return;
    }

    // ── 3. Try student login ───────────────────────────────────────
    const student = await studentService.getById(id);
    if (student) {
      if (student.status !== 'active') {
        error.value = 'Your account is inactive. Please contact the administrator.';
        return;
      }
      const passwordOk = await authService.loginStudent(id, pw);
      if (!passwordOk) {
        error.value = 'Incorrect password. Default password is your Student ID.';
        return;
      }
      detectedRole.value = rbacService.getRoleLabel('voter');
      props.onLogin('voter', student.fullName, student.email, student.studentId, student.gradeLevel, student.section);
      return;
    }

    // ── Nothing matched ────────────────────────────────────────────
    error.value = 'Account not found. Please check your credentials and try again.';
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
    <div class="login-grid">

      <!-- ── Left: Branding (desktop only) ── -->
      <div class="login-brand">
        <div class="brand-logo-wrap">
          <img :src="mmaLogo" alt="MMA Logo" class="brand-logo" />
        </div>
        <h1 class="brand-title">CeSA Election System</h1>
        <p class="brand-sub">Central Student Assembly · Mindanao Mission Academy</p>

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

      <!-- ── Right: Login Form ── -->
      <div class="login-form-col">
        <!-- Mobile logo -->
        <div class="mobile-logo">
          <img :src="mmaLogo" alt="MMA Logo" class="mobile-logo-img" />
          <div>
            <h1 class="mobile-logo-title">CeSA Election System</h1>
            <p class="mobile-logo-sub">Mindanao Mission Academy</p>
          </div>
        </div>

        <div class="form-card">
          <div class="form-header">
            <h2 class="form-title">Welcome Back</h2>
            <p class="form-sub">Sign in with your credentials to continue</p>
          </div>

          <!-- Error -->
          <div v-if="error" class="form-error">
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
                  placeholder="Enter your email or username"
                  required
                  autocomplete="username"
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
                />
                <button type="button" class="pw-toggle" @click="showPw = !showPw" tabindex="-1">
                  <EyeOff v-if="showPw" class="pw-toggle-icon" />
                  <Eye v-else class="pw-toggle-icon" />
                </button>
              </div>
              <p class="field-hint">Students: default password is your Student ID</p>
            </div>

            <!-- Submit -->
            <button type="submit" class="submit-btn" :disabled="isLoading">
              <Loader2 v-if="isLoading" class="submit-spinner" />
              <span>{{ isLoading ? 'Signing in…' : 'Sign In' }}</span>
            </button>
          </form>

          <p class="form-footer">© 2026–2027 Mindanao Mission Academy</p>
        </div>
      </div>

    </div>
  </div>
</template>

<style scoped>
/* Root */
.login-root {
  min-height: 100vh;
  background: linear-gradient(135deg, #003399 0%, #0044cc 50%, #66ccff 100%);
  display: flex; align-items: center; justify-content: center; padding: 1.5rem;
  overflow-x: hidden;
}
.login-grid {
  width: 100%; max-width: 68rem;
  display: grid; grid-template-columns: 1fr;
  gap: 2rem; align-items: center;
}
@media (min-width: 1024px) {
  .login-grid { grid-template-columns: 1fr 1fr; }
}

/* ── Brand side ─────────────────────────────────────────── */
.login-brand { display: none; color: white; }
@media (min-width: 1024px) { .login-brand { display: flex; flex-direction: column; gap: 1.5rem; } }

.brand-logo-wrap {
  width: 8rem; height: 8rem;
  background: rgba(255,255,255,0.15); border-radius: 50%; padding: 0.5rem;
  box-shadow: 0 8px 32px rgba(0,0,0,0.2);
}
.brand-logo { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }

.brand-title { font-size: 2.25rem; font-weight: 800; margin: 0; }
.brand-sub   { color: #99ddff; margin: -0.75rem 0 0; font-size: 0.95rem; }

.brand-features {
  background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.2);
  backdrop-filter: blur(8px); border-radius: 1rem; padding: 1.5rem;
  display: flex; flex-direction: column; gap: 1.25rem;
}
.brand-feature { display: flex; gap: 1rem; align-items: flex-start; }
.feat-icon {
  width: 2.25rem; height: 2.25rem; background: #ffcc33; border-radius: 0.5rem;
  display: flex; align-items: center; justify-content: center; flex-shrink: 0;
}
.feat-svg   { width: 1.1rem; height: 1.1rem; color: #003399; }
.feat-title { font-weight: 700; font-size: 0.9rem; margin: 0 0 0.15rem; }
.feat-desc  { font-size: 0.8rem; color: #99ddff; margin: 0; line-height: 1.4; }

.brand-year { font-size: 0.8rem; color: rgba(255,255,255,0.6); text-align: center; }

/* ── Mobile logo ────────────────────────────────────────── */
.mobile-logo {
  display: flex; align-items: center; gap: 1rem; margin-bottom: 1.5rem;
}
@media (min-width: 1024px) { .mobile-logo { display: none; } }
.mobile-logo-img   { width: 4rem; height: 4rem; border-radius: 50%; object-fit: cover; }
.mobile-logo-title { font-size: 1.1rem; font-weight: 800; color: white; margin: 0; }
.mobile-logo-sub   { font-size: 0.75rem; color: #99ddff; margin: 0; }

/* ── Form card ──────────────────────────────────────────── */
.login-form-col { width: 100%; }
.form-card {
  background: white; border-radius: 1.5rem;
  box-shadow: 0 32px 64px -12px rgba(0,0,0,0.35);
  padding: 2.25rem; border: 4px solid white;
}

.form-header { margin-bottom: 1.75rem; }
.form-title  { font-size: 1.75rem; font-weight: 800; color: #003399; margin: 0 0 0.25rem; }
.form-sub    { color: #6b7280; font-size: 0.9rem; margin: 0; }

/* Error */
.form-error {
  display: flex; align-items: center; gap: 0.625rem;
  background: #fef2f2; border: 1.5px solid #fecaca;
  border-radius: 0.75rem; padding: 0.875rem 1rem;
  margin-bottom: 1.25rem; color: #dc2626; font-size: 0.875rem;
}
.error-icon { width: 1rem; height: 1rem; flex-shrink: 0; }

/* Form body */
.form-body { display: flex; flex-direction: column; gap: 1.25rem; }

/* Field */
.field { display: flex; flex-direction: column; gap: 0.375rem; }
.field-label { font-size: 0.875rem; font-weight: 600; color: #374151; }
.field-wrap  { position: relative; }
.field-icon  {
  position: absolute; left: 0.875rem; top: 50%; transform: translateY(-50%);
  width: 1rem; height: 1rem; color: #9ca3af; pointer-events: none;
}
.field-input {
  width: 100%; padding: 0.75rem 1rem 0.75rem 2.625rem;
  border: 2px solid #e0eaff; border-radius: 0.75rem;
  font-size: 0.9rem; outline: none; transition: border-color 0.15s, box-shadow 0.15s;
  box-sizing: border-box;
}
.field-input:focus { border-color: #003399; box-shadow: 0 0 0 3px rgba(0,51,153,0.12); }
.field-input--pw   { padding-right: 3rem; }
/* Hide browser's built-in password reveal button (Edge / Chrome) */
.field-input--pw::-ms-reveal,
.field-input--pw::-ms-clear,
.field-input--pw::-webkit-contacts-auto-fill-button,
.field-input--pw::-webkit-credentials-auto-fill-button { display: none !important; }
.field-hint        { font-size: 0.75rem; color: #6b7280; margin: 0.15rem 0 0; }

.pw-toggle {
  position: absolute; right: 0.875rem; top: 50%; transform: translateY(-50%);
  background: none; border: none; cursor: pointer; padding: 0;
  color: #9ca3af; transition: color 0.15s; display: flex; align-items: center;
}
.pw-toggle:hover { color: #374151; }
.pw-toggle-icon   { width: 1rem; height: 1rem; }

/* Submit */
.submit-btn {
  width: 100%; padding: 0.875rem;
  background: linear-gradient(135deg, #003399, #0044cc);
  color: white; font-weight: 800; font-size: 1rem;
  border: none; border-radius: 0.875rem; cursor: pointer;
  display: flex; align-items: center; justify-content: center; gap: 0.5rem;
  box-shadow: 0 4px 16px rgba(0,51,153,0.35);
  transition: opacity 0.15s, transform 0.15s;
  margin-top: 0.5rem;
}
.submit-btn:hover:not(:disabled) { opacity: 0.92; transform: translateY(-1px); }
.submit-btn:active:not(:disabled){ transform: translateY(0); }
.submit-btn:disabled { opacity: 0.6; cursor: not-allowed; }
.submit-spinner { width: 1.1rem; height: 1.1rem; animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

.form-footer { text-align: center; font-size: 0.75rem; color: #9ca3af; margin: 1.5rem 0 0; }
</style>

<style>
/* Remove the scrollbar-gutter white strip on the login page */
html:has(.login-root) {
  scrollbar-gutter: auto;
  overflow: hidden;
}
</style>
