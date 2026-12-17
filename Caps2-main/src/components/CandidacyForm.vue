<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed, watch } from 'vue';
import { X, CheckCircle2, XCircle, AlertTriangle, Shield, Users, Award, Info, Clock, AlertCircle, Send, User, Download, FileText } from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
import BaseModal from './common/BaseModal.vue';
import BaseSelect from './common/BaseSelect.vue';
interface Student {
  studentId: string;
  fullName: string;
  email: string;
  gradeLevel: string;
  gwa?: number;
  behaviorGrade?: 'A' | 'B' | 'C' | 'D';
  religion?: string;
  isBaptized?: boolean;
  isTransferee?: boolean;
  transferDate?: string;
  section?: string;
  currentSection?: string;
  age?: string | number;
  gender?: string;
  lrn?: string;
  contactNumber?: string;
  homeAddress?: string;
}
import { electionService } from '../services/electionService';
import { candidateService } from '../services/candidateService';
import { recommendationService } from '../services/recommendationService';
import { partyService } from '../services/partyService';
import { incidentService } from '../services/incidentService';
import { studentService } from '../services/studentService';
import { emailService } from '../services/emailService';
import { notificationService } from '../services/notificationService';
import { activityLogService } from '../services/activityLogService';
import { infoRequestService, type InfoRequest } from '../services/infoRequestService';
import { Lock, ClipboardList } from 'lucide-vue-next';

interface Position {
  id: string;
  title: string;
  description: string;
}

