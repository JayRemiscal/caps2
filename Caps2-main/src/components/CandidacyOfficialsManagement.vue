<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue';
import {
  FileSignature,
  Save,
  RotateCcw,
  Eye,
  Edit3,
  CheckCircle2,
  AlertCircle,
  Lock,
  Users,
  ShieldCheck,
  Award,
  Mail,
  Loader2,
  RefreshCw,
} from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
import Skeleton from './ui/skeleton.vue';
import {
  candidacyOfficialsService,
  extractAddresseePerson,
  formatRecommendationsAddressee,
  getDefaultOfficials,
  normalizeOfficials,
  type CandidacyOfficialsConfig,
} from '../services/candidacyOfficialsService';
import { activityLogService } from '../services/activityLogService';

const props = withDefaults(
  defineProps<{
    adminEmail?: string;
    adminName?: string;
  }>(),
  {
    adminEmail: 'admin@mma.edu',
    adminName: 'CeSA Admin',
  }
);

const isLoading = ref(true);
const isSaving = ref(false);
const activeTab = ref<'edit' | 'preview'>('edit');
const form = ref<CandidacyOfficialsConfig>(getDefaultOfficials());
const addresseePerson = ref(extractAddresseePerson(form.value.recommendationsAddressee));
const savedSnapshot = ref('');
const statusBanner = ref<{ type: 'success' | 'error'; message: string } | null>(null);
let bannerTimer: ReturnType<typeof setTimeout> | null = null;

const showBanner = (type: 'success' | 'error', message: string) => {
  if (bannerTimer) clearTimeout(bannerTimer);
  statusBanner.value = { type, message };
  bannerTimer = setTimeout(() => {
    statusBanner.value = null;
  }, 4500);
};

const totalPeopleCount = computed(() => {
  return (
    form.value.registrars.length +
    form.value.certificationSignatories.length +
    1 + // sponsorHead
    form.value.sponsors.length +
    form.value.comelecSignatories.length
  );
});

const hasUnsavedChanges = computed(() => {
  if (!savedSnapshot.value) return false;
  return JSON.stringify(normalizeOfficials(form.value)) !== savedSnapshot.value;
});

watch(addresseePerson, (val) => {
  form.value.recommendationsAddressee = formatRecommendationsAddressee(val, '');
});

const loadOfficials = async () => {
  isLoading.value = true;
  try {
    const loaded = await candidacyOfficialsService.getOfficials(true);
    form.value = loaded;
    addresseePerson.value = extractAddresseePerson(loaded.recommendationsAddressee);
    savedSnapshot.value = JSON.stringify(normalizeOfficials(loaded));
  } catch (err) {
    console.error('Failed to load candidacy officials:', err);
    showBanner('error', 'Could not load saved officials. Showing default values.');
  } finally {
    isLoading.value = false;
  }
};

onMounted(() => {
  loadOfficials();
});

const normalizeAddresseeInput = () => {
  const cleaned = extractAddresseePerson(addresseePerson.value);
  if (cleaned !== addresseePerson.value) {
    addresseePerson.value = cleaned;
  }
};

const syncAddresseeFromChair = () => {
  const chair = form.value.certificationSignatories.find(s =>
    s.title.toLowerCase().includes('chairperson')
  ) || form.value.certificationSignatories[0];
  const rawName = (chair?.name || form.value.sponsorHead.name || '').trim();
  if (!rawName) return;
  const cleanName = rawName.replace(/,\s*(LPT|MAT|JD|PhD|EdD).*$/i, '').trim();
  addresseePerson.value = cleanName;
  form.value.recommendationsAddressee = formatRecommendationsAddressee(cleanName, '');
};

const validateForm = (): string | null => {
  if (form.value.registrars.some(r => !r.name.trim())) {
    return 'Please complete the name for every School Registrar.';
  }
  if (form.value.certificationSignatories.some(s => !s.name.trim())) {
    return 'Please complete the name for every Certification Signatory.';
  }
  if (!extractAddresseePerson(addresseePerson.value)) {
    return 'Please enter the recipient name for the Recommendations envelope addressee.';
  }
  if (!form.value.sponsorHead.name.trim()) {
    return 'Please complete the Head Sponsor name.';
  }
  if (form.value.sponsors.some(s => !s.name.trim())) {
    return 'Please complete the name for every CeSA Sponsor.';
  }
  if (form.value.comelecSignatories.some(c => !c.name.trim())) {
    return 'Please complete the name for every COMELEC Signatory.';
  }
  return null;
};

