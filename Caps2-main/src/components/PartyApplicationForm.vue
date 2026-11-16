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
      <!-- Header -->
      <div class="sticky top-0 bg-gradient-to-r from-[#003399] to-[#0044CC] text-white px-4 py-4 sm:px-8 sm:py-6 rounded-t-3xl flex items-center justify-between gap-2">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-10 h-10 sm:w-12 sm:h-12 bg-white/20 rounded-xl flex-shrink-0 flex items-center justify-center">
            <Users class="w-5 h-5 sm:w-7 sm:h-7" />
          </div>
          <div class="min-w-0">
            <h2 class="text-lg sm:text-2xl font-bold leading-tight">Apply to Join a Party</h2>
            <p class="text-blue-100 text-xs sm:text-sm">Step 1: Join a party before running for office</p>
          </div>
        </div>
        <button
          @click="$emit('close')"
          class="p-2 hover:bg-white/20 rounded-lg transition-colors"
        >
          <X class="w-6 h-6" />
        </button>
      </div>

      <div class="p-4 sm:p-8">
        <!-- Info Banner -->
        <div class="mb-6 bg-[#FFCC33]/10 border-2 border-[#FFCC33] rounded-2xl p-4">
          <div class="flex items-start gap-3">
            <AlertTriangle class="w-6 h-6 text-[#FFCC33] flex-shrink-0 mt-0.5" />
            <div>
              <p class="text-gray-800 font-semibold mb-1">Party Membership Required</p>
              <p class="text-gray-700 text-sm">
                You must be approved by a party president before you can run for student council positions. 
                Choose a party that aligns with your values and vision for the student body.
              </p>
            </div>
          </div>
        </div>

        <!-- Student Information -->
        <div class="mb-6 bg-gradient-to-br from-[#F0F8FF] to-white border-2 border-[#66CCFF] rounded-2xl p-5">
          <p class="text-[#003399] font-bold mb-3">Your Information</p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div>
              <span class="text-gray-600">Student ID:</span>
              <p class="font-semibold text-[#003399]">{{ currentStudent.studentId }}</p>
            </div>
            <div>
              <span class="text-gray-600">Name:</span>
              <p class="font-semibold text-[#003399]">{{ currentStudent.fullName }}</p>
            </div>
            <div>
              <span class="text-gray-600">Grade Level:</span>
              <p class="font-semibold text-[#003399]">{{ currentStudent.gradeLevel }}</p>
            </div>
            <div>
              <span class="text-gray-600">Section:</span>
              <p class="font-semibold text-[#003399]">{{ currentStudent.section }}</p>
            </div>
          </div>
        </div>

        <!-- Party Selection -->
        <div class="mb-6">
          <label class="block text-[#003399] font-bold mb-2">
            Select Party to Join *
          </label>
          <div v-if="availableParties.length === 0" class="bg-gray-50 border-2 border-gray-200 rounded-xl p-6 text-center">
            <Users class="w-12 h-12 text-gray-300 mx-auto mb-3" />
            <p class="text-gray-600 font-semibold mb-1">No Parties Available Yet</p>
            <p class="text-gray-500 text-sm">
              Parties will be available once presidential candidates are approved. 
              Please check back later.
            </p>
          </div>
          <div v-else class="space-y-3">
            <label
              v-for="party in availableParties"
              :key="party.name"
              :class="[
                'block border-2 rounded-xl p-4 cursor-pointer transition-all',
                selectedParty === party.name
                  ? 'border-[#003399] bg-[#F0F8FF]'
                  : 'border-[#66CCFF]/50 hover:border-[#66CCFF] bg-white'
              ]"
            >
              <div class="flex items-center gap-3">
                <input
                  type="radio"
                  name="party"
                  :value="party.name"
                  v-model="selectedParty"
                  class="w-5 h-5 text-[#003399]"
                />
                <div class="flex-1 min-w-0">
                  <p class="font-bold text-[#003399] text-base sm:text-lg break-words">{{ party.name }}</p>
                  <p class="text-sm text-gray-600 break-words">
                    Led by: <span class="font-semibold">{{ party.presidentName }}</span>
                  </p>
                </div>
                <CheckCircle2 v-if="selectedParty === party.name" class="w-6 h-6 text-[#003399]" />
              </div>
            </label>
          </div>
        </div>

        <!-- Reason for Joining -->
        <div v-if="selectedParty" class="mb-6">
          <label class="block text-[#003399] font-bold mb-2">
            Why do you want to join {{ selectedParty }}? * (Minimum 30 characters)
          </label>
          <textarea
            v-model="reasonForJoining"
            placeholder="Explain why you want to join this party and how you align with their values and vision..."
            rows="5"
            class="w-full border-2 border-[#66CCFF] rounded-xl px-4 py-3 focus:outline-none focus:border-[#003399] transition-colors resize-none"
          />
          <p class="text-gray-500 text-sm mt-1">
            {{ reasonForJoining.length }} / 30 characters minimum
          </p>
        </div>

        <!-- Action Buttons -->
        <div class="flex flex-col sm:flex-row gap-3">
          <button
            @click="$emit('close')"
            class="w-full sm:flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold py-3 sm:py-4 px-6 rounded-xl transition-all"
          >
            Cancel
          </button>
          <button
            @click="handleSubmit"
            :disabled="!selectedParty || reasonForJoining.length < 30 || isSubmitting || availableParties.length === 0"
            class="w-full sm:flex-1 bg-gradient-to-r from-[#003399] to-[#0044CC] hover:from-[#002266] hover:to-[#003399] text-white font-bold py-3 sm:py-4 px-6 rounded-xl transition-all shadow-lg disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            <Send class="w-5 h-5" />
            Submit Application
          </button>
        </div>

        <!-- Additional Info -->
        <div class="mt-6 bg-blue-50 border-2 border-blue-200 rounded-2xl p-4">
          <div class="flex items-start gap-3">
            <AlertTriangle class="w-6 h-6 text-blue-600 flex-shrink-0 mt-0.5" />
            <div>
              <p class="text-gray-800 font-semibold mb-1">Application Review Process</p>
              <p class="text-gray-700 text-sm">
                Your application will be reviewed by the party president. Once approved, you can proceed to apply for a student council position. 
                You will receive a notification about your application status.
              </p>
            </div>
          </div>
        </div>
      </div>
  </BaseModal>
</template>