interface EligibilityCheck {
  met: boolean;
  label: string;
  reason?: string;
  icon: 'verified' | 'warning' | 'not-met';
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

interface BehaviorRecord {
  id: string;
  studentId: string;
  studentName: string;
  reason: string;
  createdAt: string;
  createdBy: string;
}

const props = defineProps<{
  currentStudent?: Student;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const formData = ref({
  positionApplying: '',
  partyAffiliation: '',
  platformStatement: '',
  reasonForJoining: '',
});

const positions = ref<Position[]>([]);
const eligibilityChecks = ref<EligibilityCheck[]>([]);
const receivedRecommendations = ref<TeacherRecommendation[]>([]);
const availableParties = ref<string[]>([]);
const newPartyName = ref<string>('');
const showCreateParty = ref(false);
const hasExistingApplication = ref(false);
const existingApplicationData = ref<{
  status: string;
  positionApplying: string;
  partyAffiliation?: string;
  platformStatement?: string;
  reasonForJoining?: string;
  submittedDate?: string;
  reviewedBy?: string;
  reviewerNote?: string;
} | null>(null);
const isEligible = ref(false);
const rejectionReason = ref('');
const partyMembershipStatus = ref<'approved' | 'pending' | 'rejected' | 'none'>('none');
const approvedPartyName = ref<string>('');
const affairIncidentStudentIds = ref<string[]>([]);
const studentProfilePhoto = ref(''); // profile photo loaded from students table
const isSubmitting = ref(false);
const candidateStatus = ref<'pending' | 'submitted' | 'pending_president_approval' | 'approved' | 'rejected' | null>(null);

// ── Question 2 (Three Things CeSA can do) State & Logic ──
const threeThings = ref<[string, string, string]>(['', '', '']);
const activeItemIndex = ref<number>(0);
const threeThingsWarning = ref<string>('');
let threeThingsWarningTimer: any = null;

const item0Ref = ref<HTMLTextAreaElement | null>(null);
const item1Ref = ref<HTMLTextAreaElement | null>(null);
const item2Ref = ref<HTMLTextAreaElement | null>(null);

const showThreeThingsWarning = (msg: string) => {
  threeThingsWarning.value = msg;
  if (threeThingsWarningTimer) clearTimeout(threeThingsWarningTimer);
  threeThingsWarningTimer = setTimeout(() => {
    threeThingsWarning.value = '';
  }, 3500);
};

const syncReasonForJoining = () => {
  const parts: string[] = [];
  if (threeThings.value[0].trim()) parts.push(`1. ${threeThings.value[0].trim()}`);
  if (threeThings.value[1].trim()) parts.push(`2. ${threeThings.value[1].trim()}`);
  if (threeThings.value[2].trim()) parts.push(`3. ${threeThings.value[2].trim()}`);
  formData.value.reasonForJoining = parts.join('\n');
};

const handleThreeThingsInput = (index: number) => {
  if (threeThingsWarning.value) threeThingsWarning.value = '';
  syncReasonForJoining();
};

const handleThreeThingsEnter = (index: number) => {
  const currentVal = threeThings.value[index].trim();
  if (!currentVal) {
    showThreeThingsWarning(`Please type something for number ${index + 1} first.`);
    if (index === 0) item0Ref.value?.focus();
    else if (index === 1) item1Ref.value?.focus();
    else item2Ref.value?.focus();
    return;
  }

  if (index === 0) {
    activeItemIndex.value = 1;
    item1Ref.value?.focus();
  } else if (index === 1) {
    activeItemIndex.value = 2;
    item2Ref.value?.focus();
  } else if (index === 2) {
    item2Ref.value?.blur();
    threeThingsWarning.value = '';
  }
  syncReasonForJoining();
};

const handleThreeThingsClick = (targetIndex: number) => {
  if (targetIndex === 0) {
    activeItemIndex.value = 0;
    item0Ref.value?.focus();
    return;
  }

  if (targetIndex === 1) {
    if (!threeThings.value[0].trim()) {
      showThreeThingsWarning('Please enter words in number 1 first.');
      activeItemIndex.value = 0;
      item0Ref.value?.focus();
      return;
    }
    activeItemIndex.value = 1;
    item1Ref.value?.focus();
    return;
  }

  if (targetIndex === 2) {
    if (!threeThings.value[0].trim()) {
      showThreeThingsWarning('Please enter words in number 1 first.');
      activeItemIndex.value = 0;
      item0Ref.value?.focus();
      return;
    }
    if (!threeThings.value[1].trim()) {
      showThreeThingsWarning('Please enter words in number 2 first.');
      activeItemIndex.value = 1;
      item1Ref.value?.focus();
      return;
    }
    activeItemIndex.value = 2;
    item2Ref.value?.focus();
    return;
  }
};

const handleThreeThingsFocus = (targetIndex: number) => {
  if (targetIndex === 1 && !threeThings.value[0].trim()) {
    showThreeThingsWarning('Please enter words in number 1 first.');
    item0Ref.value?.focus();
    return;
  }
  if (targetIndex === 2) {
    if (!threeThings.value[0].trim()) {
      showThreeThingsWarning('Please enter words in number 1 first.');
      item0Ref.value?.focus();
      return;
    }
    if (!threeThings.value[1].trim()) {
      showThreeThingsWarning('Please enter words in number 2 first.');
      item1Ref.value?.focus();
      return;
    }
  }
  activeItemIndex.value = targetIndex;
};

const handleThreeThingsBackspace = (index: number, event: KeyboardEvent) => {
  if (threeThings.value[index] === '' && index > 0) {
    event.preventDefault();
    if (index === 1) {
      activeItemIndex.value = 0;
      item0Ref.value?.focus();
    } else if (index === 2) {
      activeItemIndex.value = 1;
      item1Ref.value?.focus();
    }
  }
};

const threeThingsFilledCount = computed(() => {
  return threeThings.value.filter(t => t.trim().length > 0).length;
});

watch(() => formData.value.reasonForJoining, (newVal) => {
  if (!newVal) {
    threeThings.value = ['', '', ''];
    return;
  }
  const currentFormatted = [
    threeThings.value[0].trim() ? `1. ${threeThings.value[0].trim()}` : '',
    threeThings.value[1].trim() ? `2. ${threeThings.value[1].trim()}` : '',
    threeThings.value[2].trim() ? `3. ${threeThings.value[2].trim()}` : '',
  ].filter(Boolean).join('\n');

  if (newVal !== currentFormatted) {
    const lines = newVal.split('\n').map(l => l.trim()).filter(Boolean);
    const parsed: [string, string, string] = ['', '', ''];
    let idx = 0;
    for (const line of lines) {
      const cleaned = line.replace(/^\d+[\.\)]\s*/, '').trim();
      if (idx < 3) {
        parsed[idx] = cleaned || line;
        idx++;
      }
    }
    threeThings.value = parsed;
  }
}, { immediate: true });

const latestRequest = ref<InfoRequest | null>(null);
const showRequestModal = ref(false);
const requestNotes = ref('');
const isSubmittingRequest = ref(false);

const checkInfoRequest = async () => {
  if (!props.currentStudent) return;
  try {
    const requests = await infoRequestService.getByStudentId(props.currentStudent.studentId);
    latestRequest.value = requests.length > 0 ? requests[0] : null;
  } catch (e) { console.error('Failed to get info request', e); }
};

const handleSubmitRequest = async () => {
  if (!props.currentStudent || isSubmittingRequest.value) return;
  isSubmittingRequest.value = true;
  try {
    await infoRequestService.create({
      studentId: props.currentStudent.studentId,
      studentName: props.currentStudent.fullName,
      gradeLevel: props.currentStudent.gradeLevel,
      section: props.currentStudent.currentSection || props.currentStudent.section || '',
      notes: requestNotes.value,
    });

    // Notify the registrar via SES
    try {
      await emailService.sendRegistrarAlert(
        props.currentStudent.fullName,
        props.currentStudent.studentId,
        props.currentStudent.gradeLevel,
        props.currentStudent.currentSection || props.currentStudent.section || '',
        requestNotes.value
      );
    } catch (emailError) {
      console.warn('Failed to send email alert to registrar:', emailError);
    }

    await checkInfoRequest();
    showRequestModal.value = false;
  } catch (e: any) {
    console.error('Info Request Error:', e);
    alert('Failed to send request: ' + (e?.message || 'Unknown error. Check console.'));
  } finally {
    isSubmittingRequest.value = false;
  }
};

const MINIMUM_RECOMMENDATIONS = 3;

// Load positions from Supabase
const loadPositions = async () => {
  try {
    const dbPos = await electionService.getPositions();
    positions.value = dbPos.map(p => ({ id: p.id, title: p.title, description: '' }));
  } catch (e) { console.error('Failed to load positions:', e); }
};

// Load teacher recommendations from Supabase
const loadTeacherRecommendations = async () => {
  if (!props.currentStudent) return;
  try {
    receivedRecommendations.value = await recommendationService.getByStudent(props.currentStudent.studentId);
  } catch (e) { console.error('Failed to load recommendations:', e); }
};

// Load available approved parties from Supabase
const loadPartyList = async () => {
  try {
    const parties = await partyService.getAllParties();
    availableParties.value = parties.filter(p => p.status === 'approved').map(p => p.partyName);
  } catch (e) { console.error('Failed to load party list:', e); }
};

// Check if student already has an application (Supabase)
const checkForExistingApplication = async () => {
  if (!props.currentStudent) return;
  try {
    const existing = await candidateService.getApplicationByStudent(props.currentStudent.studentId);
    hasExistingApplication.value = !!existing;
    if (existing) {
      existingApplicationData.value = {
        status: existing.status,
        positionApplying: existing.positionApplying,
        partyAffiliation: existing.partyAffiliation,
        platformStatement: existing.platformStatement,
        reasonForJoining: existing.reasonForJoining,
        submittedDate: existing.submittedDate,
        reviewedBy: existing.reviewedBy,
        reviewerNote: existing.reviewerNote,
      };
      // Cross-reference candidates table to get the live admin/president approval status
      try {
        const allCandidates = await candidateService.getAllCandidates();
        const match = allCandidates.find(c => c.studentId === props.currentStudent!.studentId);
        candidateStatus.value = match?.status ?? null;
      } catch { candidateStatus.value = null; }
    }
  } catch (e) {
    hasExistingApplication.value = false;
    existingApplicationData.value = null;
    candidateStatus.value = null;
  }
};

// Check party membership status (Supabase)
const checkPartyMembershipStatus = async () => {
  if (!props.currentStudent) return;
  try {
    const membership = await partyService.getPartyByMember(props.currentStudent.studentId);
    if (membership) {
      partyMembershipStatus.value = membership.status as any;
      if (membership.status === 'approved') {
        approvedPartyName.value = membership.partyName;
        formData.value.partyAffiliation = membership.partyName;
      }
    } else {
      partyMembershipStatus.value = 'none';
    }
  } catch (e) {
    partyMembershipStatus.value = 'none';
  }
};

// Create party (President only) — saves to Supabase
const handleCreateParty = async () => {
  if (!newPartyName.value.trim() || !props.currentStudent) {
    alert('Please enter a party name'); return;
  }
  if (availableParties.value.includes(newPartyName.value.trim())) {
    alert('This party name already exists'); return;
  }
  try {
    // Check if student already created a party
    const existing = await partyService.getPartyByCreator(props.currentStudent.studentId);
    if (existing) {
      formData.value.partyAffiliation = existing.partyName;
      newPartyName.value = '';
      showCreateParty.value = false;
      await loadPartyList();
      alert(`You already created "${existing.partyName}". Your party affiliation is now set to "${existing.partyName}".`);
      return;
    }
    await partyService.upsertParty({
      id: `party_${Date.now()}`,
      partyName: newPartyName.value.trim(),
      creatorStudentId: props.currentStudent.studentId,
      status: 'pending',
    });
    formData.value.partyAffiliation = newPartyName.value.trim();
    newPartyName.value = '';
    showCreateParty.value = false;
    await loadPartyList();
    alert(`Party "${formData.value.partyAffiliation}" created! It will become official once your application is approved.`);
  } catch (e) { alert('Failed to create party'); }
};

// Cancel/remove the created party
const handleCancelParty = async () => {
  const partyToRemove = formData.value.partyAffiliation;
  if (!partyToRemove || !props.currentStudent) return;
  try {
    const party = await partyService.getPartyByCreator(props.currentStudent.studentId);
    if (party) await partyService.deleteParty(party.id);
  } catch (e) { console.error('Failed to cancel party', e); }
  formData.value.partyAffiliation = '';
  newPartyName.value = '';
  showCreateParty.value = true;
  await loadPartyList();
};

// Close form: if president created a party but didn't submit, delete it from DB
const handleClose = async () => {
  if (
    formData.value.positionApplying === 'President' &&
    formData.value.partyAffiliation &&
    !hasExistingApplication.value &&
    props.currentStudent
  ) {
    try {
      const party = await partyService.getPartyByCreator(props.currentStudent.studentId);
      // Only delete if it's still pending (not yet approved via submission)
      if (party && party.status === 'pending') {
        await partyService.deleteParty(party.id);
      }
    } catch (e) { console.error('Failed to clean up party on close:', e); }
  }
  emit('close');
};

// Check if student is eligible for a specific position (for filtering)
const isEligibleForPosition = (positionTitle: string): boolean => {
  if (!props.currentStudent) return false;

  // Check base eligibility requirements that apply to ALL positions
  const hasGWA = props.currentStudent.gwa !== undefined && props.currentStudent.gwa !== null;
  const gwaCheck = hasGWA && (props.currentStudent.gwa as number) >= 80;
  if (!gwaCheck) return false;

  // Check behavior records (Student Affairs incident records only)
  const hasRecord = affairIncidentStudentIds.value.includes(props.currentStudent!.studentId);
  if (hasRecord) return false;

  // Check behavior grade
  const hasBehaviorGrade = props.currentStudent.behaviorGrade !== undefined;
  const behaviorGradeCheck = hasBehaviorGrade && (props.currentStudent.behaviorGrade === 'A' || props.currentStudent.behaviorGrade === 'B');
  if (!behaviorGradeCheck) return false;

  // Check teacher recommendations
  const hasEnoughRecommendations = receivedRecommendations.value.length >= MINIMUM_RECOMMENDATIONS;
  if (!hasEnoughRecommendations) return false;

  // Check transferee requirement
  if (props.currentStudent.isTransferee) {
    let hasStudiedOneYear = false;
    if (props.currentStudent.transferDate) {
      const transferDate = new Date(props.currentStudent.transferDate);
      const oneYearLater = new Date(transferDate);
      oneYearLater.setFullYear(oneYearLater.getFullYear() + 1);
      hasStudiedOneYear = new Date() >= oneYearLater;
    }
    if (!hasStudiedOneYear) return false;
  }

  // President & VP for Religious Affairs: must be SDA Baptized AND Senior High
  const requiresSDA = positionTitle === 'President' || positionTitle === 'Vice President for Religious Affairs';
  // All other Vice Presidents: must be Senior High only
  const requiresSeniorHigh = requiresSDA || positionTitle.includes('Vice President');

  if (requiresSDA) {
    const religionCheck = props.currentStudent.religion?.toLowerCase().includes('adventist') ||
                         props.currentStudent.religion?.toLowerCase() === 'sda';
    const baptizedCheck = props.currentStudent.isBaptized === true ||
                         props.currentStudent.isBaptized === 'true' as any ||
                         String(props.currentStudent.isBaptized).toLowerCase() === 'true';
    const isSDABaptized = religionCheck && baptizedCheck;
    if (!isSDABaptized) return false;
  }

  if (requiresSeniorHigh) {
    const isSeniorHigh = props.currentStudent.gradeLevel === 'Grade 11' || props.currentStudent.gradeLevel === 'Grade 12';
    if (!isSeniorHigh) return false;
  }

  return true;
};

// Filter positions to show only those the student qualifies for
const qualifiedPositions = computed(() => {
  return positions.value.filter(position => isEligibleForPosition(position.title));
});

// Automatic Eligibility Check System
const checkEligibility = (): { eligible: boolean; checks: EligibilityCheck[]; rejectionReason: string } => {
  if (!props.currentStudent) {
    return { eligible: false, checks: [], rejectionReason: 'Student data not found' };
  }

  const checks: EligibilityCheck[] = [];
  let eligible = true;
  let currentRejectionReason = '';

  // Check 1: General Average ≥ 80
  const hasGWA = props.currentStudent.gwa !== undefined && props.currentStudent.gwa !== null;
  const gwaCheck = hasGWA && (props.currentStudent.gwa as number) >= 80;
  
  checks.push({
    met: gwaCheck,
    label: `General Average ≥ 80 (Current: ${hasGWA ? props.currentStudent.gwa : 'Not Set'})`,
    reason: !gwaCheck ? (hasGWA ? 'Your general average is below 80%' : 'General average not set by Registrar') : undefined,
    icon: gwaCheck ? 'verified' : 'not-met'
  });
  
  if (!gwaCheck) {
    eligible = false;
    currentRejectionReason = hasGWA ? `General Average below 80% (Current: ${props.currentStudent.gwa}%)` : 'General Average not set by Registrar';
  }

  // Check 2: No Student Affairs incident record
  const hasRecord = affairIncidentStudentIds.value.includes(props.currentStudent!.studentId);
  
  checks.push({
    met: !hasRecord,
    label: 'No Behavior Records in Student Affairs',
    reason: hasRecord ? 'You have behavior incident records' : undefined,
    icon: !hasRecord ? 'verified' : 'not-met'
  });
  
  if (hasRecord && eligible) {
    eligible = false;
    currentRejectionReason = 'Student has behavior incident records in Student Affairs';
  }

  // Check 3: Behavior Grade is A or B
  const hasBehaviorGrade = props.currentStudent.behaviorGrade !== undefined;
  const behaviorGradeCheck = hasBehaviorGrade && (props.currentStudent.behaviorGrade === 'A' || props.currentStudent.behaviorGrade === 'B');
  
  checks.push({
    met: behaviorGradeCheck,
    label: `Behavior Grade is A or B (Current: ${hasBehaviorGrade ? props.currentStudent.behaviorGrade : 'Not Set'})`,
    reason: !behaviorGradeCheck ? (hasBehaviorGrade ? `Behavior grade ${props.currentStudent.behaviorGrade} is below B` : 'Behavior grade not set by Registrar') : undefined,
    icon: behaviorGradeCheck ? 'verified' : 'not-met'
  });
  
  if (!behaviorGradeCheck && eligible) {
    eligible = false;
    currentRejectionReason = hasBehaviorGrade ? `Behavior grade ${props.currentStudent.behaviorGrade} is below B` : 'Behavior grade not set by Registrar';
  }

  // President & VP for Religious Affairs: must be SDA Baptized
  const requiresSDA = formData.value.positionApplying === 'President' ||
                     formData.value.positionApplying === 'Vice President for Religious Affairs';
  // All Vice Presidents (and President): must be Senior High
  const requiresSeniorHigh = requiresSDA || formData.value.positionApplying.includes('Vice President');

  if (requiresSDA) {
    const religionCheck = props.currentStudent.religion?.toLowerCase().includes('adventist') || 
                         props.currentStudent.religion?.toLowerCase() === 'sda';
    const baptizedCheck = props.currentStudent.isBaptized === true || 
                         props.currentStudent.isBaptized === 'true' as any || 
                         String(props.currentStudent.isBaptized).toLowerCase() === 'true';
    const isSDABaptized = religionCheck && baptizedCheck;
    
    checks.push({
      met: isSDABaptized,
      label: 'Must be Baptized Seventh-day Adventist (Required for President / VP for Religious Affairs)',
      reason: !isSDABaptized ? 'You must be a baptized SDA member for this position' : undefined,
      icon: isSDABaptized ? 'verified' : 'not-met'
    });
    if (!isSDABaptized && eligible) {
      eligible = false;
      currentRejectionReason = 'Must be a baptized Seventh-day Adventist for President or VP for Religious Affairs';
    }
  }

  // Check 5: Senior High required for President and ALL Vice Presidents
  if (requiresSeniorHigh) {
    const isSeniorHigh = props.currentStudent.gradeLevel === 'Grade 11' || props.currentStudent.gradeLevel === 'Grade 12';
    checks.push({
      met: isSeniorHigh,
      label: `Must be Senior High School student for this position (Current: ${props.currentStudent.gradeLevel})`,
      reason: !isSeniorHigh ? 'Only Senior High School students (Grade 11-12) can run for President or Vice President positions' : undefined,
      icon: isSeniorHigh ? 'verified' : 'not-met'
    });
    if (!isSeniorHigh && eligible) {
      eligible = false;
      currentRejectionReason = `Only Senior High School students can run for President/Vice President positions (Current: ${props.currentStudent.gradeLevel})`;
    }
  }

  // Check 6: At least 3 teacher recommendations
  const hasEnoughRecommendations = receivedRecommendations.value.length >= MINIMUM_RECOMMENDATIONS;
  
  checks.push({
    met: hasEnoughRecommendations,
    label: `At least ${MINIMUM_RECOMMENDATIONS} Teacher Recommendations (Current: ${receivedRecommendations.value.length})`,
    reason: !hasEnoughRecommendations ? `You need ${MINIMUM_RECOMMENDATIONS - receivedRecommendations.value.length} more recommendation(s)` : undefined,
    icon: hasEnoughRecommendations ? 'verified' : 'not-met'
  });
  
  if (!hasEnoughRecommendations && eligible) {
    eligible = false;
    currentRejectionReason = `Need at least ${MINIMUM_RECOMMENDATIONS} teacher recommendations (Current: ${receivedRecommendations.value.length})`;
  }

  // Check 7: Transferee must have studied at MMA for at least one school year
  if (props.currentStudent.isTransferee) {
    let hasStudiedOneYear = false;
    
    if (props.currentStudent.transferDate) {
      const transferDate = new Date(props.currentStudent.transferDate);
      const oneYearLater = new Date(transferDate);
      oneYearLater.setFullYear(oneYearLater.getFullYear() + 1);
      hasStudiedOneYear = new Date() >= oneYearLater;
    }
    
    checks.push({
      met: hasStudiedOneYear,
      label: 'Transferee: Must have studied at MMA for at least one school year',
      reason: !hasStudiedOneYear ? 'You must complete at least one school year at MMA' : undefined,
      icon: hasStudiedOneYear ? 'verified' : 'not-met'
    });
    
    if (!hasStudiedOneYear && eligible) {
      eligible = false;
      currentRejectionReason = 'Transferee students must have studied at MMA for at least one school year';
    }
  } else {
    // Non-transferee
    checks.push({
      met: true,
      label: 'Non-transferee student',
      icon: 'verified'
    });
  }

  return { eligible, checks, rejectionReason: currentRejectionReason };
};

// Re-check eligibility when position or recommendations change
watch([() => formData.value.positionApplying, receivedRecommendations, () => props.currentStudent], async () => {
  if (formData.value.positionApplying && props.currentStudent) {
    const result = checkEligibility();
    eligibilityChecks.value = result.checks;
    isEligible.value = result.eligible;
    rejectionReason.value = result.rejectionReason;

    // If running as President, auto-load their created party if one exists in database
    if (formData.value.positionApplying === 'President') {
      try {
        const existingParty = await partyService.getPartyByCreator(props.currentStudent.studentId);
        if (existingParty && (!formData.value.partyAffiliation || formData.value.partyAffiliation === 'Independent')) {
          formData.value.partyAffiliation = existingParty.partyName;
          showCreateParty.value = false;
        }
      } catch (err) {
        console.error('Failed to load president created party on position change:', err);
      }
    }
  }
});

onMounted(async () => {
  await Promise.all([
    loadPositions(),
    loadTeacherRecommendations(),
    loadPartyList(),
    checkForExistingApplication(),
    checkPartyMembershipStatus(),
    checkInfoRequest(),
  ]);

  // If student previously created a party as President, pre-populate it
  if (props.currentStudent) {
    try {
      const existingParty = await partyService.getPartyByCreator(props.currentStudent.studentId);
      if (existingParty && (!formData.value.partyAffiliation || formData.value.partyAffiliation === 'Independent')) {
        formData.value.partyAffiliation = existingParty.partyName;
        showCreateParty.value = false;
      }
    } catch (err) {
      console.error('Failed to check existing party on mount:', err);
    }
  }
  try {
    const incidents = await incidentService.getAll();
    const affairIncidents = incidents.filter((r: any) => r.recordType === 'incident');
    affairIncidentStudentIds.value = [...new Set(affairIncidents.map((r: any) => r.studentId))];
  } catch (e) { console.error('Failed to load incident records:', e); }

  window.addEventListener('recommendationsUpdated', loadTeacherRecommendations);

  // Load profile photo for the candidate photo
  if (props.currentStudent) {
    studentProfilePhoto.value = (props.currentStudent as any).profilePhoto || '';
    if (props.currentStudent.studentId) {
      try {
        const s = await studentService.getById(props.currentStudent.studentId);
        if (s && (s as any).profilePhoto) studentProfilePhoto.value = (s as any).profilePhoto;
      } catch { /* ignore */ }
    }
  }
});

onUnmounted(() => {
  window.removeEventListener('recommendationsUpdated', loadTeacherRecommendations);
});

const handleSubmit = async () => {
  if (isSubmitting.value) return;
  if (!props.currentStudent) { alert('Student data not found'); return; }
  if (!formData.value.positionApplying) { alert('Please select a position you are applying for'); return; }

  // If applying for President, check if they created a party so it doesn't fall back to Independent
  if (formData.value.positionApplying === 'President') {
    try {
      const createdParty = await partyService.getPartyByCreator(props.currentStudent.studentId);
      if (createdParty && createdParty.partyName && (!formData.value.partyAffiliation || formData.value.partyAffiliation === 'Independent')) {
        formData.value.partyAffiliation = createdParty.partyName;
      }
    } catch (err) {
      console.warn('Failed to verify party creator on submit:', err);
    }
  }

  if (!formData.value.partyAffiliation) { alert('Please select or create a party affiliation'); return; }
  if (!formData.value.platformStatement || formData.value.platformStatement.trim().length < 50) {
    alert('Platform statement must be at least 50 characters'); return;
  }
  if (threeThingsFilledCount.value < 3 || !formData.value.reasonForJoining || formData.value.reasonForJoining.trim().length < 10) {
    alert('Please list all three things you think the Central Student Assembly can do');
    if (!threeThings.value[0].trim()) {
      activeItemIndex.value = 0;
      item0Ref.value?.focus();
    } else if (!threeThings.value[1].trim()) {
      activeItemIndex.value = 1;
      item1Ref.value?.focus();
    } else {
      activeItemIndex.value = 2;
      item2Ref.value?.focus();
    }
    return;
  }

  const eligibilityResult = checkEligibility();

  // Use 'submitted' for candidacy_applications (DB constraint accepts this).
  // The candidates table will use 'pending' for admin review queue.
  // Only ineligible students are auto-rejected.
  const appStatus = !eligibilityResult.eligible ? 'rejected' : 'submitted';
  const eligible = eligibilityResult.eligible;
  const autoReason = eligibilityResult.rejectionReason;

  const appId = Date.now().toString();
  const application = {
    id: appId,
    studentId: props.currentStudent.studentId,
    fullName: props.currentStudent.fullName,
    email: props.currentStudent.email,
    gradeLevel: props.currentStudent.gradeLevel,
    positionApplying: formData.value.positionApplying,
    partyAffiliation: formData.value.partyAffiliation,
    platformStatement: formData.value.platformStatement,
    reasonForJoining: formData.value.reasonForJoining,
    photoUrl: studentProfilePhoto.value || undefined,
    status: appStatus as any,
    submittedDate: new Date().toISOString(),
    isDraft: false,
  };

  isSubmitting.value = true;
  try {
    await candidateService.upsertApplication(application);
  } catch (e) {
    console.error('Failed to save application:', e);
    alert('Failed to save application. Please try again.');
    isSubmitting.value = false;
    return;
  }

  if (eligible) {
    // Eligible — add to candidates table as 'pending' so admin can review
    try {
      await candidateService.upsertCandidate({
        id: appId,
        studentId: props.currentStudent.studentId,
        fullName: props.currentStudent.fullName,
        email: props.currentStudent.email,
        gradeLevel: props.currentStudent.gradeLevel,
        position: formData.value.positionApplying,
        platform: formData.value.platformStatement,
        partyAffiliation: formData.value.partyAffiliation,
        status: 'pending',
        applicationDate: new Date().toISOString(),
        photoUrl: studentProfilePhoto.value || undefined,
      });
    } catch (e) {
      console.error('Failed to register candidate entry:', e);
    }
    
    // Trigger admin in-app and email alert
    try {
      const prefs = await notificationService.getAdminPreferences();
      if (prefs.system !== false) {
        await notificationService.create({
          id: `notif_cand_${appId}`,
          recipientType: 'admin',
          recipientId: 'admin',
          title: 'New Candidacy Application',
          message: `${props.currentStudent.fullName} applied for ${formData.value.positionApplying} (${formData.value.partyAffiliation || 'Independent'}).`,
          isRead: false,
          notificationType: 'candidacy_application',
          relatedId: appId,
        });
      }

      if (prefs.email) {
        const dateStr = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        await emailService.sendAdminAlert(
          props.currentStudent.fullName,
          formData.value.positionApplying,
          formData.value.partyAffiliation || 'Independent',
          dateStr
        );
      }
    } catch (e: any) {
      console.error('Failed to send admin alerts:', e);
    }

    // Trigger candidacy submission confirmation to student
    try {
      if (props.currentStudent.email) {
        await emailService.sendCandidacySubmitted(
          props.currentStudent.email,
          props.currentStudent.fullName,
          props.currentStudent.studentId,
          formData.value.positionApplying,
          formData.value.partyAffiliation || 'Independent'
        );
      }
    } catch (e: any) {
      console.error('Failed to send student confirmation email:', e);
    }

    // Trigger notification and email to party president if applying under an existing party
    const targetParty = formData.value.partyAffiliation;
    if (targetParty && targetParty !== 'Independent' && formData.value.positionApplying !== 'President') {
      try {
        const partyObj = await partyService.getPartyByName(targetParty);
        if (partyObj && partyObj.creatorStudentId && partyObj.creatorStudentId !== props.currentStudent.studentId) {
          // 1. In-App notification for the party president's bell
          await notificationService.create({
            id: `notif_${Date.now()}_party_app`,
            recipientType: 'student',
            recipientId: partyObj.creatorStudentId,
            title: 'New Party Member Application',
            message: `${props.currentStudent.fullName} has applied to run for ${formData.value.positionApplying} under your party (${partyObj.partyName}).`,
            isRead: false,
            notificationType: 'party_application',
            relatedId: appId,
          });

          // 2. Email alert to the party president
          const presidentUser = await studentService.getById(partyObj.creatorStudentId);
          if (presidentUser?.email) {
            emailService.sendPartyApplicationAlert(
              presidentUser.email,
              presidentUser.fullName,
              partyObj.partyName,
              props.currentStudent.fullName,
              formData.value.positionApplying,
              props.currentStudent.gradeLevel
            ).catch(err => console.error('Failed to email party president:', err));
          }
        }
      } catch (partyAlertErr) {
        console.error('Failed to notify party president:', partyAlertErr);
      }
    }

    alert('📋 Application submitted! Your application is now under review by the CeSA admin. You will be notified once a decision is made.');
    
    try {
      await activityLogService.log(props.currentStudent.fullName, 'student', 'APPLY_CANDIDACY', `Applied for ${formData.value.positionApplying} under ${formData.value.partyAffiliation || 'Independent'}`);
    } catch (e) {
      console.error('Failed to log candidacy application:', e);
    }
    
    window.dispatchEvent(new Event('candidatesUpdated'));

  } else {
    // Ineligible — auto-rejected
    // Clean up party if president was rejected
    if (formData.value.positionApplying === 'President') {
      try {
        const party = await partyService.getPartyByCreator(props.currentStudent.studentId);
        if (party && party.status === 'pending') await partyService.deleteParty(party.id);
      } catch (e) { /* ignore */ }
      partyMembershipStatus.value = 'rejected';
    }
    alert(`❌ Application Rejected: ${autoReason}`);
  }

  emit('close');
  isSubmitting.value = false;
};

const hasBehaviorRecords = computed(() => {
  return affairIncidentStudentIds.value.includes(props.currentStudent?.studentId ?? '');
});

const handleWithdrawCandidacy = async () => {
  if (!props.currentStudent || !existingApplicationData.value) return;
  const isPresident = existingApplicationData.value.positionApplying === 'President';
  const party = existingApplicationData.value.partyAffiliation;

  if (isPresident) {
    if (!await (window as any).$confirm('WARNING: As a Presidential candidate, withdrawing will also delete your party and remove all applications under it.\n\nAre you absolutely sure you want to withdraw?')) return;
  } else {
    if (!await (window as any).$confirm('Are you sure you want to withdraw your candidacy? Your application will be deleted and you will be removed from your party.')) return;
  }

  isSubmitting.value = true;
  try {
    const withdrawnPosition = existingApplicationData.value.positionApplying || 'Position';
    await candidateService.withdrawCandidacy(props.currentStudent.studentId, party, isPresident);
    
    // Reset state locally
    hasExistingApplication.value = false;
    existingApplicationData.value = null;
    candidateStatus.value = null;
    formData.value = { positionApplying: '', partyAffiliation: '', platformStatement: '', reasonForJoining: '' };
    threeThings.value = ['', '', ''];
    
    alert('You have successfully withdrawn your candidacy.');
    
    try {
      await activityLogService.log(props.currentStudent.fullName, 'student', 'WITHDRAW_CANDIDACY', `Withdrew candidacy for ${withdrawnPosition}`);
    } catch (e) {
      console.error('Failed to log withdrawal:', e);
    }
    
    emit('close');
    window.dispatchEvent(new Event('candidatesUpdated'));
    window.dispatchEvent(new Event('partyApplicationsUpdated'));
  } catch (e) {
    console.error('Failed to withdraw candidacy:', e);
    alert('Failed to withdraw candidacy. Please try again.');
  } finally {
    isSubmitting.value = false;
  }
};

const downloadApplication = async () => {
  const app = existingApplicationData.value;
  const studentProp = props.currentStudent;
  if (!app || !studentProp) return;

  // Fetch the full student record from the DB to ensure all fields
  // (homeAddress, contactNumber, lrn, age, etc.) are present
  let fullStudent: any = studentProp;
  try {
    const fresh = await studentService.getById(studentProp.studentId);
    if (fresh) fullStudent = fresh;
  } catch { /* use prop as fallback */ }

  const student = fullStudent;

  let recos: any[] = [];
  try {
    recos = await recommendationService.getByStudent(student.studentId);
  } catch { /* ignore */ }

  const statusColor = app.status === 'approved' ? '#16a34a' : app.status === 'submitted' ? '#d97706' : '#dc2626';
  const statusLabel = app.status === 'approved' ? 'APPROVED' : app.status === 'submitted' ? 'PENDING APPROVAL' : app.status.toUpperCase();
  const submittedDate = app.submittedDate ? new Date(app.submittedDate).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : 'N/A';
  const printDate = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });


  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <!--<title>Candidacy Application - ${student.fullName}</title>-->
      <style>
        @page { size: A4; margin: 0.5in 0.6in; }
        body { font-family: 'Times New Roman', Times, serif; font-size: 11pt; color: black; background: white; margin: 0; padding: 0; }
        * { box-sizing: border-box; }
        .page-break { page-break-after: always; }
        
        /* Header */
        .header { text-align: center; position: relative; margin-bottom: 20px; padding-top: 10px; }
        .school-logo { position: absolute; left: 10px; top: -10px; width: 1.2in; height: 1.2in; object-fit: contain; }
        .id-box { position: absolute; right: 0; top: 0; width: 1.5in; height: 1.5in; border: 1px solid black; display: flex; align-items: center; justify-content: center; font-size: 10pt; }
        .header p { margin: 2px 0; }
        .school-name { font-size: 14pt; font-weight: bold; }
        .motto { font-style: italic; font-size: 10pt; }
        .form-title { font-size: 12pt; font-weight: bold; margin-top: 20px; }
        
        /* Data Tables */
        .data-table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
        .data-table td { border: 1px solid black; padding: 4px 6px; }
        
        /* Declarations */
        .declarations { font-size: 10pt; margin-top: 10px; }
        .declarations ol { list-style-type: lower-alpha; margin-top: 5px; margin-bottom: 15px; padding-left: 40px; }
        .declarations li { margin-bottom: 2px; }
        
        .date-line { margin-top: 15px; font-size: 10pt; }
        .underline { border-bottom: 1px solid black; display: inline-block; min-width: 80px; }
        
        /* Questions */
        .question { margin-top: 20px; font-size: 10pt; }
        .answer-lines { margin-top: 5px; }
        .line { border-bottom: 1px solid black; height: 20px; width: 100%; margin-bottom: 5px; }
        .platform-text { font-family: inherit; font-size: 10pt; color: #111; margin: 5px 0 10px 20px; white-space: pre-wrap; font-style: italic; }
        
        /* Applicant Signature */
        .applicant-sign { margin-top: 40px; text-align: center; }
        .sign-line { border-top: 1px solid black; width: 300px; margin: 0 auto; padding-top: 2px; font-size: 9pt; }
        
        /* Certification */
        .certification { margin-top: 30px; text-align: center; border-top: 3px solid black; padding-top: 15px; }
        .cert-title { font-weight: bold; font-size: 14pt; letter-spacing: 2px; margin-bottom: 10px; }
        .cert-text { font-size: 10pt; margin-bottom: 15px; }
        
        .remarks-container { text-align: left; font-size: 10pt; margin-bottom: 15px; }
        .remarks-box { border: 1px solid black; width: 100%; height: 40px; margin-top: 5px; display: flex; }
        .remarks-left { width: 70%; border-right: 1px solid black; }
        .remarks-right { width: 30%; text-align: center; font-size: 9pt; padding-top: 5px; display: flex; flex-direction: column; justify-content: center; }
        .sig-name { font-weight: bold; text-decoration: underline; }
        
        .cert-footer-text { font-size: 9pt; margin: 20px 0; text-align: center; }
        
        .three-signs { display: flex; justify-content: space-between; margin-top: 40px; text-align: center; font-size: 9pt; }
        .three-signs > div { width: 30%; }
        
        /* Page 2 - Recommendations */
        .reco-title { font-weight: bold; font-size: 14pt; text-align: center; letter-spacing: 2px; margin-top: 20px; margin-bottom: 15px; }
        .reco-desc { font-size: 10pt; text-align: center; margin-bottom: 15px; }
        
        .reco-table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
        .reco-table th, .reco-table td { border: 1px solid black; padding: 10px 5px; text-align: center; font-size: 10pt; }
        .reco-table th { padding: 5px; }
        
        .notes { font-size: 9pt; margin-top: 10px; }
        .notes ol { padding-left: 30px; margin-top: 5px; }
        .notes li { margin-bottom: 3px; }
        
        .noted-by { margin-top: 30px; font-size: 10pt; }
        .sponsor-head { text-align: center; margin-top: 30px; font-size: 9pt; }
        
        .sponsors-grid { display: flex; flex-wrap: wrap; justify-content: space-between; margin-top: 30px; text-align: center; font-size: 9pt; }
        .sponsor-block { width: 23%; margin-bottom: 30px; }
        
        .approved-by { margin-top: 20px; font-size: 10pt; }
        .two-signs { display: flex; justify-content: space-around; margin-top: 40px; text-align: center; font-size: 9pt; }
        
        .bottom-notes { font-size: 9pt; margin-top: 40px; }
        .bottom-notes ul { padding-left: 20px; margin-top: 5px; }
        
        @media print { body { padding: 0; } }
      </style>
    </head>
    <body>
      <!-- PAGE 1 -->
      <div class="header">
        <img src="${mmaLogo}" class="school-logo" alt="Logo" />
        <p>Republic of the Philippines</p>
        <p class="school-name">MINDANAO MISSION ACADEMY</p>
        <p class="motto">"The School that Offers Something Better"</p>
        <p>9024 Manticao, Misamis Oriental</p>
        
        <div class="id-box">2x2 ID Photo</div>
        
        <p class="form-title">CENTRAL STUDENT ASSEMBLY<br>APPLICATION FOR CANDIDACY</p>
      </div>

      <table class="data-table">
        <tr>
          <td colspan="2">Name: <span style="font-weight:bold;margin-left:5px;">${student.fullName}</span></td>
          <td style="width:20%;">Age: <span style="font-weight:bold;margin-left:5px;">${student.age || ''}</span></td>
          <td style="width:30%;">LRN: <span style="font-weight:bold;margin-left:5px;">${student.lrn || ''}</span></td>
        </tr>
        <tr>
          <td colspan="4">Present Address: <span style="font-weight:bold;margin-left:5px;">${student.homeAddress || ''}</span></td>
        </tr>
        <tr>
          <td colspan="4">Home Address: <span style="font-weight:bold;margin-left:5px;">${student.homeAddress || ''}</span></td>
        </tr>
        <tr>
          <td colspan="4">Contact Number: <span style="font-weight:bold;margin-left:5px;">${student.contactNumber || ''}</span></td>
        </tr>
        <tr>
          <td colspan="4">Position Applying for: <span style="font-weight:bold;margin-left:5px;">${app.positionApplying}</span></td>
        </tr>
        <tr>
          <td colspan="4">Political Party Affiliation: <span style="font-weight:bold;margin-left:5px;">${app.partyAffiliation || 'Independent'}</span></td>
        </tr>
      </table>

      <div class="declarations">
        <p>I further declare the following:</p>
        <ol>
          <li>I am a bona fide member of the Assembly;</li>
          <li>I am of good moral and academic standing;</li>
          <li>I have a conduct grade not lower than B-;</li>
          <li>I have a grade point average of at least 80% in each subject including Pathfinder and Work Education of the previous school year;</li>
          <li>For the President and the Vice-President for Religious Affairs: I am a baptized SDA member.</li>
          <li>For the President, Vice President for Religious Affairs and Vice President for Social Affairs: I am a senior high school student.</li>
          <li>I have been a student of MMA for at least one school year.</li>
        </ol>
      </div>

      <p class="date-line">Signed on this <span class="underline"></span> day of <span class="underline"></span>, 20<span class="underline" style="min-width:30px;"></span>, at Mindanao Mission Academy, Manticao, Misamis Oriental.</p>

      <div class="question">
        <p>1. I would like to be on the Central Student Assembly because:</p>
        <div class="platform-text">${app.platformStatement || ''}</div>
        <div class="answer-lines">
          <div class="line"></div>
          <div class="line"></div>
          <div class="line"></div>
        </div>
      </div>

      <div class="question">
        <p>2. List three things you think the Central Student Assembly can do to help Mindanao Mission Academy and our community.</p>
        <div class="platform-text" style="white-space: pre-wrap;">${app.reasonForJoining || ''}</div>
        <div class="answer-lines">
          <div class="line"></div>
          <div class="line"></div>
          <div class="line"></div>
        </div>
      </div>

      <div class="applicant-sign">
        <div style="font-weight:bold; font-size: 12pt; margin-bottom: 2px;">${student.fullName}</div>
        <div class="sign-line">Applicant's signature above printed name</div>
      </div>

      <div class="certification">
        <div class="cert-title">CERTIFICATION</div>
        <p class="cert-text">The applicant has a good moral character and is currently carrying the normal load prescribed by this institution.</p>
        
        <div class="remarks-container">
          Remarks:
          <div class="remarks-box">
            <div class="remarks-left"></div>
            <div class="remarks-right">
              <span class="sig-name">Feelyn C. Abesta, LPT</span>
              <span>JHS School Registrar</span>
            </div>
          </div>
          <div class="remarks-box">
            <div class="remarks-left"></div>
            <div class="remarks-right">
              <span class="sig-name">Darlene C. Dulanas, LPT, MAT</span>
              <span>SHS School Registrar</span>
            </div>
          </div>
        </div>

        <p class="cert-footer-text">The applicant has not been found guilty of any disciplinary case or any act of moral turpitude, as defined in the Student Behavior Code.</p>

        <div class="three-signs">
          <div>
            <div class="sig-name">Ivan Carl Gracianio, LPT</div>
            <div>Chairperson, CeSA</div>
          </div>
          <div>
            <div class="sig-name">Romel E. Barte, LPT</div>
            <div>Students Affair Coordinator</div>
          </div>
          <div>
            <div class="sig-name">Jeaneffer L. Blanza, JD</div>
            <div>School Principal</div>
          </div>
        </div>
      </div>

      <div class="page-break"></div>

      <!-- PAGE 2 -->
      <div class="reco-title">RECOMMENDATIONS</div>
      <p class="reco-desc">The faculty members have the option to use a separated sheet and place it in a sealed envelope addressed to Mr. Ihsar Dan S. Ompoc, CeSA Chairperson.</p>
      
      <table class="reco-table">
        <tr>
          <th style="width:30%;">Name of Teacher</th>
          <th style="width:50%;">Remarks/Recommendations</th>
          <th style="width:20%;">Signature</th>
        </tr>
        <tr><td style="height:40px; text-align:left; padding-left:10px;">1. ${recos[0]?.teacherName || ''}</td><td style="text-align:left;">${recos[0]?.remarks || ''}</td><td style="text-align:center; font-style:italic;">${recos[0] ? 'e-signed' : ''}</td></tr>
        <tr><td style="height:40px; text-align:left; padding-left:10px;">2. ${recos[1]?.teacherName || ''}</td><td style="text-align:left;">${recos[1]?.remarks || ''}</td><td style="text-align:center; font-style:italic;">${recos[1] ? 'e-signed' : ''}</td></tr>
        <tr><td style="height:40px; text-align:left; padding-left:10px;">3. ${recos[2]?.teacherName || ''}</td><td style="text-align:left;">${recos[2]?.remarks || ''}</td><td style="text-align:center; font-style:italic;">${recos[2] ? 'e-signed' : ''}</td></tr>
      </table>

      <div class="notes">
        <p>Note:</p>
        <ol>
          <li>At least three (3) teachers of the candidate must attest to his/her scholastic, character and leadership abilities.</li>
          <li>Failure on the part of any candidate for any position to comply with any of the requirements specified above shall be ground for his/her disqualification from running in the election.</li>
          <li>Misrepresentation of facts, or tampering with/falsifying official records will be a basis for disqualification as a candidate and he/she shall be subjected for disciplinary measures.</li>
          <li>After filing this application, no candidate (except independent) can change party affiliation before or during the election period.</li>
        </ol>
      </div>

      <div class="noted-by">Noted by:</div>
      <div class="sponsor-head">
        <div class="sig-name">Ivan Carl Graciano, LPT</div>
        <div>CeSA Sponsor</div>
        <div>Head</div>
      </div>

      <div class="sponsors-grid">
        <div class="sponsor-block">
          <div class="sig-name">Milbert U. Balat, LPT</div>
          <div>CeSA Sponsor</div>
          <div>Dean, Boys' Dorm</div>
        </div>
        <div class="sponsor-block">
          <div class="sig-name">Elvera O. Cardente, LPT</div>
          <div>CeSA Sponsor</div>
          <div>Dean, Ladies' Hall</div>
        </div>
        <div class="sponsor-block">
          <div class="sig-name">Queenie Ann J. Buhia, LPT</div>
          <div>CeSA Sponsor</div>
          <div>Program</div>
        </div>
        <div class="sponsor-block">
          <div class="sig-name">Junna May S. Arado, LPT</div>
          <div>CeSA Sponsor</div>
          <div>Records</div>
        </div>
        <div class="sponsor-block">
          <div class="sig-name">Gayle Coleen W. Orbesido, LPT</div>
          <div>CeSA Sponsor</div>
          <div>Finance</div>
        </div>
        <div class="sponsor-block">
          <div class="sig-name">Reeman Jayme Marc B. Aligabo</div>
          <div>CeSA Sponsor</div>
          <div>Sports</div>
        </div>
        <div class="sponsor-block">
          <div class="sig-name">Bill Ray L. Manua</div>
          <div>CeSA Sponsor</div>
          <div>Literary & Music</div>
        </div>
        <div class="sponsor-block">
          <div class="sig-name">Keirven Diehl E. Taotao</div>
          <div>CeSA Sponsor</div>
          <div>Graphics Layout</div>
        </div>
      </div>

      <div class="approved-by">Approved by:</div>
      <div class="two-signs">
        <div>
          <div class="sig-name">Glebech Angelic Elaine C. Setto, LPT</div>
          <div>Chairperson, COMELEC</div>
        </div>
        <div>
          <div class="sig-name">Scott L. Gaha</div>
          <div>Co-Chairperson, COMELEC</div>
        </div>
      </div>

      <div class="bottom-notes">
        <p>Note:</p>
        <ul>
          <li>June 23, 2025 (Monday) at exactly 12:00 noon --- deadline of the submission of this application form. Submit this form to any CeSA Sponsors.</li>
          <li>June 23, 2025 (Monday) at 5:00 pm --- meeting of all potential candidates who submitted their application for candidacy (venue -- to be announced)</li>
        </ul>
      </div>

    </body>
    </html>
  `;

  const printWindow = window.open('', '_blank', 'width=900,height=700');
  if (printWindow) {
    printWindow.document.write(htmlContent);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 500);
  }
};

</script>

<template>
  <BaseModal v-if="hasExistingApplication" :open="true" @update:open="!$event && $emit('close')" maxWidth="lg">
    <template #header>
      <div class="cf-modal-head">
        <div class="cf-modal-head-left">
          <span class="cf-modal-logo" aria-hidden="true">
            <img :src="mmaLogo" alt="" />
          </span>
          <div class="cf-modal-title-wrap">
            <h2>Candidacy Application</h2>
            <p>Student Council Election</p>
          </div>
        </div>
        <button type="button" @click="$emit('close')" aria-label="Close modal" class="cf-modal-close">
          <X aria-hidden="true" />
        </button>
      </div>
    </template>

    <div class="cf-modal-body">
      <!-- Status Banner -->
      <div
        :class="[
          'cf-banner',
          candidateStatus === 'approved' ? 'cf-banner--green' :
          candidateStatus === 'pending_president_approval' ? 'cf-banner--blue' :
          existingApplicationData?.status === 'submitted' ? 'cf-banner--amber' :
          'cf-banner--red'
        ]"
      >
        <span
          :class="[
            'cf-banner-ico',
            candidateStatus === 'approved' ? 'cf-banner-ico--green' :
            candidateStatus === 'pending_president_approval' ? 'cf-banner-ico--blue' :
            existingApplicationData?.status === 'submitted' ? 'cf-banner-ico--amber' :
            'cf-banner-ico--red'
          ]"
          aria-hidden="true"
        >
          <CheckCircle2 v-if="candidateStatus === 'approved'" />
          <Clock v-else-if="candidateStatus === 'pending_president_approval' || existingApplicationData?.status === 'submitted'" />
          <XCircle v-else />
        </span>
        <div>
          <p class="cf-banner-title">
            {{ candidateStatus === 'approved' ? 'Application Approved' :
               candidateStatus === 'pending_president_approval' ? 'Pending President Approval' :
               existingApplicationData?.status === 'submitted' ? 'Pending CeSA Admin Review' :
               'Application Status: ' + (existingApplicationData?.status ?? '').toUpperCase() }}
          </p>
          <p class="cf-banner-desc">
            {{ candidateStatus === 'approved'
              ? 'Your candidacy has been officially approved. You are now an official candidate!'
              : candidateStatus === 'pending_president_approval'
              ? 'CeSA Admin approved your application. Waiting for the party president to give final approval.'
              : existingApplicationData?.status === 'submitted'
              ? 'Your application is under review by the CeSA Admin.'
              : 'You can only submit one application per election.' }}
          </p>
        </div>
      </div>

      <!-- Application Summary -->
      <div v-if="existingApplicationData" class="cf-summary-box">
        <div class="cf-kv-grid">
          <div class="cf-kv">
            <span class="cf-kv-label">Position Applied</span>
            <span class="cf-kv-val cf-kv-val--brand">{{ existingApplicationData.positionApplying }}</span>
          </div>
          <div class="cf-kv">
            <span class="cf-kv-label">Party</span>
            <span class="cf-kv-val cf-kv-val--brand">{{ existingApplicationData.partyAffiliation || '—' }}</span>
          </div>
          <div class="cf-kv">
            <span class="cf-kv-label">Date Submitted</span>
            <span class="cf-kv-val">
              {{ existingApplicationData.submittedDate ? new Date(existingApplicationData.submittedDate).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : '—' }}
            </span>
          </div>
          <div v-if="existingApplicationData.reviewedBy" class="cf-kv">
            <span class="cf-kv-label">Approved By</span>
            <span class="cf-kv-val">{{ existingApplicationData.reviewedBy }}</span>
          </div>
        </div>

        <div v-if="existingApplicationData.platformStatement" class="cf-kv cf-kv--full">
          <span class="cf-kv-label">Platform Statement</span>
          <p class="cf-platform-preview">{{ existingApplicationData.platformStatement }}</p>
        </div>
      </div>

      <!-- Download info note -->
      <div v-if="existingApplicationData" class="cf-note-box cf-note-box--blue">
        <Info aria-hidden="true" />
        <p>
          You can download a copy of your candidacy application as a PDF. Use your browser's <strong>"Save as PDF"</strong> option when the print dialog opens.
        </p>
      </div>
    </div>

    <!-- Action Buttons -->
    <div class="cf-modal-footer">
      <button
        v-if="existingApplicationData"
        type="button"
        @click="handleWithdrawCandidacy"
        :disabled="isSubmitting"
        class="cf-btn cf-btn--danger"
      >
        <XCircle aria-hidden="true" />
        <span>Withdraw / Backout</span>
      </button>
      <button
        v-if="existingApplicationData"
        type="button"
        @click="downloadApplication"
        class="cf-btn cf-btn--green cf-btn--flex"
      >
        <Download aria-hidden="true" />
        <span>Download Application</span>
      </button>
      <button
        type="button"
        @click="$emit('close')"
        :class="['cf-btn', existingApplicationData ? 'cf-btn--ghost' : 'cf-btn--brand cf-btn--flex']"
      >
        <X aria-hidden="true" />
        <span>Close</span>
      </button>
    </div>
  </BaseModal>

  <BaseModal v-else :open="true" @update:open="!$event && handleClose()" :maxWidth="latestRequest?.status !== 'fulfilled' ? '2xl' : '5xl'" :maxHeight="true">
    <template #header>
      <div class="cf-modal-head">
        <div class="cf-modal-head-left">
          <span class="cf-modal-logo" aria-hidden="true">
            <img :src="mmaLogo" alt="" />
          </span>
          <div class="cf-modal-title-wrap">
            <h2>Candidacy Application Form</h2>
            <p>Student Council Election · Automatic Eligibility</p>
          </div>
        </div>

        <button
          type="button"
          @click="handleClose"
          aria-label="Close modal"
          class="cf-modal-close"
        >
          <X aria-hidden="true" />
        </button>
      </div>
    </template>

    <div class="cf-modal-body cf-modal-body--form">
      <!-- BLOCK FORM IF NOT FULFILLED -->
      <template v-if="latestRequest?.status !== 'fulfilled'">
        <div class="cf-gate">
          <div class="cf-gate-ico" aria-hidden="true">
            <ClipboardList />
          </div>
          <h3>Information Update Required</h3>
          <p class="cf-gate-desc">
            Before you can apply for candidacy, the registrar needs to fill in your supplementary information (GWA, Behaviour Grade, Religion, etc.) to verify your eligibility.
          </p>

          <div v-if="latestRequest?.status === 'pending'" class="cf-banner cf-banner--amber cf-banner--left">
            <span class="cf-banner-ico cf-banner-ico--amber" aria-hidden="true">
              <Clock />
            </span>
            <div>
              <p class="cf-banner-title">Request is Pending</p>
              <p class="cf-banner-desc">Submitted on {{ new Date(latestRequest.createdAt).toLocaleDateString() }}</p>
              <p class="cf-banner-sub">Please wait for the registrar to review and fill in your records.</p>
            </div>
          </div>

          <button
            v-else
            type="button"
            @click="showRequestModal = true"
            class="cf-btn cf-btn--brand cf-btn--lg"
          >
            <Send aria-hidden="true" />
            <span>Send Request to Registrar</span>
          </button>
        </div>
      </template>

      <template v-else>
        <!-- Student Info Card -->
        <section class="cf-section-card" aria-labelledby="cf-student-info-heading">
          <header class="cf-section-head">
            <span class="cf-sec-ico cf-sec-ico--gold" aria-hidden="true"><User /></span>
            <div>
              <h3 id="cf-student-info-heading">Student Information</h3>
              <p>Verified profile and academic records on file</p>
            </div>
          </header>

          <div class="cf-info-grid">
            <div class="cf-kv">
              <span class="cf-kv-label">Full Name</span>
              <span class="cf-kv-val">{{ currentStudent?.fullName }}</span>
            </div>
            <div class="cf-kv">
              <span class="cf-kv-label">Student ID</span>
              <span class="cf-kv-val cf-kv-mono">{{ currentStudent?.studentId }}</span>
            </div>
            <div class="cf-kv">
              <span class="cf-kv-label">Email</span>
              <span class="cf-kv-val cf-kv-truncate" :title="currentStudent?.email">{{ currentStudent?.email }}</span>
            </div>
            <div class="cf-kv">
              <span class="cf-kv-label">Grade Level</span>
              <span class="cf-kv-val">{{ currentStudent?.gradeLevel }}</span>
            </div>
            <div class="cf-kv">
              <span class="cf-kv-label">Current Section</span>
              <span class="cf-kv-val">{{ currentStudent?.currentSection || currentStudent?.section || 'Not set' }}</span>
            </div>

            <!-- Read-only Registrar fields -->
            <div class="cf-kv cf-kv--soft">
              <span class="cf-kv-label cf-kv-label--lock"><Lock aria-hidden="true" /> General Average (GWA %)</span>
              <span class="cf-kv-val cf-num">{{ currentStudent?.gwa ? currentStudent.gwa.toFixed(2) + '%' : 'Not set' }}</span>
            </div>
            <div class="cf-kv cf-kv--soft">
              <span class="cf-kv-label cf-kv-label--lock"><Lock aria-hidden="true" /> Behavior Grade</span>
              <template v-if="currentStudent?.behaviorGrade">
                <span
                  :class="[
                    'cf-pill',
                    currentStudent.behaviorGrade === 'A' ? 'cf-pill--green' :
                    currentStudent.behaviorGrade === 'B' ? 'cf-pill--blue' :
                    currentStudent.behaviorGrade === 'C' ? 'cf-pill--amber' :
                    'cf-pill--red'
                  ]"
                >
                  Grade {{ currentStudent.behaviorGrade }}
                </span>
              </template>
              <span v-else class="cf-kv-empty">Not set</span>
            </div>
            <div class="cf-kv cf-kv--soft">
              <span class="cf-kv-label cf-kv-label--lock"><Lock aria-hidden="true" /> Religion</span>
              <span class="cf-kv-val">{{ currentStudent?.religion || 'Not set' }}</span>
            </div>

            <div class="cf-kv cf-kv--soft cf-kv--checks">
              <div class="cf-check-row">
                <span :class="['cf-mini-check', { 'cf-mini-check--on': currentStudent?.isBaptized }]">
                  <CheckCircle2 v-if="currentStudent?.isBaptized" aria-hidden="true" />
                </span>
                <span>Baptized?</span>
                <Lock class="cf-lock-sm" aria-hidden="true" />
              </div>
              <div class="cf-check-row">
                <span :class="['cf-mini-check', { 'cf-mini-check--on': currentStudent?.isTransferee }]">
                  <CheckCircle2 v-if="currentStudent?.isTransferee" aria-hidden="true" />
                </span>
                <span>Transferee?</span>
                <Lock class="cf-lock-sm" aria-hidden="true" />
              </div>
            </div>

            <div v-if="currentStudent?.isTransferee" class="cf-kv cf-kv--soft">
              <span class="cf-kv-label cf-kv-label--lock"><Lock aria-hidden="true" /> Transfer Date</span>
              <span class="cf-kv-val cf-num">{{ currentStudent.transferDate ? new Date(currentStudent.transferDate).toLocaleDateString() : 'Not set' }}</span>
            </div>
          </div>
        </section>

        <!-- Position Selection -->
        <div class="cf-field-block">
          <label class="cf-field-heading">
            <Award aria-hidden="true" />
            <span>Position Applying For *</span>
          </label>

          <div v-if="qualifiedPositions.length === 0" class="cf-banner cf-banner--red cf-banner--col">
            <div class="cf-banner-row">
              <span class="cf-banner-ico cf-banner-ico--red" aria-hidden="true"><XCircle /></span>
              <div>
                <p class="cf-banner-title">No Positions Available</p>
                <p class="cf-banner-desc">You do not currently meet the eligibility requirements for any available positions.</p>
              </div>
            </div>

            <p class="cf-req-heading">Requirements Status:</p>
            <ul class="cf-req-list">
              <li :class="currentStudent?.gwa && currentStudent.gwa >= 80 ? 'cf-req--ok' : 'cf-req--bad'">
                <CheckCircle2 v-if="currentStudent?.gwa && currentStudent.gwa >= 80" aria-hidden="true" />
                <XCircle v-else aria-hidden="true" />
                <span>
                  General Average ≥ 80%
                  <strong v-if="currentStudent?.gwa" class="cf-num"> (Your GWA: {{ currentStudent.gwa.toFixed(2) }}%)</strong>
                </span>
              </li>
              <li :class="!hasBehaviorRecords ? 'cf-req--ok' : 'cf-req--bad'">
                <CheckCircle2 v-if="!hasBehaviorRecords" aria-hidden="true" />
                <XCircle v-else aria-hidden="true" />
                <span>No behavior records in Student Affairs</span>
              </li>
              <li :class="currentStudent?.behaviorGrade && ['A', 'B'].includes(currentStudent.behaviorGrade) ? 'cf-req--ok' : 'cf-req--bad'">
                <CheckCircle2 v-if="currentStudent?.behaviorGrade && ['A', 'B'].includes(currentStudent.behaviorGrade)" aria-hidden="true" />
                <XCircle v-else aria-hidden="true" />
                <span>
                  Behavior Grade A or B
                  <strong v-if="currentStudent?.behaviorGrade"> (Your Grade: {{ currentStudent.behaviorGrade }})</strong>
                </span>
              </li>
              <li :class="receivedRecommendations.length >= MINIMUM_RECOMMENDATIONS ? 'cf-req--ok' : 'cf-req--bad'">
                <CheckCircle2 v-if="receivedRecommendations.length >= MINIMUM_RECOMMENDATIONS" aria-hidden="true" />
                <XCircle v-else aria-hidden="true" />
                <span>
                  At least {{ MINIMUM_RECOMMENDATIONS }} teacher recommendations
                  <strong class="cf-num"> (You have: {{ receivedRecommendations.length }})</strong>
                </span>
              </li>
              <li
                v-if="currentStudent?.isTransferee"
                :class="(() => {
                  if (!currentStudent?.transferDate) return false;
                  const d = new Date(currentStudent.transferDate);
                  d.setFullYear(d.getFullYear() + 1);
                  return new Date() >= d;
                })() ? 'cf-req--ok' : 'cf-req--bad'"
              >
                <CheckCircle2
                  v-if="(() => {
                    if (!currentStudent?.transferDate) return false;
                    const d = new Date(currentStudent.transferDate);
                    d.setFullYear(d.getFullYear() + 1);
                    return new Date() >= d;
                  })()"
                  aria-hidden="true"
                />
                <XCircle v-else aria-hidden="true" />
                <span>
                  Transferee: Must have studied at MMA for at least one school year
                  <strong class="cf-num"> (Since: {{ currentStudent?.transferDate ? new Date(currentStudent.transferDate).toLocaleDateString() : 'Not Set' }})</strong>
                </span>
              </li>
              <li class="cf-req--muted">
                <AlertCircle aria-hidden="true" />
                <span>For President/VP: Must be SDA Baptized and Senior High (Grade 11-12)</span>
              </li>
            </ul>
          </div>

          <template v-else>
            <BaseSelect
              v-model="formData.positionApplying"
              :options="qualifiedPositions.map(p => ({ value: p.title, label: p.title }))"
              placeholder="Select a position"
              rounded="rounded-xl"
              className="py-3 px-4 font-semibold"
            />
            <div v-if="qualifiedPositions.length < positions.length" class="cf-note-box cf-note-box--amber">
              <Info aria-hidden="true" />
              <p>
                <strong>Note:</strong> Only positions you qualify for are shown.
                <span class="cf-num">{{ positions.length - qualifiedPositions.length }}</span> position(s) hidden due to eligibility requirements.
              </p>
            </div>
          </template>
        </div>

        <!-- Automatic Eligibility Check Results -->
        <div v-if="formData.positionApplying" class="cf-field-block">
          <h3 class="cf-field-heading">
            <Shield aria-hidden="true" />
            <span>Automatic Eligibility Verification</span>
          </h3>

          <div class="cf-check-list">
            <div
              v-for="(check, index) in eligibilityChecks"
              :key="index"
              :class="['cf-check-item', check.icon === 'verified' ? 'cf-check-item--ok' : 'cf-check-item--bad']"
            >
              <CheckCircle2 v-if="check.icon === 'verified'" aria-hidden="true" />
              <XCircle v-else aria-hidden="true" />
              <div>
                <p class="cf-check-label">{{ check.label }}</p>
                <p v-if="check.reason" class="cf-check-reason">{{ check.reason }}</p>
              </div>
            </div>
          </div>

          <!-- Overall Eligibility Status -->
          <div :class="['cf-banner', isEligible ? 'cf-banner--green' : 'cf-banner--red']">
            <span :class="['cf-banner-ico', isEligible ? 'cf-banner-ico--green' : 'cf-banner-ico--red']" aria-hidden="true">
              <CheckCircle2 v-if="isEligible" />
              <XCircle v-else />
            </span>
            <div>
              <p class="cf-banner-title">
                {{ isEligible ? 'Eligible - Application will be automatically approved' : 'Not Eligible - Application will be automatically rejected' }}
              </p>
              <p class="cf-banner-desc">
                {{ isEligible ? 'All requirements met! Your application will be approved immediately upon submission.' : `Reason: ${rejectionReason}` }}
              </p>
            </div>
          </div>
        </div>

        <!-- Party Affiliation -->
        <div v-if="formData.positionApplying" class="cf-field-block">
          <label class="cf-field-heading">
            <Users aria-hidden="true" />
            <span>Party Affiliation *</span>
          </label>

          <div v-if="formData.positionApplying === 'President'">
            <p class="cf-field-hint">
              As a Presidential candidate, you can create your own party or run as Independent.
            </p>

            <!-- Party already created -->
            <div v-if="formData.partyAffiliation && formData.partyAffiliation !== 'Independent' && !showCreateParty" class="cf-choice-box cf-choice-box--green">
              <div class="cf-choice-left">
                <CheckCircle2 aria-hidden="true" />
                <div>
                  <span class="cf-choice-tag">Party Created</span>
                  <p class="cf-choice-val">{{ formData.partyAffiliation }}</p>
                  <p class="cf-choice-sub">This party will become official once your application is approved.</p>
                </div>
              </div>
              <button type="button" @click="handleCancelParty" class="cf-link-btn">Change</button>
            </div>

            <!-- Independent selected -->
            <div v-else-if="formData.partyAffiliation === 'Independent' && !showCreateParty" class="cf-choice-box cf-choice-box--muted">
              <div class="cf-choice-left">
                <User aria-hidden="true" />
                <div>
                  <span class="cf-choice-tag">Running as Independent</span>
                  <p class="cf-choice-sub">You will not be affiliated with any party.</p>
                </div>
              </div>
              <button type="button" @click="formData.partyAffiliation = ''" class="cf-link-btn">Change</button>
            </div>

            <!-- Choice buttons -->
            <div v-else-if="!showCreateParty" class="cf-choice-actions">
              <button type="button" @click="showCreateParty = true" class="cf-btn cf-btn--green cf-btn--flex">
                <Users aria-hidden="true" />
                <span>Create New Party</span>
              </button>
              <button type="button" @click="formData.partyAffiliation = 'Independent'" class="cf-btn cf-btn--ghost cf-btn--flex">
                <User aria-hidden="true" />
                <span>Run as Independent</span>
              </button>
            </div>

            <!-- Create party form -->
            <div v-else class="cf-create-party">
              <input
                type="text"
                v-model="newPartyName"
                placeholder="Enter new party name"
                class="cf-input"
              />
              <div class="cf-choice-actions">
                <button type="button" @click="handleCreateParty" class="cf-btn cf-btn--brand cf-btn--flex">
                  Create Party
                </button>
                <button type="button" @click="showCreateParty = false; newPartyName = ''" class="cf-btn cf-btn--ghost cf-btn--flex">
                  Cancel
                </button>
              </div>
            </div>
          </div>

          <div v-else>
            <!-- Independent selected -->
            <div v-if="formData.partyAffiliation === 'Independent'" class="cf-choice-box cf-choice-box--muted">
              <div class="cf-choice-left">
                <User aria-hidden="true" />
                <div>
                  <span class="cf-choice-tag">Running as Independent</span>
                  <p class="cf-choice-sub">You will not be affiliated with any party.</p>
                </div>
              </div>
              <button type="button" @click="formData.partyAffiliation = ''" class="cf-link-btn">Change</button>
            </div>

            <!-- Party selected -->
            <div v-else-if="formData.partyAffiliation" class="cf-choice-box cf-choice-box--blue">
              <div class="cf-choice-left">
                <Users aria-hidden="true" />
                <div>
                  <span class="cf-choice-tag">Applying to Join Party</span>
                  <p class="cf-choice-val">{{ formData.partyAffiliation }}</p>
                </div>
              </div>
              <button type="button" @click="formData.partyAffiliation = ''" class="cf-link-btn">Change</button>
            </div>

            <!-- Nothing selected yet -->
            <div v-else>
              <p class="cf-field-hint">
                Select a party to join, or choose to run as an independent candidate.
              </p>
              <div class="cf-choice-actions">
                <div class="cf-select-flex">
                  <BaseSelect
                    v-model="formData.partyAffiliation"
                    :options="availableParties.map(p => ({ value: p, label: p }))"
                    placeholder="Select an existing party"
                    rounded="rounded-xl"
                    className="py-3 px-4 font-bold"
                  />
                </div>
                <button type="button" @click="formData.partyAffiliation = 'Independent'" class="cf-btn cf-btn--ghost cf-btn--flex">
                  <User aria-hidden="true" />
                  <span>Run as Independent</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Platform Statement -->
        <div v-if="formData.positionApplying && formData.partyAffiliation" class="cf-field-block">
          <label for="cf-platform" class="cf-field-heading">
            1. I would like to be on the Central Student Assembly because: * (Minimum 50 characters)
          </label>
          <textarea
            id="cf-platform"
            v-model="formData.platformStatement"
            placeholder="Describe your vision, goals, and how you plan to contribute to the student body…"
            rows="6"
            class="cf-textarea"
          />
          <p class="cf-char-count cf-num">
            {{ formData.platformStatement.length }} / 50 characters minimum
          </p>
        </div>

        <!-- Question 2 (Three Things) -->
        <div v-if="formData.positionApplying && formData.partyAffiliation" class="cf-field-block">
          <label class="cf-field-heading">
            2. List three things you think the Central Student Assembly can do to help Mindanao Mission Academy and our community: *
          </label>

          <div class="cf-three-box">
            <div class="cf-three-list">
              <!-- Item 1 -->
              <div
                @click="handleThreeThingsClick(0)"
                :class="['cf-three-row', { 'cf-three-row--active': activeItemIndex === 0 }]"
              >
                <span :class="['cf-three-num cf-num', { 'cf-three-num--filled': threeThings[0].trim() }]">1.</span>
                <textarea
                  ref="item0Ref"
                  v-model="threeThings[0]"
                  @focus="handleThreeThingsFocus(0)"
                  @input="handleThreeThingsInput(0)"
                  @keydown.enter.exact.prevent="handleThreeThingsEnter(0)"
                  rows="2"
                  placeholder="Enter the first thing…"
                  class="cf-three-input"
                />
                <span v-if="threeThings[0].trim()" class="cf-three-done" aria-hidden="true">
                  <CheckCircle2 />
                </span>
              </div>

              <!-- Item 2 -->
              <div
                @click="handleThreeThingsClick(1)"
                :class="['cf-three-row', { 'cf-three-row--active': activeItemIndex === 1, 'cf-three-row--locked': !threeThings[0].trim() }]"
              >
                <span :class="['cf-three-num cf-num', { 'cf-three-num--filled': threeThings[1].trim() }]">2.</span>
                <textarea
                  ref="item1Ref"
                  v-model="threeThings[1]"
                  @focus="handleThreeThingsFocus(1)"
                  @input="handleThreeThingsInput(1)"
                  @keydown.enter.exact.prevent="handleThreeThingsEnter(1)"
                  @keydown.backspace="handleThreeThingsBackspace(1, $event)"
                  :disabled="!threeThings[0].trim()"
                  rows="2"
                  :placeholder="threeThings[0].trim() ? 'Enter the second thing…' : 'Complete #1 first…'"
                  class="cf-three-input"
                />
                <span v-if="threeThings[1].trim()" class="cf-three-done" aria-hidden="true">
                  <CheckCircle2 />
                </span>
              </div>

              <!-- Item 3 -->
              <div
                @click="handleThreeThingsClick(2)"
                :class="['cf-three-row', { 'cf-three-row--active': activeItemIndex === 2, 'cf-three-row--locked': !threeThings[0].trim() || !threeThings[1].trim() }]"
              >
                <span :class="['cf-three-num cf-num', { 'cf-three-num--filled': threeThings[2].trim() }]">3.</span>
                <textarea
                  ref="item2Ref"
                  v-model="threeThings[2]"
                  @focus="handleThreeThingsFocus(2)"
                  @input="handleThreeThingsInput(2)"
                  @keydown.enter.exact.prevent="handleThreeThingsEnter(2)"
                  @keydown.backspace="handleThreeThingsBackspace(2, $event)"
                  :disabled="!threeThings[0].trim() || !threeThings[1].trim()"
                  rows="2"
                  :placeholder="(threeThings[0].trim() && threeThings[1].trim()) ? 'Enter the third thing…' : 'Complete #1 and #2 first…'"
                  class="cf-three-input"
                />
                <span v-if="threeThings[2].trim()" class="cf-three-done" aria-hidden="true">
                  <CheckCircle2 />
                </span>
              </div>
            </div>

            <div class="cf-three-foot">
              <div v-if="threeThingsWarning" class="cf-three-warn">
                <AlertCircle aria-hidden="true" />
                <span>{{ threeThingsWarning }}</span>
              </div>
              <div v-else class="cf-three-hint">
                <span>Press</span>
                <kbd class="cf-kbd">Enter</kbd>
                <span>or click to advance to next number</span>
              </div>
              <span :class="['cf-three-count cf-num', { 'cf-three-count--done': threeThingsFilledCount === 3 }]">
                {{ threeThingsFilledCount }} / 3 completed
              </span>
            </div>
          </div>
        </div>

        <!-- Teacher Recommendations Count -->
        <div v-if="formData.positionApplying" class="cf-summary-box cf-rec-box">
          <div class="cf-rec-head">
            <Award aria-hidden="true" />
            <span>Teacher Recommendations</span>
          </div>
          <p class="cf-rec-copy">
            You have <strong class="cf-num">{{ receivedRecommendations.length }}</strong> recommendation(s).
            <span v-if="receivedRecommendations.length >= MINIMUM_RECOMMENDATIONS" class="cf-rec-ok">
              <CheckCircle2 aria-hidden="true" /> Requirement met!
            </span>
            <span v-else class="cf-rec-bad">
              Need <span class="cf-num">{{ MINIMUM_RECOMMENDATIONS - receivedRecommendations.length }}</span> more.
            </span>
          </p>
        </div>

        <!-- Submit Bar -->
        <div class="cf-submit-wrap">
          <button
            type="button"
            @click="handleSubmit"
            :disabled="!formData.positionApplying || !formData.partyAffiliation || formData.platformStatement.length < 50 || isSubmitting"
            class="cf-btn cf-btn--brand cf-btn--lg cf-btn--full"
          >
            <Send aria-hidden="true" />
            <span>{{ isSubmitting ? 'Submitting…' : 'Submit Application' }}</span>
          </button>
        </div>
      </template>
    </div>
  </BaseModal>

  <!-- Request Info Modal -->
  <BaseModal v-model:open="showRequestModal" maxWidth="md">
    <template #header>
      <div class="cf-modal-head">
        <div class="cf-modal-head-left">
          <span class="cf-modal-ico" aria-hidden="true">
            <ClipboardList />
          </span>
          <div class="cf-modal-title-wrap">
            <h2>Request Info Update</h2>
            <p>Registrar Verification</p>
          </div>
        </div>
        <button type="button" @click="showRequestModal = false" aria-label="Close modal" class="cf-modal-close">
          <X aria-hidden="true" />
        </button>
      </div>
    </template>

    <div class="cf-modal-body">
      <p class="cf-req-intro">
        The registrar will securely verify and update your records for your application.
      </p>

      <div class="cf-note-box cf-note-box--amber">
        <Info aria-hidden="true" />
        <p>Your GWA and Behaviour will be based on your grades from the last school year.</p>
      </div>

      <div class="cf-field-block">
        <label for="cf-request-notes" class="cf-field-heading">
          Additional Notes <span class="cf-opt-tag">(optional)</span>
        </label>
        <textarea
          id="cf-request-notes"
          v-model="requestNotes"
          rows="3"
          placeholder="e.g. I am a transferee from ABC School…"
          class="cf-textarea"
        />
      </div>

      <div class="cf-modal-actions">
        <button type="button" @click="showRequestModal = false" class="cf-btn cf-btn--ghost cf-btn--flex">
          Cancel
        </button>
        <button
          type="button"
          @click="handleSubmitRequest"
          :disabled="isSubmittingRequest"
          class="cf-btn cf-btn--brand cf-btn--flex"
        >
          <Send aria-hidden="true" />
          <span>{{ isSubmittingRequest ? 'Submitting…' : 'Submit Request' }}</span>
        </button>
      </div>
    </div>
  </BaseModal>
</template>

<style>
/* CandidacyForm Modal & Form UI matching LandingPage */
.cf-num {
  font-variant-numeric: tabular-nums;
}

.cf-modal-head {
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

.cf-modal-head-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  flex: 1;
}

.cf-modal-logo {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: #ffffff;
  padding: 3px;
  display: grid;
  place-items: center;
  flex: none;
  box-shadow: 0 4px 10px rgba(15, 27, 61, 0.2);
}

.cf-modal-logo img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  border-radius: 50%;
}

.cf-modal-ico {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  background: #f5b700;
  color: #1a1300;
  display: grid;
  place-items: center;
  flex: none;
}

.cf-modal-ico svg {
  width: 19px;
  height: 19px;
}

.cf-modal-title-wrap {
  min-width: 0;
}

.cf-modal-head h2 {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.08rem;
  font-weight: 700;
  color: #ffffff;
  line-height: 1.2;
}

.cf-modal-head p {
  margin: 2px 0 0;
  font-size: 0.76rem;
  color: #dbeafe;
  line-height: 1.3;
}

.cf-modal-close {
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

.cf-modal-close:hover {
  background: rgba(255, 255, 255, 0.16);
}

.cf-modal-close svg {
  width: 18px;
  height: 18px;
}

.cf-modal-body {
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  color: #0f1b3d;
}

.cf-modal-body--form {
  padding: 22px 24px 24px;
  gap: 20px;
  background: #f8fafc;
}

.cf-modal-footer {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  padding: 14px 22px 18px;
  background: #f8fafc;
  border-top: 1px solid #d5deee;
}

.cf-modal-actions {
  display: flex;
  flex-direction: column-reverse;
  gap: 10px;
}

@media (min-width: 640px) {
  .cf-modal-actions {
    flex-direction: row;
  }
}

/* Gate State */
.cf-gate {
  max-width: 480px;
  margin: 12px auto;
  padding: 24px 12px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.cf-gate-ico {
  width: 60px;
  height: 60px;
  border-radius: 18px;
  background: #eef4ff;
  border: 1px solid #c7d9f8;
  color: #1d4ed8;
  display: grid;
  place-items: center;
}

.cf-gate-ico svg {
  width: 28px;
  height: 28px;
}

.cf-gate h3 {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.32rem;
  font-weight: 700;
  color: #0f1b3d;
}

.cf-gate-desc {
  margin: 0 0 8px;
  font-size: 0.9rem;
  line-height: 1.55;
  color: #475569;
}

/* Banners */
.cf-banner {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 16px;
  border: 1px solid;
  text-align: left;
  width: 100%;
}

.cf-banner--col {
  flex-direction: column;
}

.cf-banner--left {
  text-align: left;
}

.cf-banner--green { background: #f0fdf4; border-color: #86efac; color: #14532d; }
.cf-banner--blue { background: #eef4ff; border-color: #c7d9f8; color: #0f1b3d; }
.cf-banner--amber { background: #fffbeb; border-color: #fde68a; color: #78350f; }
.cf-banner--red { background: #fef2f2; border-color: #fecaca; color: #7f1d1d; }

.cf-banner-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.cf-banner-ico {
  width: 36px;
  height: 36px;
  border-radius: 11px;
  display: grid;
  place-items: center;
  flex: none;
}

.cf-banner-ico svg {
  width: 19px;
  height: 19px;
}

.cf-banner-ico--green { background: #dcfce7; color: #15803d; }
.cf-banner-ico--blue { background: #dbeafe; color: #1d4ed8; }
.cf-banner-ico--amber { background: #fef3c7; color: #b45309; }
.cf-banner-ico--red { background: #fee2e2; color: #dc2626; }

.cf-banner-title {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 0.96rem;
  font-weight: 700;
}

.cf-banner-desc {
  margin: 2px 0 0;
  font-size: 0.84rem;
  line-height: 1.45;
  opacity: 0.92;
}

.cf-banner-sub {
  margin: 4px 0 0;
  font-size: 0.76rem;
  opacity: 0.82;
}

/* Section Card & Student Info Grid */
.cf-section-card {
  background: #ffffff;
  border: 1px solid #d5deee;
  border-radius: 20px;
  overflow: hidden;
  box-shadow: 0 10px 26px rgba(15, 27, 61, 0.04);
}

.cf-section-head {
  padding: 14px 18px;
  background: #eef4ff;
  border-bottom: 1px solid #d5deee;
  display: flex;
  align-items: center;
  gap: 12px;
}

.cf-sec-ico {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  display: grid;
  place-items: center;
  flex: none;
}

.cf-sec-ico--gold {
  background: #f5b700;
  color: #1a1300;
}

.cf-sec-ico svg {
  width: 19px;
  height: 19px;
}

.cf-section-head h3 {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.05rem;
  font-weight: 700;
  color: #0f1b3d;
}

.cf-section-head p {
  margin: 1px 0 0;
  font-size: 0.78rem;
  color: #475569;
}

.cf-info-grid {
  padding: 16px 18px;
  display: grid;
  grid-template-columns: 1fr;
  gap: 10px;
}

@media (min-width: 640px) {
  .cf-info-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (min-width: 900px) {
  .cf-info-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}

.cf-summary-box {
  background: #ffffff;
  border: 1px solid #d5deee;
  border-radius: 16px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.cf-kv-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.cf-kv {
  padding: 10px 12px;
  border-radius: 12px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.cf-kv--soft {
  background: #eef4ff;
  border-color: #c7d9f8;
}

.cf-kv--full {
  grid-column: 1 / -1;
}

.cf-kv--checks {
  justify-content: center;
  gap: 6px;
}

.cf-kv-label {
  font-size: 0.68rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #475569;
}

.cf-kv-label--lock {
  color: #1d4ed8;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.cf-kv-label--lock svg {
  width: 11px;
  height: 11px;
}

.cf-kv-val {
  font-size: 0.86rem;
  font-weight: 600;
  color: #0f1b3d;
  word-break: break-word;
}

.cf-kv-val--brand {
  color: #1d4ed8;
  font-weight: 700;
}

.cf-kv-mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.cf-kv-truncate {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cf-kv-empty {
  font-size: 0.84rem;
  color: #64748b;
}

.cf-platform-preview {
  margin: 2px 0 0;
  font-size: 0.84rem;
  line-height: 1.5;
  color: #334155;
}

.cf-check-row {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 0.78rem;
  font-weight: 600;
  color: #0f1b3d;
}

.cf-mini-check {
  width: 16px;
  height: 16px;
  border-radius: 5px;
  border: 1.5px solid #94a3b8;
  background: #ffffff;
  color: #1d4ed8;
  display: grid;
  place-items: center;
  flex: none;
}

.cf-mini-check--on {
  border-color: #1d4ed8;
  background: #dbeafe;
}

.cf-mini-check svg {
  width: 12px;
  height: 12px;
}

.cf-lock-sm {
  width: 12px;
  height: 12px;
  color: #64748b;
}

/* Pills & Notes */
.cf-pill {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 700;
  border: 1px solid;
}

.cf-pill--green { background: #dcfce7; border-color: #86efac; color: #15803d; }
.cf-pill--blue { background: #eef4ff; border-color: #c7d9f8; color: #1d4ed8; }
.cf-pill--amber { background: #fef3c7; border-color: #fde68a; color: #92400e; }
.cf-pill--red { background: #fee2e2; border-color: #fecaca; color: #b91c1c; }

.cf-note-box {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 11px 14px;
  border-radius: 12px;
  border: 1px solid;
  font-size: 0.8rem;
  line-height: 1.45;
}

.cf-note-box svg {
  width: 16px;
  height: 16px;
  flex: none;
  margin-top: 2px;
}

.cf-note-box p {
  margin: 0;
}

.cf-note-box--blue { background: #eef4ff; border-color: #c7d9f8; color: #1e3a8a; }
.cf-note-box--amber { background: #fffbeb; border-color: #fde68a; color: #92400e; }

/* Fields & Inputs */
.cf-field-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.cf-field-heading {
  margin: 0;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 0.96rem;
  font-weight: 700;
  color: #0f1b3d;
}

.cf-field-heading svg {
  width: 18px;
  height: 18px;
  color: #1d4ed8;
  flex: none;
}

.cf-field-hint {
  margin: 0 0 4px;
  font-size: 0.84rem;
  color: #475569;
}

.cf-input,
.cf-textarea {
  width: 100%;
  padding: 10px 14px;
  border: 1.5px solid #d5deee;
  border-radius: 14px;
  background: #ffffff;
  color: #0f1b3d;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.88rem;
  line-height: 1.5;
  outline: none;
  box-sizing: border-box;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

.cf-textarea {
  resize: vertical;
}

.cf-input:focus,
.cf-textarea:focus {
  border-color: #1d4ed8;
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
}

.cf-char-count {
  margin: 0;
  font-size: 0.78rem;
  color: #475569;
}

/* Eligibility Checks */
.cf-req-heading {
  margin: 4px 0 0;
  font-size: 0.84rem;
  font-weight: 700;
  color: #0f1b3d;
}

.cf-req-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.cf-req-list li {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 0.84rem;
}

.cf-req-list svg {
  width: 16px;
  height: 16px;
  flex: none;
  margin-top: 2px;
}

.cf-req--ok { color: #15803d; }
.cf-req--bad { color: #b91c1c; }
.cf-req--muted { color: #475569; }

.cf-check-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.cf-check-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid;
}

.cf-check-item svg {
  width: 19px;
  height: 19px;
  flex: none;
  margin-top: 1px;
}

.cf-check-item--ok { background: #f0fdf4; border-color: #86efac; color: #15803d; }
.cf-check-item--bad { background: #fef2f2; border-color: #fecaca; color: #b91c1c; }

.cf-check-label {
  margin: 0;
  font-size: 0.88rem;
  font-weight: 600;
}

.cf-check-reason {
  margin: 3px 0 0;
  font-size: 0.8rem;
}

/* Party Choices */
.cf-choice-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 16px;
  border: 1px solid;
}

.cf-choice-box--green { background: #f0fdf4; border-color: #86efac; color: #15803d; }
.cf-choice-box--blue { background: #eef4ff; border-color: #c7d9f8; color: #1d4ed8; }
.cf-choice-box--muted { background: #ffffff; border-color: #d5deee; color: #475569; }

.cf-choice-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.cf-choice-left svg {
  width: 24px;
  height: 24px;
  flex: none;
}

.cf-choice-tag {
  display: block;
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.cf-choice-val {
  margin: 1px 0 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1rem;
  font-weight: 700;
  color: #0f1b3d;
}

.cf-choice-sub {
  margin: 2px 0 0;
  font-size: 0.78rem;
  color: #475569;
}

.cf-link-btn {
  border: 0;
  background: none;
  padding: 4px 6px;
  font-size: 0.78rem;
  font-weight: 600;
  color: #475569;
  text-decoration: underline;
  cursor: pointer;
  flex: none;
}

.cf-link-btn:hover {
  color: #dc2626;
}

.cf-choice-actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

@media (min-width: 640px) {
  .cf-choice-actions {
    flex-direction: row;
    align-items: stretch;
  }
}

.cf-select-flex {
  flex: 1;
}

.cf-create-party {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* Question 2: Three Things Box */
.cf-three-box {
  background: #ffffff;
  border: 1.5px solid #d5deee;
  border-radius: 16px;
  padding: 14px;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

.cf-three-box:focus-within {
  border-color: #1d4ed8;
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.1);
}

.cf-three-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.cf-three-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 9px 11px;
  border-radius: 12px;
  border: 1px solid transparent;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.cf-three-row:hover {
  background: #f8fafc;
}

.cf-three-row--active {
  background: #eef4ff;
  border-color: #c7d9f8;
}

.cf-three-row--locked {
  opacity: 0.6;
}

.cf-three-num {
  width: 22px;
  padding-top: 2px;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 0.9rem;
  font-weight: 700;
  color: #64748b;
  flex: none;
}

.cf-three-num--filled {
  color: #1d4ed8;
}

.cf-three-input {
  flex: 1;
  border: 0;
  background: transparent;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.88rem;
  line-height: 1.5;
  color: #0f1b3d;
  resize: none;
  outline: none;
}

.cf-three-input:disabled {
  cursor: not-allowed;
}

.cf-three-done {
  color: #15803d;
  padding-top: 2px;
  flex: none;
}

.cf-three-done svg {
  width: 16px;
  height: 16px;
}

.cf-three-foot {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid #e2e8f0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 0.76rem;
}

.cf-three-warn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #b45309;
  font-weight: 600;
}

.cf-three-warn svg {
  width: 14px;
  height: 14px;
}

.cf-three-hint {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: #64748b;
}

.cf-kbd {
  padding: 2px 6px;
  border-radius: 6px;
  background: #f1f5f9;
  border: 1px solid #d5deee;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.68rem;
  color: #334155;
}

.cf-three-count {
  font-weight: 700;
  color: #64748b;
}

.cf-three-count--done {
  color: #15803d;
}

/* Recommendations Box */
.cf-rec-box {
  background: #eef4ff;
  border-color: #c7d9f8;
}

.cf-rec-head {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 0.94rem;
  font-weight: 700;
  color: #0f1b3d;
}

.cf-rec-head svg {
  width: 17px;
  height: 17px;
  color: #1d4ed8;
}

.cf-rec-copy {
  margin: 0;
  font-size: 0.86rem;
  color: #334155;
}

.cf-rec-copy strong {
  color: #1d4ed8;
}

.cf-rec-ok {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: 6px;
  font-weight: 700;
  color: #15803d;
}

.cf-rec-ok svg {
  width: 15px;
  height: 15px;
}

.cf-rec-bad {
  margin-left: 6px;
  font-weight: 700;
  color: #dc2626;
}

.cf-submit-wrap {
  padding-top: 8px;
  border-top: 1px solid #d5deee;
}

.cf-req-intro {
  margin: 0;
  text-align: center;
  font-size: 0.88rem;
  line-height: 1.5;
  color: #475569;
}

.cf-opt-tag {
  font-weight: 500;
  color: #64748b;
  font-size: 0.8rem;
}

/* Pill Buttons */
.cf-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 42px;
  padding: 0 20px;
  border-radius: 999px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.86rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: transform 0.16s ease, background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}

.cf-btn svg {
  width: 16px;
  height: 16px;
  flex: none;
}

.cf-btn--lg {
  min-height: 48px;
  padding: 0 26px;
  font-size: 0.94rem;
}

.cf-btn--flex {
  flex: 1;
}

.cf-btn--full {
  width: 100%;
}

.cf-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.cf-btn--brand {
  background: #1d4ed8;
  border: 0;
  color: #ffffff;
  box-shadow: 0 6px 16px rgba(15, 27, 61, 0.16);
}

.cf-btn--brand:hover:not(:disabled) {
  background: #1741b8;
  transform: translateY(-1px);
}

.cf-btn--green {
  background: #15803d;
  border: 0;
  color: #ffffff;
  box-shadow: 0 6px 16px rgba(15, 27, 61, 0.14);
}

.cf-btn--green:hover:not(:disabled) {
  background: #166534;
}

.cf-btn--danger {
  background: #fef2f2;
  border: 1.5px solid #fecaca;
  color: #b91c1c;
}

.cf-btn--danger:hover:not(:disabled) {
  background: #dc2626;
  border-color: #dc2626;
  color: #ffffff;
}

.cf-btn--ghost {
  background: #ffffff;
  border: 1.5px solid #d5deee;
  color: #0f1b3d;
}

.cf-btn--ghost:hover:not(:disabled) {
  border-color: #1d4ed8;
  color: #1d4ed8;
}
</style>