const handleSave = async () => {
  if (isSaving.value) return;
  const validationError = validateForm();
  if (validationError) {
    showBanner('error', validationError);
    return;
  }

  isSaving.value = true;
  try {
    const saved = await candidacyOfficialsService.saveOfficials(form.value);
    form.value = saved;
    addresseePerson.value = extractAddresseePerson(saved.recommendationsAddressee);
    savedSnapshot.value = JSON.stringify(normalizeOfficials(saved));
    await activityLogService.log(
      props.adminName || props.adminEmail || 'CeSA Admin',
      'admin',
      'UPDATE_FORM_OFFICIALS',
      `Updated ${totalPeopleCount.value} candidacy application form official names`
    );
    showBanner('success', 'Form officials saved! All future Candidacy Application PDFs will reflect these names.');
  } catch (err: any) {
    console.error('Failed to save candidacy officials:', err);
    showBanner('error', err?.message || 'Failed to save form officials. Please try again.');
  } finally {
    isSaving.value = false;
  }
};

const handleResetDefaults = async () => {
  const confirmed = await (window as any).$confirm(
    'Reset all Certification, CeSA Sponsor, and COMELEC signatory names back to the original form defaults?'
  );
  if (!confirmed) return;

  isSaving.value = true;
  try {
    const reset = await candidacyOfficialsService.resetToDefaults();
    form.value = reset;
    addresseePerson.value = extractAddresseePerson(reset.recommendationsAddressee);
    savedSnapshot.value = JSON.stringify(normalizeOfficials(reset));
    await activityLogService.log(
      props.adminName || props.adminEmail || 'CeSA Admin',
      'admin',
      'UPDATE_FORM_OFFICIALS',
      'Reset candidacy application form officials to default signatories'
    );
    showBanner('success', 'Restored default candidacy form officials.');
  } catch (err: any) {
    console.error('Failed to reset candidacy officials:', err);
    showBanner('error', err?.message || 'Failed to reset form officials.');
  } finally {
    isSaving.value = false;
  }
};
</script>

