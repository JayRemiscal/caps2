<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';
import { Users, CheckCircle2, XCircle, Clock, GraduationCap, AlertTriangle, Eye, Trash2, Award } from 'lucide-vue-next';
import BaseModal from './common/BaseModal.vue';
import BaseSelect from './common/BaseSelect.vue';
import { candidateService } from '../services/candidateService';
import { partyService } from '../services/partyService';
import { notificationService } from '../services/notificationService';
import { emailService } from '../services/emailService';
import { electionService } from '../services/electionService';

interface Student {
  studentId: string;
  fullName: string;
}

interface PartyApplication {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  gradeLevel: string;
  section: string;
  partyName: string;
  presidentId: string;
  presidentName: string;
  reasonForJoining: string;
  platform?: string;
  position?: string;
  status: 'pending' | 'approved' | 'rejected';
  appliedDate: string;
  reviewedDate?: string;
  reviewerNote?: string;
  candidacyApplicationId?: string;
  photoUrl?: string;
}

const props = defineProps<{ currentStudent: Student }>();

const applications = ref<PartyApplication[]>([]);
const viewingApplication = ref<PartyApplication | null>(null);
const rejectNote = ref('');
const filterStatus = ref<'all' | 'pending' | 'approved' | 'rejected'>('all');
const myPartyName = ref<string>('');
let myPartyId = '';
const isApproving = ref(false);
const isRejecting = ref(false);

const loadApplications = async () => {
  try {
    // Find the party this student presides over
    const myParty = await partyService.getPartyByCreator(props.currentStudent.studentId);
    if (!myParty) { applications.value = []; myPartyName.value = ''; return; }
    myPartyId = myParty.id;
    myPartyName.value = myParty.partyName;
    const partyNameLower = myParty.partyName.toLowerCase().trim();

    // Load applications, candidates, and existing party members in parallel
    const [allApps, allCandidates, memberIds] = await Promise.all([
      candidateService.getAllApplications(),
      candidateService.getAllCandidates(),
      partyService.getMembers(myParty.id),
    ]);

    // Helper: Find the best candidate entry (skip old duplicate 'pending' records if a progressed one exists)
    const getBestCandidateEntry = (studentId: string) => {
      const matches = allCandidates.filter(c => c.studentId === studentId);
      if (!matches.length) return undefined;
      return matches.find(c => c.status !== 'pending') || matches[0];
    };

    // Helper: does this application/candidate belong to the president's party?
    const isInParty = (a: any, candidateEntry: any): boolean => {
      // 1. Check candidacy_applications.partyAffiliation (case-insensitive)
      if (a.partyAffiliation?.toLowerCase().trim() === partyNameLower) return true;
      // 2. Check candidates.partyAffiliation (case-insensitive)
      if (candidateEntry?.partyAffiliation?.toLowerCase().trim() === partyNameLower) return true;
      // 3. Check party_members table (student already a member)
      if (memberIds.includes(a.studentId)) return true;
      return false;
    };

    console.log('[PartyMgmt] party:', myParty.partyName, '| apps:', allApps.length, '| candidates:', allCandidates.length, '| members:', memberIds);

    const partyApps: PartyApplication[] = allApps
      .filter(a => {
        const candidateEntry = getBestCandidateEntry(a.studentId);
        if (!isInParty(a, candidateEntry)) return false;
        // Show if CeSA admin approved via CandidateManagement (a.status === 'approved')
        // OR if admin approved via ApprovalModule (candidateEntry.status === 'pending_president_approval')
        // OR if president has already acted (candidateEntry.status === 'approved' or 'rejected')
        const ok = a.status === 'approved' || 
                   (candidateEntry && (
                     candidateEntry.status === 'pending_president_approval' ||
                     candidateEntry.status === 'approved' ||
                     candidateEntry.status === 'rejected'
                   ));
        console.log('[PartyMgmt] app', a.studentId, a.fullName, '| appStatus:', a.status, '| candidateStatus:', candidateEntry?.status, '| inParty:', true, '| show:', ok);
        return ok;
      })
      .map(a => {
        const candidateEntry = getBestCandidateEntry(a.studentId);
        
        // If the president has acted, the candidate table has the finalized status
        // Otherwise it's pending for the president's review (waiting-president view)
        const presidentStatus: 'pending' | 'approved' | 'rejected' =
          candidateEntry?.status === 'approved' ? 'approved' :
          candidateEntry?.status === 'rejected' ? 'rejected' :
          'pending';

        return {
          id: a.id,
          studentId: a.studentId,
          studentName: a.fullName,
          studentEmail: a.email ?? '',
          gradeLevel: a.gradeLevel,
          section: '',
          partyName: myParty.partyName,
          presidentId: props.currentStudent.studentId,
          presidentName: props.currentStudent.fullName,
          reasonForJoining: a.reasonForJoining ?? `Applied for ${a.positionApplying}`,
          platform: a.platformStatement ?? undefined,
          position: a.positionApplying,
          status: presidentStatus,
          appliedDate: a.submittedDate ?? new Date().toISOString(),
          reviewedDate: a.reviewedDate,
          reviewerNote: a.reviewerNote,
          candidacyApplicationId: a.id,
          photoUrl: a.photoUrl ?? undefined,
        };
      });

    applications.value = partyApps;
  } catch (error) {
    console.error('Failed to load party applications:', error);
    applications.value = [];
  }
};

