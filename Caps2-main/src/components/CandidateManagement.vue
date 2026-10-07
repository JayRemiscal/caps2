<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import { Search, Trash2, X, Award, CheckCircle2, XCircle, AlertCircle, FileText, Clock, CheckCheck, Filter, Eye, ChevronRight, User, Mail, Phone, GraduationCap, TrendingUp, Users, ChevronDown, ChevronUp } from 'lucide-vue-next';
import ImageWithFallback from './common/ImageWithFallback.vue';
import BaseModal from './common/BaseModal.vue';
import type { Candidate } from '../App.vue';
import { candidateService } from '../services/candidateService';
import { studentService } from '../services/studentService';
import { incidentService } from '../services/incidentService';
import { recommendationService } from '../services/recommendationService';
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

// Fetch rejection reason and other application details when viewing a candidate
const fetchViewingCandidateNote = async (candidate: typeof viewingCandidate.value) => {
  if (!candidate) {
    viewingCandidateNote.value = '';
    viewingCandidateReason.value = '';
    viewingStudentProfile.value = null;
    viewingStudentIncidentCount.value = 0;
    viewingStudentRecommendations.value = [];
    return;
  }
  try {
    const { data } = await supabase
      .from('candidacy_applications')
      .select('reviewer_note, reason_for_joining')
      .eq('student_id', candidate.studentId)
      .maybeSingle();
      
    if (candidate.status === 'rejected') {
      viewingCandidateNote.value = data?.reviewer_note || '';
    } else {
      viewingCandidateNote.value = '';
    }
    viewingCandidateReason.value = data?.reason_for_joining || '';

    try {
      const student = await studentService.getById(candidate.studentId);
      viewingStudentProfile.value = student;
      const incidents = await incidentService.getByStudent(candidate.studentId);
      viewingStudentIncidentCount.value = incidents.filter(i => i.recordType === 'incident').length;
      
      const recs = await recommendationService.getByStudent(candidate.studentId);
      viewingStudentRecommendations.value = recs;
    } catch (e) { console.error('Failed to load extra profile data', e); }

  } catch { 
    viewingCandidateNote.value = ''; 
    viewingCandidateReason.value = '';
    viewingStudentProfile.value = null;
    viewingStudentIncidentCount.value = 0;
    viewingStudentRecommendations.value = [];
  }
};

watch(viewingCandidate, fetchViewingCandidateNote);




onMounted(() => {
  loadForwardedIds();
  window.addEventListener('candidatesUpdated', loadForwardedIds);
});
onUnmounted(() => {
  window.removeEventListener('candidatesUpdated', loadForwardedIds);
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
        color: 'bg-amber-100 text-amber-800 border-amber-400',
        bgGradient: 'from-amber-500 to-amber-600',
        icon: Clock,
        yourTurn: props.userRole === 'admin',
      };
    case 'waiting-president':
      return {
        label: 'Waiting for President Approval',
        shortLabel: 'Waiting for President',
        color: 'bg-purple-100 text-purple-800 border-purple-400',
        bgGradient: 'from-purple-500 to-purple-600',
        icon: Clock,
        yourTurn: false,
      };
    case 'approved':
      return {
        label: 'Fully Approved - Ready for Ballot',
        shortLabel: 'Approved',
        color: 'bg-green-100 text-green-800 border-green-400',
        bgGradient: 'from-green-500 to-green-600',
        icon: CheckCircle2,
        yourTurn: false,
      };
    case 'rejected':
      return {
        label: 'Application Rejected',
        shortLabel: 'Rejected',
        color: 'bg-red-100 text-red-800 border-red-400',
        bgGradient: 'from-red-500 to-red-600',
        icon: XCircle,
        yourTurn: false,
      };
  }
};