<template>
  <div class="co-root">
    <!-- 30% Opacity School Seal Watermark matching LandingPage -->
    <div class="co-watermark-sticky" aria-hidden="true">
      <div class="co-watermark-frame">
        <img :src="mmaLogo" alt="" />
      </div>
    </div>

    <div class="co-inner">
      <!-- Loading Skeleton -->
      <div v-if="isLoading" class="co-card co-skeleton">
        <div class="flex items-center gap-4">
          <Skeleton height="2.75rem" width="2.75rem" />
          <div class="flex-1 space-y-2">
            <Skeleton height="1.4rem" width="38%" />
            <Skeleton height="1rem" width="55%" />
          </div>
        </div>
        <Skeleton height="4.5rem" />
        <Skeleton height="14rem" />
        <Skeleton height="14rem" />
      </div>

      <template v-else>
        <!-- Feedback Banner -->
        <Transition name="co-fade">
          <div
            v-if="statusBanner"
            :class="['co-alert', statusBanner.type === 'success' ? 'co-alert--green' : 'co-alert--red']"
            role="status"
          >
            <span
              :class="['co-alert-ico', statusBanner.type === 'success' ? 'co-alert-ico--green' : 'co-alert-ico--red']"
              aria-hidden="true"
            >
              <CheckCircle2 v-if="statusBanner.type === 'success'" />
              <AlertCircle v-else />
            </span>
            <div class="min-w-0 flex-1">
              <p class="co-alert-title">{{ statusBanner.type === 'success' ? 'Saved' : 'Action Required' }}</p>
              <p class="co-alert-desc">{{ statusBanner.message }}</p>
            </div>
          </div>
        </Transition>

        <!-- Header Card -->
        <section class="co-card" aria-labelledby="co-heading">
          <header class="co-head">
            <div class="co-head-left">
              <span class="ico ico--gold" aria-hidden="true">
                <FileSignature />
              </span>
              <div class="min-w-0">
                <div class="co-title-row">
                  <h1 id="co-heading">Candidacy Form Officials</h1>
                  <span class="co-chip">{{ totalPeopleCount }} fixed roles</span>
                  <span v-if="hasUnsavedChanges" class="co-chip co-chip--amber">Unsaved changes</span>
                  <span v-else class="co-chip co-chip--green">Synced</span>
                </div>
                <p class="co-sub">
                  Edit the person names assigned to the fixed registrar, certifying officer, CeSA sponsor, and COMELEC signatory roles printed on the Application for Candidacy PDF
                </p>
              </div>
            </div>

            <div class="co-head-actions">
              <div class="co-tabs" role="tablist" aria-label="View mode">
                <button
                  type="button"
                  role="tab"
                  :aria-selected="activeTab === 'edit'"
                  @click="activeTab = 'edit'"
                  :class="['co-tab', { 'co-tab--active': activeTab === 'edit' }]"
                >
                  <Edit3 aria-hidden="true" />
                  <span>Edit Officials</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  :aria-selected="activeTab === 'preview'"
                  @click="activeTab = 'preview'"
                  :class="['co-tab', { 'co-tab--active': activeTab === 'preview' }]"
                >
                  <Eye aria-hidden="true" />
                  <span>Form Preview</span>
                </button>
              </div>

              <button
                type="button"
                @click="handleResetDefaults"
                :disabled="isSaving"
                class="co-btn co-btn--ghost"
              >
                <RotateCcw aria-hidden="true" />
                <span>Reset Defaults</span>
              </button>

              <button
                type="button"
                @click="handleSave"
                :disabled="isSaving"
                class="co-btn co-btn--brand"
              >
                <Loader2 v-if="isSaving" class="co-spin" aria-hidden="true" />
                <Save v-else aria-hidden="true" />
                <span>{{ isSaving ? 'Saving…' : 'Save Changes' }}</span>
              </button>
            </div>
          </header>

          <!-- Scope Notice: Student Name & Fixed Positions Excluded -->
          <div class="co-scope-bar">
            <span class="co-scope-ico" aria-hidden="true">
              <Lock />
            </span>
            <div class="co-scope-copy">
              <strong>Student Name, Recommending Teachers &amp; Role Positions are locked</strong>
              <span>
                The applicant's name (Page 1 header &amp; signature line), teacher recommendations table (Page 3), and official titles/committee positions are fixed. Only the person assigned to each role can be edited here.
              </span>
            </div>
          </div>
        </section>

        <!-- TAB 1: EDIT OFFICIALS -->
        <div v-if="activeTab === 'edit'" class="co-sections">
          <!-- 1. School Registrars (Page 2 Remarks) -->
          <section class="co-card" aria-labelledby="co-reg-heading">
            <header class="co-sec-head">
              <div class="co-sec-head-left">
                <span class="ico ico--blue ico--sm" aria-hidden="true"><Users /></span>
                <div>
                  <h2 id="co-reg-heading">School Registrars (Certification Remarks)</h2>
                  <p class="co-sec-sub">Fixed registrar roles displayed inside the Certification remarks boxes on Page 2</p>
                </div>
              </div>
            </header>

            <div class="co-sec-body">
              <div class="co-grid-2">
                <div
                  v-for="(reg, idx) in form.registrars"
                  :key="`reg-${idx}`"
                  class="co-item-card"
                >
                  <div class="co-item-top">
                    <span class="co-item-badge">{{ reg.title }}</span>
                  </div>
                  <div class="co-field">
                    <label :for="`reg-name-${idx}`" class="co-label">Person Name &amp; Credentials</label>
                    <input
                      :id="`reg-name-${idx}`"
                      v-model="reg.name"
                      type="text"
                      class="co-input"
                      placeholder="e.g. Feelyn C. Abesta, LPT"
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>

          <!-- 2. Certification Signatories (Page 2) -->
          <section class="co-card" aria-labelledby="co-cert-heading">
            <header class="co-sec-head">
              <div class="co-sec-head-left">
                <span class="ico ico--gold ico--sm" aria-hidden="true"><ShieldCheck /></span>
                <div>
                  <h2 id="co-cert-heading">Certification Signatories</h2>
                  <p class="co-sec-sub">Fixed certifying officers displayed below the Student Behavior Code statement on Page 2</p>
                </div>
              </div>
            </header>

            <div class="co-sec-body">
              <div class="co-grid-3">
                <div
                  v-for="(sig, idx) in form.certificationSignatories"
                  :key="`cert-${idx}`"
                  class="co-item-card"
                >
                  <div class="co-item-top">
                    <span class="co-item-badge">{{ sig.title }}</span>
                  </div>
                  <div class="co-field">
                    <label :for="`cert-name-${idx}`" class="co-label">Person Name &amp; Credentials</label>
                    <input
                      :id="`cert-name-${idx}`"
                      v-model="sig.name"
                      type="text"
                      class="co-input"
                      placeholder="e.g. Ihsar Dan S. Ompoc, LPT"
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>

          <!-- 3. Recommendations Addressee (Page 3) -->
          <section class="co-card" aria-labelledby="co-addr-heading">
            <header class="co-sec-head">
              <div class="co-sec-head-left">
                <span class="ico ico--blue ico--sm" aria-hidden="true"><Mail /></span>
                <div>
                  <h2 id="co-addr-heading">Recommendations Envelope Addressee</h2>
                  <p class="co-sec-sub">Recipient named in the Recommendations instructions on Page 3</p>
                </div>
              </div>
              <button type="button" @click="syncAddresseeFromChair" class="co-btn co-btn--soft co-btn--sm">
                <RefreshCw aria-hidden="true" />
                <span>Sync from CeSA Chairperson</span>
              </button>
            </header>

            <div class="co-sec-body">
              <div class="co-field">
                <label for="co-addressee-input" class="co-label">Addressed Person (Honorific &amp; Full Name)</label>
                <div class="co-input-group">
                  <input
                    id="co-addressee-input"
                    v-model="addresseePerson"
                    @blur="normalizeAddresseeInput"
                    type="text"
                    class="co-input co-input--grouped"
                    placeholder="e.g. Mr. Ihsar Dan S. Ompoc"
                  />
                  <span class="co-input-suffix">, CeSA Chairperson</span>
                </div>
              </div>
              <p class="co-sentence-preview">
                Preview: &ldquo;The faculty members have the option to use a separated sheet and place it in a sealed envelope addressed to
                <strong>{{ form.recommendationsAddressee || '…' }}</strong>.&rdquo;
              </p>
            </div>
          </section>

          <!-- 4. CeSA Sponsors — Noted By (Page 3) -->
          <section class="co-card" aria-labelledby="co-spon-heading">
            <header class="co-sec-head">
              <div class="co-sec-head-left">
                <span class="ico ico--gold ico--sm" aria-hidden="true"><Award /></span>
                <div>
                  <h2 id="co-spon-heading">Noted By — CeSA Sponsors</h2>
                  <p class="co-sec-sub">Fixed Head Sponsor and 8 committee sponsors printed in the Noted by section on Page 3</p>
                </div>
              </div>
            </header>

            <div class="co-sec-body co-sec-stack">
              <!-- Head Sponsor -->
              <div class="co-head-sponsor-box">
                <div class="co-item-top">
                  <span class="co-item-badge co-item-badge--gold">Head Sponsor · {{ form.sponsorHead.department }}</span>
                  <span class="co-fixed-tag">{{ form.sponsorHead.role }}</span>
                </div>
                <div class="co-field">
                  <label for="co-head-name" class="co-label">Person Name &amp; Credentials</label>
                  <input
                    id="co-head-name"
                    v-model="form.sponsorHead.name"
                    type="text"
                    class="co-input"
                    placeholder="e.g. Ihsar Dan S. Ompoc, LPT"
                  />
                </div>
              </div>

              <!-- Sponsors Grid -->
              <div class="co-grid-2">
                <div
                  v-for="(sponsor, idx) in form.sponsors"
                  :key="`sponsor-${idx}`"
                  class="co-item-card"
                >
                  <div class="co-item-top">
                    <span class="co-item-badge">{{ sponsor.department }}</span>
                    <span class="co-fixed-tag">{{ sponsor.role }}</span>
                  </div>
                  <div class="co-field">
                    <label :for="`sp-name-${idx}`" class="co-label">Person Name &amp; Credentials</label>
                    <input
                      :id="`sp-name-${idx}`"
                      v-model="sponsor.name"
                      type="text"
                      class="co-input"
                      placeholder="e.g. Milbert U. Balat, LPT"
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>

          <!-- 5. COMELEC Signatories (Page 3) -->
          <section class="co-card" aria-labelledby="co-com-heading">
            <header class="co-sec-head">
              <div class="co-sec-head-left">
                <span class="ico ico--blue ico--sm" aria-hidden="true"><CheckCircle2 /></span>
                <div>
                  <h2 id="co-com-heading">Approved By — COMELEC Signatories</h2>
                  <p class="co-sec-sub">Fixed COMELEC positions displayed at the bottom Approval section on Page 3</p>
                </div>
              </div>
            </header>

            <div class="co-sec-body">
              <div class="co-grid-2">
                <div
                  v-for="(com, idx) in form.comelecSignatories"
                  :key="`com-${idx}`"
                  class="co-item-card"
                >
                  <div class="co-item-top">
                    <span class="co-item-badge">{{ com.title }}</span>
                  </div>
                  <div class="co-field">
                    <label :for="`com-name-${idx}`" class="co-label">Person Name &amp; Credentials</label>
                    <input
                      :id="`com-name-${idx}`"
                      v-model="com.name"
                      type="text"
                      class="co-input"
                      placeholder="e.g. Glebech Angelic Elaine C. Setto, LPT"
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>

          <!-- Sticky Bottom Save Bar -->
          <div class="co-bottom-bar">
            <p class="co-bottom-note">
              Changes apply immediately to every student&rsquo;s downloaded Candidacy Application PDF once saved.
            </p>
            <div class="co-bottom-actions">
              <button
                type="button"
                @click="handleResetDefaults"
                :disabled="isSaving"
                class="co-btn co-btn--ghost"
              >
                <RotateCcw aria-hidden="true" />
                <span>Reset Defaults</span>
              </button>
              <button
                type="button"
                @click="handleSave"
                :disabled="isSaving"
                class="co-btn co-btn--brand"
              >
                <Loader2 v-if="isSaving" class="co-spin" aria-hidden="true" />
                <Save v-else aria-hidden="true" />
                <span>{{ isSaving ? 'Saving…' : 'Save Changes' }}</span>
              </button>
            </div>
          </div>
        </div>

        <!-- TAB 2: FORM PREVIEW -->
        <section v-else class="co-card" aria-labelledby="co-preview-heading">
          <header class="co-sec-head">
            <div class="co-sec-head-left">
              <span class="ico ico--gold ico--sm" aria-hidden="true"><Eye /></span>
              <div>
                <h2 id="co-preview-heading">Printable Form Signatories Preview</h2>
                <p class="co-sec-sub">Live layout preview of how edited officials appear on the Candidacy Application PDF</p>
              </div>
            </div>
          </header>

          <div class="co-preview-wrap">
            <div class="co-paper">
              <!-- Locked Student Applicant Placeholder -->
              <div class="co-paper-applicant">
                <div class="co-paper-locked-pill">
                  <Lock aria-hidden="true" />
                  <span>Auto-filled per applicant (Not editable here)</span>
                </div>
                <p class="co-paper-student-name">[Student Applicant Name]</p>
                <span class="co-paper-sign-label">Applicant&rsquo;s signature above printed name</span>
              </div>

              <!-- Page 2 Certification Preview -->
              <div class="co-paper-divider"></div>
              <h3 class="co-paper-heading">CERTIFICATION</h3>
              <p class="co-paper-copy">
                The applicant has a good moral character and is currently carrying the normal load prescribed by this institution.
              </p>

              <p class="co-paper-label">Remarks:</p>
              <div class="co-paper-remarks-list">
                <div v-for="(reg, idx) in form.registrars" :key="`pv-reg-${idx}`" class="co-paper-remarks-row">
                  <div class="co-paper-remarks-blank"></div>
                  <div class="co-paper-remarks-sig">
                    <strong>{{ reg.name || '—' }}</strong>
                    <span>{{ reg.title || '—' }}</span>
                  </div>
                </div>
              </div>

              <p class="co-paper-copy co-paper-copy--sm">
                The applicant has not been found guilty of any disciplinary case or any act of moral turpitude, as defined in the Student Behavior Code.
              </p>

              <div class="co-paper-three">
                <div v-for="(sig, idx) in form.certificationSignatories" :key="`pv-cert-${idx}`">
                  <strong>{{ sig.name || '—' }}</strong>
                  <span>{{ sig.title || '—' }}</span>
                </div>
              </div>

              <!-- Page 3 Recommendations & Sponsors Preview -->
              <div class="co-paper-divider co-paper-divider--thin"></div>
              <h3 class="co-paper-heading">RECOMMENDATIONS</h3>
              <p class="co-paper-copy">
                The faculty members have the option to use a separated sheet and place it in a sealed envelope addressed to
                <strong>{{ form.recommendationsAddressee || '—' }}</strong>.
              </p>

              <p class="co-paper-label co-paper-label--space">Noted by:</p>
              <div class="co-paper-head-sponsor">
                <strong>{{ form.sponsorHead.name || '—' }}</strong>
                <span>{{ form.sponsorHead.role || '—' }}</span>
                <span>{{ form.sponsorHead.department || '' }}</span>
              </div>

              <div class="co-paper-sponsors-grid">
                <div v-for="(sp, idx) in form.sponsors" :key="`pv-sp-${idx}`" class="co-paper-sponsor-item">
                  <strong>{{ sp.name || '—' }}</strong>
                  <span>{{ sp.role || '—' }}</span>
                  <span>{{ sp.department || '' }}</span>
                </div>
              </div>

              <p class="co-paper-label co-paper-label--space">Approved by:</p>
              <div class="co-paper-two">
                <div v-for="(com, idx) in form.comelecSignatories" :key="`pv-com-${idx}`">
                  <strong>{{ com.name || '—' }}</strong>
                  <span>{{ com.title || '—' }}</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </template>
    </div>
  </div>
