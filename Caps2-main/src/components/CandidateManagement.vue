<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import { Search, Trash2, X, Award, CheckCircle2, XCircle, AlertCircle, FileText, Clock, CheckCheck, Filter, Eye, User, Mail, Users, ChevronDown } from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
import ImageWithFallback from './common/ImageWithFallback.vue';
import BaseModal from './common/BaseModal.vue';
import type { Candidate } from '../App.vue';
import { candidateService } from '../services/candidateService';
import { electionService } from '../services/electionService';
import { studentService } from '../services/studentService';
import { incidentService } from '../services/incidentService';
import { recommendationService } from '../services/recommendationService';
import { notificationService } from '../services/notificationService';
import { emailService } from '../services/emailService';
import { activityLogService } from '../services/activityLogService';
import { supabase } from '../lib/supabase';

interface ApprovalHistoryEntry {
  role: string;
  approver: string;
  action: 'approved' | 'rejected';
  timestamp: string;
  comments?: string;
}

type ApprovalStage = 'pending-admin' | 'waiting-president' | 'approved' | 'rejected';

interface Props {
  candidates: Candidate[];
  userRole?: 'admin' | 'teacher' | 'principal';
  userName?: string;
}

const props = withDefaults(defineProps<Props>(), {
  userRole: 'admin',
  userName: ''
});

const emit = defineEmits<{
  (e: 'update:candidates', candidates: Candidate[]): void;
}>();

const searchQuery = ref('');
const filterPosition = ref('all');
const filterStage = ref('all');
const viewingCandidate = ref<Candidate | null>(null);
const rejectComment = ref('');
const showRejectModal = ref<string | null>(null);
const viewMode = ref<'cards' | 'table'>('cards');
const showSuccess = ref(false);
const successMessage = ref('');
const expandedCandidate = ref<string | null>(null);
const viewingCandidateNote = ref<string>('');
const viewingCandidateReason = ref<string>('');
const viewingStudentProfile = ref<any>(null);
const viewingStudentIncidentCount = ref(0);
const viewingStudentRecommendations = ref<any[]>([]);
// Tracks which candidate IDs have been forwarded to president (candidacy_application.status === 'approved')
const forwardedToPresidentIds = ref<Set<string>>(new Set());
// Filter dropdown open state
const positionDropdownOpen = ref(false);
const stageDropdownOpen = ref(false);

const loadForwardedIds = async () => {
  try {
    const apps = await candidateService.getAllApplications();
    const forwarded = new Set(apps.filter(a => a.status === 'approved').map(a => a.id));
    forwardedToPresidentIds.value = forwarded;
  } catch { forwardedToPresidentIds.value = new Set(); }
};

// Computed eligibility checks
const eligibilityChecks = computed(() => {
  if (!viewingCandidate.value || !viewingStudentProfile.value) return [];
  const checks = [];
  const student = viewingStudentProfile.value;
  const position = viewingCandidate.value.position;

  // 1. General Average
  const hasGWA = student.gwa !== undefined && student.gwa !== null;
  const gwaCheck = hasGWA && student.gwa >= 80;
  checks.push({
    met: gwaCheck,
    label: `General Average ≥ 80% (Current: ${hasGWA ? Number(student.gwa).toFixed(2) + '%' : 'Not Set'})`
  });

  // 2. Behavior Records
  const hasRecord = viewingStudentIncidentCount.value > 0;
  checks.push({
    met: !hasRecord,
    label: 'No behavior records in Student Affairs'
  });

  // 3. Behavior Grade
  const hasBehaviorGrade = student.behaviorGrade !== undefined && student.behaviorGrade !== null;
  const behaviorGradeCheck = hasBehaviorGrade && (student.behaviorGrade === 'A' || student.behaviorGrade === 'B');
  checks.push({
    met: behaviorGradeCheck,
    label: `Behavior Grade A or B (Current: ${hasBehaviorGrade ? student.behaviorGrade : 'Not Set'})`
  });

  // 4. SDA (if Pres/VP Rel)
  const requiresSDA = position === 'President' || position === 'Vice President for Religious Affairs';
  if (requiresSDA) {
    const religionCheck = student.religion?.toLowerCase().includes('adventist') || student.religion?.toLowerCase() === 'sda';
    const baptizedCheck = student.isBaptized === true || String(student.isBaptized).toLowerCase() === 'true';
    checks.push({
      met: religionCheck && baptizedCheck,
      label: 'Must be SDA Baptized (Required for this position)'
    });
  }

  // 5. Senior High (if Pres/VP)
  const requiresSeniorHigh = requiresSDA || position.includes('Vice President');
  if (requiresSeniorHigh) {
    const isSeniorHigh = student.gradeLevel === 'Grade 11' || student.gradeLevel === 'Grade 12';
    checks.push({
      met: isSeniorHigh,
      label: `Must be Senior High School student (Current: ${student.gradeLevel})`
    });
  }

  // 6. Transferee
  if (student.isTransferee) {
    let hasStudiedOneYear = false;
    if (student.transferDate) {
      const transferDate = new Date(student.transferDate);
      const oneYearLater = new Date(transferDate);
      oneYearLater.setFullYear(oneYearLater.getFullYear() + 1);
      hasStudiedOneYear = new Date() >= oneYearLater;
    }
    checks.push({
      met: hasStudiedOneYear,
      label: `Transferee: Must have studied at MMA for at least 1 year (Since: ${student.transferDate ? new Date(student.transferDate).toLocaleDateString() : 'Not Set'})`
    });
  } else {
    checks.push({
      met: true,
      label: 'Non-transferee student'
    });
  }

  // 7. Teacher Recommendations
  const recCount = viewingStudentRecommendations.value.length || 0;
  checks.push({
    met: recCount >= 3,
    label: `Teacher Recommendations (Target 3 / Current: ${recCount})`
  });

  return checks;
});

const formattedCandidateReason = computed(() => {
  if (!viewingCandidateReason.value) return '';
  const lines = viewingCandidateReason.value.split('\n').map(l => l.trim()).filter(Boolean);
  const hasNumbers = lines.some(l => /^\d+[\.\)]/.test(l));
  if (hasNumbers) {
    return viewingCandidateReason.value;
  }
  return lines.map((l, i) => `${i + 1}. ${l}`).join('\n');
});

// ── Cached candidate details for instant View Details loading ──
const isLoadingDetails = ref(false);
const candidateDetailsCache = new Map<string, {
  reviewerNote: string;
  reasonForJoining: string;
  studentProfile: any;
  incidentCount: number;
  recommendations: any[];
}>();

const preloadCandidateDetails = async (candidate: Candidate) => {
  if (!candidate?.studentId) return null;
  const cached = candidateDetailsCache.get(candidate.studentId);
  if (cached) return cached;

  try {
    const [appRes, student, incidents, recs] = await Promise.all([
      supabase
        .from('candidacy_applications')
        .select('reviewer_note, reason_for_joining')
        .eq('student_id', candidate.studentId)
        .maybeSingle(),
      studentService.getById(candidate.studentId).catch(() => null),
      incidentService.getByStudent(candidate.studentId).catch(() => []),
      recommendationService.getByStudent(candidate.studentId).catch(() => []),
    ]);

    const reviewerNote = candidate.status === 'rejected' ? (appRes.data?.reviewer_note || '') : '';
    const reasonForJoining = appRes.data?.reason_for_joining || '';
    const incidentCount = (incidents || []).filter((i: any) => i.recordType === 'incident').length;
    const recommendations = recs || [];

    if (student && (student as any).profilePhoto) {
      candidate.photo = (student as any).profilePhoto;
      candidate.photoUrl = (student as any).profilePhoto;
    }

    const payload = {
      reviewerNote,
      reasonForJoining,
      studentProfile: student,
      incidentCount,
      recommendations,
    };

    candidateDetailsCache.set(candidate.studentId, payload);
    return payload;
  } catch (err) {
    console.error('Failed to preload candidate details:', err);
    return null;
  }
};

// Fetch rejection reason and other application details when viewing a candidate
const fetchViewingCandidateNote = async (candidate: typeof viewingCandidate.value) => {
  if (!candidate) {
    viewingCandidateNote.value = '';
    viewingCandidateReason.value = '';
    viewingStudentProfile.value = null;
    viewingStudentIncidentCount.value = 0;
    viewingStudentRecommendations.value = [];
    isLoadingDetails.value = false;
    return;
  }

  // 1. Instant cache hit — 0ms
  const cached = candidateDetailsCache.get(candidate.studentId);
  if (cached) {
    viewingCandidateNote.value = cached.reviewerNote;
    viewingCandidateReason.value = cached.reasonForJoining;
    viewingStudentProfile.value = cached.studentProfile;
    viewingStudentIncidentCount.value = cached.incidentCount;
    viewingStudentRecommendations.value = cached.recommendations;
    isLoadingDetails.value = false;
    return;
  }

  // 2. Fetch in parallel with loading state
  isLoadingDetails.value = true;
  const payload = await preloadCandidateDetails(candidate);
  if (payload && viewingCandidate.value?.studentId === candidate.studentId) {
    viewingCandidateNote.value = payload.reviewerNote;
    viewingCandidateReason.value = payload.reasonForJoining;
    viewingStudentProfile.value = payload.studentProfile;
    viewingStudentIncidentCount.value = payload.incidentCount;
    viewingStudentRecommendations.value = payload.recommendations;
  }
  isLoadingDetails.value = false;
};

watch(viewingCandidate, fetchViewingCandidateNote);

// Background preload candidate details when user expands a candidate row
watch(expandedCandidate, (newId) => {
  if (newId) {
    const cand = props.candidates.find(c => c.id === newId);
    if (cand) preloadCandidateDetails(cand);
  }
});

// Background preload candidate details when candidates change or load
watch(() => props.candidates, (candList) => {
  if (candList && candList.length > 0) {
    candList.slice(0, 10).forEach(c => preloadCandidateDetails(c));
  }
}, { immediate: true });




const currentElectionPhase = ref<string>('No Active Election');
const isCandidacyPhase = computed(() => currentElectionPhase.value === 'Filing of Candidacy');

const loadPhase = async () => {
  currentElectionPhase.value = await electionService.getCurrentPhase(true);
};

onMounted(() => {
  loadForwardedIds();
  loadPhase();
  window.addEventListener('candidatesUpdated', loadForwardedIds);
  window.addEventListener('ballotSetupChanged', loadPhase);
});
onUnmounted(() => {
  window.removeEventListener('candidatesUpdated', loadForwardedIds);
  window.removeEventListener('ballotSetupChanged', loadPhase);
});