onMounted(() => {
  loadApplications();
  window.addEventListener('partyApplicationsUpdated', loadApplications);
  window.addEventListener('candidatesUpdated', loadApplications);
});

onUnmounted(() => {
  window.removeEventListener('partyApplicationsUpdated', loadApplications);
  window.removeEventListener('candidatesUpdated', loadApplications);
});

const handleApprove = async (application: PartyApplication) => {
  if (isApproving.value) return;

  const phase = await electionService.getCurrentPhase(true);
  if (phase !== 'Filing of Candidacy') {
    alert(`Cannot approve party member application. Applications can only be accepted during the "Filing of Candidacy" phase.\n\nCurrent phase: "${phase}". Approvals are locked during Voting and Result phases.`);
    return;
  }
  const alreadyApproved = applications.value.find(
    a => a.position === application.position && a.status === 'approved'
  );
  if (alreadyApproved) {
    alert(`âŒ Position "${application.position}" already has an approved candidate: ${alreadyApproved.studentName}.`);
    return;
  }

  isApproving.value = true;
  try {
    // Approve the candidacy application
    await candidateService.updateApplicationStatus(application.id, 'approved', props.currentStudent.fullName);
    // Add candidate to ballot (include platform so it shows on student portal)
    await candidateService.upsertCandidate({
      id: application.id,
      studentId: application.studentId,
      fullName: application.studentName,
      email: application.studentEmail,
      gradeLevel: application.gradeLevel,
      position: application.position ?? '',
      platform: application.platform,
      status: 'approved',
      partyAffiliation: application.partyName,
      applicationDate: new Date().toISOString(),
      photoUrl: application.photoUrl || undefined,
    });
    // Ensure party membership
    if (myPartyId) await partyService.addMember(myPartyId, application.studentId);

    window.dispatchEvent(new Event('candidatesUpdated'));
    window.dispatchEvent(new Event('partyApplicationsUpdated'));

    // Send approved result email to the student
    if (application.studentEmail) {
      emailService.sendCandidacyResult(
        application.studentEmail,
        application.studentName,
        application.position || 'Member',
        application.partyName,
        'approved',
        props.currentStudent.fullName
      ).catch(e => console.error('Failed to send party approval result email:', e));
    }

    // In-app notification
    try {
      await notificationService.create({
        id: `notif_${Date.now()}_p_app`,
        recipientType: 'student',
        recipientId: application.studentId,
        title: 'Party Application Approved! 🎉',
        message: `Your application to join ${application.partyName} as ${application.position || 'Member'} was approved by ${props.currentStudent.fullName}. You are now on the official ballot.`,
        isRead: false,
        notificationType: 'party',
        relatedId: application.id
      });
    } catch (ne) { console.error('Failed to create in-app notification:', ne); }

    alert(`âœ“ Approved ${application.studentName} for ${application.position} in ${application.partyName}!`);
    viewingApplication.value = null;
    await loadApplications();
  } catch (error) {
    console.error('Failed to approve application:', error);
    alert('Failed to approve application');
  } finally {
    isApproving.value = false;
  }
};