</template>

<style scoped>
.co-root {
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

.co-watermark-sticky {
  position: sticky;
  top: 0;
  height: 0;
  z-index: 0;
  pointer-events: none;
  overflow: visible;
}

.co-watermark-frame {
  height: calc(100vh - 80px);
  display: grid;
  place-items: center;
  overflow: hidden;
}

.co-watermark-frame img {
  width: min(56vw, 460px);
  height: min(56vw, 460px);
  max-width: none;
  object-fit: contain;
  opacity: 0.3;
}

.co-inner {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: none;
  margin: 0;
  padding: 20px 16px 36px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.co-skeleton {
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.co-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 22px;
  box-shadow: 0 14px 32px rgba(15, 27, 61, 0.05);
  overflow: hidden;
}

.co-sections {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

/* Header */
.co-head {
  padding: 18px 22px;
  background: var(--soft);
  border-bottom: 1px solid var(--line);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px 20px;
}

.co-head-left {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
  flex: 1;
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

.ico svg {
  width: 21px;
  height: 21px;
}

.ico--gold {
  background: var(--gold);
  color: #1a1300;
}

.ico--blue {
  background: #ffffff;
  border: 1px solid var(--line);
  color: var(--brand);
}

.co-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.co-head h1 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--fg);
}

.co-sub {
  margin: 3px 0 0;
  font-size: 0.84rem;
  color: var(--muted);
}

.co-chip {
  padding: 2px 10px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid #c7d9f8;
  color: var(--brand);
  font-size: 0.72rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.co-chip--amber {
  background: #fef3c7;
  border-color: #fde68a;
  color: #92400e;
}

.co-chip--green {
  background: #dcfce7;
  border-color: #bbf7d0;
  color: #15803d;
}

.co-head-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

/* Segmented Tabs */
.co-tabs {
  display: inline-flex;
  padding: 4px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid var(--line);
  gap: 4px;
}

.co-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 34px;
  padding: 0 14px;
  border-radius: 999px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-family: var(--body);
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease;
}

.co-tab svg {
  width: 14px;
  height: 14px;
}

.co-tab--active {
  background: var(--brand);
  color: #ffffff;
}

/* Pill Buttons */
.co-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 40px;
  padding: 0 18px;
  border-radius: 999px;
  font-family: var(--head);
  font-size: 0.86rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease, transform 0.16s ease, box-shadow 0.16s ease;
}

.co-btn svg {
  width: 15px;
  height: 15px;
  flex: none;
}

.co-btn--sm {
  min-height: 34px;
  padding: 0 14px;
  font-size: 0.78rem;
}

.co-btn--brand {
  background: var(--brand);
  border: 2px solid var(--brand);
  color: #ffffff;
  box-shadow: 0 8px 18px rgba(29, 78, 216, 0.24);
}

.co-btn--brand:hover:not(:disabled) {
  background: var(--brand-h);
  border-color: var(--brand-h);
  transform: translateY(-1px);
}

.co-btn--soft {
  background: #ffffff;
  border: 1.5px solid #c7d9f8;
  color: var(--brand);
}

.co-btn--soft:hover:not(:disabled) {
  background: var(--soft);
  border-color: var(--brand);
}

.co-btn--ghost {
  background: #ffffff;
  border: 1.5px solid var(--line);
  color: var(--fg);
}

.co-btn--ghost:hover:not(:disabled) {
  border-color: var(--brand);
  color: var(--brand);
}

.co-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.co-btn:focus-visible,
.co-tab:focus-visible {
  outline: 2.5px solid var(--brand);
  outline-offset: 2px;
}

/* Scope Bar */
.co-scope-bar {
  padding: 13px 22px;
  background: #ffffff;
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.co-scope-ico {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  background: var(--soft);
  border: 1px solid #c7d9f8;
  color: var(--brand);
  display: grid;
  place-items: center;
  flex: none;
}

.co-scope-ico svg {
  width: 15px;
  height: 15px;
}

.co-scope-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 0.82rem;
  line-height: 1.45;
  color: var(--muted);
}

.co-scope-copy strong {
  font-family: var(--head);
  font-size: 0.86rem;
  color: var(--fg);
}

/* Alerts */
.co-alert {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 18px;
  border-radius: 18px;
  border: 1px solid;
}

.co-alert--green {
  background: #f0fdf4;
  border-color: #bbf7d0;
  color: #15803d;
}

.co-alert--red {
  background: #fef2f2;
  border-color: #fecaca;
  color: #991b1b;
}

.co-alert-ico {
  width: 36px;
  height: 36px;
  border-radius: 11px;
  display: grid;
  place-items: center;
  flex: none;
}

.co-alert-ico--green {
  background: #dcfce7;
  color: #15803d;
}

.co-alert-ico--red {
  background: #fee2e2;
  color: #dc2626;
}

.co-alert-ico svg {
  width: 18px;
  height: 18px;
}

.co-alert-title {
  margin: 0;
  font-family: var(--head);
  font-size: 0.92rem;
  font-weight: 700;
}

.co-alert-desc {
  margin: 2px 0 0;
  font-size: 0.82rem;
}

/* Section Cards */
.co-sec-head {
  padding: 15px 22px;
  background: var(--soft);
  border-bottom: 1px solid var(--line);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 18px;
}

.co-sec-head-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.co-sec-head h2 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.08rem;
  font-weight: 700;
  color: var(--fg);
}