const positions = ['President', 'Vice President for Religious Affairs', 'Vice President for Social Affairs', 'Vice President for Records', 'Vice President for Business and Finance', 'Executive Director for Sports', 'Executive Director for Literature, Music and Arts', 'Executive Director of Publication'];

const isMainAdmin = computed(() => props.userRole === 'admin');
const isPrincipal = computed(() => props.userRole === 'principal');
const isTeacher = computed(() => props.userRole === 'teacher');

const getApprovalStage = (candidate: Candidate): ApprovalStage => {
  if (candidate.status === 'approved') return 'approved';
  if (candidate.status === 'rejected') return 'rejected';
  // If candidacy_application is already 'approved' (forwarded to president)
  if (forwardedToPresidentIds.value.has(candidate.id)) {
    // Independent candidates do not have a party president.
    // If they got stuck in this state, revert to pending-admin so admin can fully approve them.
    if (candidate.partyAffiliation === 'Independent' || !candidate.partyAffiliation) {
      return 'pending-admin';
    }
    return 'waiting-president';
  }
  return 'pending-admin';
};

const getStageInfo = (stage: ApprovalStage) => {
  switch (stage) {
    case 'pending-admin':
      return {
        label: 'Awaiting CeSA Admin Approval',
        shortLabel: 'Pending',
        color: 'bg-amber-50 text-amber-700 border-amber-200',
        bgGradient: 'from-amber-500 to-amber-600',
        icon: Clock,
        yourTurn: props.userRole === 'admin',
      };
    case 'waiting-president':
      return {
        label: 'Waiting for President Approval',
        shortLabel: 'Waiting for President',
        color: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        bgGradient: 'from-[#003399] to-[#0055CC]',
        icon: Clock,
        yourTurn: false,
      };
    case 'approved':
      return {
        label: 'Fully Approved - Ready for Ballot',
        shortLabel: 'Approved',
        color: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        bgGradient: 'from-emerald-500 to-emerald-600',
        icon: CheckCircle2,
        yourTurn: false,
      };
    case 'rejected':
      return {
        label: 'Application Rejected',
        shortLabel: 'Rejected',
        color: 'bg-red-50 text-red-600 border-red-200',
        bgGradient: 'from-red-500 to-red-600',
        icon: XCircle,
        yourTurn: false,
      };
  }
};

// Check if current user can approve this candidate (only allowed during Filing of Candidacy)
const canApprove = (candidate: Candidate): boolean => {
  if (!isCandidacyPhase.value) return false;
  const stage = getApprovalStage(candidate);
  if (stage !== 'pending-admin') return false;
  return props.userRole === 'admin';
};

// Get role display name
const getRoleDisplayName = (role?: string) => {
  switch (role) {
    case 'admin': return 'CeSA Admin';
    case 'teacher': return 'Teacher';
    case 'principal': return 'Principal';
    default: return role || '';
  }
};

// Show success notification
const showSuccessNotification = (message: string) => {
  successMessage.value = message;
  showSuccess.value = true;
  setTimeout(() => showSuccess.value = false, 3000);
};

// Handle approve — CeSA admin final approval
const handleApprove = async (candidate: Candidate) => {
  const phase = await electionService.getCurrentPhase(true);
  currentElectionPhase.value = phase;
  if (phase !== 'Filing of Candidacy') {
    alert(`Cannot approve candidate. Candidate applications can only be accepted and approved during the "Filing of Candidacy" phase.\n\nApprovals are locked during Voting and Result phases.\nCurrent phase: "${phase}".`);
    return;
  }

  const history = candidate.approvalHistory || [];
  const newHistoryEntry: ApprovalHistoryEntry = {
    role: getRoleDisplayName(props.userRole),
    approver: props.userName,
    action: 'approved',
    timestamp: new Date().toISOString(),
  };

  const isPresident = candidate.position === 'President';

  try {
    if (isPresident) {
      // Presidential candidate: fully approved → on ballot, party approved
      await candidateService.updateCandidateStatus(candidate.id, 'approved');
      await Promise.allSettled([
        candidateService.updateApplicationStatus(candidate.id, 'approved', props.userName || 'CeSA Admin'),
        candidateService.updateApplicationStatusByStudentId(candidate.studentId, 'approved', props.userName || 'CeSA Admin'),
      ]);
      try {
        const { partyService } = await import('../services/partyService');
        const party = await partyService.getPartyByCreator(candidate.studentId);
        if (party && party.status === 'pending') {
          await partyService.updatePartyStatus(party.id, 'approved', props.userName || 'CeSA Admin');
          await partyService.addMember(party.id, candidate.studentId);
        }
      } catch (pe) { console.error('Failed to approve party:', pe); }

      const updatedCandidates = props.candidates.map(c =>
        c.id === candidate.id
          ? { ...c, approvalHistory: [...history, newHistoryEntry], status: 'approved' as const }
          : c
      );
      emit('update:candidates', updatedCandidates);
      activityLogService.log(
        props.userName || 'CeSA Admin',
        props.userRole || 'admin',
        'APPROVE_CANDIDATE',
        `Approved presidential candidate ${candidate.fullName} (${candidate.partyAffiliation || 'Independent'}) for ${candidate.position}`
      );
      showSuccessNotification('Presidential candidate approved! Their party is now active and on the ballot.');

      // Send approved result notification to the student
      if (candidate.email) {
        emailService.sendCandidacyResult(
          candidate.email,
          candidate.fullName,
          candidate.position,
          candidate.partyAffiliation || 'Independent',
          'approved',
          props.userName || 'CeSA Election Committee'
        ).catch(e => console.error('Failed to send candidacy result email:', e));
      }

      // In-app notification to candidate
      try {
        await notificationService.create({
          id: `notif_${Date.now()}_app`,
          recipientType: 'student',
          recipientId: candidate.studentId,
          title: 'Candidacy Application Approved! 🎉',
          message: `Congratulations! Your presidential application (${candidate.partyAffiliation || 'Independent'}) has been approved. You are now officially on the ballot.`,
          isRead: false,
          notificationType: 'candidacy',
          relatedId: candidate.id
        });
      } catch (ne) { console.error('Failed to create in-app notification:', ne); }

    } else {
      if (candidate.partyAffiliation === 'Independent' || !candidate.partyAffiliation) {
        // Independent candidate: fully approve them immediately
        await candidateService.updateCandidateStatus(candidate.id, 'approved');
        await Promise.allSettled([
          candidateService.updateApplicationStatus(
            candidate.id, 'approved', props.userName || 'CeSA Admin'
          ),
          candidateService.updateApplicationStatusByStudentId(
            candidate.studentId, 'approved', props.userName || 'CeSA Admin'
          ),
        ]);
        candidateDetailsCache.delete(candidate.studentId);
        const updatedCandidates = props.candidates.map(c =>
          c.id === candidate.id
            ? { ...c, approvalHistory: [...history, newHistoryEntry], status: 'approved' as const }
            : c
        );
        emit('update:candidates', updatedCandidates);
        activityLogService.log(
          props.userName || 'CeSA Admin',
          props.userRole || 'admin',
          'APPROVE_CANDIDATE',
          `Approved independent candidate ${candidate.fullName} for ${candidate.position}`
        );
        showSuccessNotification('Independent candidate fully approved! They are now on the ballot.');

        // Send approved result notification to independent candidate
        if (candidate.email) {
          emailService.sendCandidacyResult(
            candidate.email,
            candidate.fullName,
            candidate.position,
            candidate.partyAffiliation || 'Independent',
            'approved',
            props.userName || 'CeSA Election Committee'
          ).catch(e => console.error('Failed to send candidacy result email:', e));
        }

        // In-app notification to independent candidate
        try {
          await notificationService.create({
            id: `notif_${Date.now()}_ind_app`,
            recipientType: 'student',
            recipientId: candidate.studentId,
            title: 'Candidacy Application Approved! 🎉',
            message: `Congratulations! Your independent candidacy for ${candidate.position} has been approved. You are now officially on the ballot.`,
            isRead: false,
            notificationType: 'candidacy',
            relatedId: candidate.id
          });
        } catch (ne) { console.error('Failed to create in-app notification:', ne); }
      } else {
        // Non-president, party member: only forward to party president
        // Update candidacy_application to 'approved' — no candidates table change needed
        await Promise.allSettled([
          candidateService.updateApplicationStatus(
            candidate.id, 'approved', props.userName || 'CeSA Admin'
          ),
          candidateService.updateApplicationStatusByStudentId(
            candidate.studentId, 'approved', props.userName || 'CeSA Admin'
          ),
        ]);
        candidateDetailsCache.delete(candidate.studentId);
        // Mark locally as forwarded
        forwardedToPresidentIds.value = new Set([...forwardedToPresidentIds.value, candidate.id]);
        const updatedCandidates = props.candidates.map(c =>
          c.id === candidate.id ? { ...c } : c
        );
        emit('update:candidates', updatedCandidates);
        activityLogService.log(
          props.userName || 'CeSA Admin',
          props.userRole || 'admin',
          'APPROVE_CANDIDATE',
          `Approved and forwarded candidate ${candidate.fullName} (${candidate.partyAffiliation || 'Party'}) for ${candidate.position} to party president`
        );
        showSuccessNotification('Application forwarded to party president for final approval.');

        // Alert party president via in-app notification and email
        if (candidate.partyAffiliation) {
          try {
            const { partyService } = await import('../services/partyService');
            const party = await partyService.getPartyByName(candidate.partyAffiliation);
            if (party && party.creatorStudentId) {
              // 1. In-App notification for the party president's bell
              await notificationService.create({
                id: `notif_${Date.now()}_party_fwd`,
                recipientType: 'student',
                recipientId: party.creatorStudentId,
                title: 'Party Application Ready for Review',
                message: `${candidate.fullName} has applied to run for ${candidate.position} in ${party.partyName} and has been approved by admin. Please review and accept them in Pre-Election.`,
                isRead: false,
                notificationType: 'party_application',
                relatedId: candidate.id,
              });

              // 2. Email alert to the party president
              const { studentService } = await import('../services/studentService');
              const president = await studentService.getById(party.creatorStudentId);
              if (president?.email) {
                emailService.sendPartyApplicationAlert(
                  president.email,
                  president.fullName,
                  party.partyName,
                  candidate.fullName,
                  candidate.position,
                  candidate.gradeLevel
                ).catch(err => console.error('Failed to email party president on admin forward:', err));
              }
            }
          } catch (err) {
            console.error('Failed to alert party president of verified candidate:', err);
          }
        }
      }
    }

    window.dispatchEvent(new Event('candidatesUpdated'));
  } catch (error) {
    console.error('Failed to approve candidate:', error);
    showSuccessNotification('Failed to approve candidate. Please try again.');
  }
};

