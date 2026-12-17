<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import {
  User,
  Mail,
  Award,
  Save,
  Eye,
  EyeOff,
  Edit2,
  Lock,
  CheckCircle2,
  FileText,
  Clock,
  BookOpen,
  Cross,
  Upload,
  Camera
} from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
import Skeleton from './ui/skeleton.vue';
import { studentService } from '../services/studentService';
import { authService } from '../services/authService';
import { candidateService } from '../services/candidateService';
import { recommendationService } from '../services/recommendationService';
import { compressImage } from '../utils/imageUtils';

interface Props {
  studentId: string;
  studentEmail: string;
}

const props = defineProps<Props>();

interface Student {
  id?: string;
  studentId: string;
  fullName: string;
  email: string;
  password: string;
  gradeLevel: string;
  section?: string;
  previousSection?: string;
  currentSection?: string;
  status: 'active' | 'inactive';
  hasVoted: boolean;
  isCandidate: boolean;
  candidatePosition?: string;
  candidateStatus?: string;
  religion?: string;
  isBaptized?: boolean;
  isTransferee?: boolean;
  enrolledDate?: string;
  votedAt?: string;
  profilePhoto?: string;
}

interface TeacherRecommendation {
  id: string;
  teacherName: string;
  teacherEmail: string;
  studentId: string;
  studentName: string;
  position: string;
  remarks: string;
  dateSubmitted: string;
  status: 'submitted' | 'counted';
}

const student = ref<Student | null>(null);
const formData = ref({
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
});
const showCurrentPassword = ref(false);
const showNewPassword = ref(false);
const showConfirmPassword = ref(false);
const isChangingPassword = ref(false);
const recommendations = ref<TeacherRecommendation[]>([]);
const profilePhoto = ref('');
const photoInput = ref<HTMLInputElement | null>(null);
const profileMode = ref<'view' | 'edit'>('view');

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

const loadRecommendations = async () => {
  try {
    recommendations.value = await recommendationService.getByStudent(props.studentId);
  } catch (e) {
    console.error('Failed to load recommendations:', e);
  }
};

const handleUpdateProfile = async () => {
  if (!student.value) return;
  try {
    await studentService.update(student.value.id!, {
      profilePhoto: profilePhoto.value || '',
    });
    if (student.value.studentId) {
      try {
        const { supabase } = await import('../lib/supabase');
        await Promise.all([
          supabase.from('candidates').update({ photo_url: profilePhoto.value || null }).eq('student_id', student.value.studentId),
          supabase.from('candidacy_applications').update({ photo_url: profilePhoto.value || null }).eq('student_id', student.value.studentId),
        ]);
        candidateService.invalidateCache();
      } catch (err) {
        console.warn('Candidate photo sync warning:', err);
      }
    }
    student.value.profilePhoto = profilePhoto.value;
    window.dispatchEvent(new Event('studentsUpdated'));
    window.dispatchEvent(new Event('candidatesUpdated'));
    profileMode.value = 'view';
    alert('Profile updated successfully!');
  } catch (e) {
    console.error('Failed to update profile:', e);
    alert('Failed to update profile');
  }
};

const handlePasswordChange = async () => {
  if (!student.value) return;
  if (formData.value.newPassword !== formData.value.confirmPassword) {
    alert('New password and confirm password do not match'); return;
  }
  if (formData.value.newPassword.length < 6) {
    alert('New password must be at least 6 characters long'); return;
  }
  try {
    await authService.updateStudentPassword(
      student.value.studentId,
      formData.value.currentPassword,
      formData.value.newPassword
    );
    student.value = { ...student.value, password: formData.value.newPassword };
    window.dispatchEvent(new Event('studentsUpdated'));
    alert('Password updated successfully!');
    isChangingPassword.value = false;
    formData.value.currentPassword = '';
    formData.value.newPassword = '';
    formData.value.confirmPassword = '';
  } catch (e: any) {
    alert(e.message ?? 'Failed to update password');
  }
};