.co-sec-sub {
  margin: 2px 0 0;
  font-size: 0.8rem;
  color: var(--muted);
}

.co-sec-body {
  padding: 20px 22px;
}

.co-sec-stack {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.co-grid-2 {
  display: grid;
  grid-template-columns: 1fr;
  gap: 14px;
}

.co-grid-3 {
  display: grid;
  grid-template-columns: 1fr;
  gap: 14px;
}

.co-item-card {
  padding: 14px 16px;
  border-radius: 16px;
  border: 1.5px solid var(--line);
  background: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 10px;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

.co-item-card:focus-within {
  border-color: #93c5fd;
  box-shadow: 0 8px 22px rgba(29, 78, 216, 0.08);
}

.co-head-sponsor-box {
  padding: 16px;
  border-radius: 16px;
  border: 1.5px solid #c7d9f8;
  background: var(--soft);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.co-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.co-item-badge {
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--soft);
  color: var(--brand);
  font-size: 0.72rem;
  font-weight: 700;
}

.co-item-badge--gold {
  background: var(--gold);
  color: #1a1300;
}

.co-fixed-tag {
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--muted);
  white-space: nowrap;
}

.co-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.co-label {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--fg);
}

.co-input {
  width: 100%;
  min-height: 40px;
  padding: 8px 13px;
  border: 1.5px solid var(--line);
  border-radius: 12px;
  background: #f8fafc;
  color: var(--fg);
  font-family: var(--body);
  font-size: 0.88rem;
  outline: none;
  box-sizing: border-box;
  transition: border-color 0.16s ease, box-shadow 0.16s ease, background-color 0.16s ease;
}