// Handle reject
const handleReject = async (candidate: Candidate) => {
  const phase = await electionService.getCurrentPhase(true);
  currentElectionPhase.value = phase;
  if (phase !== 'Filing of Candidacy') {
    alert(`Cannot reject candidate. Candidate applications can only be modified during the "Filing of Candidacy" phase.\n\nCurrent phase: "${phase}".`);
    showRejectModal.value = null;
    rejectComment.value = '';
    return;
  }

  const history = candidate.approvalHistory || [];
  const newHistoryEntry: ApprovalHistoryEntry = {
    role: getRoleDisplayName(props.userRole),
    approver: props.userName,
    action: 'rejected',
    timestamp: new Date().toISOString(),
    comments: rejectComment.value,
  };

  let updatedCandidates = props.candidates.map(c =>
    c.id === candidate.id
      ? { ...c, approvalHistory: [...history, newHistoryEntry], status: 'rejected' as const }
      : c
  );

  try {
    await candidateService.updateCandidateStatus(candidate.id, 'rejected');
    // Update candidacy_application by both id and student_id to ensure the reason is always saved
    const reason = rejectComment.value.trim() || undefined;
    await Promise.allSettled([
      candidateService.updateApplicationStatus(candidate.id, 'rejected', props.userName, reason),
      candidateService.updateApplicationStatusByStudentId(candidate.studentId, 'rejected', props.userName, reason),
    ]);
    candidateDetailsCache.delete(candidate.studentId);

    // Send candidacy rejection notification to student
    if (candidate.email) {
      emailService.sendCandidacyResult(
        candidate.email,
        candidate.fullName,
        candidate.position,
        candidate.partyAffiliation || 'Independent',
        'rejected',
        props.userName || 'CeSA Election Committee',
        reason
      ).catch(e => console.error('Failed to send rejection result email:', e));
    }

    // In-app notification
    try {
      await notificationService.create({
        id: `notif_${Date.now()}_rej`,
        recipientType: 'student',
        recipientId: candidate.studentId,
        title: 'Candidacy Application Status: Declined',
        message: `Your candidacy application for ${candidate.position} was not approved.${reason ? ` Reason: "${reason}"` : ''}`,
        isRead: false,
        notificationType: 'candidacy',
        relatedId: candidate.id
      });
    } catch (ne) { console.error('Failed to create in-app notification:', ne); }

    if (candidate.position === 'President' && candidate.partyAffiliation) {
      const deletedParty = candidate.partyAffiliation;
      const { data: partyData } = await supabase
        .from('parties')
        .select('id')
        .eq('party_name', deletedParty)
        .maybeSingle();

      if (partyData) {
        await supabase.from('party_members').delete().eq('party_id', partyData.id);
        await supabase.from('parties').delete().eq('id', partyData.id);
      }
      
      // Delete other candidates applications under this party so they can re-apply
      await supabase.from('candidacy_applications').delete().eq('party_affiliation', deletedParty).neq('student_id', candidate.studentId);
      await supabase.from('candidates').delete().eq('party_affiliation', deletedParty).neq('student_id', candidate.studentId);
      
      // Update the UI state to remove the other deleted candidates
      updatedCandidates = updatedCandidates.filter(c => c.studentId === candidate.studentId || c.partyAffiliation !== deletedParty);
      
      window.dispatchEvent(new Event('partyApplicationsUpdated'));
    }

    emit('update:candidates', updatedCandidates);
    activityLogService.log(
      props.userName || 'CeSA Admin',
      props.userRole || 'admin',
      'REJECT_CANDIDATE',
      `Rejected candidate ${candidate.fullName} for ${candidate.position}${reason ? ` — Reason: "${reason}"` : ''}${candidate.position === 'President' && candidate.partyAffiliation ? ` (party "${candidate.partyAffiliation}" removed)` : ''}`
    );
    window.dispatchEvent(new Event('candidatesUpdated'));
    showRejectModal.value = null;
    rejectComment.value = '';
    showSuccessNotification(
      candidate.position === 'President' && candidate.partyAffiliation
        ? 'Application rejected. The party they created and its members have been removed.'
        : 'Application rejected'
    );
  } catch (error) {
    console.error('Failed to reject candidate:', error);
  }
};

// Handle delete candidate (admin only)
const handleDeleteCandidate = async (id: string) => {
  if (!await (window as any).$confirm('Are you sure you want to delete this candidate? This action cannot be undone.')) return;

  const candidateToDelete = props.candidates.find(c => c.id === id);
  let updatedCandidates = props.candidates.filter(c => c.id !== id);

  try {
    if (candidateToDelete?.position === 'President') {
      const deletedParty = candidateToDelete.partyAffiliation;
      if (deletedParty) {
        // Find the party record first
        const { data: partyData } = await supabase
          .from('parties')
          .select('id')
          .eq('party_name', deletedParty)
          .maybeSingle();

        // Remove all party members' candidates from UI state
        updatedCandidates = updatedCandidates.filter(c => c.partyAffiliation !== deletedParty);
        
        // Cascade: delete party, members, applications from Supabase
        if (partyData) {
          await supabase.from('party_members').delete().eq('party_id', partyData.id);
          await supabase.from('parties').delete().eq('id', partyData.id);
        }
        await supabase.from('candidacy_applications').delete().eq('party_affiliation', deletedParty);
        await supabase.from('candidates').delete().eq('party_affiliation', deletedParty);
        window.dispatchEvent(new Event('partyApplicationsUpdated'));
      }
    } else if (candidateToDelete) {
      // Non-presidential: remove their candidacy application and party membership
      await supabase.from('candidacy_applications').delete().eq('student_id', candidateToDelete.studentId);
      
      // We need to find their party_id to delete from party_members correctly
      const { data: memberData } = await supabase
        .from('party_members')
        .select('party_id')
        .eq('student_id', candidateToDelete.studentId)
        .maybeSingle();
      if (memberData) {
        await supabase.from('party_members').delete().eq('party_id', memberData.party_id).eq('student_id', candidateToDelete.studentId);
      }
    }

    await candidateService.deleteCandidate(id);
    if (candidateToDelete) {
      activityLogService.log(
        props.userName || 'CeSA Admin',
        props.userRole || 'admin',
        'DELETE_CANDIDATE',
        `Deleted candidate ${candidateToDelete.fullName} (${candidateToDelete.position}, ${candidateToDelete.partyAffiliation || 'Independent'})${candidateToDelete.position === 'President' && candidateToDelete.partyAffiliation ? ` and associated party "${candidateToDelete.partyAffiliation}"` : ''}`
      );
    }
    emit('update:candidates', updatedCandidates);
    window.dispatchEvent(new Event('candidatesUpdated'));
    showSuccessNotification(
      candidateToDelete?.position === 'President'
        ? 'Presidential candidate and their entire party have been deleted.'
        : 'Candidate deleted successfully. Student can now reapply.'
    );
  } catch (error) {
    console.error('Failed to delete candidate:', error);
    showSuccessNotification('Failed to delete candidate. Please try again.');
  }
};

// Normalize party affiliation: null/undefined/empty/'Independent' all become 'Independent'
const normalizeParty = (p?: string) =>
  (!p || p.trim().toLowerCase() === 'independent') ? 'Independent' : p.trim();

// Filter and Sort candidates
const filteredCandidates = computed(() => {
  return props.candidates.filter(candidate => {
    const matchesSearch = 
      candidate.fullName.toLowerCase().includes(searchQuery.value.toLowerCase()) ||
      candidate.studentId.toLowerCase().includes(searchQuery.value.toLowerCase()) ||
      candidate.position.toLowerCase().includes(searchQuery.value.toLowerCase());
    
    const matchesPosition = filterPosition.value === 'all' || candidate.position === filterPosition.value;
    const matchesStage = filterStage.value === 'all' || getApprovalStage(candidate) === filterStage.value;
    
    return matchesSearch && matchesPosition && matchesStage;
  }).sort((a, b) => {
    // 1. Sort by Party — Independents always go to the end
    const partyA = normalizeParty(a.partyAffiliation);
    const partyB = normalizeParty(b.partyAffiliation);
    // Push 'Independent' after all named parties
    const sortKeyA = partyA === 'Independent' ? 'ZZZ_Independent' : partyA;
    const sortKeyB = partyB === 'Independent' ? 'ZZZ_Independent' : partyB;
    const partyCompare = sortKeyA.localeCompare(sortKeyB);
    if (partyCompare !== 0) return partyCompare;

    // 2. Sort by Position order (President at top)
    const posA = positions.indexOf(a.position);
    const posB = positions.indexOf(b.position);
    const orderA = posA === -1 ? 999 : posA;
    const orderB = posB === -1 ? 999 : posB;
    
    return orderA - orderB;
  });
});

// Group candidates by Party
const groupedCandidatesByParty = computed(() => {
  const groups: Record<string, Candidate[]> = {};
  filteredCandidates.value.forEach(candidate => {
    // Use the same normalizer so null/undefined/'Independent' all land in the same bucket
    const party = normalizeParty(candidate.partyAffiliation);
    if (!groups[party]) {
      groups[party] = [];
    }
    groups[party].push(candidate);
  });
  return groups;
});

const expandedParties = ref<Record<string, boolean>>({});
const toggleParty = (party: string) => {
  expandedParties.value[party] = !expandedParties.value[party];
};
const isPartyExpanded = (party: string) => {
  return !!expandedParties.value[party]; // false by default
};

// Count candidates by stage
const stageCounts = computed(() => ({
  'pending-admin': props.candidates.filter(c => getApprovalStage(c) === 'pending-admin').length,
  'approved': props.candidates.filter(c => getApprovalStage(c) === 'approved').length,
  'rejected': props.candidates.filter(c => getApprovalStage(c) === 'rejected').length,
}));

const pendingCount = computed(() => {
  switch (props.userRole) {
    case 'teacher':
      return stageCounts.value['pending-admin'];
    case 'admin':
      return stageCounts.value['pending-admin'];
    case 'principal':
      return 0; // Principal is read-only
    default:
      return 0;
  }
});
</script>