const loadStudentData = async () => {
  try {
    const [all, allCandidates] = await Promise.all([
      studentService.getAll(true),
      candidateService.getAllCandidates(true),
    ]);
    const currentStudent = all.find((s: any) => String(s.studentId).trim() === String(props.studentId).trim());
    if (currentStudent) {
      const candidateEntry = allCandidates.find(
        c => String(c.studentId).trim() === String(props.studentId).trim()
      );
      student.value = {
        ...currentStudent,
        isCandidate: candidateEntry ? candidateEntry.status === 'approved' : (currentStudent as any).isCandidate ?? false,
        candidatePosition: candidateEntry?.position ?? (currentStudent as any).candidatePosition,
        candidateStatus: candidateEntry?.status ?? (currentStudent as any).candidateStatus,
      } as any;
      profilePhoto.value = (currentStudent as any).profilePhoto || candidateEntry?.photoUrl || '';
    }
  } catch (e) {
    console.error('Failed to load student data:', e);
  }
};

onMounted(async () => {
  await loadStudentData();
  await loadRecommendations();

  window.addEventListener('recommendationsUpdated', loadRecommendations);
  window.addEventListener('studentsUpdated', loadStudentData);
  window.addEventListener('candidatesUpdated', loadStudentData);
});

onUnmounted(() => {
  window.removeEventListener('recommendationsUpdated', loadRecommendations);
  window.removeEventListener('studentsUpdated', loadStudentData);
  window.removeEventListener('candidatesUpdated', loadStudentData);
});
</script>