.co-input:focus {
  border-color: var(--brand);
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
  background: #ffffff;
}

.co-input-group {
  display: flex;
  flex-direction: column;
  border: 1.5px solid var(--line);
  border-radius: 12px;
  background: #f8fafc;
  overflow: hidden;
  transition: border-color 0.16s ease, box-shadow 0.16s ease, background-color 0.16s ease;
}

.co-input-group:focus-within {
  border-color: var(--brand);
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
  background: #ffffff;
}

.co-input--grouped {
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}

.co-input--grouped:focus {
  border: 0;
  box-shadow: none;
  background: transparent;
}

.co-input-suffix {
  display: inline-flex;
  align-items: center;
  padding: 8px 13px;
  background: var(--soft);
  border-top: 1px solid var(--line);
  color: var(--brand);
  font-family: var(--head);
  font-size: 0.82rem;
  font-weight: 700;
  white-space: nowrap;
}

.co-sentence-preview {
  margin: 12px 0 0;
  padding: 11px 14px;
  border-radius: 12px;
  background: var(--soft);
  border: 1px solid #c7d9f8;
  font-size: 0.82rem;
  color: var(--muted);
  line-height: 1.5;
}

.co-sentence-preview strong {
  color: #0b2a8a;
}

/* Bottom Save Bar */
.co-bottom-bar {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 20px;
  padding: 16px 22px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 18px;
  box-shadow: 0 12px 28px rgba(15, 27, 61, 0.05);
}