<template>
  <div class="cm-root">
    <!-- 30% Opacity School Seal Watermark matching LandingPage -->
    <div class="cm-watermark-sticky" aria-hidden="true">
      <div class="cm-watermark-frame">
        <img :src="mmaLogo" alt="" />
      </div>
    </div>

    <!-- ── Success Toast ── -->
    <div v-if="showSuccess" class="cm-toast" role="status">
      <CheckCircle2 class="cm-toast-ico" aria-hidden="true" />
      <span>{{ successMessage }}</span>
    </div>

    <div class="cm-inner">
      <!-- Role notice banner if non-admin -->
      <div v-if="isPrincipal || isTeacher" class="cm-alert cm-alert--amber" role="status">
        <span class="cm-alert-ico cm-alert-ico--amber" aria-hidden="true"><AlertCircle /></span>
        <div>
          <p class="cm-alert-title">{{ isPrincipal ? 'View-Only Access' : 'Teacher Recommendations Mode' }}</p>
          <p class="cm-alert-desc">{{ isPrincipal ? 'View-only access to all candidate applications' : 'Review applications as ' + getRoleDisplayName(userRole) }}</p>
        </div>
      </div>

      <!-- Phase notice when approvals are locked -->
      <div v-if="!isCandidacyPhase" class="cm-alert cm-alert--amber" role="status">
        <span class="cm-alert-ico cm-alert-ico--amber" aria-hidden="true"><Clock /></span>
        <div>
          <p class="cm-alert-title">Application Approvals Locked</p>
          <p class="cm-alert-desc">
            Candidate applications can only be accepted and approved during the <strong>Filing of Candidacy</strong> phase.
            Approvals are disabled during Voting and Result phases (Current phase: <strong>{{ currentElectionPhase }}</strong>).
          </p>
        </div>
      </div>

      <!-- Executive Header & Quick-Filter Pills -->
      <section class="cm-header-card" aria-labelledby="cm-heading">
        <div class="cm-header-top">
          <div class="cm-header-left">
            <span class="ico ico--gold" aria-hidden="true"><Award /></span>
            <div class="min-w-0">
              <h1 id="cm-heading">Candidate Management</h1>
              <p class="cm-sub">Review candidacy applications, verify eligibility, and oversee party rosters</p>
            </div>
          </div>

          <!-- Status Quick-Filter Pills -->
          <div v-if="isMainAdmin" class="cm-filter-pills" role="group" aria-label="Filter by approval status">
            <button
              type="button"
              @click="filterStage = 'all'"
              :class="['cm-pill', filterStage === 'all' ? 'cm-pill--brand-active' : 'cm-pill--neutral']"
            >
              <Users aria-hidden="true" />
              <span>All</span>
              <b>({{ candidates.length }})</b>
            </button>
            <button
              type="button"
              @click="filterStage = 'pending-admin'"
              :class="['cm-pill', filterStage === 'pending-admin' ? 'cm-pill--amber-active' : 'cm-pill--amber']"
            >
              <Clock aria-hidden="true" />
              <span>Pending</span>
              <b>({{ stageCounts['pending-admin'] }})</b>
            </button>
            <button
              type="button"
              @click="filterStage = 'approved'"
              :class="['cm-pill', filterStage === 'approved' ? 'cm-pill--green-active' : 'cm-pill--green']"
            >
              <CheckCircle2 aria-hidden="true" />
              <span>Approved</span>
              <b>({{ stageCounts['approved'] }})</b>
            </button>
            <button
              type="button"
              @click="filterStage = 'rejected'"
              :class="['cm-pill', filterStage === 'rejected' ? 'cm-pill--red-active' : 'cm-pill--red']"
            >
              <XCircle aria-hidden="true" />
              <span>Rejected</span>
              <b>({{ stageCounts['rejected'] }})</b>
            </button>
          </div>
        </div>

        <!-- Search & Position Filter Toolbar -->
        <div class="cm-toolbar">
          <div class="cm-search-wrap">
            <Search class="cm-search-ico" aria-hidden="true" />
            <input
              type="text"
              placeholder="Search by name, ID, or position…"
              v-model="searchQuery"
              class="cm-search-input"
              aria-label="Search candidates"
            />
          </div>

          <!-- Position Dropdown -->
          <div class="cm-dropdown-wrap">
            <button
              type="button"
              @click="positionDropdownOpen = !positionDropdownOpen"
              :class="['cm-dropdown-btn', { 'cm-dropdown-btn--open': positionDropdownOpen, 'cm-dropdown-btn--filtered': filterPosition !== 'all' }]"
            >
              <span class="cm-dropdown-btn-left">
                <Filter class="cm-dropdown-ico" aria-hidden="true" />
                <span class="cm-dropdown-label">
                  {{ filterPosition === 'all' ? 'All Positions' : filterPosition }}
                </span>
              </span>
              <span class="cm-dropdown-btn-right">
                <span
                  v-if="filterPosition !== 'all'"
                  @click.stop="filterPosition = 'all'"
                  class="cm-clear-filter"
                  title="Clear filter"
                >
                  <X aria-hidden="true" />
                </span>
                <ChevronDown
                  class="cm-chevron"
                  :class="{ 'cm-chevron--rot': positionDropdownOpen }"
                  aria-hidden="true"
                />
              </span>
            </button>

            <transition
              enter-active-class="transition-all duration-200 ease-out origin-top"
              enter-from-class="opacity-0 scale-y-95 -translate-y-1"
              enter-to-class="opacity-100 scale-y-100 translate-y-0"
              leave-active-class="transition-all duration-150 ease-in origin-top"
              leave-from-class="opacity-100 scale-y-100 translate-y-0"
              leave-to-class="opacity-0 scale-y-95 -translate-y-1"
            >
              <div v-if="positionDropdownOpen" class="cm-dropdown-menu">
                <button
                  type="button"
                  @click="filterPosition = 'all'; positionDropdownOpen = false"
                  :class="['cm-dropdown-item', { 'cm-dropdown-item--active': filterPosition === 'all' }]"
                >
                  <span>All Positions</span>
                  <CheckCircle2 v-if="filterPosition === 'all'" class="cm-check-ico" aria-hidden="true" />
                </button>
                <button
                  v-for="p in positions"
                  :key="p"
                  type="button"
                  @click="filterPosition = p; positionDropdownOpen = false"
                  :class="['cm-dropdown-item', { 'cm-dropdown-item--active': filterPosition === p }]"
                >
                  <span>{{ p }}</span>
                  <CheckCircle2 v-if="filterPosition === p" class="cm-check-ico" aria-hidden="true" />
                </button>
              </div>
            </transition>
            <div v-if="positionDropdownOpen" @click="positionDropdownOpen = false" class="cm-dropdown-backdrop"></div>
          </div>
        </div>
      </section>

      <!-- ── Empty State ── -->
      <div v-if="filteredCandidates.length === 0" class="cm-empty-card">
        <div class="cm-empty-ico" aria-hidden="true">
          <Award />
        </div>
        <h3>No Candidates Found</h3>
        <p>
          {{ searchQuery || filterPosition !== 'all' || filterStage !== 'all'
            ? 'Try adjusting your filters or search query.'
            : 'Candidate applications will appear here once students apply.' }}
        </p>
      </div>

      <!-- ── Party Groups ── -->
      <div v-else class="cm-groups">
        <section
          v-for="(partyCandidates, party) in groupedCandidatesByParty"
          :key="party"
          :class="['cm-party-card', { 'cm-party-card--indep': party === 'Independent' }]"
        >
          <!-- Party Header Row -->
          <div
            @click="toggleParty(party)"
            :class="['cm-party-head', { 'cm-party-head--indep': party === 'Independent' }]"
          >
            <span :class="['cm-party-ico', party === 'Independent' ? 'cm-party-ico--gold' : 'cm-party-ico--blue']" aria-hidden="true">
              <User v-if="party === 'Independent'" />
              <Users v-else />
            </span>

            <div class="cm-party-meta">
              <div class="cm-party-title-row">
                <span :class="['cm-party-name', { 'cm-party-name--indep': party === 'Independent' }]">{{ party }}</span>
                <span
                  v-if="filterStage === 'pending-admin' && partyCandidates.some(c => getApprovalStage(c) === 'pending-admin')"
                  class="cm-mini-badge cm-mini-badge--amber"
                >
                  <Clock aria-hidden="true" />
                  <span>Pending</span>
                </span>
                <span
                  v-else-if="filterStage === 'approved' && partyCandidates.length > 0 && partyCandidates.every(c => getApprovalStage(c) === 'approved')"
                  class="cm-mini-badge cm-mini-badge--green"
                >
                  <CheckCircle2 aria-hidden="true" />
                  <span>Approved</span>
                </span>
              </div>

              <div class="cm-party-sub">
                <span>{{ partyCandidates.length }} candidate{{ partyCandidates.length !== 1 ? 's' : '' }}</span>
                <span class="cm-dots" aria-hidden="true">
                  <span
                    v-for="c in partyCandidates"
                    :key="c.id"
                    :title="c.fullName + ' — ' + getStageInfo(getApprovalStage(c)).shortLabel"
                    :class="['cm-dot', `cm-dot--${getApprovalStage(c)}`]"
                  ></span>
                </span>
              </div>
            </div>

            <ChevronDown
              class="cm-chevron"
              :class="{ 'cm-chevron--rot': isPartyExpanded(party) }"
              aria-hidden="true"
            />
          </div>

          <!-- ── Candidate Rows (collapsible) ── -->
          <div
            class="cm-collapse"
            :style="{ gridTemplateRows: isPartyExpanded(party) ? '1fr' : '0fr', opacity: isPartyExpanded(party) ? 1 : 0 }"
          >
            <div class="cm-collapse-inner">
              <div :class="['cm-cand-list', { 'cm-cand-list--indep': party === 'Independent' }]">
                <div
                  v-for="candidate in partyCandidates"
                  :key="candidate.id"
                  :class="['cm-cand-item', { 'cm-cand-item--open': expandedCandidate === candidate.id }]"
                >
                  <!-- Candidate Summary Row -->
                  <div
                    @click="expandedCandidate = expandedCandidate === candidate.id ? null : candidate.id"
                    class="cm-cand-row"
                  >
                    <!-- Avatar -->
                    <div :class="['cm-avatar', `cm-avatar--${getApprovalStage(candidate)}`]">
                      <img
                        v-if="candidate.photo || candidate.photoUrl"
                        :src="candidate.photo || candidate.photoUrl"
                        :alt="candidate.fullName"
                        @error="(e) => { (e.target as HTMLElement).style.display = 'none' }"
                      />
                      <span v-else>{{ candidate.fullName.split(' ').filter(Boolean).map((n: string) => n[0]).slice(0, 2).join('') }}</span>
                    </div>

                    <!-- Info -->
                    <div class="cm-cand-info">
                      <span class="cm-cand-name">{{ candidate.fullName }}</span>
                      <div class="cm-cand-tags">
                        <span class="cm-tag-grade">{{ candidate.gradeLevel }}</span>
                        <span class="cm-tag-pos">{{ candidate.position }}</span>
                      </div>
                    </div>

                    <!-- Status + toggle -->
                    <div class="cm-cand-right">
                      <span :class="['cm-stage-pill', `cm-stage-pill--${getApprovalStage(candidate)}`]">
                        <component :is="getStageInfo(getApprovalStage(candidate)).icon" class="cm-stage-ico" aria-hidden="true" />
                        <span>{{ getStageInfo(getApprovalStage(candidate)).shortLabel }}</span>
                      </span>
                      <span class="cm-expand-btn" aria-hidden="true">
                        <ChevronDown class="cm-chevron-sm" :class="{ 'cm-chevron--rot': expandedCandidate === candidate.id }" />
                      </span>
                    </div>
                  </div>

                  <!-- Expanded Detail Panel -->
                  <div
                    class="cm-collapse"
                    :style="{ gridTemplateRows: expandedCandidate === candidate.id ? '1fr' : '0fr', opacity: expandedCandidate === candidate.id ? 1 : 0 }"
                  >
                    <div class="cm-collapse-inner">
                      <div class="cm-cand-detail" @click.stop>
                        <div class="cm-detail-divider"></div>

                        <!-- Approval Timeline -->
                        <div v-if="candidate.approvalHistory && candidate.approvalHistory.length > 0" class="cm-history">
                          <p class="cm-history-label">Approval Timeline</p>
                          <div class="cm-history-list">
                            <div
                              v-for="(entry, i) in candidate.approvalHistory"
                              :key="i"
                              :class="['cm-history-row', entry.action === 'approved' ? 'cm-history-row--ok' : 'cm-history-row--no']"
                            >
                              <CheckCircle2 v-if="entry.action === 'approved'" class="cm-history-ico" aria-hidden="true" />
                              <XCircle v-else class="cm-history-ico" aria-hidden="true" />
                              <b>{{ entry.action === 'approved' ? 'Approved' : 'Rejected' }}</b>
                              <span class="cm-history-by">by {{ entry.role }}</span>
                              <span class="cm-history-date">{{ new Date(entry.timestamp).toLocaleDateString() }}</span>
                            </div>
                            <div v-if="candidate.approvalHistory[candidate.approvalHistory.length - 1]?.comments" class="cm-history-comment">
                              "{{ candidate.approvalHistory[candidate.approvalHistory.length - 1].comments }}"
                            </div>
                          </div>
                        </div>

                        <!-- Actions -->
                        <div class="cm-actions">
                          <button
                            type="button"
                            @click="viewingCandidate = candidate"
                            @mouseenter="preloadCandidateDetails(candidate)"
                            @focus="preloadCandidateDetails(candidate)"
                            class="cm-btn cm-btn--brand"
                          >
                            <Eye aria-hidden="true" />
                            <span>View Details</span>
                          </button>

                          <template v-if="canApprove(candidate) && !isPrincipal">
                            <button
                              type="button"
                              @click="handleApprove(candidate)"
                              class="cm-btn cm-btn--approve"
                            >
                              <CheckCircle2 aria-hidden="true" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              @click="showRejectModal = candidate.id"
                              class="cm-btn cm-btn--reject"
                            >
                              <XCircle aria-hidden="true" />
                              <span>Reject</span>
                            </button>
                          </template>

                          <span
                            v-else-if="getApprovalStage(candidate) === 'pending-admin' && !isCandidacyPhase && isMainAdmin"
                            class="cm-locked-pill"
                            title="Candidate approvals are locked outside Filing of Candidacy phase"
                          >
                            <Clock aria-hidden="true" />
                            <span>Approvals Locked ({{ currentElectionPhase }})</span>
                          </span>

                          <button
                            v-if="isMainAdmin"
                            type="button"
                            @click="handleDeleteCandidate(candidate.id)"
                            class="cm-del-btn"
                            title="Delete Candidate"
                            aria-label="Delete Candidate"
                          >
                            <Trash2 aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>

    <!-- ══════════════════════════════════════════
         View Candidate Modal
    ══════════════════════════════════════════ -->
    <BaseModal :open="!!viewingCandidate" @update:open="!$event && (viewingCandidate = null)" maxWidth="3xl" :maxHeight="true">
      <template #header>
        <div class="cm-modal-head">
          <div class="cm-modal-head-left">
            <span class="cm-modal-head-ico" aria-hidden="true"><Award /></span>
            <h2>Candidate Details</h2>
          </div>
          <button type="button" @click="viewingCandidate = null" aria-label="Close modal" class="cm-modal-close">
            <X aria-hidden="true" />
          </button>
        </div>
      </template>

      <div v-if="viewingCandidate" class="cm-modal-body">
        <!-- Profile header -->
        <div class="cm-profile-top">
          <div class="cm-profile-avatar-wrap">
            <ImageWithFallback
              v-if="viewingCandidate.photo || viewingCandidate.photoUrl"
              :src="viewingCandidate.photo || viewingCandidate.photoUrl"
              :alt="viewingCandidate.fullName"
              class="cm-profile-photo"
            />
            <div v-else :class="['cm-profile-fallback', `cm-avatar--${getApprovalStage(viewingCandidate)}`]">
              {{ viewingCandidate.fullName.split(' ').map(n => n[0]).slice(0, 2).join('') }}
            </div>
          </div>

          <div class="cm-profile-info">
            <div class="cm-profile-name-row">
              <div>
                <h3>{{ viewingCandidate.fullName }}</h3>
                <p class="cm-profile-pos">{{ viewingCandidate.position }}</p>
              </div>
              <span :class="['cm-stage-pill cm-stage-pill--lg', `cm-stage-pill--${getApprovalStage(viewingCandidate)}`]">
                <component :is="getStageInfo(getApprovalStage(viewingCandidate)).icon" class="cm-stage-ico" aria-hidden="true" />
                <span>{{ getStageInfo(getApprovalStage(viewingCandidate)).label }}</span>
              </span>
            </div>

            <div class="cm-profile-grid">
              <div><span class="cm-kv-k">Student ID</span><b class="cm-kv-v">#{{ viewingCandidate.studentId || viewingStudentProfile?.studentId }}</b></div>
              <div v-if="viewingCandidate.lrn"><span class="cm-kv-k">LRN</span><b class="cm-kv-v">{{ viewingCandidate.lrn }}</b></div>
              <div><span class="cm-kv-k">Grade Level</span><b class="cm-kv-v">{{ viewingCandidate.gradeLevel }}</b></div>
              <div v-if="viewingCandidate.age"><span class="cm-kv-k">Age</span><b class="cm-kv-v">{{ viewingCandidate.age }}</b></div>
              <div><span class="cm-kv-k">Party</span><b class="cm-kv-v">{{ viewingCandidate.partyAffiliation || 'Independent' }}</b></div>
              <div><span class="cm-kv-k">Email</span><b class="cm-kv-v cm-kv-break">{{ viewingCandidate.email || viewingStudentProfile?.email || 'N/A' }}</b></div>
              <div v-if="viewingCandidate.religion"><span class="cm-kv-k">Religion</span><b class="cm-kv-v">{{ viewingCandidate.religion }}</b></div>
              <div v-if="viewingCandidate.isTransferee !== undefined"><span class="cm-kv-k">Transferee</span><b class="cm-kv-v">{{ viewingCandidate.isTransferee ? 'Yes' : 'No' }}</b></div>
              <div><span class="cm-kv-k">Applied</span><b class="cm-kv-v">{{ new Date(viewingCandidate.applicationDate).toLocaleDateString() }}</b></div>
            </div>
          </div>
        </div>

        <!-- Eligibility Checklist Skeleton while loading -->
        <div v-if="isLoadingDetails && !viewingStudentProfile" class="cm-modal-sec">
          <p class="cm-sec-title cm-loading-title">
            <span class="cm-mini-spin" aria-hidden="true"></span>
            Loading Eligibility Checks...
          </p>
          <div class="cm-skel-list">
            <div class="cm-skel-row" v-for="n in 3" :key="n">
              <span class="cm-skel-dot"></span>
              <span class="cm-skel-bar"></span>
            </div>
          </div>
        </div>

        <!-- Eligibility Checklist -->
        <div v-else-if="viewingStudentProfile" class="cm-modal-sec">
          <p class="cm-sec-title">
            <CheckCheck aria-hidden="true" /> Eligibility Checklist
          </p>
          <div class="cm-check-list">
            <div
              v-for="(check, i) in eligibilityChecks"
              :key="i"
              :class="['cm-check-row', check.met ? 'cm-check-row--ok' : 'cm-check-row--no']"
            >
              <CheckCircle2 v-if="check.met" class="cm-check-row-ico" aria-hidden="true" />
              <XCircle v-else class="cm-check-row-ico" aria-hidden="true" />
              <span>{{ check.label }}</span>
            </div>
          </div>
        </div>

        <!-- Platform / Contribution -->
        <div class="cm-modal-sec">
          <p class="cm-sec-title">
            {{ viewingCandidate.contributionStatement ? 'Contribution Statement' : 'Campaign Platform' }}
          </p>
          <div class="cm-prose-box">
            {{ viewingCandidate.contributionStatement || viewingCandidate.platform }}
          </div>
        </div>

        <!-- Reason for applying -->
        <div v-if="viewingCandidate.reasonForApplying" class="cm-modal-sec">
          <p class="cm-sec-title">Reason for Applying</p>
          <div class="cm-prose-box">
            {{ viewingCandidate.reasonForApplying }}
          </div>
        </div>

        <!-- 3 things for MMA -->
        <div v-if="viewingCandidateReason" class="cm-modal-sec">
          <p class="cm-sec-title">Three Things CeSA Can Do for MMA</p>
          <div class="cm-prose-box">
            {{ formattedCandidateReason }}
          </div>
        </div>

        <!-- Rejection Reason -->
        <div v-if="viewingCandidate.status === 'rejected'" class="cm-reject-box">
          <div class="cm-reject-box-head">
            <XCircle aria-hidden="true" />
            <p>Rejection Reason</p>
          </div>
          <div class="cm-reject-box-body">
            <p v-if="viewingCandidateNote" class="cm-reject-quote">"{{ viewingCandidateNote }}"</p>
            <p v-else class="cm-reject-none">No reason provided.</p>
          </div>
        </div>

        <!-- Teacher Recommendations -->
        <div v-if="viewingStudentRecommendations && viewingStudentRecommendations.length > 0" class="cm-modal-sec">
          <p class="cm-sec-title">
            <FileText aria-hidden="true" /> Teacher Recommendations ({{ viewingStudentRecommendations.length }})
          </p>
          <div class="cm-rec-list">
            <div v-for="rec in viewingStudentRecommendations" :key="rec.id" class="cm-rec-card">
              <div class="cm-rec-head">
                <div class="cm-rec-avatar" aria-hidden="true">
                  <User />
                </div>
                <div class="cm-rec-meta">
                  <p class="cm-rec-name">{{ rec.teacherName }}</p>
                  <p class="cm-rec-email"><Mail aria-hidden="true" /> {{ rec.teacherEmail }}</p>
                </div>
                <span class="cm-rec-date">{{ new Date(rec.dateSubmitted).toLocaleDateString() }}</span>
              </div>
              <p class="cm-rec-quote">"{{ rec.remarks }}"</p>
            </div>
          </div>
        </div>

        <!-- Eligibility Documents -->
        <div v-if="viewingCandidate.eligibilityDocuments && viewingCandidate.eligibilityDocuments.length > 0" class="cm-modal-sec">
          <p class="cm-sec-title">
            <FileText aria-hidden="true" /> Submitted Documents ({{ viewingCandidate.eligibilityDocuments.length }})
          </p>
          <div class="cm-doc-list">
            <div v-for="(doc, i) in viewingCandidate.eligibilityDocuments" :key="i" class="cm-doc-row">
              <div class="cm-doc-ico" aria-hidden="true">
                <CheckCircle2 />
              </div>
              <div class="cm-doc-info">
                <p class="cm-doc-name">{{ doc.requirementLabel }}</p>
                <p class="cm-doc-date">{{ new Date(doc.submittedAt).toLocaleDateString() }}</p>
              </div>
              <a :href="doc.fileUrl" target="_blank" rel="noopener noreferrer" class="cm-doc-link">
                <Eye aria-hidden="true" /> View
              </a>
            </div>
          </div>
        </div>

        <!-- Approval History -->
        <div v-if="viewingCandidate.approvalHistory && viewingCandidate.approvalHistory.length > 0" class="cm-modal-sec">
          <p class="cm-sec-title">Approval History</p>
          <div class="cm-history-list">
            <div
              v-for="(entry, i) in viewingCandidate.approvalHistory"
              :key="i"
              :class="['cm-history-row', entry.action === 'approved' ? 'cm-history-row--ok' : 'cm-history-row--no']"
            >
              <CheckCircle2 v-if="entry.action === 'approved'" class="cm-history-ico" aria-hidden="true" />
              <XCircle v-else class="cm-history-ico" aria-hidden="true" />
              <b>{{ entry.action === 'approved' ? 'Approved' : 'Rejected' }}</b>
              <span class="cm-history-by">by {{ entry.role }}</span>
              <span class="cm-history-approver">({{ entry.approver }})</span>
              <span class="cm-history-date">{{ new Date(entry.timestamp).toLocaleDateString() }}</span>
            </div>
            <div
              v-for="(entry, i) in viewingCandidate.approvalHistory.filter(e => e.comments)"
              :key="'c' + i"
              class="cm-history-comment"
            >
              "{{ entry.comments }}"
            </div>
          </div>
        </div>
      </div>
    </BaseModal>

    <!-- ══════════════════════════════════════════
         Reject Modal
    ══════════════════════════════════════════ -->
    <BaseModal :open="!!showRejectModal" @update:open="!$event && (showRejectModal = null, rejectComment = '')" maxWidth="md">
      <div class="cm-rej-head">
        <div class="cm-rej-head-left">
          <XCircle aria-hidden="true" />
          <h3>Reject Application</h3>
        </div>
        <button
          type="button"
          @click="showRejectModal = null; rejectComment = ''"
          aria-label="Close modal"
          class="cm-rej-close"
        >
          <X aria-hidden="true" />
        </button>
      </div>
      <div class="cm-rej-body">
        <p class="cm-rej-prompt">Provide a reason for rejecting this application:</p>
        <textarea
          v-model="rejectComment"
          placeholder="Enter rejection reason…"
          class="cm-rej-textarea"
        ></textarea>
        <div class="cm-rej-actions">
          <button
            type="button"
            @click="showRejectModal = null; rejectComment = ''"
            class="cm-rej-btn cm-rej-btn--ghost"
          >
            Cancel
          </button>
          <button
            type="button"
            @click="() => { const c = candidates.find(c => c.id === showRejectModal); if (c) handleReject(c); }"
            class="cm-rej-btn cm-rej-btn--danger"
          >
            Confirm Reject
          </button>
        </div>
      </div>
    </BaseModal>
  </div>