<template>
  <div class="pf-root">
    <!-- 30% Opacity School Seal Watermark matching LandingPage -->
    <div class="pf-watermark-sticky" aria-hidden="true">
      <div class="pf-watermark-frame">
        <img :src="mmaLogo" alt="" />
      </div>
    </div>

    <div class="pf-inner">
      <!-- Loaded Student Profile -->
      <template v-if="student">
        <!-- Hero Profile Card -->
        <section class="pf-card" aria-labelledby="pf-student-name">
          <div class="pf-cover">
            <div class="pf-cover-bar"></div>
          </div>

          <div class="pf-hero-body">
            <div class="pf-hero-top">
              <div class="pf-avatar-wrap">
                <img v-if="profilePhoto" :src="profilePhoto" alt="Profile" class="pf-avatar-img" />
                <span v-else class="pf-avatar-fallback" aria-hidden="true"><User /></span>
                <button
                  v-if="profileMode === 'edit'"
                  type="button"
                  @click="photoInput?.click()"
                  aria-label="Upload new profile photo"
                  class="pf-avatar-edit"
                >
                  <Camera aria-hidden="true" />
                </button>
              </div>

              <div class="pf-seg" role="tablist" aria-label="Profile mode">
                <button
                  type="button"
                  role="tab"
                  :aria-selected="profileMode === 'view'"
                  @click="profileMode = 'view'"
                  :class="['pf-seg-btn', { 'pf-seg-btn--active': profileMode === 'view' }]"
                >
                  <Eye aria-hidden="true" />
                  <span>View Info</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  :aria-selected="profileMode === 'edit'"
                  @click="profileMode = 'edit'"
                  :class="['pf-seg-btn', { 'pf-seg-btn--active': profileMode === 'edit' }]"
                >
                  <Edit2 aria-hidden="true" />
                  <span>Edit Mode</span>
                </button>
              </div>
            </div>

            <div class="pf-identity">
              <h1 id="pf-student-name">{{ student.fullName }}</h1>
              <div class="pf-meta-row">
                <span><BookOpen aria-hidden="true" /> Grade {{ student.gradeLevel }}</span>
                <i aria-hidden="true"></i>
                <span><Award aria-hidden="true" /> Section {{ student.currentSection || student.section || '—' }}</span>
                <i aria-hidden="true"></i>
                <span><Mail aria-hidden="true" /> {{ student.email }}</span>
              </div>

              <div class="pf-badges">
                <span :class="['pf-pill', student.hasVoted ? 'pf-pill--blue' : 'pf-pill--muted']">
                  <CheckCircle2 aria-hidden="true" />
                  {{ student.hasVoted ? 'Voted' : 'Not Voted Yet' }}
                </span>
                <span :class="['pf-pill', student.isCandidate ? 'pf-pill--gold' : 'pf-pill--muted']">
                  <Award aria-hidden="true" />
                  {{ student.isCandidate ? `Candidate · ${student.candidatePosition}` : 'Not a Candidate' }}
                </span>
                <span v-if="student.isTransferee" class="pf-pill pf-pill--purple">
                  Transferee
                </span>
              </div>
            </div>
          </div>

          <input ref="photoInput" type="file" accept="image/*" class="hidden" @change="handlePhotoChange" />

          <!-- View Info Grid -->
          <div v-if="profileMode === 'view'" class="pf-info-sec">
            <div class="pf-subhead">
              <span class="ico ico--xs ico--blue" aria-hidden="true"><User /></span>
              <h2>Personal Information</h2>
            </div>

            <div class="pf-kv-grid">
              <div class="pf-kv-card">
                <span class="pf-kv-k"><User aria-hidden="true" /> Student ID</span>
                <b class="pf-kv-v pf-kv-mono">{{ student.studentId }}</b>
              </div>
              <div class="pf-kv-card">
                <span class="pf-kv-k"><Cross aria-hidden="true" /> Religion</span>
                <b class="pf-kv-v">{{ student.religion || '—' }}</b>
              </div>
              <div class="pf-kv-card">
                <span class="pf-kv-k"><BookOpen aria-hidden="true" /> Section</span>
                <b class="pf-kv-v">{{ student.currentSection || student.section || '—' }}</b>
              </div>
            </div>
          </div>

          <!-- Edit Photo Panel -->
          <div v-else class="pf-info-sec pf-edit-sec">
            <div class="pf-subhead">
              <span class="ico ico--xs ico--gold" aria-hidden="true"><Edit2 /></span>
              <h2>Edit Profile Photo</h2>
            </div>

            <div class="pf-upload-row">
              <button type="button" @click="photoInput?.click()" class="pf-btn pf-btn--soft">
                <Upload aria-hidden="true" />
                <span>{{ profilePhoto ? 'Change Photo' : 'Upload Photo' }}</span>
              </button>
              <span class="pf-hint">Compressed automatically · Max 5 MB</span>
              <button type="button" @click="handleUpdateProfile" class="pf-btn pf-btn--brand pf-save-btn">
                <Save aria-hidden="true" />
                <span>Save Changes</span>
              </button>
            </div>
          </div>
        </section>

        <!-- Login Credentials Banner Card -->
        <section class="pf-cred-card" aria-labelledby="pf-cred-heading">
          <span class="ico ico--blue" aria-hidden="true"><Lock /></span>
          <div class="min-w-0 flex-1">
            <h2 id="pf-cred-heading">Login Credentials</h2>
            <p>Your Student ID is used to access the portal. By default, your initial password matches your Student ID.</p>
            <div class="pf-cred-chips">
              <div class="pf-cred-chip">
                <span>Student ID</span>
                <code>{{ student.studentId }}</code>
              </div>
              <div class="pf-cred-chip">
                <span>Default Password</span>
                <code>{{ student.studentId }}</code>
              </div>
            </div>
          </div>
        </section>

        <!-- Lower Two-Column Grid -->
        <div class="pf-lower-grid">
          <!-- Teacher Recommendations -->
          <section class="pf-card" aria-labelledby="pf-reco-heading">
            <header class="pf-card-head">
              <div class="pf-head-left">
                <span class="ico ico--gold ico--sm" aria-hidden="true"><FileText /></span>
                <div>
                  <h2 id="pf-reco-heading">Teacher Recommendations</h2>
                  <p class="pf-sub">{{ recommendations.length }} received</p>
                </div>
              </div>
            </header>

            <div class="pf-card-pad">
              <div v-if="recommendations.length === 0" class="pf-empty">
                <div class="pf-empty-ico" aria-hidden="true"><FileText /></div>
                <p class="pf-empty-title">No recommendations yet</p>
                <p class="pf-empty-desc">Teachers can recommend you for Student Council positions.</p>
              </div>

              <div v-else class="pf-reco-list">
                <article v-for="rec in recommendations" :key="rec.id" class="pf-reco-card">
                  <div class="pf-reco-top">
                    <span class="pf-reco-init" aria-hidden="true">{{ rec.teacherName.charAt(0) }}</span>
                    <div class="min-w-0 flex-1">
                      <div class="pf-reco-head-row">
                        <p class="pf-reco-name">{{ rec.teacherName }}</p>
                        <span v-if="rec.status === 'submitted'" class="pf-pill pf-pill--blue">
                          <Clock aria-hidden="true" /> Submitted
                        </span>
                        <span v-else class="pf-pill pf-pill--green">
                          <CheckCircle2 aria-hidden="true" /> Counted
                        </span>
                      </div>
                      <p class="pf-reco-date">
                        {{ new Date(rec.dateSubmitted).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) }}
                      </p>
                    </div>
                  </div>

                  <blockquote class="pf-reco-quote">"{{ rec.remarks }}"</blockquote>
                </article>
              </div>
            </div>
          </section>

          <!-- Security Settings -->
          <section class="pf-card" aria-labelledby="pf-sec-heading">
            <header class="pf-card-head">
              <div class="pf-head-left">
                <span class="ico ico--blue ico--sm" aria-hidden="true"><Lock /></span>
                <div>
                  <h2 id="pf-sec-heading">Security Settings</h2>
                  <p class="pf-sub">Manage your account password</p>
                </div>
              </div>
            </header>

            <div class="pf-card-pad">
              <div v-if="!isChangingPassword" class="pf-empty">
                <div class="pf-empty-ico" aria-hidden="true"><Lock /></div>
                <p class="pf-empty-title">Want to use a custom password?</p>
                <p class="pf-empty-desc">Update your default Student ID password for extra account security.</p>
                <button type="button" @click="isChangingPassword = true" class="pf-btn pf-btn--brand pf-mt">
                  <Lock aria-hidden="true" />
                  <span>Change Password</span>
                </button>
              </div>

              <div v-else class="pf-pw-form">
                <div class="pf-field">
                  <label for="pf-cur-pw" class="pf-label">Current Password</label>
                  <div class="pf-pw-wrap">
                    <input
                      id="pf-cur-pw"
                      v-model="formData.currentPassword"
                      :type="showCurrentPassword ? 'text' : 'password'"
                      placeholder="Current password"
                      required
                      class="pf-input pf-input--pw"
                    />
                    <button type="button" @click="showCurrentPassword = !showCurrentPassword" aria-label="Toggle current password visibility" class="pf-pw-toggle">
                      <EyeOff v-if="showCurrentPassword" aria-hidden="true" />
                      <Eye v-else aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div class="pf-field">
                  <label for="pf-new-pw" class="pf-label">New Password</label>
                  <div class="pf-pw-wrap">
                    <input
                      id="pf-new-pw"
                      v-model="formData.newPassword"
                      :type="showNewPassword ? 'text' : 'password'"
                      placeholder="Min 6 characters"
                      required
                      class="pf-input pf-input--pw"
                    />
                    <button type="button" @click="showNewPassword = !showNewPassword" aria-label="Toggle new password visibility" class="pf-pw-toggle">
                      <EyeOff v-if="showNewPassword" aria-hidden="true" />
                      <Eye v-else aria-hidden="true" />
                    </button>
                  </div>
                  <p class="pf-hint">Password must be at least 6 characters</p>
                </div>

                <div class="pf-field">
                  <label for="pf-conf-pw" class="pf-label">Confirm New Password</label>
                  <div class="pf-pw-wrap">
                    <input
                      id="pf-conf-pw"
                      v-model="formData.confirmPassword"
                      :type="showConfirmPassword ? 'text' : 'password'"
                      placeholder="Repeat new password"
                      required
                      class="pf-input pf-input--pw"
                    />
                    <button type="button" @click="showConfirmPassword = !showConfirmPassword" aria-label="Toggle confirm password visibility" class="pf-pw-toggle">
                      <EyeOff v-if="showConfirmPassword" aria-hidden="true" />
                      <Eye v-else aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div class="pf-pw-actions">
                  <button
                    type="button"
                    @click="() => { isChangingPassword = false; formData.currentPassword = ''; formData.newPassword = ''; formData.confirmPassword = ''; }"
                    class="pf-btn pf-btn--ghost"
                  >
                    Cancel
                  </button>
                  <button type="button" @click="handlePasswordChange" class="pf-btn pf-btn--brand">
                    <Save aria-hidden="true" />
                    <span>Update Password</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      </template>

      <!-- Skeleton while profile loads -->
      <template v-else>
        <div class="pf-card">
          <Skeleton height="8rem" className="rounded-none" />
          <div class="pf-card-pad space-y-4">
            <Skeleton height="2rem" width="40%" />
            <Skeleton height="1rem" width="55%" />
            <div class="pf-kv-grid">
              <Skeleton v-for="i in 3" :key="i" height="4.5rem" />
            </div>
          </div>
        </div>
        <Skeleton height="8rem" />
      </template>
    </div>
  </div>