const handleReject = async (application: PartyApplication) => {
  if (isRejecting.value) return;
  if (!rejectNote.value.trim()) { alert('Please provide a reason for rejection'); return; }
  
  if (!await (window as any).$confirm(`Are you sure you want to reject ${application.studentName}'s application for ${application.partyName}?`)) return;

  isRejecting.value = true;
  try {
    const reason = rejectNote.value.trim();
    // Update candidacy_application by both id and student_id to guarantee the reason is saved
    await Promise.allSettled([
      candidateService.updateApplicationStatus(application.id, 'rejected', props.currentStudent.fullName, reason),
      candidateService.updateApplicationStatusByStudentId(application.studentId, 'rejected', props.currentStudent.fullName, reason),
    ]);
    // Also update candidates table so student sees rejection
    await candidateService.updateCandidateStatus(application.id, 'rejected');
    if (myPartyId) await partyService.removeMember(myPartyId, application.studentId);

    window.dispatchEvent(new Event('candidatesUpdated'));
    window.dispatchEvent(new Event('partyApplicationsUpdated'));

    // Send rejection result email to the student
    if (application.studentEmail) {
      emailService.sendCandidacyResult(
        application.studentEmail,
        application.studentName,
        application.position || 'Member',
        application.partyName,
        'rejected',
        props.currentStudent.fullName,
        reason
      ).catch(e => console.error('Failed to send party rejection result email:', e));
    }

    // In-app notification
    try {
      await notificationService.create({
        id: `notif_${Date.now()}_p_rej`,
        recipientType: 'student',
        recipientId: application.studentId,
        title: 'Party Application Declined',
        message: `Your application to join ${application.partyName} was declined by ${props.currentStudent.fullName}.${reason ? ` Reason: "${reason}"` : ''}`,
        isRead: false,
        notificationType: 'party',
        relatedId: application.id
      });
    } catch (ne) { console.error('Failed to create in-app notification:', ne); }

    alert(`Rejected ${application.studentName}'s application`);
    viewingApplication.value = null;
    rejectNote.value = '';
    await loadApplications();
  } catch (error) {
    console.error('Failed to reject application:', error);
    alert('Failed to reject application');
  } finally {
    isRejecting.value = false;
  }
};

const handleRemoveMember = async (application: PartyApplication) => {
  if (!await (window as any).$confirm(`Remove ${application.studentName} from ${application.partyName}? This will remove them from the candidate list.`)) return;

  try {
    await candidateService.updateApplicationStatus(
      application.id, 'rejected', props.currentStudent.fullName, 'Removed by party president'
    );
    await candidateService.deleteCandidate(application.id);
    if (myPartyId) await partyService.removeMember(myPartyId, application.studentId);

    window.dispatchEvent(new Event('candidatesUpdated'));
    window.dispatchEvent(new Event('partyApplicationsUpdated'));
    alert(`âœ“ Removed ${application.studentName} from ${application.partyName}`);
    viewingApplication.value = null;
    await loadApplications();
  } catch (error) {
    console.error('Failed to remove member:', error);
    alert('Failed to remove member');
  }
};

const positionsOrder = [
  'President',
  'Vice President for Religious Affairs',
  'Vice President for Social Affairs',
  'Vice President for Records',
  'Vice President for Business and Finance',
  'Executive Director for Sports',
  'Executive Director for Literature, Music and Arts',
  'Executive Director of Publication'
];

const filteredApplications = computed(() => {
  return applications.value
    .filter(app => filterStatus.value === 'all' || app.status === filterStatus.value)
    .sort((a, b) => {
      const posA = positionsOrder.indexOf(a.position || '');
      const posB = positionsOrder.indexOf(b.position || '');
      const orderA = posA === -1 ? 999 : posA;
      const orderB = posB === -1 ? 999 : posB;
      return orderA - orderB;
    });
});