</template>

<style scoped>
.cm-root {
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

.cm-watermark-sticky {
  position: sticky;
  top: 0;
  height: 0;
  z-index: 0;
  pointer-events: none;
  overflow: visible;
}

.cm-watermark-frame {
  height: calc(100vh - 80px);
  display: grid;
  place-items: center;
  overflow: hidden;
}

.cm-watermark-frame img {
  width: min(56vw, 460px);
  height: min(56vw, 460px);
  max-width: none;
  object-fit: contain;
  opacity: 0.3;
}

.cm-toast {
  position: fixed;
  top: 20px;
  right: 20px;
  z-index: 60;
  background: #15803d;
  color: #ffffff;
  padding: 12px 18px;
  border-radius: 999px;
  box-shadow: 0 14px 32px rgba(21, 128, 61, 0.32);
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-size: 0.88rem;
  font-weight: 600;
}

.cm-toast-ico {
  width: 18px;
  height: 18px;
  flex: none;
}

.cm-inner {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: none;
  margin: 0;
  padding: 20px 16px 32px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

/* Alerts */
.cm-alert {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 14px 18px;
  border-radius: 18px;
  border: 1px solid;
}

.cm-alert--amber {
  background: #fffbeb;
  border-color: #fde68a;
  color: #78350f;
}

.cm-alert-ico {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  flex: none;
}

.cm-alert-ico--amber {
  background: #fef3c7;
  color: #b45309;
}

.cm-alert-ico svg {
  width: 18px;
  height: 18px;
}

.cm-alert-title {
  margin: 0;
  font-family: var(--head);
  font-weight: 700;
  font-size: 0.94rem;
}

.cm-alert-desc {
  margin: 2px 0 0;
  font-size: 0.84rem;
  line-height: 1.45;
}

/* Header Card */
.cm-header-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 22px;
  box-shadow: 0 14px 32px rgba(15, 27, 61, 0.05);
  overflow: visible;
}

.cm-header-top {
  padding: 18px 22px;
  background: var(--soft);
  border-bottom: 1px solid var(--line);
  border-radius: 22px 22px 0 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px 20px;
}

.cm-header-left {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}

.ico {
  width: 44px;
  height: 44px;
  border-radius: 13px;
  display: grid;
  place-items: center;
  flex: none;
}

.ico svg {
  width: 21px;
  height: 21px;
}

.ico--gold {
  background: var(--gold);
  color: #1a1300;
}

.cm-header-top h1 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--fg);
}