</template>

<style scoped>
.pf-root {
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

.pf-watermark-sticky {
  position: sticky;
  top: 0;
  height: 0;
  z-index: 0;
  pointer-events: none;
  overflow: visible;
}

.pf-watermark-frame {
  height: calc(100vh - 80px);
  display: grid;
  place-items: center;
  overflow: hidden;
}

.pf-watermark-frame img {
  width: min(56vw, 460px);
  height: min(56vw, 460px);
  max-width: none;
  object-fit: contain;
  opacity: 0.3;
}

.pf-inner {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: none;
  margin: 0;
  padding: 20px 16px 36px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.pf-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 22px;
  box-shadow: 0 14px 32px rgba(15, 27, 61, 0.05);
  overflow: hidden;
}

/* Cover & Hero */
.pf-cover {
  height: 108px;
  background: var(--brand);
  position: relative;
}

.pf-cover-bar {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 4px;
  background: var(--gold);
}

.pf-hero-body {
  padding: 0 22px 22px;
}

.pf-hero-top {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14px;
  margin-top: -46px;
  position: relative;
  z-index: 1;
}

.pf-avatar-wrap {
  position: relative;
  width: 100px;
  height: 100px;
  border-radius: 50%;
  border: 4px solid #ffffff;
  background: var(--soft);
  box-shadow: 0 12px 24px rgba(15, 27, 61, 0.14);
  overflow: hidden;
  flex: none;
}

.pf-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.pf-avatar-fallback {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  background: var(--brand);
  color: #ffffff;
}

.pf-avatar-fallback svg {
  width: 44px;
  height: 44px;
}

.pf-avatar-edit {
  position: absolute;
  inset: 0;
  border: 0;
  background: rgba(15, 27, 61, 0.48);
  color: #ffffff;
  display: grid;
  place-items: center;
  opacity: 0;
  cursor: pointer;
  transition: opacity 0.16s ease;
}

.pf-avatar-wrap:hover .pf-avatar-edit {
  opacity: 1;
}

.pf-avatar-edit svg {
  width: 24px;
  height: 24px;
}

.pf-seg {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px;
  border-radius: 999px;
  background: var(--soft);
  border: 1px solid var(--line);
}

.pf-seg-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border-radius: 999px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-family: var(--body);
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.pf-seg-btn svg {
  width: 14px;
  height: 14px;
}

.pf-seg-btn--active {
  background: #ffffff;
  color: var(--brand);
  box-shadow: 0 2px 6px rgba(15, 27, 61, 0.08);
}

.pf-identity {
  margin-top: 16px;
}

.pf-identity h1 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.55rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--fg);
}