const pendingCount = computed(() => applications.value.filter(a => a.status === 'pending').length);
const approvedCount = computed(() => applications.value.filter(a => a.status === 'approved').length);
const rejectedCount = computed(() => applications.value.filter(a => a.status === 'rejected').length);
</script>
<template>
  <div v-if="!myPartyName" class="bg-gradient-to-br from-white to-[#F0F8FF] border-2 border-[#66CCFF]/30 rounded-2xl p-8">
    <div class="text-center">
      <div class="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
        <Users class="w-8 h-8 text-gray-400" />
      </div>
      <h3 class="text-xl font-bold text-gray-900 mb-2">Not a Party President</h3>
      <p class="text-gray-600">
        You must be an approved presidential candidate to manage party applications.
      </p>
    </div>
  </div>

  <div v-else class="space-y-6">
    <!-- Header -->
    <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] rounded-2xl p-6 text-white">
      <div class="flex items-center gap-4">
        <div class="w-14 h-14 bg-white/20 rounded-xl flex items-center justify-center">
          <Users class="w-8 h-8" />
        </div>
        <div>
          <h2 class="text-2xl font-bold">Party Membership Applications</h2>
          <p class="text-blue-100">
            Manage applications for <span class="font-bold">{{ myPartyName }}</span>
          </p>
        </div>
      </div>
    </div>

    <!-- Statistics -->
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div class="bg-white border-2 border-amber-200 rounded-xl p-5">
        <div class="flex items-center justify-between">
          <div>
            <p class="text-sm text-gray-600 mb-1">Pending Review</p>
            <p class="text-3xl font-bold text-amber-600">{{ pendingCount }}</p>
          </div>
          <div class="w-12 h-12 bg-amber-100 rounded-lg flex items-center justify-center">
            <Clock class="w-6 h-6 text-amber-600" />
          </div>
        </div>
      </div>

      <div class="bg-white border-2 border-green-200 rounded-xl p-5">
        <div class="flex items-center justify-between">
          <div>
            <p class="text-sm text-gray-600 mb-1">Approved</p>
            <p class="text-3xl font-bold text-green-600">{{ approvedCount }}</p>
          </div>
          <div class="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
            <CheckCircle2 class="w-6 h-6 text-green-600" />
          </div>
        </div>
      </div>

      <div class="bg-white border-2 border-red-200 rounded-xl p-5">
        <div class="flex items-center justify-between">
          <div>
            <p class="text-sm text-gray-600 mb-1">Rejected</p>
            <p class="text-3xl font-bold text-red-600">{{ rejectedCount }}</p>
          </div>
          <div class="w-12 h-12 bg-red-100 rounded-lg flex items-center justify-center">
            <XCircle class="w-6 h-6 text-red-600" />
          </div>
        </div>
      </div>
    </div>

    <!-- Filter -->
    <div class="bg-white border-2 border-gray-200 rounded-xl p-4">
      <div class="w-full md:w-64">
        <BaseSelect
          v-model="filterStatus"
          :options="[
            { value: 'all', label: `All Applications (${applications.length})` },
            { value: 'pending', label: `Pending (${pendingCount})` },
            { value: 'approved', label: `Approved (${approvedCount})` },
            { value: 'rejected', label: `Rejected (${rejectedCount})` }
          ]"
          className="py-2 px-4"
        />
      </div>
    </div>

    <!-- Applications List -->
    <div class="bg-white border-2 border-gray-200 rounded-xl overflow-hidden">
      <div v-if="filteredApplications.length === 0" class="p-12 text-center">
        <Users class="w-16 h-16 text-gray-300 mx-auto mb-4" />
        <p class="text-gray-500 text-lg">
          {{ filterStatus === 'all' 
            ? 'No applications yet' 
            : `No ${filterStatus} applications` }}
        </p>
      </div>
      <div v-else class="divide-y divide-gray-200">
        <div
          v-for="application in filteredApplications"
          :key="application.id"
          class="p-5 hover:bg-[#F0F8FF] transition-colors"
        >
          <div class="flex items-start justify-between gap-4">
            <div class="flex-1">
              <div class="flex items-center gap-3 mb-2 flex-wrap">
                <h3 class="text-lg font-bold text-[#003399]">
                  {{ application.studentName }}
                  <span v-if="application.studentId === currentStudent.studentId" class="text-gray-500 font-normal">(you)</span>
                </h3>
                <span :class="['px-3 py-1 rounded-full text-xs font-bold',
                  application.status === 'pending' 
                    ? 'bg-purple-100 text-purple-800'
                    : application.status === 'approved'
                    ? 'bg-green-100 text-green-800'
                    : 'bg-red-100 text-red-800'
                ]">
                  {{ application.status === 'pending' ? 'WAITING FOR PRESIDENT' : application.status.toUpperCase() }}
                </span>
                <span v-if="application.position" class="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-[#003399] text-white">
                  <Award class="w-3 h-3" />
                  {{ application.position }}
                </span>
              </div>
              
              <div class="flex items-center gap-1.5 text-sm text-gray-600 mb-3">
                <GraduationCap class="w-4 h-4" />
                {{ application.gradeLevel }}{{ application.section ? ' - ' + application.section : '' }}
              </div>

              <p class="text-sm text-gray-500">
                Applied: {{ new Date(application.appliedDate).toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit'
                }) }}
              </p>
            </div>

            <div class="flex gap-2 items-center">
              <!-- Rejected note badge -->
              <span v-if="application.status === 'rejected'" class="text-xs text-red-600 font-semibold italic flex items-center gap-1">
                <XCircle class="w-3 h-3" />
                Not a party member
              </span>
              <button
                v-if="application.status === 'approved' && application.studentId !== currentStudent.studentId"
                @click="handleRemoveMember(application)"
                class="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-all flex items-center gap-2"
                title="Remove member from party"
              >
                <Trash2 class="w-4 h-4" />
                Remove
              </button>
              <button
                v-if="application.studentId !== currentStudent.studentId"
                @click="viewingApplication = application"
                class="px-4 py-2 bg-[#003399] text-white rounded-lg hover:bg-[#0044CC] transition-all flex items-center gap-2"
              >
                <Eye class="w-4 h-4" />
                View
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- View Application Modal -->
    <BaseModal :open="!!viewingApplication" @update:open="!$event && (viewingApplication = null, rejectNote = '')" maxWidth="2xl" :maxHeight="true">
        <!-- Modal Header -->
        <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] text-white px-6 py-4 rounded-t-2xl flex items-center justify-between">
          <h3 class="text-xl font-bold">Application Details</h3>
          <button
            @click="viewingApplication = null; rejectNote = ''"
            class="p-2 hover:bg-white/20 rounded-lg transition-colors"
          >
            <XCircle class="w-6 h-6" />
          </button>
        </div>

        <div v-if="viewingApplication" class="p-6 space-y-5">
          <!-- Student Info -->
          <div class="bg-[#F0F8FF] border-2 border-[#66CCFF] rounded-xl p-5">
            <h4 class="text-[#003399] font-bold mb-3">Student Information</h4>
            <div class="grid grid-cols-2 gap-3 text-sm">
              <div>
                <span class="text-gray-600">Name:</span>
                <p class="font-semibold text-[#003399]">
                  {{ viewingApplication.studentName }}
                  <span v-if="viewingApplication.studentId === currentStudent.studentId" class="text-gray-500 font-normal">(you)</span>
                </p>
              </div>
              <div>
                <span class="text-gray-600">Grade & Section:</span>
                <p class="font-semibold text-[#003399]">
                  {{ viewingApplication.gradeLevel }}{{ viewingApplication.section ? ' - ' + viewingApplication.section : '' }}
                </p>
              </div>
              <div v-if="viewingApplication.position">
                <span class="text-gray-600">Position Applying For:</span>
                <p class="font-bold text-[#003399] text-base">{{ viewingApplication.position }}</p>
              </div>
              <div v-if="viewingApplication.studentEmail">
                <span class="text-gray-600">Email:</span>
                <p class="font-semibold text-[#003399] text-sm">{{ viewingApplication.studentEmail }}</p>
              </div>
            </div>
          </div>

          <!-- Platform Statement (KEY: President needs to see this) -->
          <div v-if="viewingApplication.platform" class="bg-gradient-to-br from-blue-50 to-indigo-50 border-2 border-[#003399]/30 rounded-xl p-5">
            <h4 class="text-[#003399] font-bold mb-3 flex items-center gap-2">
              <Award class="w-5 h-5" />
              Platform / Contribution Statement
            </h4>
            <p class="text-gray-800 whitespace-pre-wrap leading-relaxed text-sm italic">"{{ viewingApplication.platform }}"</p>
          </div>

          <!-- Reason For Joining / Three Things -->
          <div v-if="viewingApplication.reasonForJoining" class="bg-gradient-to-br from-blue-50 to-indigo-50 border-2 border-[#003399]/30 rounded-xl p-5">
            <h4 class="text-[#003399] font-bold mb-3 flex items-center gap-2">
              <Award class="w-5 h-5" />
              2. List three things you think the Central Student Assembly can do to help Mindanao Mission Academy and our community.
            </h4>
            <p class="text-gray-800 whitespace-pre-wrap leading-relaxed text-sm italic">"{{ viewingApplication.reasonForJoining }}"</p>
          </div>

          <!-- Status Badge -->
          <div :class="['p-4 rounded-xl border-2',
            viewingApplication.status === 'pending'
              ? 'bg-amber-50 border-amber-200'
              : viewingApplication.status === 'approved'
              ? 'bg-green-50 border-green-200'
              : 'bg-red-50 border-red-200'
          ]">
            <p class="font-bold text-gray-900 mb-1">
              Status: {{ viewingApplication.status.toUpperCase() }}
            </p>
            <p v-if="viewingApplication.reviewedDate" class="text-sm text-gray-600">
              Reviewed: {{ new Date(viewingApplication.reviewedDate).toLocaleDateString() }}
            </p>
            <p v-if="viewingApplication.reviewerNote" class="text-sm text-gray-700 mt-2 italic">
              Note: "{{ viewingApplication.reviewerNote }}"
            </p>
          </div>

          <!-- Rejection Note Input (for pending applications) -->
          <div v-if="viewingApplication.status === 'pending'">
            <label class="block text-[#003399] font-bold mb-2">
              Rejection Note (Optional, only if rejecting)
            </label>
            <textarea
              v-model="rejectNote"
              placeholder="Provide a reason if you're rejecting this application..."
              rows="3"
              class="w-full border-2 border-[#66CCFF] rounded-xl px-4 py-3 focus:outline-none focus:border-[#003399] resize-none"
            />
          </div>

          <!-- Action Buttons -->
          <template v-if="viewingApplication.status === 'pending'">
            <!-- Check if position is already filled -->
            <div v-if="applications.filter(app => app.position === viewingApplication?.position && app.status === 'approved').length > 0" class="bg-red-50 border-2 border-red-300 rounded-xl p-4">
              <div class="flex items-start gap-3">
                <AlertTriangle class="w-6 h-6 text-red-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p class="text-red-700 font-bold mb-1">Position Already Filled</p>
                  <p class="text-red-600 text-sm">
                    The <strong>{{ viewingApplication.position }}</strong> position is already filled by <strong>{{ applications.filter(app => app.position === viewingApplication?.position && app.status === 'approved')[0].studentName }}</strong>. 
                    You must remove them first before approving this application.
                  </p>
                </div>
              </div>
            </div>
            <div class="flex gap-3 mt-4">
              <button
                @click="handleReject(viewingApplication)"
                class="flex-1 bg-red-600 hover:bg-red-700 text-white font-bold py-3 px-6 rounded-xl transition-all flex items-center justify-center gap-2"
              >
                <XCircle class="w-5 h-5" />
                Reject
              </button>
              <button
                @click="handleApprove(viewingApplication)"
                :disabled="applications.filter(app => app.position === viewingApplication?.position && app.status === 'approved').length > 0 || isApproving"
                class="flex-1 bg-gradient-to-r from-[#33AA33] to-[#66CC66] hover:from-[#2a8c2a] hover:to-[#33AA33] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-3 px-6 rounded-xl transition-all shadow-lg flex items-center justify-center gap-2"
                :title="applications.filter(app => app.position === viewingApplication?.position && app.status === 'approved').length > 0 ? 'Remove the current approved candidate first' : 'Approve this application'"
              >
                <CheckCircle2 class="w-5 h-5" />
                {{ isApproving ? 'Approving…' : (applications.filter(app => app.position === viewingApplication?.position && app.status === 'approved').length > 0 ? 'Approve (Position Filled)' : 'Approve') }}
              </button>
            </div>
          </template>
          <!-- Approved: show Remove Member button -->
          <div v-else-if="viewingApplication.status === 'approved'" class="flex gap-3">
            <button
              v-if="viewingApplication.studentId !== currentStudent.studentId"
              @click="handleRemoveMember(viewingApplication)"
              class="flex-1 bg-red-600 hover:bg-red-700 text-white font-bold py-3 px-6 rounded-xl transition-all flex items-center justify-center gap-2"
            >
              <Trash2 class="w-5 h-5" />
              Remove Member
            </button>
            <div v-else class="flex-1 bg-gray-100 text-gray-500 font-bold py-3 px-6 rounded-xl text-center border-2 border-gray-200">
              Party President (Cannot be removed)
            </div>
          </div>
          <!-- Rejected: informational notice -->
          <div v-else class="bg-red-50 border-2 border-red-200 rounded-xl p-4">
            <div class="flex items-start gap-3">
              <XCircle class="w-6 h-6 text-red-500 flex-shrink-0 mt-0.5" />
              <div>
                <p class="text-red-700 font-bold mb-1">Application Rejected</p>
                <p class="text-red-600 text-sm">
                  {{ viewingApplication.studentName }} was rejected and is <strong>not a member</strong> of {{ viewingApplication.partyName }}.
                  <span v-if="viewingApplication.reviewerNote" class="block mt-1 italic">Reason: "{{ viewingApplication.reviewerNote }}"</span>
                </p>
              </div>
            </div>
          </div>
        </div>
    </BaseModal>
  </div>
</template>