.cm-sub {
  margin: 3px 0 0;
  font-size: 0.84rem;
  color: var(--muted);
}

/* Filter Pills */
.cm-filter-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.cm-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 13px;
  border-radius: 999px;
  border: 1px solid transparent;
  font-family: var(--body);
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: transform 0.16s ease, background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}

.cm-pill svg {
  width: 14px;
  height: 14px;
  flex: none;
}

.cm-pill b {
  font-family: var(--head);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  opacity: 0.88;
}

.cm-pill--neutral {
  background: #ffffff;
  border-color: var(--line);
  color: var(--muted);
}

.cm-pill--neutral:hover {
  border-color: var(--brand);
  color: var(--brand);
}

.cm-pill--brand-active {
  background: var(--brand);
  border-color: var(--brand);
  color: #ffffff;
}

.cm-pill--amber {
  background: #fffbeb;
  border-color: #fde68a;
  color: #92400e;
}

.cm-pill--amber-active {
  background: #d97706;
  border-color: #d97706;
  color: #ffffff;
}

.cm-pill--green {
  background: #ecfdf5;
  border-color: #a7f3d0;
  color: #15803d;
}

.cm-pill--green-active {
  background: #15803d;
  border-color: #15803d;
  color: #ffffff;
}

.cm-pill--red {
  background: #fef2f2;
  border-color: #fecaca;
  color: #b91c1c;
}

.cm-pill--red-active {
  background: #dc2626;
  border-color: #dc2626;
  color: #ffffff;
}

/* Search & Position Filter Toolbar */
.cm-toolbar {
  padding: 14px 22px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.cm-search-wrap {
  position: relative;
  flex: 1;
}

.cm-search-ico {
  position: absolute;
  left: 14px;
  top: 50%;
  transform: translateY(-50%);
  width: 16px;
  height: 16px;
  color: var(--muted);
  pointer-events: none;
}

.cm-search-input {
  width: 100%;
  min-height: 42px;
  padding: 8px 14px 8px 40px;
  border: 1.5px solid var(--line);
  border-radius: 12px;
  font-family: var(--body);
  font-size: 0.9rem;
  color: var(--fg);
  background: #f8fafc;
  outline: none;
  transition: border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;
}

.cm-search-input::placeholder {
  color: #64748b;
  opacity: 0.85;
}

.cm-search-input:focus {
  border-color: var(--brand);
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
  background: #ffffff;
}

.cm-dropdown-wrap {
  position: relative;
  width: 100%;
}

.cm-dropdown-btn {
  width: 100%;
  min-height: 42px;
  padding: 8px 14px;
  border: 1.5px solid var(--line);
  border-radius: 12px;
  background: #f8fafc;
  color: var(--fg);
  font-family: var(--body);
  font-size: 0.88rem;
  font-weight: 500;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  cursor: pointer;
  text-align: left;
  transition: border-color 0.18s ease, background-color 0.18s ease;
}

.cm-dropdown-btn:hover,
.cm-dropdown-btn--open {
  background: #ffffff;
  border-color: var(--brand);
}

.cm-dropdown-btn--filtered {
  background: var(--soft);
  border-color: #93c5fd;
  color: var(--brand);
  font-weight: 600;
}

.cm-dropdown-btn-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}

.cm-dropdown-ico {
  width: 15px;
  height: 15px;
  flex: none;
  color: var(--brand);
}