.co-bottom-note {
  margin: 0;
  font-size: 0.82rem;
  color: var(--muted);
}

.co-bottom-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

/* Document Preview */
.co-preview-wrap {
  padding: 20px 16px 28px;
  background: #f8fafc;
}

.co-paper {
  max-width: 820px;
  margin: 0 auto;
  background: #ffffff;
  border: 1px solid var(--line);
  border-radius: 16px;
  padding: 28px 24px;
  box-shadow: 0 16px 40px rgba(15, 27, 61, 0.08);
  color: #111827;
}

.co-paper-applicant {
  text-align: center;
  padding-bottom: 18px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.co-paper-locked-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--soft);
  border: 1px solid #c7d9f8;
  color: var(--brand);
  font-size: 0.72rem;
  font-weight: 700;
}

.co-paper-locked-pill svg {
  width: 12px;
  height: 12px;
}

.co-paper-student-name {
  margin: 4px 0 0;
  font-family: "Times New Roman", Times, serif;
  font-size: 1.05rem;
  font-weight: 700;
  color: #334155;
}

.co-paper-sign-label {
  border-top: 1px solid #1e293b;
  padding-top: 3px;
  width: 260px;
  max-width: 100%;
  font-family: "Times New Roman", Times, serif;
  font-size: 0.78rem;
  color: #475569;
}

