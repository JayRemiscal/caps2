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
  <div v-if="!myPartyName" class="pam-card pam-empty-wrap">
    <div class="pam-empty-ico" aria-hidden="true">
      <Users />
    </div>
    <h3>Not a Party President</h3>
    <p>You must be an approved presidential candidate to manage party applications.</p>
  </div>

  <div v-else class="pam-stack">
    <!-- Header Card -->
    <section class="pam-card">
      <header class="pam-card-head">
        <div class="pam-head-left">
          <span class="pam-ico pam-ico--gold" aria-hidden="true"><Users /></span>
          <div>
            <h2>Party Membership Applications</h2>
            <p class="pam-sub">
              Manage applications for <strong>{{ myPartyName }}</strong>
            </p>
          </div>
        </div>
        <div class="pam-head-badges">
          <span class="pam-pill pam-pill--amber pam-num">{{ pendingCount }} pending</span>
          <span class="pam-pill pam-pill--green pam-num">{{ approvedCount }} approved</span>
        </div>
      </header>

      <div class="pam-stats-grid">
        <article class="pam-stat-box">
          <div>
            <span class="pam-stat-label">Pending Review</span>
            <strong class="pam-stat-val pam-stat-val--amber pam-num">{{ pendingCount }}</strong>
          </div>
          <span class="pam-stat-ico pam-stat-ico--amber" aria-hidden="true"><Clock /></span>
        </article>

        <article class="pam-stat-box">
          <div>
            <span class="pam-stat-label">Approved</span>
            <strong class="pam-stat-val pam-stat-val--green pam-num">{{ approvedCount }}</strong>
          </div>
          <span class="pam-stat-ico pam-stat-ico--green" aria-hidden="true"><CheckCircle2 /></span>
        </article>

        <article class="pam-stat-box">
          <div>
            <span class="pam-stat-label">Rejected</span>
            <strong class="pam-stat-val pam-stat-val--red pam-num">{{ rejectedCount }}</strong>
          </div>
          <span class="pam-stat-ico pam-stat-ico--red" aria-hidden="true"><XCircle /></span>
        </article>
      </div>
    </section>

    <!-- Filter & Applications Card -->
    <section class="pam-card">
      <div class="pam-filter-bar">
        <div class="pam-filter-select">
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

      <div v-if="filteredApplications.length === 0" class="pam-empty">
        <div class="pam-empty-ico" aria-hidden="true"><Users /></div>
        <h3>No Applications</h3>
        <p>{{ filterStatus === 'all' ? 'No applications yet' : `No ${filterStatus} applications` }}</p>
      </div>

      <div v-else class="pam-list">
        <article
          v-for="application in filteredApplications"
          :key="application.id"
          class="pam-row"
        >
          <div class="pam-row-main">
            <div class="pam-row-top">
              <h3 class="pam-row-name">
                {{ application.studentName }}
                <span v-if="application.studentId === currentStudent.studentId" class="pam-you-tag">(you)</span>
              </h3>
              <span
                :class="[
                  'pam-pill',
                  application.status === 'pending'
                    ? 'pam-pill--purple'
                    : application.status === 'approved'
                    ? 'pam-pill--green'
                    : 'pam-pill--red'
                ]"
              >
                {{ application.status === 'pending' ? 'Waiting for President' : application.status.toUpperCase() }}
              </span>
              <span v-if="application.position" class="pam-pill pam-pill--blue">
                <Award aria-hidden="true" />
                <span>{{ application.position }}</span>
              </span>
            </div>

            <div class="pam-row-meta">
              <span class="pam-meta-inline">
                <GraduationCap aria-hidden="true" />
                {{ application.gradeLevel }}{{ application.section ? ' · ' + application.section : '' }}
              </span>
              <span class="pam-meta-date">
                Applied: {{ new Date(application.appliedDate).toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit'
                }) }}
              </span>
            </div>
          </div>

          <div class="pam-row-actions">
            <span v-if="application.status === 'rejected'" class="pam-rej-note">
              <XCircle aria-hidden="true" />
              <span>Not a party member</span>
            </span>
            <button
              v-if="application.status === 'approved' && application.studentId !== currentStudent.studentId"
              type="button"
              @click="handleRemoveMember(application)"
              class="pam-btn pam-btn--danger pam-btn--sm"
              title="Remove member from party"
            >
              <Trash2 aria-hidden="true" />
              <span>Remove</span>
            </button>
            <button
              v-if="application.studentId !== currentStudent.studentId"
              type="button"
              @click="viewingApplication = application"
              class="pam-btn pam-btn--brand pam-btn--sm"
            >
              <Eye aria-hidden="true" />
              <span>View</span>
            </button>
          </div>
        </article>
      </div>
    </section>

    <!-- View Application Modal -->
    <BaseModal :open="!!viewingApplication" @update:open="!$event && (viewingApplication = null, rejectNote = '')" maxWidth="2xl" :maxHeight="true">
      <template #header>
        <div class="pam-modal-head">
          <div class="pam-modal-head-left">
            <span class="pam-modal-ico" aria-hidden="true"><Users /></span>
            <div>
              <h3>Application Details</h3>
              <p>Review party member candidacy &amp; platform</p>
            </div>
          </div>
          <button
            type="button"
            @click="viewingApplication = null; rejectNote = ''"
            aria-label="Close modal"
            class="pam-modal-close"
          >
            <XCircle aria-hidden="true" />
          </button>
        </div>
      </template>

      <div v-if="viewingApplication" class="pam-modal-body">
        <!-- Student Info -->
        <div class="pam-modal-info">
          <h4 class="pam-modal-sec-title">Student Information</h4>
          <div class="pam-modal-kv-grid">
            <div class="pam-modal-kv">
              <span class="pam-modal-kv-label">Name</span>
              <span class="pam-modal-kv-val">
                {{ viewingApplication.studentName }}
                <span v-if="viewingApplication.studentId === currentStudent.studentId" class="pam-you-tag">(you)</span>
              </span>
            </div>
            <div class="pam-modal-kv">
              <span class="pam-modal-kv-label">Grade &amp; Section</span>
              <span class="pam-modal-kv-val">
                {{ viewingApplication.gradeLevel }}{{ viewingApplication.section ? ' · ' + viewingApplication.section : '' }}
              </span>
            </div>
            <div v-if="viewingApplication.position" class="pam-modal-kv">
              <span class="pam-modal-kv-label">Position Applying For</span>
              <span class="pam-modal-kv-val pam-modal-kv-val--brand">{{ viewingApplication.position }}</span>
            </div>
            <div v-if="viewingApplication.studentEmail" class="pam-modal-kv">
              <span class="pam-modal-kv-label">Email</span>
              <span class="pam-modal-kv-val">{{ viewingApplication.studentEmail }}</span>
            </div>
          </div>
        </div>

        <!-- Platform Statement -->
        <div v-if="viewingApplication.platform" class="pam-modal-quote">
          <h4 class="pam-modal-sec-title">
            <Award aria-hidden="true" />
            <span>Platform / Contribution Statement</span>
          </h4>
          <p>"{{ viewingApplication.platform }}"</p>
        </div>

        <!-- Reason For Joining / Three Things -->
        <div v-if="viewingApplication.reasonForJoining" class="pam-modal-quote">
          <h4 class="pam-modal-sec-title">
            <Award aria-hidden="true" />
            <span>2. List three things you think the Central Student Assembly can do to help Mindanao Mission Academy and our community.</span>
          </h4>
          <p>"{{ viewingApplication.reasonForJoining }}"</p>
        </div>

        <!-- Status Badge -->
        <div
          :class="[
            'pam-status-box',
            viewingApplication.status === 'pending'
              ? 'pam-status-box--amber'
              : viewingApplication.status === 'approved'
              ? 'pam-status-box--green'
              : 'pam-status-box--red'
          ]"
        >
          <p class="pam-status-title">Status: {{ viewingApplication.status.toUpperCase() }}</p>
          <p v-if="viewingApplication.reviewedDate" class="pam-status-sub">
            Reviewed: {{ new Date(viewingApplication.reviewedDate).toLocaleDateString() }}
          </p>
          <p v-if="viewingApplication.reviewerNote" class="pam-status-note">
            Note: "{{ viewingApplication.reviewerNote }}"
          </p>
        </div>

        <!-- Rejection Note Input -->
        <div v-if="viewingApplication.status === 'pending'" class="pam-field">
          <label for="pam-reject-note" class="pam-label">
            Rejection Note <span class="pam-opt-tag">(Optional, only if rejecting)</span>
          </label>
          <textarea
            id="pam-reject-note"
            v-model="rejectNote"
            placeholder="Provide a reason if you're rejecting this application…"
            rows="3"
            class="pam-textarea"
          />
        </div>

        <!-- Action Buttons -->
        <template v-if="viewingApplication.status === 'pending'">
          <div v-if="applications.filter(app => app.position === viewingApplication?.position && app.status === 'approved').length > 0" class="pam-status-box pam-status-box--red pam-warn-row">
            <AlertTriangle aria-hidden="true" />
            <div>
              <p class="pam-status-title">Position Already Filled</p>
              <p class="pam-status-sub">
                The <strong>{{ viewingApplication.position }}</strong> position is already filled by
                <strong>{{ applications.filter(app => app.position === viewingApplication?.position && app.status === 'approved')[0].studentName }}</strong>.
                You must remove them first before approving this application.
              </p>
            </div>
          </div>

          <div class="pam-modal-actions">
            <button
              type="button"
              @click="handleReject(viewingApplication)"
              class="pam-btn pam-btn--danger pam-btn--flex"
            >
              <XCircle aria-hidden="true" />
              <span>Reject</span>
            </button>
            <button
              type="button"
              @click="handleApprove(viewingApplication)"
              :disabled="applications.filter(app => app.position === viewingApplication?.position && app.status === 'approved').length > 0 || isApproving"
              class="pam-btn pam-btn--green pam-btn--flex"
              :title="applications.filter(app => app.position === viewingApplication?.position && app.status === 'approved').length > 0 ? 'Remove the current approved candidate first' : 'Approve this application'"
            >
              <CheckCircle2 aria-hidden="true" />
              <span>{{ isApproving ? 'Approving…' : (applications.filter(app => app.position === viewingApplication?.position && app.status === 'approved').length > 0 ? 'Approve (Position Filled)' : 'Approve') }}</span>
            </button>
          </div>
        </template>

        <div v-else-if="viewingApplication.status === 'approved'" class="pam-modal-actions">
          <button
            v-if="viewingApplication.studentId !== currentStudent.studentId"
            type="button"
            @click="handleRemoveMember(viewingApplication)"
            class="pam-btn pam-btn--danger pam-btn--flex"
          >
            <Trash2 aria-hidden="true" />
            <span>Remove Member</span>
          </button>
          <div v-else class="pam-locked-note">
            Party President (Cannot be removed)
          </div>
        </div>

        <div v-else class="pam-status-box pam-status-box--red pam-warn-row">
          <XCircle aria-hidden="true" />
          <div>
            <p class="pam-status-title">Application Rejected</p>
            <p class="pam-status-sub">
              {{ viewingApplication.studentName }} was rejected and is <strong>not a member</strong> of {{ viewingApplication.partyName }}.
            </p>
            <p v-if="viewingApplication.reviewerNote" class="pam-status-note">
              Reason: "{{ viewingApplication.reviewerNote }}"
            </p>
          </div>
        </div>
      </div>
    </BaseModal>
  </div>
