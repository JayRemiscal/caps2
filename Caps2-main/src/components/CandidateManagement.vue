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
  <div class="p-2 sm:p-8">
    <!-- Success Notification -->
    <div v-if="showSuccess" class="fixed top-4 right-4 z-50 animate-in slide-in-from-top-5">
      <div class="bg-green-600 text-white px-6 py-4 rounded-xl shadow-2xl flex items-center gap-3">
        <CheckCircle2 class="w-6 h-6" />
        <span class="font-semibold">{{ successMessage }}</span>
      </div>
    </div>

    <div class="space-y-8 max-w-[1600px] mx-auto">
      <!-- Enhanced Header -->
      <div class="relative overflow-hidden bg-gradient-to-br from-[#003399] via-[#0044CC] to-[#0055DD] rounded-3xl shadow-2xl">
        <div class="absolute inset-0 bg-grid-white/[0.05] bg-[size:20px_20px]"></div>
        <div class="relative p-4 sm:p-8">
          <div class="flex items-start justify-between">
            <div class="flex-1">
              <div class="flex items-center gap-3 sm:gap-4 mb-3 sm:mb-4">
                <div class="w-10 h-10 sm:w-16 sm:h-16 bg-white/20 backdrop-blur-sm rounded-xl sm:rounded-2xl flex items-center justify-center shadow-lg flex-shrink-0">
                  <Award class="w-5 h-5 sm:w-9 sm:h-9 text-white" />
                </div>
                <div>
                  <h1 class="text-xl sm:text-4xl text-white font-bold leading-tight">
                    {{ isMainAdmin ? 'Candidate Management System' : isPrincipal ? 'Candidate Overview' : 'Approval Dashboard' }}
                  </h1>
                  <p class="text-blue-100 mt-1 sm:mt-2 text-xs sm:text-lg">
                    {{ isMainAdmin 
                      ? 'Manage all candidate applications and approval workflow' 
                      : isPrincipal
                      ? 'View-only access to all candidate applications'
                      : `Review and approve applications as ${getRoleDisplayName(userRole)}` }}
                  </p>
                </div>
              </div>
              
              <!-- Role Status Bar -->
              <div v-if="!isMainAdmin" class="mt-3 sm:mt-6 flex flex-wrap items-center gap-2 sm:gap-4">
                <div v-if="!isPrincipal" class="bg-white/10 backdrop-blur-sm px-3 sm:px-6 py-2 sm:py-3 rounded-xl border-2 border-white/20">
                  <span class="text-blue-100 text-sm">Your Role</span>
                  <p class="text-white font-bold text-lg">{{ getRoleDisplayName(userRole) }}</p>
                </div>
                <div v-if="isPrincipal" class="bg-amber-500/20 border-2 border-amber-400/50 px-6 py-3 rounded-xl">
                  <span class="text-amber-100 font-semibold">
                    👁️ View-Only Access - No approval rights
                  </span>
                </div>
                <div v-if="isTeacher" class="bg-blue-500/20 border-2 border-blue-400/50 px-6 py-3 rounded-xl">
                  <span class="text-blue-100 font-semibold">
                    📋 View-Only Access - You provide recommendations, not approvals
                  </span>
                </div>
                <div v-if="isTeacher && pendingCount === 0" class="bg-green-500/20 border-2 border-green-400/50 px-6 py-3 rounded-xl">
                  <span class="text-green-100 font-semibold">
                    ✓ All candidates visible for your reference
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Filters & Search -->
      <div class="bg-white rounded-2xl shadow-lg border-2 border-gray-100 p-3 sm:p-6">
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="md:col-span-2">
            <div class="relative">
              <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                placeholder="Search by name, ID, or position..."
                v-model="searchQuery"
                class="w-full pl-10 pr-4 py-3 border-2 border-gray-200 rounded-xl focus:border-[#003399] focus:ring-2 focus:ring-[#003399]/20 transition-all"
              />
            </div>
          </div>
          <div>
            <select
              v-model="filterPosition"
              class="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-[#003399] focus:ring-2 focus:ring-[#003399]/20 transition-all"
            >
              <option value="all">All Positions</option>
              <option v-for="position in positions" :key="position" :value="position">
                {{ position }}
              </option>
            </select>
          </div>
          <div>
            <select
              v-model="filterStage"
              class="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-[#003399] focus:ring-2 focus:ring-[#003399]/20 transition-all"
            >
              <option value="all">All Stages</option>
              <option value="pending-admin">Pending CeSA Admin</option>
              <option value="waiting-president">Waiting for President</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        </div>
      </div>

      <!-- Candidates List -->
      <div class="bg-white rounded-2xl shadow-lg border-2 border-gray-100 overflow-hidden">
        <div v-if="filteredCandidates.length === 0" class="p-16 text-center">
          <div class="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <Award class="w-10 h-10 text-gray-400" />
          </div>
          <h3 class="text-2xl font-bold text-gray-900 mb-2">No Candidates Found</h3>
          <p class="text-gray-500 mb-6">
            {{ searchQuery || filterPosition !== 'all' || filterStage !== 'all'
              ? 'Try adjusting your filters or search query'
              : 'Candidate applications will appear here once students apply' }}
          </p>
        </div>
        <div v-else class="flex flex-col gap-4 p-4">
          <div 
            v-for="(partyCandidates, party) in groupedCandidatesByParty" 
            :key="party"
            :class="[
              'border-2 rounded-2xl overflow-hidden shadow-sm',
              party === 'Independent'
                ? 'bg-amber-50/30 border-amber-200'
                : 'bg-white border-gray-100'
            ]"
          >
            <!-- Party/Independent Header -->
            <div 
              @click="toggleParty(party)"
              :class="[
                'flex items-center justify-between p-5 cursor-pointer transition-all border-b-2 border-transparent group',
                party === 'Independent'
                  ? 'bg-gradient-to-r from-amber-50 to-yellow-50 hover:bg-amber-100/50 hover:border-amber-200'
                  : 'bg-gradient-to-r from-white to-gray-50 hover:bg-blue-50/30 hover:border-blue-100'
              ]"
            >
              <div class="flex items-center gap-4">
                <div :class="[
                  'relative w-12 h-12 rounded-xl flex items-center justify-center shadow-sm border group-hover:scale-105 transition-transform',
                  party === 'Independent'
                    ? 'bg-gradient-to-br from-amber-100 to-yellow-50 border-amber-300'
                    : 'bg-gradient-to-br from-[#003399]/10 to-[#0044CC]/5 border-[#003399]/20'
                ]">
                  <User v-if="party === 'Independent'" class="w-6 h-6 text-amber-600" />
                  <Users v-else class="w-6 h-6 text-[#003399]" />
                  <span v-if="partyCandidates.some(c => getApprovalStage(c) === 'pending-admin')" class="absolute flex h-4 w-4" style="top: 0px; right: 0px;">
                    <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-80"></span>
                    <span class="relative inline-flex rounded-full h-4 w-4 bg-red-500 border-2 border-white shadow-sm"></span>
                  </span>
                </div>
                <div class="flex flex-col">
                  <div class="flex items-center gap-3">
                    <h3 :class="[
                      'font-extrabold text-xl tracking-tight',
                      party === 'Independent' ? 'text-amber-700' : 'text-gray-900'
                    ]">{{ party }}</h3>
                    <!-- Independent badge -->
                    <span v-if="party === 'Independent'" class="px-2.5 py-0.5 bg-amber-100 text-amber-700 text-xs font-bold rounded-full border border-amber-300 flex items-center gap-1">
                      <User class="w-3 h-3" /> No Party
                    </span>
                    <!-- Needs Review badge -->
                    <span v-if="partyCandidates.some(c => getApprovalStage(c) === 'pending-admin')" class="px-3 py-1 bg-red-50 text-red-700 text-xs font-bold rounded-full flex items-center gap-1.5 border border-red-200 shadow-sm">
                      <Clock class="w-3.5 h-3.5 text-red-500" />
                      Needs Review
                    </span>
                  </div>
                  <p class="text-sm text-gray-500 font-medium mt-0.5">{{ partyCandidates.length }} candidate{{ partyCandidates.length !== 1 ? 's' : '' }}</p>
                </div>
              </div>
              <div :class="[
                'w-10 h-10 flex items-center justify-center rounded-lg transition-colors',
                party === 'Independent' ? 'group-hover:bg-amber-100' : 'group-hover:bg-blue-50'
              ]">
                <ChevronDown :class="[
                  'w-5 h-5 transition-all duration-300',
                  party === 'Independent' ? 'text-amber-400 group-hover:text-amber-600' : 'text-gray-400 group-hover:text-[#003399]'
                ]" :style="{ transform: isPartyExpanded(party) ? 'rotate(180deg)' : 'none' }" />
              </div>
            </div>

            <!-- Party Candidates List -->
            <div class="grid transition-all duration-500 ease-in-out" :style="{ gridTemplateRows: isPartyExpanded(party) ? '1fr' : '0fr', opacity: isPartyExpanded(party) ? 1 : 0 }">
              <div class="overflow-hidden min-h-0">
                <div class="divide-y divide-gray-100 border-t-2 border-gray-100 bg-white">
                  <div
                v-for="candidate in partyCandidates"
                :key="candidate.id"
                :class="[
              'transition-all',
              expandedCandidate === candidate.id 
                ? 'bg-gradient-to-r from-blue-50 to-indigo-50' 
                : 'hover:bg-gradient-to-r hover:from-blue-50/30 hover:to-transparent'
            ]"
          >
            <!-- Collapsed View - Click to Expand -->
            <div
              @click="expandedCandidate = expandedCandidate === candidate.id ? null : candidate.id"
              class="p-6 cursor-pointer"
            >
              <div class="flex items-center gap-6">
                <!-- Candidate Photo -->
                <div class="flex-shrink-0">
                  <ImageWithFallback v-if="candidate.photo"
                    :src="candidate.photo"
                    :alt="candidate.fullName"
                    class="w-20 h-20 rounded-2xl object-cover shadow-lg border-2 border-white"
                  />
                  <div v-else class="w-20 h-20 rounded-2xl bg-gradient-to-br from-[#003399] to-[#66CCFF] flex items-center justify-center shadow-lg">
                    <User class="w-10 h-10 text-white" />
                  </div>
                </div>

                <!-- Candidate Summary -->
                <div class="flex-1 min-w-0">
                  <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-2">
                    <div class="flex-1">
                      <h3 class="text-xl font-bold text-slate-900 mb-1">{{ candidate.fullName }}</h3>
                      <div class="flex flex-wrap items-center gap-3 text-sm text-slate-600">
                        <span class="flex items-center gap-1.5">
                          <User class="w-4 h-4" />
                          {{ candidate.studentId }}
                        </span>
                        <span class="flex items-center gap-1.5">
                          <Award class="w-4 h-4" />
                          {{ candidate.position }}
                        </span>
                        <span class="flex items-center gap-1.5">
                          <GraduationCap class="w-4 h-4" />
                          {{ candidate.gradeLevel }}
                        </span>
                        <span v-if="candidate.partyAffiliation" class="flex items-center gap-1.5">
                          <Users class="w-4 h-4" />
                          {{ candidate.partyAffiliation }}
                        </span>
                      </div>
                    </div>
                    <div class="flex items-center gap-3">
                      <div :class="['px-4 py-2 rounded-xl border-2 font-bold text-sm whitespace-nowrap', getStageInfo(getApprovalStage(candidate)).color]">
                        <span v-if="getStageInfo(getApprovalStage(candidate)).yourTurn"> </span>
                        <span v-if="candidate.autoApproved && getApprovalStage(candidate) === 'approved'">🤖 </span>
                        {{ getStageInfo(getApprovalStage(candidate)).shortLabel }}
                      </div>
                      <div class="w-10 h-10 bg-[#003399] rounded-lg flex items-center justify-center transition-shadow shadow-md hover:shadow-lg">
                        <ChevronDown class="w-5 h-5 text-white transition-all duration-300" :style="{ transform: expandedCandidate === candidate.id ? 'rotate(180deg)' : 'none' }" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Expanded View - Full Details -->
            <div class="grid transition-all duration-500 ease-in-out" :style="{ gridTemplateRows: expandedCandidate === candidate.id ? '1fr' : '0fr', opacity: expandedCandidate === candidate.id ? 1 : 0 }">
              <div class="overflow-hidden min-h-0">
                <div class="px-6 pb-6 pt-2 space-y-4 bg-gradient-to-b from-blue-50/20 to-transparent" @click.stop>
              <!-- Contact Information -->
              <div class="bg-white rounded-xl border-2 border-[#66CCFF]/30 p-5">
                <h4 class="text-sm font-bold text-[#003399] mb-3 uppercase tracking-wide">Contact Information</h4>
                <div class="grid grid-cols-1 gap-3 text-sm">
                  <div class="flex items-center gap-2">
                    <Mail class="w-4 h-4 text-gray-500" />
                    <div>
                      <p class="text-xs text-gray-500">Email</p>
                      <p class="font-semibold text-gray-900">{{ candidate.email }}</p>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Approval History -->
              <div v-if="candidate.approvalHistory && candidate.approvalHistory.length > 0" class="bg-white rounded-xl border-2 border-[#66CCFF]/30 p-5">
                <h4 class="text-sm font-bold text-[#003399] mb-3 uppercase tracking-wide flex items-center gap-2">
                  Approval History
                  <span v-if="candidate.autoApproved" class="bg-gradient-to-r from-purple-500 to-indigo-500 text-white text-xs px-3 py-1 rounded-full font-bold">
                    🤖 Auto-Approved
                  </span>
                </h4>
                <div class="space-y-2">
                  <div
                    v-for="(entry, index) in candidate.approvalHistory"
                    :key="index"
                    :class="['flex items-center gap-3 p-3 rounded-lg border-2', 
                      entry.action === 'approved'
                        ? entry.role === 'System' 
                          ? 'bg-gradient-to-r from-purple-50 to-indigo-50 border-purple-200'
                          : 'bg-green-50 border-green-200'
                        : 'bg-red-50 border-red-200'
                    ]"
                  >
                    <template v-if="entry.action === 'approved'">
                      <div v-if="entry.role === 'System'" class="w-5 h-5 bg-gradient-to-r from-purple-500 to-indigo-500 rounded-full flex items-center justify-center">
                        <CheckCircle2 class="w-3 h-3 text-white" />
                      </div>
                      <CheckCircle2 v-else class="w-5 h-5 text-green-600" />
                    </template>
                    <XCircle v-else class="w-5 h-5 text-red-600" />

                    <div class="flex-1">
                      <p class="text-sm font-semibold text-slate-900">
                        {{ entry.action === 'approved' ? 'Approved' : 'Rejected' }} by {{ entry.role }} ({{ entry.approver }})
                      </p>
                      <p class="text-xs text-slate-600">
                        {{ new Date(entry.timestamp).toLocaleString() }}
                      </p>
                      <p v-if="entry.comments" class="text-sm text-slate-700 mt-1 italic">"{{ entry.comments }}"</p>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Actions -->
              <div class="bg-white rounded-xl border-2 border-[#66CCFF]/30 p-5">
                <h4 class="text-sm font-bold text-[#003399] mb-3 uppercase tracking-wide">Actions</h4>
                <div class="flex items-center gap-3 flex-wrap">
                  <button
                    @click="viewingCandidate = candidate"
                    class="flex items-center gap-2 px-4 py-2 bg-[#003399] text-white rounded-lg hover:bg-[#0044CC] transition-all shadow-lg"
                  >
                    <Eye class="w-4 h-4" />
                    View Full Details
                  </button>

                  <template v-if="canApprove(candidate) && !isPrincipal">
                    <button
                      @click="handleApprove(candidate)"
                      class="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-[#33AA33] to-[#66CC66] hover:from-[#2a8c2a] hover:to-[#33AA33] text-white font-bold rounded-lg transition-all shadow-lg"
                    >
                      <CheckCircle2 class="w-4 h-4" />
                      Approve
                    </button>
                    <button
                      @click="showRejectModal = candidate.id"
                      class="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-all shadow-lg"
                    >
                      <XCircle class="w-4 h-4" />
                      Reject
                    </button>
                  </template>

                  <button
                    v-if="isMainAdmin"
                    @click="handleDeleteCandidate(candidate.id)"
                    class="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-all shadow-lg ml-auto"
                  >
                    <Trash2 class="w-4 h-4" />
                    Delete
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
          <!-- View Candidate Modal -->
    <BaseModal :open="!!viewingCandidate" @update:open="!$event && (viewingCandidate = null)" maxWidth="3xl" :maxHeight="true">
      <template #header>
        <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] text-white px-6 py-4 flex items-center justify-between rounded-t-2xl z-10">
          <h2 class="text-2xl font-bold">Candidate Details</h2>
          <button
            @click="viewingCandidate = null"
            class="p-2 hover:bg-white/20 rounded-lg transition-colors"
          >
            <X class="w-6 h-6" />
          </button>
        </div>
      </template>

        <div v-if="viewingCandidate" class="p-6 space-y-6">
          <!-- Photo and Basic Info -->
          <div class="flex flex-col md:flex-row items-start gap-6">
            <ImageWithFallback v-if="viewingCandidate.photo"
              :src="viewingCandidate.photo"
              :alt="viewingCandidate.fullName"
              class="w-32 h-32 rounded-2xl object-cover shadow-lg mx-auto md:mx-0"
            />
            <div v-else class="w-32 h-32 rounded-2xl bg-gradient-to-br from-[#003399] to-[#66CCFF] flex items-center justify-center shadow-lg mx-auto md:mx-0">
              <User class="w-16 h-16 text-white" />
            </div>
            <div class="flex-1 w-full">
              <h3 class="text-2xl font-bold text-[#003399] mb-4 text-center md:text-left">{{ viewingCandidate.fullName }}</h3>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <span class="text-gray-600">Student ID:</span>
                  <p class="font-semibold text-[#003399]">{{ viewingCandidate.studentId }}</p>
                </div>
                <div v-if="viewingCandidate.lrn">
                  <span class="text-gray-600">LRN:</span>
                  <p class="font-semibold text-[#003399]">{{ viewingCandidate.lrn }}</p>
                </div>
                <div>
                  <span class="text-gray-600">Position:</span>
                  <p class="font-semibold text-[#003399]">{{ viewingCandidate.position }}</p>
                </div>
                <div>
                  <span class="text-gray-600">Grade Level:</span>
                  <p class="font-semibold text-[#003399]">{{ viewingCandidate.gradeLevel }}</p>
                </div>
                <div v-if="viewingCandidate.age">
                  <span class="text-gray-600">Age:</span>
                  <p class="font-semibold text-[#003399]">{{ viewingCandidate.age }}</p>
                </div>
                <div>
                  <span class="text-gray-600">Party Affiliation:</span>
                  <p class="font-semibold text-[#003399] flex items-center gap-2">
                    <Users class="w-4 h-4" />
                    {{ viewingCandidate.partyAffiliation || 'Independent' }}
                  </p>
                </div>
                <div>
                  <span class="text-gray-600">Email:</span>
                  <p class="font-semibold text-[#003399]">{{ viewingCandidate.email }}</p>
                </div>

                <div v-if="viewingCandidate.religion">
                  <span class="text-gray-600">Religion:</span>
                  <p class="font-semibold text-[#003399]">{{ viewingCandidate.religion }}</p>
                </div>
                <div v-if="viewingCandidate.isTransferee !== undefined">
                  <span class="text-gray-600">Transferee Status:</span>
                  <p class="font-semibold text-[#003399]">{{ viewingCandidate.isTransferee ? 'Transferee' : 'Not Transferee' }}</p>
                </div>
                <div>
                  <span class="text-gray-600">Applied:</span>
                  <p class="font-semibold text-[#003399]">
                    {{ new Date(viewingCandidate.applicationDate).toLocaleDateString() }}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <!-- Eligibility Verification Checklist -->
          <div v-if="viewingStudentProfile" class="mt-8 border-t-2 border-gray-100 pt-6">
            <h4 class="text-lg font-bold text-[#003399] mb-3 flex items-center gap-2">
              <CheckCheck class="w-5 h-5" />
              Eligibility Verification
            </h4>
            <div class="bg-gradient-to-br from-gray-50 to-white border-2 border-gray-200 rounded-xl p-5">
              <ul class="space-y-3">
                <li v-for="(check, index) in eligibilityChecks" :key="index"
                    :class="['flex items-start gap-3 p-3 rounded-lg border', check.met ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-800']">
                  <CheckCircle2 v-if="check.met" class="w-5 h-5 flex-shrink-0 mt-0.5" />
                  <XCircle v-else class="w-5 h-5 flex-shrink-0 mt-0.5" />
                  <span class="font-medium text-sm">{{ check.label }}</span>
                </li>
              </ul>
            </div>
          </div>

          <!-- Reason for Applying -->
          <div v-if="viewingCandidate.reasonForApplying">
            <h4 class="text-lg font-bold text-[#003399] mb-3">Reason for Applying</h4>
            <div class="bg-gradient-to-r from-[#F0F8FF] to-white border-2 border-[#66CCFF]/30 rounded-lg p-4 overflow-hidden">
               <p class="text-gray-700 whitespace-pre-wrap break-words">{{ viewingCandidate.reasonForApplying }}</p>
            </div>
          </div>

          <!-- Campaign Platform / Contribution Statement -->
          <div>
            <h4 class="text-lg font-bold text-[#003399] mb-3">
              {{ viewingCandidate.contributionStatement ? 'Contribution Statement' : 'Campaign Platform' }}
            </h4>
            <div class="bg-gradient-to-r from-[#F0F8FF] to-white border-2 border-[#66CCFF]/30 rounded-lg p-4 overflow-hidden">
              <p class="text-gray-700 whitespace-pre-wrap break-words">
                {{ viewingCandidate.contributionStatement || viewingCandidate.platform }}
              </p>
            </div>
          </div>
          
          <!-- Three Things for MMA / Reason For Joining -->
          <div v-if="viewingCandidateReason">
            <h4 class="text-lg font-bold text-[#003399] mb-3">
              2. List three things you think the Central Student Assembly can do to help Mindanao Mission Academy and our community.
            </h4>
            <div class="bg-gradient-to-r from-[#F0F8FF] to-white border-2 border-[#66CCFF]/30 rounded-lg p-4 overflow-hidden">
              <p class="text-gray-700 whitespace-pre-wrap break-words">
                {{ viewingCandidateReason }}
              </p>
            </div>
          </div>

          <!-- Rejection Reason (shown for rejected candidates) -->
          <div v-if="viewingCandidate.status === 'rejected'" class="rounded-xl overflow-hidden border-2 border-red-200">
            <div class="bg-gradient-to-r from-red-600 to-red-500 px-4 py-3 flex items-center gap-2">
              <XCircle class="w-5 h-5 text-white" />
              <h4 class="text-white font-bold">Rejection Reason</h4>
            </div>
            <div class="bg-red-50 p-4">
              <p v-if="viewingCandidateNote" class="text-red-800 italic text-sm">"{{ viewingCandidateNote }}"</p>
              <p v-else class="text-gray-500 text-sm italic">No reason provided.</p>
            </div>
          </div>
          <div v-if="viewingStudentRecommendations && viewingStudentRecommendations.length > 0">
            <h4 class="text-lg font-bold text-[#003399] mb-3 flex items-center gap-2">
              <FileText class="w-5 h-5" />
              Teacher Recommendations ({{ viewingStudentRecommendations.length }})
            </h4>
            <div class="space-y-3">
              <div
                v-for="rec in viewingStudentRecommendations"
                :key="rec.id"
                class="bg-gradient-to-r from-blue-50 to-indigo-50 border-2 border-blue-200 rounded-lg p-4"
              >
                <div class="flex items-start gap-3 mb-3">
                  <div class="w-10 h-10 bg-[#003399] rounded-full flex items-center justify-center flex-shrink-0">
                    <User class="w-5 h-5 text-white" />
                  </div>
                  <div class="flex-1">
                    <p class="font-bold text-[#003399] text-lg">{{ rec.teacherName }}</p>
                    <p class="text-sm text-gray-600 flex items-center gap-1.5 mb-1">
                      <Mail class="w-3.5 h-3.5" />
                      {{ rec.teacherEmail }}
                    </p>
                    <p class="text-xs text-gray-500">
                      Submitted: {{ new Date(rec.dateSubmitted).toLocaleDateString('en-US', { 
                        year: 'numeric', 
                        month: 'long', 
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      }) }}
                    </p>
                  </div>
                </div>
                <div class="bg-white rounded-lg p-4 border-2 border-blue-100 overflow-hidden">
                  <p class="text-sm font-semibold text-gray-700 mb-2">Recommendation Letter:</p>
                  <p class="text-gray-800 whitespace-pre-wrap break-words leading-relaxed italic">
                    "{{ rec.remarks }}"
                  </p>
                </div>
              </div>
            </div>
          </div>

          <!-- Eligibility Documents -->
          <div v-if="viewingCandidate.eligibilityDocuments && viewingCandidate.eligibilityDocuments.length > 0">
            <h4 class="text-lg font-bold text-[#003399] mb-3 flex items-center gap-2">
              <FileText class="w-5 h-5" />
              Eligibility Documents ({{ viewingCandidate.eligibilityDocuments.length }})
            </h4>
            <div class="space-y-3">
              <div
                v-for="(doc, index) in viewingCandidate.eligibilityDocuments"
                :key="index"
                class="bg-gradient-to-r from-[#F0F8FF] to-white border-2 border-[#66CCFF]/50 rounded-lg p-4 flex items-center justify-between"
              >
                <div class="flex items-center gap-3 flex-1">
                  <div class="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
                    <CheckCircle2 class="w-6 h-6 text-green-600" />
                  </div>
                  <div>
                    <p class="font-bold text-[#003399]">{{ doc.requirementLabel }}</p>
                    <p class="text-xs text-gray-500">
                      Submitted: {{ new Date(doc.submittedAt).toLocaleDateString('en-US', { 
                        year: 'numeric', 
                        month: 'short', 
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      }) }}
                    </p>
                  </div>
                </div>
                <a
                  :href="doc.fileUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="px-4 py-2 bg-[#003399] text-white rounded-lg hover:bg-[#0044CC] transition-all text-sm flex items-center gap-2"
                >
                  <Eye class="w-4 h-4" />
                  View Document
                </a>
              </div>
            </div>
          </div>

          <!-- Approval History -->
          <div v-if="viewingCandidate.approvalHistory && viewingCandidate.approvalHistory.length > 0">
            <h4 class="text-lg font-bold text-[#003399] mb-3">Approval History</h4>
            <div class="space-y-3">
              <div
                v-for="(entry, index) in viewingCandidate.approvalHistory"
                :key="index"
                :class="['p-4 rounded-lg border-2', 
                  entry.action === 'approved'
                    ? 'bg-green-50 border-green-200'
                    : 'bg-red-50 border-red-200'
                ]"
              >
                <div class="flex items-center gap-3 mb-2">
                  <CheckCircle2 v-if="entry.action === 'approved'" class="w-6 h-6 text-green-600" />
                  <XCircle v-else class="w-6 h-6 text-red-600" />
                  <div>
                    <p class="font-bold text-gray-900">
                      {{ entry.action === 'approved' ? 'Approved' : 'Rejected' }}
                    </p>
                    <p class="text-sm text-gray-600">
                      by {{ entry.role }} ({{ entry.approver }}) on {{ new Date(entry.timestamp).toLocaleString() }}
                    </p>
                  </div>
                </div>
                <p v-if="entry.comments" class="text-sm text-gray-700 ml-9 italic">"{{ entry.comments }}"</p>
              </div>
            </div>
          </div>
        </div>
    </BaseModal>    </div>
    </div>

    <!-- Reject Modal -->
    <BaseModal :open="!!showRejectModal" @update:open="!$event && (showRejectModal = null, rejectComment = '')" maxWidth="md">
        <div class="bg-red-600 text-white px-6 py-4 rounded-t-2xl">
          <h3 class="text-xl font-bold">Reject Application</h3>
        </div>
        <div class="p-6 space-y-4">
          <p class="text-gray-700">
            Please provide a reason for rejecting this application:
          </p>
          <textarea
            v-model="rejectComment"
            placeholder="Enter rejection reason..."
            class="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-red-500 focus:ring-2 focus:ring-red-500/20 min-h-[120px]"
          />
          <div class="flex gap-3">
            <button
              @click="showRejectModal = null; rejectComment = ''"
              class="flex-1 px-4 py-3 bg-gray-200 text-gray-700 rounded-xl hover:bg-gray-300 transition-colors"
            >
              Cancel
            </button>
            <button
              @click="() => {
                const candidate = candidates.find(c => c.id === showRejectModal);
                if (candidate) handleReject(candidate);
              }"
              class="flex-1 px-4 py-3 bg-red-600 text-white rounded-xl hover:bg-red-700 transition-colors"
            >
              Reject Application
            </button>
          </div>
        </div>
    </BaseModal>
  </div>
</template>
