<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { X, Users, Send, AlertTriangle, CheckCircle2 } from 'lucide-vue-next';
import BaseModal from './common/BaseModal.vue';
import { candidateService } from '../services/candidateService';
import { partyService } from '../services/partyService';
import { emailService } from '../services/emailService';
import { notificationService } from '../services/notificationService';

interface Student {
  studentId: string;
  fullName: string;
  email: string;
  gradeLevel: string;
  section: string;
}

const props = defineProps<{
  currentStudent: Student;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

interface Party {
  name: string;
  presidentId: string;
  presidentName: string;
  presidentEmail?: string;
  partyId: string;
}

const availableParties = ref<Party[]>([]);
const selectedParty = ref('');
const reasonForJoining = ref('');
const isSubmitting = ref(false);

onMounted(() => {
  loadAvailableParties();
});

const loadAvailableParties = async () => {
  try {
    const candidates = await candidateService.getAllCandidates();
    const presidents = candidates.filter(c => c.position === 'President' && c.status === 'approved');

    const partiesRaw = await partyService.getAllParties();
    availableParties.value = presidents
      .map(p => {
        const party = partiesRaw.find(pt => pt.creatorStudentId === p.studentId && pt.status === 'approved');
        return party ? {
          name: party.partyName,
          presidentId: p.studentId,
          presidentName: p.fullName,
          presidentEmail: p.email,
          partyId: party.id
        } : null;
      })
      .filter(Boolean) as Party[];
  } catch (error) {
    console.error('Failed to load parties:', error);
    availableParties.value = [];
  }
};

const handleSubmit = async () => {
  if (!selectedParty.value) { alert('Please select a party'); return; }
  if (!reasonForJoining.value.trim() || reasonForJoining.value.trim().length < 30) {
    alert('Please provide a reason for joining (minimum 30 characters)'); return;
  }

  isSubmitting.value = true;
  try {
    // Check if student is a presidential candidate
    const candidacyApp = await candidateService.getApplicationByStudent(props.currentStudent.studentId);
    if (candidacyApp?.positionApplying === 'President' && candidacyApp.status === 'approved') {
      alert('â Œ Presidential candidates cannot join parties. You can only create and lead your own party.');
      return;
    }
    
    // Check for existing party membership
    const existingMembership = await partyService.getPartyByMember(props.currentStudent.studentId);
    if (existingMembership) {
      alert(existingMembership.status === 'approved'
        ? 'You are already a member of a party.'
        : 'You already have a pending party application.');
      return;
    }

    const selectedPartyInfo = availableParties.value.find(p => p.name === selectedParty.value);
    if (!selectedPartyInfo) { alert('Party not found'); return; }

    // Add student as a pending member
    await partyService.addMember(selectedPartyInfo.partyId, props.currentStudent.studentId);
    window.dispatchEvent(new Event('partyApplicationsUpdated'));

    // 1. In-App notification for the party president's notification bell
    if (selectedPartyInfo.presidentId) {
      await notificationService.create({
        id: `notif_${Date.now()}_party_join`,
        recipientType: 'student',
        recipientId: selectedPartyInfo.presidentId,
        title: 'New Member Application',
        message: `${props.currentStudent.fullName} has applied to join your party (${selectedPartyInfo.name}). Please review and accept them in Pre-Election.`,
        isRead: false,
        notificationType: 'party_application',
        relatedId: selectedPartyInfo.partyId,
      }).catch(e => console.error('Failed to notify party president via in-app notification:', e));
      window.dispatchEvent(new Event('notificationsUpdated'));
    }

    // 2. Notify party president via email alert
    if (selectedPartyInfo.presidentEmail) {
      emailService.sendPartyApplicationAlert(
        selectedPartyInfo.presidentEmail,
        selectedPartyInfo.presidentName,
        selectedPartyInfo.name,
        props.currentStudent.fullName,
        'Member',
        props.currentStudent.gradeLevel
      ).catch(e => console.error('Failed to notify party president:', e));
    }

    alert(`✓ Application submitted to join ${selectedParty.value}!`);
    emit('close');
  } catch (error) {
    console.error('Failed to submit application:', error);
    alert('Failed to submit application. Please try again.');
  } finally {
    isSubmitting.value = false;
  }
};
</script>

<template>
  <BaseModal :open="true" @update:open="!$event && $emit('close')" maxWidth="2xl" :maxHeight="true">
    <template #header>
      <div class="paf-modal-head">
        <div class="paf-modal-head-left">
          <span class="paf-modal-ico" aria-hidden="true"><Users /></span>
          <div>
            <h2>Apply to Join a Party</h2>
            <p>Step 1: Join a party before running for office</p>
          </div>
        </div>
        <button type="button" @click="$emit('close')" aria-label="Close modal" class="paf-modal-close">
          <X aria-hidden="true" />
        </button>
      </div>
    </template>

    <div class="paf-modal-body">
      <!-- Info Banner -->
      <div class="paf-banner paf-banner--amber">
        <span class="paf-banner-ico paf-banner-ico--amber" aria-hidden="true"><AlertTriangle /></span>
        <div>
          <p class="paf-banner-title">Party Membership Required</p>
          <p class="paf-banner-desc">
            You must be approved by a party president before you can run for student council positions.
            Choose a party that aligns with your values and vision for the student body.
          </p>
        </div>
      </div>

      <!-- Student Information -->
      <section class="paf-info-card" aria-labelledby="paf-info-heading">
        <h3 id="paf-info-heading" class="paf-info-title">Your Information</h3>
        <div class="paf-kv-grid">
          <div class="paf-kv">
            <span class="paf-kv-label">Student ID</span>
            <span class="paf-kv-val paf-kv-mono">{{ currentStudent.studentId }}</span>
          </div>
          <div class="paf-kv">
            <span class="paf-kv-label">Name</span>
            <span class="paf-kv-val">{{ currentStudent.fullName }}</span>
          </div>
          <div class="paf-kv">
            <span class="paf-kv-label">Grade Level</span>
            <span class="paf-kv-val">{{ currentStudent.gradeLevel }}</span>
          </div>
          <div class="paf-kv">
            <span class="paf-kv-label">Section</span>
            <span class="paf-kv-val">{{ currentStudent.section }}</span>
          </div>
        </div>
      </section>

      <!-- Party Selection -->
      <div class="paf-field-block">
        <label class="paf-field-label">Select Party to Join *</label>

        <div v-if="availableParties.length === 0" class="paf-empty">
          <Users class="paf-empty-ico" aria-hidden="true" />
          <p class="paf-empty-title">No Parties Available Yet</p>
          <p class="paf-empty-desc">
            Parties will be available once presidential candidates are approved.
            Please check back later.
          </p>
        </div>

        <div v-else class="paf-party-list">
          <label
            v-for="party in availableParties"
            :key="party.name"
            :class="['paf-party-option', { 'paf-party-option--selected': selectedParty === party.name }]"
          >
            <input
              type="radio"
              name="party"
              :value="party.name"
              v-model="selectedParty"
              class="paf-radio"
            />
            <div class="paf-party-copy">
              <p class="paf-party-name">{{ party.name }}</p>
              <p class="paf-party-lead">
                Led by: <strong>{{ party.presidentName }}</strong>
              </p>
            </div>
            <CheckCircle2 v-if="selectedParty === party.name" class="paf-party-check" aria-hidden="true" />
          </label>
        </div>
      </div>

      <!-- Reason for Joining -->
      <div v-if="selectedParty" class="paf-field-block">
        <label for="paf-reason" class="paf-field-label">
          Why do you want to join {{ selectedParty }}? * (Minimum 30 characters)
        </label>
        <textarea
          id="paf-reason"
          v-model="reasonForJoining"
          placeholder="Explain why you want to join this party and how you align with their values and vision…"
          rows="5"
          class="paf-textarea"
        />
        <p class="paf-char-count paf-num">
          {{ reasonForJoining.length }} / 30 characters minimum
        </p>
      </div>

      <!-- Action Buttons -->
      <div class="paf-actions">
        <button type="button" @click="$emit('close')" class="paf-btn paf-btn--ghost paf-btn--flex">
          Cancel
        </button>
        <button
          type="button"
          @click="handleSubmit"
          :disabled="!selectedParty || reasonForJoining.length < 30 || isSubmitting || availableParties.length === 0"
          class="paf-btn paf-btn--brand paf-btn--flex"
        >
          <Send aria-hidden="true" />
          <span>{{ isSubmitting ? 'Submitting…' : 'Submit Application' }}</span>
        </button>
      </div>

      <!-- Additional Info -->
      <div class="paf-banner paf-banner--blue">
        <span class="paf-banner-ico paf-banner-ico--blue" aria-hidden="true"><AlertTriangle /></span>
        <div>
          <p class="paf-banner-title">Application Review Process</p>
          <p class="paf-banner-desc">
            Your application will be reviewed by the party president. Once approved, you can proceed to apply for a student council position.
            You will receive a notification about your application status.
          </p>
        </div>
      </div>
    </div>
  </BaseModal>
</template>

<style>
.paf-num {
  font-variant-numeric: tabular-nums;
}

.paf-modal-head {
  background: #1d4ed8;
  color: #ffffff;
  padding: 16px 22px;
  border-bottom: 3px solid #f5b700;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
}

.paf-modal-head-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.paf-modal-ico {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: #f5b700;
  color: #1a1300;
  display: grid;
  place-items: center;
  flex: none;
}

.paf-modal-ico svg {
  width: 20px;
  height: 20px;
}

.paf-modal-head h2 {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.12rem;
  font-weight: 700;
  color: #ffffff;
}

.paf-modal-head p {
  margin: 2px 0 0;
  font-size: 0.78rem;
  color: #dbeafe;
}

.paf-modal-close {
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

.paf-modal-close:hover {
  background: rgba(255, 255, 255, 0.16);
}

.paf-modal-close svg {
  width: 18px;
  height: 18px;
}

.paf-modal-body {
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  color: #0f1b3d;
}

.paf-banner {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 13px 15px;
  border-radius: 16px;
  border: 1px solid;
}

.paf-banner--amber { background: #fffbeb; border-color: #fde68a; color: #78350f; }
.paf-banner--blue { background: #eef4ff; border-color: #c7d9f8; color: #1e3a8a; }

.paf-banner-ico {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  flex: none;
}

.paf-banner-ico svg {
  width: 18px;
  height: 18px;
}

.paf-banner-ico--amber { background: #fef3c7; color: #b45309; }
.paf-banner-ico--blue { background: #dbeafe; color: #1d4ed8; }

.paf-banner-title {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 0.92rem;
  font-weight: 700;
}

.paf-banner-desc {
  margin: 3px 0 0;
  font-size: 0.82rem;
  line-height: 1.45;
  opacity: 0.92;
}

.paf-info-card {
  background: #eef4ff;
  border: 1px solid #c7d9f8;
  border-radius: 16px;
  padding: 15px 16px;
}

.paf-info-title {
  margin: 0 0 10px;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 0.95rem;
  font-weight: 700;
  color: #0f1b3d;
}

.paf-kv-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 8px;
}

@media (min-width: 640px) {
  .paf-kv-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

.paf-kv {
  padding: 9px 12px;
  border-radius: 12px;
  background: #ffffff;
  border: 1px solid #d5deee;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.paf-kv-label {
  font-size: 0.68rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #475569;
}

.paf-kv-val {
  font-size: 0.86rem;
  font-weight: 600;
  color: #0f1b3d;
}

.paf-kv-mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.paf-field-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.paf-field-label {
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 0.92rem;
  font-weight: 700;
  color: #0f1b3d;
}

.paf-empty {
  padding: 28px 16px;
  border-radius: 16px;
  background: #f8fafc;
  border: 1px solid #d5deee;
  text-align: center;
}

.paf-empty-ico {
  width: 40px;
  height: 40px;
  margin: 0 auto 8px;
  color: #94a3b8;
}

.paf-empty-title {
  margin: 0;
  font-weight: 700;
  color: #0f1b3d;
  font-size: 0.94rem;
}

.paf-empty-desc {
  margin: 4px 0 0;
  font-size: 0.82rem;
  color: #475569;
}

.paf-party-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.paf-party-option {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 13px 15px;
  border-radius: 14px;
  border: 1.5px solid #d5deee;
  background: #ffffff;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

.paf-party-option:hover {
  border-color: #93c5fd;
  background: #f8fbff;
}

.paf-party-option--selected {
  border-color: #1d4ed8;
  background: #eef4ff;
}

.paf-radio {
  width: 18px;
  height: 18px;
  accent-color: #1d4ed8;
  flex: none;
}

.paf-party-copy {
  flex: 1;
  min-width: 0;
}

.paf-party-name {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 0.98rem;
  font-weight: 700;
  color: #0f1b3d;
}

.paf-party-lead {
  margin: 2px 0 0;
  font-size: 0.8rem;
  color: #475569;
}

.paf-party-check {
  width: 22px;
  height: 22px;
  color: #1d4ed8;
  flex: none;
}

.paf-textarea {
  width: 100%;
  padding: 10px 14px;
  border: 1.5px solid #d5deee;
  border-radius: 14px;
  background: #ffffff;
  color: #0f1b3d;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.88rem;
  line-height: 1.5;
  resize: vertical;
  outline: none;
  box-sizing: border-box;
}

.paf-textarea:focus {
  border-color: #1d4ed8;
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
}

.paf-char-count {
  margin: 0;
  font-size: 0.78rem;
  color: #475569;
}

.paf-actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

@media (min-width: 640px) {
  .paf-actions {
    flex-direction: row;
  }
}

.paf-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 20px;
  border-radius: 999px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.86rem;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.16s ease, background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}

.paf-btn svg {
  width: 16px;
  height: 16px;
  flex: none;
}

.paf-btn--flex {
  flex: 1;
}

.paf-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.paf-btn--brand {
  background: #1d4ed8;
  border: 0;
  color: #ffffff;
  box-shadow: 0 6px 16px rgba(29, 78, 216, 0.24);
}

.paf-btn--brand:hover:not(:disabled) {
  background: #1741b8;
  transform: translateY(-1px);
}

.paf-btn--ghost {
  background: #ffffff;
  border: 1.5px solid #d5deee;
  color: #0f1b3d;
}

.paf-btn--ghost:hover:not(:disabled) {
  border-color: #1d4ed8;
  color: #1d4ed8;
}
</style>