.pf-meta-row {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  font-size: 0.86rem;
  color: var(--muted);
}

.pf-meta-row span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.pf-meta-row svg {
  width: 15px;
  height: 15px;
  color: var(--brand);
}

.pf-meta-row i {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--line);
}

.pf-badges {
  margin-top: 14px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.pf-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 12px;
  border-radius: 999px;
  font-size: 0.76rem;
  font-weight: 700;
  border: 1px solid;
  white-space: nowrap;
}

.pf-pill svg {
  width: 13px;
  height: 13px;
}

.pf-pill--blue {
  background: var(--soft);
  border-color: #c7d9f8;
  color: var(--brand);
}

.pf-pill--gold {
  background: #fef3c7;
  border-color: #fde68a;
  color: #92400e;
}

.pf-pill--green {
  background: #dcfce7;
  border-color: #86efac;
  color: #15803d;
}

.pf-pill--purple {
  background: #f3e8ff;
  border-color: #d8b4fe;
  color: #6b21a8;
}

.pf-pill--muted {
  background: #f8fafc;
  border-color: var(--line);
  color: var(--muted);
}

/* Info Section inside Hero Card */
.pf-info-sec {
  padding: 18px 22px 22px;
  background: #f8fafc;
  border-top: 1px solid var(--line);
}