// Check if current user can approve this candidate
const canApprove = (candidate: Candidate): boolean => {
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
      showSuccessNotification('Presidential candidate approved! Their party is now active and on the ballot.');

    } else {
      if (candidate.partyAffiliation === 'Independent' || !candidate.partyAffiliation) {
        // Independent candidate: fully approve them immediately
        await candidateService.updateCandidateStatus(candidate.id, 'approved');
        await candidateService.updateApplicationStatus(
          candidate.id, 'approved', props.userName || 'CeSA Admin'
        );
        const updatedCandidates = props.candidates.map(c =>
          c.id === candidate.id
            ? { ...c, approvalHistory: [...history, newHistoryEntry], status: 'approved' as const }
            : c
        );
        emit('update:candidates', updatedCandidates);
        showSuccessNotification('Independent candidate fully approved! They are now on the ballot.');
      } else {
        // Non-president, party member: only forward to party president
        // Update candidacy_application to 'approved' — no candidates table change needed
        await candidateService.updateApplicationStatus(
          candidate.id, 'approved', props.userName || 'CeSA Admin'
        );
        // Mark locally as forwarded
        forwardedToPresidentIds.value = new Set([...forwardedToPresidentIds.value, candidate.id]);
        const updatedCandidates = props.candidates.map(c =>
          c.id === candidate.id ? { ...c } : c
        );
        emit('update:candidates', updatedCandidates);
        showSuccessNotification('Application forwarded to party president for final approval.');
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
  <div class="p-3 sm:p-6">

    <!-- ── Success Toast ── -->
    <div v-if="showSuccess" class="fixed top-4 right-4 z-50" style="animation:slideDown .3s ease">
      <div class="bg-green-600 text-white px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3">
        <CheckCircle2 class="w-5 h-5 flex-shrink-0" />
        <span class="font-semibold text-sm">{{ successMessage }}</span>
      </div>
    </div>

    <div class="space-y-3 max-w-[1400px] mx-auto">

      <!-- ── Page Header (matches site-wide style) ── -->
      <div>
        <div class="flex items-start justify-between gap-3">
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-3 sm:gap-4 md:gap-6 mb-2">
              <!-- rotated blue icon box -->
              <div class="w-9 h-9 sm:w-12 sm:h-12 lg:w-16 lg:h-16 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-xl sm:rounded-2xl flex items-center justify-center shadow-lg transform -rotate-3 transition-transform hover:rotate-0 flex-shrink-0">
                <Award class="w-4 h-4 sm:w-6 sm:h-6 lg:w-8 lg:h-8 text-white" />
              </div>
              <div class="flex-1 min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <h1 class="text-[#003399] text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight leading-tight">
                    {{ isMainAdmin ? 'Candidate Management' : isPrincipal ? 'Candidate Overview' : 'Approval Dashboard' }}
                  </h1>
                  <!-- role badge -->
                  <span v-if="isPrincipal" class="px-2 py-0.5 sm:px-3 sm:py-1 rounded-full text-xs sm:text-sm font-semibold bg-amber-100 text-amber-700">
                    View-Only
                  </span>
                  <span v-if="isTeacher" class="px-2 py-0.5 sm:px-3 sm:py-1 rounded-full text-xs sm:text-sm font-semibold bg-blue-100 text-[#003399]">
                    Recommendations Only
                  </span>
                </div>
                <p class="text-gray-500 font-medium mt-0.5 text-xs sm:text-sm lg:text-base leading-snug">
                  {{ isMainAdmin
                    ? `${candidates.length} candidates · ${stageCounts['pending-admin']} pending · ${stageCounts['approved']} approved`
                    : isPrincipal ? 'View-only access to all candidate applications'
                    : 'Review applications as ' + getRoleDisplayName(userRole) }}
                </p>
              </div>
            </div>
          </div>
        </div>
        <!-- gradient rule -->
        <div class="h-1 bg-gradient-to-r from-[#003399] via-[#66CCFF] to-[#FFCC33] rounded-full mt-3"></div>
      </div>

      <!-- ── Status Quick-Filter Pills ── -->
      <div v-if="isMainAdmin" class="flex flex-wrap gap-2">
        <button
          @click="filterStage = 'all'"
          :class="[
            'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all',
            filterStage === 'all'
              ? 'bg-[#003399] text-white border-[#003399] shadow-sm'
              : 'bg-white text-gray-500 border-gray-200 hover:border-[#003399]/40 hover:text-[#003399]'
          ]"
        >
          <Users class="w-3 h-3" />
          All <span class="ml-0.5 opacity-75">({{ candidates.length }})</span>
        </button>
        <button
          @click="filterStage = 'pending-admin'"
          :class="[
            'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all',
            filterStage === 'pending-admin'
              ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
              : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
          ]"
        >
          <Clock class="w-3 h-3" />
          Pending <span class="ml-0.5 opacity-75">({{ stageCounts['pending-admin'] }})</span>
        </button>
        <button
          @click="filterStage = 'approved'"
          :class="[
            'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all',
            filterStage === 'approved'
              ? 'bg-green-600 text-white border-green-600 shadow-sm'
              : 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100'
          ]"
        >
          <CheckCircle2 class="w-3 h-3" />
          Approved <span class="ml-0.5 opacity-75">({{ stageCounts['approved'] }})</span>
        </button>
        <button
          @click="filterStage = 'rejected'"
          :class="[
            'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all',
            filterStage === 'rejected'
              ? 'bg-red-600 text-white border-red-600 shadow-sm'
              : 'bg-red-50 text-red-600 border-red-200 hover:bg-red-100'
          ]"
        >
          <XCircle class="w-3 h-3" />
          Rejected <span class="ml-0.5 opacity-75">({{ stageCounts['rejected'] }})</span>
        </button>
      </div>

      <!-- ── Search & Filters ── -->
      <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-3">
        <!-- Search row -->
        <div class="relative mb-2">
          <input
            type="text"
            placeholder="Search by name, ID, or position…"
            v-model="searchQuery"
            class="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm bg-gray-50 focus:bg-white focus:border-[#003399] focus:ring-2 focus:ring-[#003399]/15 transition-all outline-none"
          />
          <Search class="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
        </div>
        <!-- Position Dropdown — full width -->
        <div class="relative mt-2">
          <button
            @click="positionDropdownOpen = !positionDropdownOpen"
            :class="[
              'w-full flex items-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-medium transition-all text-left',
              positionDropdownOpen
                ? 'border-[#003399] bg-white shadow-sm'
                : filterPosition !== 'all'
                  ? 'border-[#003399]/40 bg-blue-50 text-[#003399]'
                  : 'border-gray-200 bg-gray-50 text-gray-600 hover:bg-white hover:border-gray-300'
            ]"
          >
            <Filter class="w-3.5 h-3.5 flex-shrink-0" :class="filterPosition !== 'all' ? 'text-[#003399]' : 'text-gray-400'" />
            <span class="flex-1 truncate">
              {{ filterPosition === 'all' ? 'All Positions' : filterPosition }}
            </span>
            <span v-if="filterPosition !== 'all'"
              @click.stop="filterPosition = 'all'"
              class="w-4 h-4 rounded-full bg-[#003399]/10 hover:bg-red-100 hover:text-red-500 flex items-center justify-center text-[#003399] flex-shrink-0 cursor-pointer transition-colors"
              title="Clear filter"
            >
              <X class="w-2.5 h-2.5" />
            </span>
            <ChevronDown
              class="w-3.5 h-3.5 flex-shrink-0 transition-transform duration-200"
              :class="[positionDropdownOpen ? 'rotate-180' : '', filterPosition !== 'all' ? 'text-[#003399]' : 'text-gray-400']"
            />
          </button>

          <!-- Position Panel -->
          <transition
            enter-active-class="transition-all duration-200 ease-out origin-top"
            enter-from-class="opacity-0 scale-y-95 -translate-y-1"
            enter-to-class="opacity-100 scale-y-100 translate-y-0"
            leave-active-class="transition-all duration-150 ease-in origin-top"
            leave-from-class="opacity-100 scale-y-100 translate-y-0"
            leave-to-class="opacity-0 scale-y-95 -translate-y-1"
          >
            <div
              v-if="positionDropdownOpen"
              class="absolute z-30 left-0 right-0 mt-1.5 bg-white rounded-xl border border-gray-100 shadow-2xl overflow-hidden"
              style="max-height:260px; overflow-y:auto;"
            >
              <button
                @click="filterPosition = 'all'; positionDropdownOpen = false"
                class="w-full text-left px-4 py-2.5 text-sm flex items-center justify-between gap-2 transition-colors"
                :class="filterPosition === 'all' ? 'bg-[#003399]/8 text-[#003399] font-semibold' : 'text-gray-700 hover:bg-gray-50'"
              >
                All Positions
                <CheckCircle2 v-if="filterPosition === 'all'" class="w-4 h-4 text-[#003399] flex-shrink-0" />
              </button>
              <button
                v-for="p in positions" :key="p"
                @click="filterPosition = p; positionDropdownOpen = false"
                class="w-full text-left px-4 py-2.5 text-sm flex items-center justify-between gap-2 transition-colors border-t border-gray-50"
                :class="filterPosition === p ? 'bg-[#003399]/8 text-[#003399] font-semibold' : 'text-gray-700 hover:bg-gray-50'"
              >
                {{ p }}
                <CheckCircle2 v-if="filterPosition === p" class="w-4 h-4 text-[#003399] flex-shrink-0" />
              </button>
            </div>
          </transition>
          <div v-if="positionDropdownOpen" @click="positionDropdownOpen = false" class="fixed inset-0 z-20"></div>
        </div>
      </div>

      <!-- ── Empty State ── -->
      <div v-if="filteredCandidates.length === 0"
        class="bg-white rounded-2xl shadow-sm border border-gray-100 flex flex-col items-center justify-center py-20 px-8 text-center">
        <div class="w-20 h-20 rounded-full bg-blue-50 flex items-center justify-center mb-5">
          <Award class="w-9 h-9 text-[#003399]/30" />
        </div>
        <h3 class="text-xl font-bold text-gray-800 mb-2">No Candidates Found</h3>
        <p class="text-gray-400 text-sm max-w-xs">
          {{ searchQuery || filterPosition !== 'all' || filterStage !== 'all'
            ? 'Try adjusting your filters or search query.'
            : 'Candidate applications will appear here once students apply.' }}
        </p>
      </div>

      <!-- ── Party Groups ── -->
      <div v-else class="flex flex-col gap-3">
        <div
          v-for="(partyCandidates, party) in groupedCandidatesByParty"
          :key="party"
          class="rounded-2xl overflow-hidden border shadow-sm transition-shadow hover:shadow-md"
          :class="party === 'Independent' ? 'border-amber-200 bg-amber-50/30' : 'border-gray-100 bg-white'"
        >

          <!-- Party Header Row -->
          <div
            @click="toggleParty(party)"
            class="relative flex items-center gap-3 sm:gap-4 px-4 sm:px-5 py-4 cursor-pointer select-none group transition-colors"
            :class="party === 'Independent'
              ? 'bg-amber-50 hover:bg-amber-100/60'
              : 'bg-white hover:bg-blue-50/40'"
          >
            <!-- left accent bar -->
            <div class="absolute left-0 top-0 bottom-0 w-1 rounded-l-2xl"
              :class="party === 'Independent' ? 'bg-amber-400' : 'bg-[#003399]'">
            </div>

            <!-- Icon -->
            <div class="flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center border shadow-sm transition-transform group-hover:scale-105"
              :class="party === 'Independent' ? 'bg-amber-100 border-amber-300' : 'bg-blue-50 border-blue-200'">
              <User v-if="party === 'Independent'" class="w-5 h-5 text-amber-600" />
              <Users v-else class="w-5 h-5 text-[#003399]" />
            </div>

            <!-- Name + status summary -->
            <div class="flex-1 min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-bold text-base"
                  :class="party === 'Independent' ? 'text-amber-700' : 'text-gray-900'">{{ party }}</span>
                <span v-if="party === 'Independent'"
                  class="text-[10px] font-bold px-1.5 py-0.5 bg-amber-100 text-amber-700 border border-amber-300 rounded-full flex items-center gap-0.5">
                  <User class="w-2.5 h-2.5" /> No Party
                </span>
                <span v-if="partyCandidates.some(c => getApprovalStage(c) === 'pending-admin')"
                  class="text-[10px] font-bold px-1.5 py-0.5 bg-red-50 text-red-600 border border-red-200 rounded-full flex items-center gap-0.5">
                  <Clock class="w-2.5 h-2.5" /> Review
                </span>
              </div>
              <!-- mini member-status dots -->
              <div class="flex items-center gap-1.5 mt-1.5">
                <span class="text-xs text-gray-400">{{ partyCandidates.length }} member{{ partyCandidates.length !== 1 ? 's' : '' }}</span>
                <span class="flex items-center gap-0.5">
                  <span
                    v-for="c in partyCandidates" :key="c.id"
                    :title="c.fullName + ' — ' + getStageInfo(getApprovalStage(c)).shortLabel"
                    class="w-2 h-2 rounded-full border border-white/70 shadow-sm"
                    :class="{
                      'bg-amber-400':  getApprovalStage(c) === 'pending-admin',
                      'bg-purple-400': getApprovalStage(c) === 'waiting-president',
                      'bg-green-500':getApprovalStage(c) === 'approved',
                      'bg-red-400':    getApprovalStage(c) === 'rejected',
                    }"
                  ></span>
                </span>
              </div>
            </div>

            <!-- Chevron -->
            <ChevronDown
              class="w-5 h-5 flex-shrink-0 transition-all duration-300"
              :class="party === 'Independent' ? 'text-amber-400' : 'text-gray-400'"
              :style="{ transform: isPartyExpanded(party) ? 'rotate(180deg)' : 'none' }"
            />
          </div>

          <!-- ── Candidate Rows (collapsible) ── -->
          <div
            class="grid transition-all duration-500 ease-in-out"
            :style="{ gridTemplateRows: isPartyExpanded(party) ? '1fr' : '0fr', opacity: isPartyExpanded(party) ? 1 : 0 }"
          >
            <div class="overflow-hidden min-h-0">
              <div class="divide-y" :class="party === 'Independent' ? 'divide-amber-100/60' : 'divide-gray-100'">

                <div
                  v-for="candidate in partyCandidates"
                  :key="candidate.id"
                  class="transition-colors duration-150"
                  :class="expandedCandidate === candidate.id ? 'bg-indigo-50/50' : 'hover:bg-slate-50/60'"
                >

                  <!-- ── Candidate Summary Row ── -->
                  <div
                    @click="expandedCandidate = expandedCandidate === candidate.id ? null : candidate.id"
                    class="flex items-center gap-3 px-4 sm:px-5 py-4 cursor-pointer hover:bg-gray-50/60 transition-colors"
                  >
                    <!-- Avatar -->
                    <div
                      class="flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center text-white text-sm font-extrabold shadow-sm overflow-hidden"
                      :class="{
                        'bg-orange-500':  getApprovalStage(candidate) === 'pending-admin',
                        'bg-purple-600':  getApprovalStage(candidate) === 'waiting-president',
                        'bg-green-600':   getApprovalStage(candidate) === 'approved',
                        'bg-red-600':     getApprovalStage(candidate) === 'rejected',
                      }"
                    >
                      <img v-if="candidate.photo" :src="candidate.photo" :alt="candidate.fullName"
                        class="w-10 h-10 object-cover"
                        @error="(e) => { (e.target as HTMLElement).style.display='none' }"
                      />
                      <span v-else class="text-xs">{{ candidate.fullName.split(' ').filter(Boolean).map((n: string) => n[0]).slice(0,2).join('') }}</span>
                    </div>

                    <!-- Info -->
                    <div class="flex-1 min-w-0">
                      <p class="font-bold text-gray-900 text-sm leading-tight truncate">{{ candidate.fullName }}</p>
                      <div class="flex flex-wrap items-center gap-1.5 mt-1">
                        <span class="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-gray-100 text-gray-500">
                          {{ candidate.gradeLevel }}
                        </span>
                        <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#003399]/8 text-[#003399] border border-[#003399]/15 truncate max-w-[150px] sm:max-w-none">
                          {{ candidate.position }}
                        </span>
                      </div>
                    </div>

                    <!-- Status + toggle -->
                    <div class="flex items-center gap-2 flex-shrink-0">
                      <span class="inline-flex items-center justify-center gap-1 text-[11px] font-bold p-1.5 sm:px-2.5 sm:py-1 rounded-full border"
                        :class="getStageInfo(getApprovalStage(candidate)).color">
                        <component :is="getStageInfo(getApprovalStage(candidate)).icon" class="w-3.5 h-3.5 sm:w-3 sm:h-3 flex-shrink-0" />
                        <span class="hidden sm:inline">{{ getStageInfo(getApprovalStage(candidate)).shortLabel }}</span>
                      </span>
                      <div class="w-7 h-7 rounded-lg bg-gray-100 hover:bg-[#003399]/10 flex items-center justify-center transition-colors flex-shrink-0">
                        <ChevronDown class="w-4 h-4 text-gray-500 transition-all duration-300"
                          :style="{ transform: expandedCandidate === candidate.id ? 'rotate(180deg)' : 'none' }" />
                      </div>
                    </div>
                  </div>

                  <!-- ── Expanded Detail Panel ── -->
                  <div
                    class="grid transition-all duration-500 ease-in-out"
                    :style="{ gridTemplateRows: expandedCandidate === candidate.id ? '1fr' : '0fr', opacity: expandedCandidate === candidate.id ? 1 : 0 }"
                  >
                    <div class="overflow-hidden min-h-0">
                      <div class="px-4 sm:px-5 pb-4 pt-1 space-y-2.5" @click.stop>

                        <!-- Divider -->
                        <div class="h-px bg-gray-100"></div>

                        <!-- Email chip — full width -->
                        <div class="flex items-center gap-2.5 px-3 py-2 bg-gray-50 rounded-xl border border-gray-100 text-xs text-gray-600 font-medium min-w-0">
                          <div class="w-6 h-6 rounded-lg bg-[#003399]/8 flex items-center justify-center flex-shrink-0">
                            <Mail class="w-3.5 h-3.5 text-[#003399]" />
                          </div>
                          <span class="truncate">{{ candidate.email }}</span>
                        </div>

                        <!-- Approval Timeline — compact chips -->
                        <div v-if="candidate.approvalHistory && candidate.approvalHistory.length > 0"
                          class="space-y-1.5">
                          <p class="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-1">Approval Timeline</p>
                          <div class="space-y-1.5">
                            <div v-for="(entry, i) in candidate.approvalHistory" :key="i"
                              class="flex items-center gap-2 px-3 py-2 rounded-xl text-xs"
                              :class="entry.action === 'approved'
                                ? 'bg-green-50 border border-green-100'
                                : 'bg-red-50 border border-red-100'"
                            >
                              <CheckCircle2 v-if="entry.action === 'approved'" class="w-3.5 h-3.5 text-green-600 flex-shrink-0" />
                              <XCircle v-else class="w-3.5 h-3.5 text-red-500 flex-shrink-0" />
                              <span class="font-bold" :class="entry.action === 'approved' ? 'text-green-700' : 'text-red-600'">
                                {{ entry.action === 'approved' ? 'Approved' : 'Rejected' }}
                              </span>
                              <span class="text-gray-400">by {{ entry.role }}</span>
                              <span class="ml-auto text-gray-400 font-medium">{{ new Date(entry.timestamp).toLocaleDateString() }}</span>
                            </div>
                            <div v-if="candidate.approvalHistory[candidate.approvalHistory.length-1]?.comments"
                              class="px-3 py-2 bg-gray-50 rounded-xl border border-gray-100 text-xs text-gray-500 italic">
                              "{{ candidate.approvalHistory[candidate.approvalHistory.length-1].comments }}"
                            </div>
                          </div>
                        </div>

                        <!-- Actions -->
                        <div class="flex items-center gap-2 pt-0.5">
                          <button @click="viewingCandidate = candidate"
                            class="flex items-center gap-1.5 px-4 py-2 bg-[#003399] hover:bg-[#0044CC] text-white text-xs font-bold rounded-xl transition-all shadow-sm flex-1 justify-center">
                            <Eye class="w-3.5 h-3.5" /> View Details
                          </button>
                          <template v-if="canApprove(candidate) && !isPrincipal">
                            <button @click="handleApprove(candidate)"
                              class="flex items-center gap-1.5 px-4 py-2 bg-green-600 hover:bg-green-700 text-white text-xs font-bold rounded-xl transition-all shadow-sm flex-1 justify-center">
                              <CheckCircle2 class="w-3.5 h-3.5" /> Approve
                            </button>
                            <button @click="showRejectModal = candidate.id"
                              class="flex items-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl transition-all shadow-sm flex-1 justify-center">
                              <XCircle class="w-3.5 h-3.5" /> Reject
                            </button>
                          </template>
                          <button v-if="isMainAdmin" @click="handleDeleteCandidate(candidate.id)"
                            class="w-9 h-9 flex items-center justify-center bg-gray-100 text-gray-400 rounded-xl hover:bg-red-50 hover:text-red-500 border border-gray-200 hover:border-red-200 transition-all flex-shrink-0">
                            <Trash2 class="w-3.5 h-3.5" />
                          </button>
                        </div>

                      </div>
                    </div>
                  </div>

                </div>
              </div>
            </div>
          </div>

        </div>
      </div>

    </div>

    <!-- ══════════════════════════════════════════
         View Candidate Modal
    ══════════════════════════════════════════ -->
    <BaseModal :open="!!viewingCandidate" @update:open="!$event && (viewingCandidate = null)" maxWidth="3xl" :maxHeight="true">
      <template #header>
        <div class="bg-[#003399] text-white px-6 py-4 flex items-center justify-between rounded-t-2xl">
          <h2 class="text-lg font-bold flex items-center gap-2">
            <Award class="w-5 h-5" /> Candidate Details
          </h2>
          <button @click="viewingCandidate = null" class="p-1.5 hover:bg-white/20 rounded-lg transition-colors">
            <X class="w-5 h-5" />
          </button>
        </div>
      </template>

      <div v-if="viewingCandidate" class="p-5 space-y-5">

        <!-- Profile header -->
        <div class="flex flex-col sm:flex-row gap-5 items-start">
          <div class="flex-shrink-0 mx-auto sm:mx-0">
            <ImageWithFallback v-if="viewingCandidate.photo"
              :src="viewingCandidate.photo" :alt="viewingCandidate.fullName"
              class="w-24 h-24 rounded-2xl object-cover shadow-lg border-4 border-white ring-2 ring-[#003399]/20" />
            <div v-else
              class="w-24 h-24 rounded-2xl flex items-center justify-center text-white text-3xl font-extrabold shadow-md"
              :class="{
                'bg-orange-500':  getApprovalStage(viewingCandidate) === 'pending-admin',
                'bg-purple-600':  getApprovalStage(viewingCandidate) === 'waiting-president',
                'bg-green-600':   getApprovalStage(viewingCandidate) === 'approved',
                'bg-red-600':     getApprovalStage(viewingCandidate) === 'rejected',
              }">
              {{ viewingCandidate.fullName.split(' ').map(n => n[0]).slice(0,2).join('') }}
            </div>
          </div>
          <div class="flex-1 w-full">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 class="text-xl font-extrabold text-gray-900">{{ viewingCandidate.fullName }}</h3>
                <p class="text-[#003399] font-semibold text-sm mt-0.5">{{ viewingCandidate.position }}</p>
              </div>
              <span class="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full border"
                :class="getStageInfo(getApprovalStage(viewingCandidate)).color">
                <component :is="getStageInfo(getApprovalStage(viewingCandidate)).icon" class="w-3.5 h-3.5" />
                {{ getStageInfo(getApprovalStage(viewingCandidate)).label }}
              </span>
            </div>
            <div class="mt-3 grid grid-cols-2 gap-x-6 gap-y-2.5 text-xs">
              <div><p class="text-gray-400 mb-0.5">Student ID</p><p class="font-bold text-gray-800">{{ viewingCandidate.studentId }}</p></div>
              <div v-if="viewingCandidate.lrn"><p class="text-gray-400 mb-0.5">LRN</p><p class="font-bold text-gray-800">{{ viewingCandidate.lrn }}</p></div>
              <div><p class="text-gray-400 mb-0.5">Grade Level</p><p class="font-bold text-gray-800">{{ viewingCandidate.gradeLevel }}</p></div>
              <div v-if="viewingCandidate.age"><p class="text-gray-400 mb-0.5">Age</p><p class="font-bold text-gray-800">{{ viewingCandidate.age }}</p></div>
              <div><p class="text-gray-400 mb-0.5">Party</p><p class="font-bold text-gray-800">{{ viewingCandidate.partyAffiliation || 'Independent' }}</p></div>
              <div><p class="text-gray-400 mb-0.5">Email</p><p class="font-bold text-gray-800 break-all">{{ viewingCandidate.email }}</p></div>
              <div v-if="viewingCandidate.religion"><p class="text-gray-400 mb-0.5">Religion</p><p class="font-bold text-gray-800">{{ viewingCandidate.religion }}</p></div>
              <div v-if="viewingCandidate.isTransferee !== undefined"><p class="text-gray-400 mb-0.5">Transferee</p><p class="font-bold text-gray-800">{{ viewingCandidate.isTransferee ? 'Yes' : 'No' }}</p></div>
              <div><p class="text-gray-400 mb-0.5">Applied</p><p class="font-bold text-gray-800">{{ new Date(viewingCandidate.applicationDate).toLocaleDateString() }}</p></div>
            </div>
          </div>
        </div>

        <!-- Eligibility Checklist -->
        <div v-if="viewingStudentProfile">
          <p class="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <CheckCheck class="w-3 h-3" /> Eligibility Checklist
          </p>
          <div class="rounded-xl overflow-hidden border border-gray-100 divide-y divide-gray-50">
            <div v-for="(check, i) in eligibilityChecks" :key="i"
              class="flex items-center gap-3 px-4 py-2.5 text-xs"
              :class="check.met ? 'bg-green-50' : 'bg-red-50'">
              <CheckCircle2 v-if="check.met" class="w-4 h-4 text-green-600 flex-shrink-0" />
              <XCircle v-else class="w-4 h-4 text-red-500 flex-shrink-0" />
              <span :class="check.met ? 'text-green-800' : 'text-red-700'" class="font-medium">{{ check.label }}</span>
            </div>
          </div>
        </div>

        <!-- Platform / Contribution -->
        <div>
          <p class="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">
            {{ viewingCandidate.contributionStatement ? 'Contribution Statement' : 'Campaign Platform' }}
          </p>
          <div class="border-l-[3px] border-[#003399]/30 bg-gray-50 rounded-r-xl pl-4 pr-4 py-3 text-sm text-gray-700 leading-relaxed whitespace-pre-wrap break-words">
            {{ viewingCandidate.contributionStatement || viewingCandidate.platform }}
          </div>
        </div>

        <!-- Reason for applying -->
        <div v-if="viewingCandidate.reasonForApplying">
          <p class="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Reason for Applying</p>
          <div class="border-l-[3px] border-[#003399]/30 bg-gray-50 rounded-r-xl pl-4 pr-4 py-3 text-sm text-gray-700 leading-relaxed whitespace-pre-wrap break-words">
            {{ viewingCandidate.reasonForApplying }}
          </div>
        </div>

        <!-- 3 things for MMA -->
        <div v-if="viewingCandidateReason">
          <p class="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Three Things CSA Can Do for MMA</p>
          <div class="border-l-[3px] border-[#003399]/30 bg-gray-50 rounded-r-xl pl-4 pr-4 py-3 text-sm text-gray-700 leading-relaxed whitespace-pre-wrap break-words">
            {{ viewingCandidateReason }}
          </div>
        </div>

        <!-- Rejection Reason -->
        <div v-if="viewingCandidate.status === 'rejected'" class="rounded-xl overflow-hidden border border-red-200">
          <div class="bg-red-600 px-4 py-2.5 flex items-center gap-2">
            <XCircle class="w-4 h-4 text-white" />
            <p class="text-white font-bold text-sm">Rejection Reason</p>
          </div>
          <div class="bg-red-50 px-4 py-3">
            <p v-if="viewingCandidateNote" class="text-red-800 italic text-sm">"{{ viewingCandidateNote }}"</p>
            <p v-else class="text-gray-400 text-sm italic">No reason provided.</p>
          </div>
        </div>

        <!-- Teacher Recommendations -->
        <div v-if="viewingStudentRecommendations && viewingStudentRecommendations.length > 0">
          <p class="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <FileText class="w-3.5 h-3.5 text-[#003399]" /> Teacher Recommendations ({{ viewingStudentRecommendations.length }})
          </p>
          <div class="space-y-2.5">
            <div v-for="rec in viewingStudentRecommendations" :key="rec.id"
              class="bg-blue-50 border border-blue-100 rounded-xl p-4">
              <div class="flex items-center gap-3 mb-2.5">
                <div class="w-9 h-9 bg-[#003399] rounded-full flex items-center justify-center flex-shrink-0">
                  <User class="w-4 h-4 text-white" />
                </div>
                <div class="flex-1 min-w-0">
                  <p class="font-bold text-[#003399] text-sm">{{ rec.teacherName }}</p>
                  <p class="text-xs text-gray-400 flex items-center gap-1"><Mail class="w-3 h-3" /> {{ rec.teacherEmail }}</p>
                </div>
                <span class="text-xs text-gray-400 flex-shrink-0">{{ new Date(rec.dateSubmitted).toLocaleDateString() }}</span>
              </div>
              <p class="text-sm text-gray-700 italic leading-relaxed bg-white rounded-lg px-3 py-2.5 border border-blue-100">
                "{{ rec.remarks }}"
              </p>
            </div>
          </div>
        </div>

        <!-- Eligibility Documents -->
        <div v-if="viewingCandidate.eligibilityDocuments && viewingCandidate.eligibilityDocuments.length > 0">
          <p class="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <FileText class="w-3 h-3" /> Submitted Documents ({{ viewingCandidate.eligibilityDocuments.length }})
          </p>
          <div class="rounded-xl border border-gray-100 overflow-hidden divide-y divide-gray-50">
            <div v-for="(doc, i) in viewingCandidate.eligibilityDocuments" :key="i"
              class="flex items-center gap-3 bg-white px-4 py-3">
              <div class="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center flex-shrink-0">
                <CheckCircle2 class="w-4 h-4 text-green-600" />
              </div>
              <div class="flex-1 min-w-0">
                <p class="font-semibold text-gray-800 text-sm truncate">{{ doc.requirementLabel }}</p>
                <p class="text-xs text-gray-400">{{ new Date(doc.submittedAt).toLocaleDateString() }}</p>
              </div>
              <a :href="doc.fileUrl" target="_blank" rel="noopener noreferrer"
                class="flex-shrink-0 flex items-center gap-1.5 text-xs font-bold text-[#003399] bg-blue-50 hover:bg-[#003399] hover:text-white px-3 py-1.5 rounded-lg transition-colors">
                <Eye class="w-3.5 h-3.5" /> View
              </a>
            </div>
          </div>
        </div>

        <!-- Approval History -->
        <div v-if="viewingCandidate.approvalHistory && viewingCandidate.approvalHistory.length > 0">
          <p class="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Approval History</p>
          <div class="space-y-1.5">
            <div v-for="(entry, i) in viewingCandidate.approvalHistory" :key="i"
              class="flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-xs"
              :class="entry.action === 'approved' ? 'bg-green-50 border-green-100' : 'bg-red-50 border-red-100'">
              <CheckCircle2 v-if="entry.action === 'approved'" class="w-3.5 h-3.5 text-green-600 flex-shrink-0" />
              <XCircle v-else class="w-3.5 h-3.5 text-red-500 flex-shrink-0" />
              <span class="font-bold" :class="entry.action === 'approved' ? 'text-green-700' : 'text-red-600'">
                {{ entry.action === 'approved' ? 'Approved' : 'Rejected' }}
              </span>
              <span class="text-gray-500">by {{ entry.role }}</span>
              <span class="text-gray-400 text-[11px]">({{ entry.approver }})</span>
              <span class="ml-auto text-gray-400 font-medium whitespace-nowrap">{{ new Date(entry.timestamp).toLocaleDateString() }}</span>
            </div>
            <div v-for="(entry, i) in viewingCandidate.approvalHistory.filter(e => e.comments)" :key="'c'+i"
              class="px-3 py-2 bg-gray-50 border border-gray-100 rounded-xl text-xs text-gray-500 italic">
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
      <div class="bg-gradient-to-r from-red-600 to-red-500 px-6 py-4 rounded-t-2xl flex items-center gap-2">
        <XCircle class="w-5 h-5 text-white" />
        <h3 class="text-base font-bold text-white">Reject Application</h3>
      </div>
      <div class="p-5 space-y-4">
        <p class="text-gray-600 text-sm">Provide a reason for rejecting this application:</p>
        <textarea
          v-model="rejectComment"
          placeholder="Enter rejection reason…"
          class="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm focus:border-red-400 focus:ring-2 focus:ring-red-400/20 min-h-[110px] resize-none transition-all outline-none"
        />
        <div class="flex gap-3">
          <button
            @click="showRejectModal = null; rejectComment = ''"
            class="flex-1 px-4 py-2.5 bg-gray-100 text-gray-700 rounded-xl hover:bg-gray-200 transition-colors text-sm font-semibold">
            Cancel
          </button>
          <button
            @click="() => { const c = candidates.find(c => c.id === showRejectModal); if (c) handleReject(c); }"
            class="flex-1 px-4 py-2.5 bg-red-600 text-white rounded-xl hover:bg-red-700 transition-colors text-sm font-semibold">
            Confirm Reject
          </button>
        </div>
      </div>
    </BaseModal>

  </div>
</template>