.cm-dropdown-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cm-dropdown-btn-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
}

.cm-clear-filter {
  width: 18px;
  height: 18px;
  border-radius: 999px;
  background: rgba(29, 78, 216, 0.12);
  color: var(--brand);
  display: grid;
  place-items: center;
  cursor: pointer;
}

.cm-clear-filter:hover {
  background: #fee2e2;
  color: #dc2626;
}

.cm-clear-filter svg {
  width: 11px;
  height: 11px;
}

.cm-chevron {
  width: 16px;
  height: 16px;
  color: var(--muted);
  transition: transform 0.25s ease;
  flex: none;
}

.cm-chevron-sm {
  width: 14px;
  height: 14px;
  transition: transform 0.25s ease;
}

.cm-chevron--rot {
  transform: rotate(180deg);
}

.cm-dropdown-menu {
  position: absolute;
  z-index: 30;
  left: 0;
  right: 0;
  margin-top: 6px;
  background: #ffffff;
  border: 1px solid var(--line);
  border-radius: 14px;
  box-shadow: 0 18px 40px rgba(15, 27, 61, 0.14);
  max-height: 260px;
  overflow-y: auto;
}

.cm-dropdown-item {
  width: 100%;
  padding: 10px 14px;
  border: 0;
  border-bottom: 1px solid #f1f5f9;
  background: transparent;
  color: var(--fg);
  font-family: var(--body);
  font-size: 0.86rem;
  font-weight: 500;
  text-align: left;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.cm-dropdown-item:last-child {
  border-bottom: 0;
}

.cm-dropdown-item:hover {
  background: var(--soft);
  color: var(--brand);
}

.cm-dropdown-item--active {
  background: var(--soft);
  color: var(--brand);
  font-weight: 700;
}

.cm-check-ico {
  width: 15px;
  height: 15px;
  color: var(--brand);
  flex: none;
}

.cm-dropdown-backdrop {
  position: fixed;
  inset: 0;
  z-index: 20;
}

/* Empty State */
.cm-empty-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 22px;
  padding: 56px 24px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  box-shadow: 0 12px 28px rgba(15, 27, 61, 0.04);
}

.cm-empty-ico {
  width: 58px;
  height: 58px;
  border-radius: 16px;
  background: var(--soft);
  color: var(--brand);
  display: grid;
  place-items: center;
  margin-bottom: 6px;
}

.cm-empty-ico svg {
  width: 28px;
  height: 28px;
}

.cm-empty-card h3 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.15rem;
  font-weight: 700;
  color: var(--fg);
}

.cm-empty-card p {
  margin: 0;
  font-size: 0.88rem;
  color: var(--muted);
  max-width: 36ch;
}

/* Party Groups */
.cm-groups {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.cm-party-card {
  background: rgba(255, 255, 255, 0.97);
  border: 1px solid var(--line);
  border-radius: 20px;
  overflow: hidden;
  box-shadow: 0 10px 26px rgba(15, 27, 61, 0.05);
  transition: border-color 0.18s ease, box-shadow 0.18s ease;
}

.cm-party-card:hover {
  border-color: #b7c8e6;
  box-shadow: 0 14px 32px rgba(29, 78, 216, 0.08);
}

.cm-party-card--indep {
  border-color: #fde68a;
}

.cm-party-head {
  padding: 16px 20px;
  display: flex;
  align-items: center;
  gap: 14px;
  cursor: pointer;
  user-select: none;
  background: #ffffff;
  transition: background-color 0.16s ease;
}

.cm-party-head:hover {
  background: rgba(238, 244, 255, 0.55);
}

.cm-party-head--indep {
  background: #fffbeb;
}

.cm-party-head--indep:hover {
  background: #fef3c7;
}

.cm-party-ico {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  flex: none;
}

.cm-party-ico svg {
  width: 18px;
  height: 18px;
}

.cm-party-ico--blue {
  background: var(--soft);
  color: var(--brand);
}

.cm-party-ico--gold {
  background: var(--gold);
  color: #1a1300;
}

.cm-party-meta {
  flex: 1;
  min-width: 0;
}

.cm-party-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.cm-party-name {
  font-family: var(--head);
  font-size: 1.05rem;
  font-weight: 700;
  color: var(--brand);
  line-height: 1.25;
}

.cm-party-name--indep {
  color: #92400e;
}

.cm-mini-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 0.7rem;
  font-weight: 700;
}

.cm-mini-badge svg {
  width: 11px;
  height: 11px;
}

.cm-mini-badge--amber {
  background: #fef3c7;
  color: #92400e;
  border: 1px solid #fde68a;
}

.cm-mini-badge--green {
  background: #dcfce7;
  color: #15803d;
  border: 1px solid #bbf7d0;
}

.cm-party-sub {
  margin-top: 4px;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.78rem;
  color: var(--muted);
  font-weight: 500;
}

.cm-dots {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.cm-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.cm-dot--pending-admin {
  background: #f59e0b;
}

.cm-dot--waiting-president {
  background: #6366f1;
}

.cm-dot--approved {
  background: #16a34a;
}

.cm-dot--rejected {
  background: #dc2626;
}

/* Smooth Collapse */
.cm-collapse {
  display: grid;
  transition: grid-template-rows 0.36s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.28s ease;
}

.cm-collapse-inner {
  overflow: hidden;
  min-height: 0;
}

.cm-cand-list {
  border-top: 1px solid #e7edf7;
}

.cm-cand-list--indep {
  border-top-color: #fde68a;
}

.cm-cand-item {
  border-bottom: 1px solid #e7edf7;
  transition: background-color 0.16s ease;
}

.cm-cand-item:last-child {
  border-bottom: 0;
}

.cm-cand-item--open {
  background: rgba(238, 244, 255, 0.38);
}

.cm-cand-row {
  padding: 12px 20px;
  display: flex;
  align-items: center;
  gap: 14px;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.cm-cand-row:hover {
  background: rgba(238, 244, 255, 0.52);
}

.cm-avatar {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  flex: none;
  display: grid;
  place-items: center;
  color: #ffffff;
  font-family: var(--head);
  font-size: 0.82rem;
  font-weight: 700;
  overflow: hidden;
  border: 2px solid #ffffff;
  box-shadow: 0 2px 8px rgba(15, 27, 61, 0.12);
}

.cm-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cm-avatar--pending-admin {
  background: #d97706;
}

.cm-avatar--waiting-president {
  background: #4f46e5;
}

.cm-avatar--approved {
  background: #15803d;
}

.cm-avatar--rejected {
  background: #dc2626;
}

.cm-cand-info {
  flex: 1;
  min-width: 0;
}

.cm-cand-name {
  display: block;
  font-family: var(--head);
  font-size: 0.96rem;
  font-weight: 700;
  color: var(--fg);
  line-height: 1.25;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cm-cand-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
}

.cm-tag-grade {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 600;
  background: #f1f5f9;
  color: var(--muted);
  border: 1px solid var(--line);
}

.cm-tag-pos {
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 600;
  background: var(--soft);
  color: var(--brand);
  border: 1px solid #c7d9f8;
}

.cm-cand-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
}

.cm-stage-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 0.74rem;
  font-weight: 700;
  border: 1px solid;
  white-space: nowrap;
}

.cm-stage-pill--lg {
  padding: 5px 12px;
  font-size: 0.78rem;
}

.cm-stage-ico {
  width: 13px;
  height: 13px;
  flex: none;
}

.cm-stage-pill--pending-admin {
  background: #fffbeb;
  color: #92400e;
  border-color: #fde68a;
}

.cm-stage-pill--waiting-president {
  background: #eef2ff;
  color: #3730a3;
  border-color: #c7d2fe;
}

.cm-stage-pill--approved {
  background: #dcfce7;
  color: #15803d;
  border-color: #bbf7d0;
}

.cm-stage-pill--rejected {
  background: #fef2f2;
  color: #b91c1c;
  border-color: #fecaca;
}

.cm-expand-btn {
  width: 28px;
  height: 28px;
  border-radius: 999px;
  background: var(--soft);
  color: var(--brand);
  display: grid;
  place-items: center;
}

/* Expanded Candidate Detail Panel */
.cm-cand-detail {
  padding: 0 20px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.cm-detail-divider {
  height: 1px;
  background: #e7edf7;
}

.cm-history-label {
  margin: 0 0 6px;
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
}

.cm-history-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.cm-history-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 12px;
  font-size: 0.8rem;
  border: 1px solid;
}

.cm-history-row--ok {
  background: #ecfdf5;
  border-color: #bbf7d0;
  color: #14532d;
}

.cm-history-row--no {
  background: #fef2f2;
  border-color: #fecaca;
  color: #7f1d1d;
}

.cm-history-ico {
  width: 15px;
  height: 15px;
  flex: none;
}

.cm-history-by,
.cm-history-approver {
  color: var(--muted);
}

.cm-history-date {
  margin-left: auto;
  font-size: 0.74rem;
  color: var(--muted);
  white-space: nowrap;
}

.cm-history-comment {
  padding: 8px 12px;
  border-radius: 10px;
  background: #f8fafc;
  border: 1px solid var(--line);
  font-size: 0.8rem;
  font-style: italic;
  color: var(--muted);
}

/* Action Buttons */
.cm-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.cm-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 16px;
  border-radius: 999px;
  border: 0;
  font-family: var(--body);
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: transform 0.16s ease, background-color 0.16s ease, box-shadow 0.16s ease;
}

.cm-btn svg {
  width: 15px;
  height: 15px;
  flex: none;
}

.cm-btn--brand {
  background: var(--brand);
  color: #ffffff;
  box-shadow: 0 4px 12px rgba(29, 78, 216, 0.22);
}

.cm-btn--brand:hover {
  background: var(--brand-h);
  transform: translateY(-1px);
}

.cm-btn--approve {
  background: #15803d;
  color: #ffffff;
}

.cm-btn--approve:hover {
  background: #166534;
  transform: translateY(-1px);
}

.cm-btn--reject {
  background: #dc2626;
  color: #ffffff;
}

.cm-btn--reject:hover {
  background: #b91c1c;
  transform: translateY(-1px);
}

.cm-locked-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 14px;
  border-radius: 999px;
  background: #fffbeb;
  border: 1px solid #fde68a;
  color: #92400e;
  font-size: 0.78rem;
  font-weight: 600;
}

.cm-locked-pill svg {
  width: 14px;
  height: 14px;
  flex: none;
}