.pf-subhead {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}

.pf-subhead h2 {
  margin: 0;
  font-family: var(--head);
  font-size: 1rem;
  font-weight: 700;
  color: var(--fg);
}

.ico {
  width: 44px;
  height: 44px;
  border-radius: 13px;
  display: grid;
  place-items: center;
  flex: none;
}

.ico--sm {
  width: 40px;
  height: 40px;
  border-radius: 12px;
}

.ico--xs {
  width: 30px;
  height: 30px;
  border-radius: 9px;
}

.ico svg {
  width: 20px;
  height: 20px;
}

.ico--xs svg {
  width: 15px;
  height: 15px;
}

.ico--gold {
  background: var(--gold);
  color: #1a1300;
}

.ico--blue {
  background: var(--soft);
  border: 1px solid #c7d9f8;
  color: var(--brand);
}

.pf-kv-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
}

.pf-kv-card {
  background: #ffffff;
  border: 1px solid var(--line);
  border-radius: 16px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.pf-kv-k {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
}

.pf-kv-k svg {
  width: 13px;
  height: 13px;
  color: var(--brand);
}

.pf-kv-v {
  font-family: var(--head);
  font-size: 1.05rem;
  font-weight: 700;
  color: var(--fg);
}

.pf-kv-mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.pf-upload-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.pf-save-btn {
  margin-left: auto;
}

/* Credentials Card */
.pf-cred-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
  padding: 20px 22px;
  border-radius: 20px;
  background: var(--soft);
  border: 1px solid #c7d9f8;
}

.pf-cred-card h2 {
  margin: 0 0 4px;
  font-family: var(--head);
  font-size: 1.15rem;
  font-weight: 700;
  color: var(--fg);
}

.pf-cred-card p {
  margin: 0 0 14px;
  font-size: 0.86rem;
  color: var(--muted);
  line-height: 1.45;
}

.pf-cred-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.pf-cred-chip {
  background: #ffffff;
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 8px 14px;
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.pf-cred-chip span {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
}

.pf-cred-chip code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.96rem;
  font-weight: 700;
  color: var(--brand);
}

/* Lower Two-Column Grid */
.pf-lower-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 20px;
  align-items: stretch;
}

.pf-card-head {
  padding: 16px 22px;
  background: var(--soft);
  border-bottom: 1px solid var(--line);
}

.pf-head-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.pf-card-head h2 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--fg);
}

.pf-sub {
  margin: 2px 0 0;
  font-size: 0.82rem;
  color: var(--muted);
}

.pf-card-pad {
  padding: 20px 22px;
}