</template>

<style scoped>
.pam-stack {
  display: flex;
  flex-direction: column;
  gap: 18px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  color: #0f1b3d;
}

.pam-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid #d5deee;
  border-radius: 22px;
  box-shadow: 0 12px 28px rgba(15, 27, 61, 0.05);
  overflow: hidden;
}

.pam-empty-wrap {
  padding: 42px 20px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.pam-empty-wrap h3 {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.15rem;
  font-weight: 700;
}

.pam-empty-wrap p {
  margin: 0;
  font-size: 0.88rem;
  color: #475569;
}

.pam-card-head {
  padding: 18px 22px;
  background: #eef4ff;
  border-bottom: 1px solid #d5deee;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px 20px;
}

.pam-head-left {
  display: flex;
  align-items: center;
  gap: 14px;
}

.pam-ico {
  width: 44px;
  height: 44px;
  border-radius: 13px;
  display: grid;
  place-items: center;
  flex: none;
}

.pam-ico--gold {
  background: #f5b700;
  color: #1a1300;
}

.pam-ico svg {
  width: 21px;
  height: 21px;
}

.pam-card-head h2 {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.2rem;
  font-weight: 700;
  color: #0f1b3d;
}

.pam-sub {
  margin: 2px 0 0;
  font-size: 0.84rem;
  color: #475569;
}

.pam-sub strong {
  color: #1d4ed8;
}

.pam-head-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.pam-stats-grid {
  padding: 16px 22px;
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
}

@media (min-width: 768px) {
  .pam-stats-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}

.pam-stat-box {
  padding: 14px 16px;
  border-radius: 16px;
  background: #ffffff;
  border: 1px solid #d5deee;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.pam-stat-label {
  display: block;
  font-size: 0.78rem;
  font-weight: 600;
  color: #475569;
}

.pam-stat-val {
  display: block;
  margin-top: 2px;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.65rem;
  font-weight: 700;
  line-height: 1.1;
}

.pam-stat-val--amber { color: #b45309; }
.pam-stat-val--green { color: #15803d; }
.pam-stat-val--red { color: #b91c1c; }

.pam-stat-ico {
  width: 42px;
  height: 42px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  flex: none;
}

.pam-stat-ico svg {
  width: 20px;
  height: 20px;
}

.pam-stat-ico--amber { background: #fef3c7; color: #b45309; }
.pam-stat-ico--green { background: #dcfce7; color: #15803d; }
.pam-stat-ico--red { background: #fee2e2; color: #dc2626; }

.pam-filter-bar {
  padding: 16px 22px;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
}

.pam-filter-select {
  width: 100%;
  max-width: 280px;
}

.pam-empty {
  padding: 44px 20px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.pam-empty-ico {
  width: 52px;
  height: 52px;
  border-radius: 16px;
  background: #eef4ff;
  color: #1d4ed8;
  display: grid;
  place-items: center;
  margin-bottom: 4px;
}

.pam-empty-ico svg {
  width: 24px;
  height: 24px;
}

.pam-empty h3 {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.05rem;
  font-weight: 700;
}

.pam-empty p {
  margin: 0;
  font-size: 0.84rem;
  color: #475569;
}

.pam-list {
  display: flex;
  flex-direction: column;
}

.pam-row {
  padding: 16px 22px;
  border-bottom: 1px solid #e7edf7;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  transition: background-color 0.14s ease;
}

.pam-row:last-child {
  border-bottom: 0;
}

.pam-row:hover {
  background: rgba(238, 244, 255, 0.5);
}

.pam-row-main {
  flex: 1;
  min-width: 240px;
}

.pam-row-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.pam-row-name {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1rem;
  font-weight: 700;
  color: #0f1b3d;
}

.pam-you-tag {
  font-weight: 500;
  color: #64748b;
  font-size: 0.85em;
}

.pam-row-meta {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  font-size: 0.8rem;
  color: #475569;
}

.pam-meta-inline {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.pam-meta-inline svg {
  width: 14px;
  height: 14px;
}

.pam-meta-date {
  color: #64748b;
  font-size: 0.76rem;
}

.pam-row-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.pam-rej-note {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.76rem;
  font-weight: 600;
  font-style: italic;
  color: #dc2626;
}

.pam-rej-note svg {
  width: 13px;
  height: 13px;
}
</style>

<style>
/* Shared Pills, Buttons & Teleport Modal Styles */
.pam-num {
  font-variant-numeric: tabular-nums;
}

.pam-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 10px;
  border-radius: 999px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.72rem;
  font-weight: 700;
  border: 1px solid;
  white-space: nowrap;
}

.pam-pill svg {
  width: 12px;
  height: 12px;
}

.pam-pill--blue { background: #eef4ff; border-color: #c7d9f8; color: #1d4ed8; }
.pam-pill--green { background: #dcfce7; border-color: #86efac; color: #15803d; }
.pam-pill--amber { background: #fef3c7; border-color: #fde68a; color: #92400e; }
.pam-pill--purple { background: #f3e8ff; border-color: #d8b4fe; color: #6b21a8; }
.pam-pill--red { background: #fee2e2; border-color: #fecaca; color: #b91c1c; }

.pam-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 40px;
  padding: 0 16px;
  border-radius: 999px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.84rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: transform 0.16s ease, background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}

.pam-btn svg {
  width: 15px;
  height: 15px;
  flex: none;
}

.pam-btn--sm {
  min-height: 34px;
  padding: 0 13px;
  font-size: 0.78rem;
}

.pam-btn--flex {
  flex: 1;
}

.pam-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.pam-btn--brand {
  background: #1d4ed8;
  border: 0;
  color: #ffffff;
  box-shadow: 0 6px 16px rgba(29, 78, 216, 0.24);
}

.pam-btn--brand:hover:not(:disabled) {
  background: #1741b8;
  transform: translateY(-1px);
}

.pam-btn--green {
  background: #15803d;
  border: 0;
  color: #ffffff;
}

.pam-btn--green:hover:not(:disabled) {
  background: #166534;
}

.pam-btn--danger {
  background: #fef2f2;
  border: 1.5px solid #fecaca;
  color: #b91c1c;
}

.pam-btn--danger:hover:not(:disabled) {
  background: #dc2626;
  border-color: #dc2626;
  color: #ffffff;
}

/* Modal Header & Body */
.pam-modal-head {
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

.pam-modal-head-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.pam-modal-ico {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  background: #f5b700;
  color: #1a1300;
  display: grid;
  place-items: center;
  flex: none;
}

.pam-modal-ico svg {
  width: 19px;
  height: 19px;
}

.pam-modal-head h3 {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.08rem;
  font-weight: 700;
  color: #ffffff;
}

.pam-modal-head p {
  margin: 2px 0 0;
  font-size: 0.76rem;
  color: #dbeafe;
}

.pam-modal-close {
  width: 34px;
  height: 34px;
  border-radius: 999px;
  border: 0;
  background: transparent;
  color: #ffffff;
  display: grid;
  place-items: center;
  cursor: pointer;
}

.pam-modal-close:hover {
  background: rgba(255, 255, 255, 0.16);
}

.pam-modal-close svg {
  width: 18px;
  height: 18px;
}

.pam-modal-body {
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  gap: 15px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  color: #0f1b3d;
}

.pam-modal-info {
  background: #eef4ff;
  border: 1px solid #c7d9f8;
  border-radius: 16px;
  padding: 15px 16px;
}

.pam-modal-sec-title {
  margin: 0 0 10px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 0.92rem;
  font-weight: 700;
  color: #0f1b3d;
}

.pam-modal-sec-title svg {
  width: 16px;
  height: 16px;
  color: #1d4ed8;
  flex: none;
}

.pam-modal-kv-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
}

.pam-modal-kv {
  padding: 9px 12px;
  border-radius: 12px;
  background: #ffffff;
  border: 1px solid #d5deee;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.pam-modal-kv-label {
  font-size: 0.68rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #475569;
}

.pam-modal-kv-val {
  font-size: 0.86rem;
  font-weight: 600;
  color: #0f1b3d;
}

.pam-modal-kv-val--brand {
  color: #1d4ed8;
  font-weight: 700;
}

.pam-modal-quote {
  background: #f8fafc;
  border: 1px solid #d5deee;
  border-radius: 16px;
  padding: 14px 16px;
}

.pam-modal-quote p {
  margin: 0;
  font-size: 0.86rem;
  line-height: 1.55;
  font-style: italic;
  color: #334155;
  white-space: pre-wrap;
}

.pam-status-box {
  padding: 13px 15px;
  border-radius: 14px;
  border: 1px solid;
}

.pam-warn-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.pam-warn-row svg {
  width: 19px;
  height: 19px;
  flex: none;
  margin-top: 2px;
}

.pam-status-box--amber { background: #fffbeb; border-color: #fde68a; color: #78350f; }
.pam-status-box--green { background: #f0fdf4; border-color: #86efac; color: #14532d; }
.pam-status-box--red { background: #fef2f2; border-color: #fecaca; color: #7f1d1d; }

.pam-status-title {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 0.9rem;
  font-weight: 700;
}

.pam-status-sub {
  margin: 3px 0 0;
  font-size: 0.8rem;
  line-height: 1.45;
}

.pam-status-note {
  margin: 6px 0 0;
  font-size: 0.8rem;
  font-style: italic;
}

.pam-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.pam-label {
  font-size: 0.84rem;
  font-weight: 700;
  color: #0f1b3d;
}

.pam-opt-tag {
  font-weight: 500;
  color: #64748b;
  font-size: 0.78rem;
}

.pam-textarea {
  width: 100%;
  padding: 10px 14px;
  border: 1.5px solid #d5deee;
  border-radius: 12px;
  background: #ffffff;
  color: #0f1b3d;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.86rem;
  line-height: 1.5;
  resize: vertical;
  outline: none;
  box-sizing: border-box;
}

.pam-textarea:focus {
  border-color: #1d4ed8;
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
}

.pam-modal-actions {
  display: flex;
  gap: 10px;
}

.pam-locked-note {
  flex: 1;
  padding: 11px 16px;
  border-radius: 999px;
  background: #f1f5f9;
  border: 1px solid #d5deee;
  color: #475569;
  font-size: 0.84rem;
  font-weight: 600;
  text-align: center;
}
</style>