.cm-del-btn {
  margin-left: auto;
  width: 36px;
  height: 36px;
  border-radius: 999px;
  border: 1px solid #fecaca;
  background: #fef2f2;
  color: #dc2626;
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease;
}

.cm-del-btn:hover {
  background: #dc2626;
  border-color: #dc2626;
  color: #ffffff;
}

.cm-del-btn svg {
  width: 15px;
  height: 15px;
}

@media (min-width: 640px) {
  .cm-inner {
    padding: 22px 24px 36px;
  }
  .cm-toolbar {
    flex-direction: row;
    align-items: center;
  }
  .cm-dropdown-wrap {
    width: 260px;
    flex: none;
  }
}

@media (min-width: 960px) {
  .cm-inner {
    padding: 24px 28px 40px;
  }
}
</style>

<style>
/* View Details & Reject Modals (rendered inside BaseModal Teleport) */
.cm-modal-head {
  background: #1d4ed8;
  color: #ffffff;
  padding: 16px 24px;
  border-bottom: 3px solid #f5b700;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
}

.cm-modal-head-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.cm-modal-head-ico {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  background: #f5b700;
  color: #1a1300;
  display: grid;
  place-items: center;
  flex: none;
}

.cm-modal-head-ico svg {
  width: 19px;
  height: 19px;
}

.cm-modal-head h2 {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.125rem;
  font-weight: 700;
  color: #ffffff;
}

.cm-modal-close {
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

.cm-modal-close:hover {
  background: rgba(255, 255, 255, 0.16);
}

.cm-modal-close svg {
  width: 18px;
  height: 18px;
}

.cm-modal-body {
  padding: 22px 24px;
  display: flex;
  flex-direction: column;
  gap: 20px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  color: #0f1b3d;
}

.cm-profile-top {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 16px;
}

@media (min-width: 640px) {
  .cm-profile-top {
    flex-direction: row;
    align-items: flex-start;
    text-align: left;
    gap: 20px;
  }
}

.cm-profile-avatar-wrap {
  flex: none;
}

.cm-profile-photo,
.cm-profile-fallback {
  width: 84px;
  height: 84px;
  border-radius: 50%;
  object-fit: cover;
  border: 3px solid #ffffff;
  box-shadow: 0 8px 22px rgba(15, 27, 61, 0.14);
}

.cm-profile-fallback {
  display: grid;
  place-items: center;
  color: #ffffff;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.5rem;
  font-weight: 700;
}

.cm-profile-info {
  flex: 1;
  width: 100%;
  min-width: 0;
}

.cm-profile-name-row {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

@media (min-width: 640px) {
  .cm-profile-name-row {
    flex-direction: row;
    align-items: flex-start;
    justify-content: space-between;
  }
}

.cm-profile-name-row h3 {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.35rem;
  font-weight: 700;
  color: #0f1b3d;
  line-height: 1.2;
}

.cm-profile-pos {
  margin: 2px 0 0;
  font-size: 0.88rem;
  font-weight: 600;
  color: #1d4ed8;
}

.cm-profile-grid {
  margin-top: 14px;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px 18px;
  text-align: left;
  padding: 14px 16px;
  border-radius: 16px;
  background: #eef4ff;
  border: 1px solid #d5deee;
}

.cm-kv-k {
  display: block;
  font-size: 0.72rem;
  font-weight: 600;
  color: #475569;
}

.cm-kv-v {
  display: block;
  font-size: 0.82rem;
  font-weight: 700;
  color: #0f1b3d;
  margin-top: 1px;
}

.cm-kv-break {
  word-break: break-all;
}

.cm-modal-sec {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.cm-sec-title {
  margin: 0;
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #475569;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.cm-sec-title svg {
  width: 14px;
  height: 14px;
  color: #1d4ed8;
}

.cm-mini-spin {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 2px solid #1d4ed8;
  border-top-color: transparent;
  animation: cmSpin 0.8s linear infinite;
}

@keyframes cmSpin {
  to {
    transform: rotate(360deg);
  }
}

.cm-skel-list {
  border-radius: 14px;
  border: 1px solid #d5deee;
  overflow: hidden;
}

.cm-skel-row {
  height: 38px;
  padding: 0 14px;
  background: #f8fafc;
  border-bottom: 1px solid #e7edf7;
  display: flex;
  align-items: center;
  gap: 10px;
}

.cm-skel-row:last-child {
  border-bottom: 0;
}

.cm-skel-dot {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #cbd5e1;
}

.cm-skel-bar {
  height: 11px;
  width: 200px;
  border-radius: 6px;
  background: #cbd5e1;
}

.cm-check-list {
  border-radius: 14px;
  border: 1px solid #d5deee;
  overflow: hidden;
}

.cm-check-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  font-size: 0.82rem;
  font-weight: 500;
  border-bottom: 1px solid rgba(15, 27, 61, 0.06);
}

.cm-check-row:last-child {
  border-bottom: 0;
}

.cm-check-row--ok {
  background: #ecfdf5;
  color: #14532d;
}

.cm-check-row--no {
  background: #fef2f2;
  color: #7f1d1d;
}

.cm-check-row-ico {
  width: 16px;
  height: 16px;
  flex: none;
}

.cm-prose-box {
  background: #f8fafc;
  border: 1px solid #d5deee;
  border-radius: 14px;
  padding: 14px 16px;
  font-size: 0.88rem;
  line-height: 1.55;
  color: #0f1b3d;
  white-space: pre-wrap;
  word-break: break-word;
}

.cm-reject-box {
  border: 1px solid #fecaca;
  border-radius: 14px;
  overflow: hidden;
}

.cm-reject-box-head {
  background: #dc2626;
  color: #ffffff;
  padding: 10px 14px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.cm-reject-box-head svg {
  width: 16px;
  height: 16px;
}

.cm-reject-box-head p {
  margin: 0;
  font-size: 0.84rem;
  font-weight: 700;
}

.cm-reject-box-body {
  background: #fef2f2;
  padding: 12px 14px;
}

.cm-reject-quote {
  margin: 0;
  font-size: 0.86rem;
  color: #7f1d1d;
  font-style: italic;
}

.cm-reject-none {
  margin: 0;
  font-size: 0.84rem;
  color: #475569;
  font-style: italic;
}

.cm-rec-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.cm-rec-card {
  background: #eef4ff;
  border: 1px solid #d5deee;
  border-radius: 14px;
  padding: 14px;
}

.cm-rec-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.cm-rec-avatar {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: #1d4ed8;
  color: #ffffff;
  display: grid;
  place-items: center;
  flex: none;
}

.cm-rec-avatar svg {
  width: 16px;
  height: 16px;
}

.cm-rec-meta {
  flex: 1;
  min-width: 0;
}

.cm-rec-name {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 0.88rem;
  font-weight: 700;
  color: #0f1b3d;
}

.cm-rec-email {
  margin: 1px 0 0;
  font-size: 0.75rem;
  color: #475569;
  display: flex;
  align-items: center;
  gap: 4px;
}

.cm-rec-email svg {
  width: 12px;
  height: 12px;
}

.cm-rec-date {
  font-size: 0.74rem;
  color: #475569;
  flex: none;
}

.cm-rec-quote {
  margin: 0;
  background: #ffffff;
  border: 1px solid #d5deee;
  border-radius: 10px;
  padding: 10px 12px;
  font-size: 0.84rem;
  color: #0f1b3d;
  font-style: italic;
  line-height: 1.5;
}

.cm-doc-list {
  border: 1px solid #d5deee;
  border-radius: 14px;
  overflow: hidden;
}

.cm-doc-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  background: #ffffff;
  border-bottom: 1px solid #e7edf7;
}

.cm-doc-row:last-child {
  border-bottom: 0;
}

.cm-doc-ico {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: #dcfce7;
  color: #15803d;
  display: grid;
  place-items: center;
  flex: none;
}

.cm-doc-ico svg {
  width: 16px;
  height: 16px;
}

.cm-doc-info {
  flex: 1;
  min-width: 0;
}

.cm-doc-name {
  margin: 0;
  font-size: 0.86rem;
  font-weight: 600;
  color: #0f1b3d;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cm-doc-date {
  margin: 2px 0 0;
  font-size: 0.74rem;
  color: #475569;
}

.cm-doc-link {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 999px;
  background: #eef4ff;
  border: 1px solid #d5deee;
  color: #1d4ed8;
  font-size: 0.78rem;
  font-weight: 600;
  text-decoration: none;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.cm-doc-link:hover {
  background: #1d4ed8;
  border-color: #1d4ed8;
  color: #ffffff;
}

.cm-doc-link svg {
  width: 14px;
  height: 14px;
}

/* Reject Modal */
.cm-rej-head {
  background: #dc2626;
  color: #ffffff;
  padding: 16px 22px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
}

.cm-rej-head-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.cm-rej-head-left svg {
  width: 20px;
  height: 20px;
}

.cm-rej-head h3 {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.05rem;
  font-weight: 700;
  color: #ffffff;
}

.cm-rej-close {
  width: 32px;
  height: 32px;
  border-radius: 999px;
  border: 0;
  background: transparent;
  color: #ffffff;
  display: grid;
  place-items: center;
  cursor: pointer;
}

.cm-rej-close:hover {
  background: rgba(255, 255, 255, 0.18);
}

.cm-rej-close svg {
  width: 18px;
  height: 18px;
}

.cm-rej-body {
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
}

.cm-rej-prompt {
  margin: 0;
  font-size: 0.88rem;
  font-weight: 500;
  color: #475569;
}

.cm-rej-textarea {
  width: 100%;
  min-height: 110px;
  padding: 12px 14px;
  border: 1.5px solid #d5deee;
  border-radius: 14px;
  background: #f8fafc;
  color: #0f1b3d;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.9rem;
  resize: none;
  outline: none;
  box-sizing: border-box;
  transition: border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;
}

.cm-rej-textarea:focus {
  border-color: #dc2626;
  box-shadow: 0 0 0 3px rgba(220, 38, 38, 0.14);
  background: #ffffff;
}

.cm-rej-actions {
  display: flex;
  gap: 10px;
}

.cm-rej-btn {
  flex: 1;
  min-height: 42px;
  border-radius: 999px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.88rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.16s ease;
}

.cm-rej-btn--ghost {
  background: #ffffff;
  color: #0f1b3d;
  border: 1.5px solid #d5deee;
}

.cm-rej-btn--ghost:hover {
  background: #eef4ff;
}

.cm-rej-btn--danger {
  background: #dc2626;
  color: #ffffff;
  border: 0;
}

.cm-rej-btn--danger:hover {
  background: #b91c1c;
}
</style>