.pf-empty {
  padding: 30px 16px;
  text-align: center;
  border-radius: 16px;
  background: #f8fafc;
  border: 1px dashed var(--line);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.pf-empty-ico {
  width: 50px;
  height: 50px;
  border-radius: 14px;
  background: var(--soft);
  color: var(--brand);
  display: grid;
  place-items: center;
  margin-bottom: 4px;
}

.pf-empty-ico svg {
  width: 22px;
  height: 22px;
}

.pf-empty-title {
  margin: 0;
  font-family: var(--head);
  font-size: 0.98rem;
  font-weight: 700;
  color: var(--fg);
}

.pf-empty-desc {
  margin: 0;
  font-size: 0.82rem;
  color: var(--muted);
}

.pf-mt {
  margin-top: 10px;
}

.pf-reco-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.pf-reco-card {
  padding: 14px;
  border-radius: 16px;
  background: var(--soft);
  border: 1px solid #c7d9f8;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.pf-reco-top {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.pf-reco-init {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: var(--brand);
  color: #ffffff;
  font-family: var(--head);
  font-size: 0.88rem;
  font-weight: 700;
  display: grid;
  place-items: center;
  flex: none;
}

.pf-reco-head-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.pf-reco-name {
  margin: 0;
  font-family: var(--head);
  font-size: 0.92rem;
  font-weight: 700;
  color: var(--fg);
}

.pf-reco-date {
  margin: 2px 0 0;
  font-size: 0.74rem;
  color: var(--muted);
}

.pf-reco-quote {
  margin: 0;
  padding: 10px 12px;
  border-radius: 12px;
  background: #ffffff;
  border: 1px solid #e7edf7;
  font-size: 0.84rem;
  color: var(--fg);
  font-style: italic;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

/* Password Change Form */
.pf-pw-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.pf-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.pf-label {
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--fg);
}

.pf-pw-wrap {
  position: relative;
}

.pf-input {
  width: 100%;
  min-height: 42px;
  padding: 8px 14px;
  border: 1.5px solid var(--line);
  border-radius: 12px;
  background: #f8fafc;
  color: var(--fg);
  font-family: var(--body);
  font-size: 0.9rem;
  outline: none;
  box-sizing: border-box;
}

.pf-input--pw {
  padding-right: 42px;
}

.pf-input:focus {
  border-color: var(--brand);
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
  background: #ffffff;
}

.pf-pw-toggle {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  width: 30px;
  height: 30px;
  border: 0;
  background: none;
  color: var(--muted);
  display: grid;
  place-items: center;
  cursor: pointer;
}

.pf-pw-toggle svg {
  width: 17px;
  height: 17px;
}

.pf-hint {
  margin: 0;
  font-size: 0.76rem;
  color: var(--muted);
}

.pf-pw-actions {
  display: flex;
  gap: 10px;
  padding-top: 4px;
}

.pf-pw-actions .pf-btn {
  flex: 1;
}

.pf-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 40px;
  padding: 0 18px;
  border-radius: 999px;
  font-family: var(--body);
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: transform 0.16s ease, background-color 0.16s ease, border-color 0.16s ease;
}

.pf-btn svg {
  width: 15px;
  height: 15px;
}

.pf-btn--brand {
  background: var(--brand);
  border: 0;
  color: #ffffff;
}

.pf-btn--brand:hover {
  background: var(--brand-h);
}

.pf-btn--soft {
  background: var(--soft);
  border: 1px solid #c7d9f8;
  color: var(--brand);
}

.pf-btn--ghost {
  background: #ffffff;
  border: 1.5px solid var(--line);
  color: var(--fg);
}

@media (min-width: 640px) {
  .pf-inner {
    padding: 22px 24px 40px;
  }
  .pf-kv-grid {
    grid-template-columns: repeat(3, 1fr);
  }
  .pf-cred-card {
    flex-direction: row;
    align-items: center;
  }
}

@media (min-width: 960px) {
  .pf-inner {
    padding: 24px 28px 44px;
  }
  .pf-lower-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