.co-paper-divider {
  border-top: 3px solid #111827;
  margin: 14px 0 18px;
}

.co-paper-divider--thin {
  border-top: 1px dashed var(--line);
  margin: 26px 0 20px;
}

.co-paper-heading {
  margin: 0 0 10px;
  text-align: center;
  font-family: "Times New Roman", Times, serif;
  font-size: 1.08rem;
  font-weight: 700;
  letter-spacing: 0.12em;
}

.co-paper-copy {
  margin: 0 0 14px;
  text-align: center;
  font-family: "Times New Roman", Times, serif;
  font-size: 0.88rem;
  line-height: 1.5;
}

.co-paper-copy--sm {
  font-size: 0.8rem;
  margin: 18px 0;
}

.co-paper-label {
  margin: 0 0 6px;
  font-family: "Times New Roman", Times, serif;
  font-size: 0.88rem;
}

.co-paper-label--space {
  margin-top: 22px;
}

.co-paper-remarks-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.co-paper-remarks-row {
  display: flex;
  border: 1px solid #111827;
  min-height: 44px;
}

.co-paper-remarks-blank {
  width: 66%;
  border-right: 1px solid #111827;
}

.co-paper-remarks-sig {
  width: 34%;
  padding: 6px 8px;
  text-align: center;
  display: flex;
  flex-direction: column;
  justify-content: center;
  font-family: "Times New Roman", Times, serif;
  font-size: 0.78rem;
}

.co-paper-remarks-sig strong,
.co-paper-three strong,
.co-paper-head-sponsor strong,
.co-paper-sponsor-item strong,
.co-paper-two strong {
  text-decoration: underline;
}

.co-paper-three {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 16px;
  margin-top: 24px;
  text-align: center;
  font-family: "Times New Roman", Times, serif;
  font-size: 0.8rem;
}

.co-paper-three > div,
.co-paper-two > div,
.co-paper-head-sponsor,
.co-paper-sponsor-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.co-paper-head-sponsor {
  text-align: center;
  margin: 16px 0 22px;
  font-family: "Times New Roman", Times, serif;
  font-size: 0.8rem;
}

.co-paper-sponsors-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 18px 12px;
  text-align: center;
  font-family: "Times New Roman", Times, serif;
  font-size: 0.78rem;
}

.co-paper-two {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 16px;
  margin-top: 20px;
  text-align: center;
  font-family: "Times New Roman", Times, serif;
  font-size: 0.8rem;
}

.co-spin {
  animation: coSpin 0.8s linear infinite;
}

@keyframes coSpin {
  to {
    transform: rotate(360deg);
  }
}

.co-fade-enter-active,
.co-fade-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.co-fade-enter-from,
.co-fade-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

@media (min-width: 640px) {
  .co-inner {
    padding: 22px 24px 40px;
  }
  .co-input-group {
    flex-direction: row;
    align-items: stretch;
  }
  .co-input--grouped {
    flex: 1;
    min-width: 0;
  }
  .co-input-suffix {
    border-top: 0;
    border-left: 1px solid var(--line);
    padding: 0 14px;
  }
  .co-grid-2 {
    grid-template-columns: repeat(2, 1fr);
  }
  .co-preview-wrap {
    padding: 28px;
  }
  .co-paper {
    padding: 36px 40px;
  }
}

@media (min-width: 1024px) {
  .co-inner {
    padding: 24px 28px 44px;
  }
  .co-grid-3 {
    grid-template-columns: repeat(3, 1fr);
  }
}
</style>
