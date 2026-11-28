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
      <!-- Header -->
      <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] text-white px-6 py-5 rounded-t-2xl">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center">
            <FileText class="w-5 h-5 text-white" />
          </div>
          <div>
            <h2 class="text-lg font-bold">Candidacy Application</h2>
            <p class="text-[#99CCFF] text-xs">Student Council Election</p>
          </div>
        </div>
      </div>

      <!-- Content -->
      <div class="p-6 space-y-4">
        <!-- Status Banner -->
        <div :class="[
          'flex items-center gap-3 p-4 rounded-xl border-2',
          candidateStatus === 'approved'
            ? 'bg-green-50 border-green-400'
            : candidateStatus === 'pending_president_approval'
            ? 'bg-purple-50 border-purple-400'
            : existingApplicationData?.status === 'submitted'
            ? 'bg-amber-50 border-amber-400'
            : 'bg-red-50 border-red-400'
        ]">
          <CheckCircle2 v-if="candidateStatus === 'approved'" class="w-7 h-7 text-green-600 flex-shrink-0" />
          <Clock v-else-if="candidateStatus === 'pending_president_approval'" class="w-7 h-7 text-purple-600 flex-shrink-0" />
          <Clock v-else-if="existingApplicationData?.status === 'submitted'" class="w-7 h-7 text-amber-600 flex-shrink-0" />
          <XCircle v-else class="w-7 h-7 text-red-600 flex-shrink-0" />
          <div>
            <p :class="[
              'font-bold text-base',
              candidateStatus === 'approved' ? 'text-green-700' :
              candidateStatus === 'pending_president_approval' ? 'text-purple-700' :
              existingApplicationData?.status === 'submitted' ? 'text-amber-700' : 'text-red-700'
            ]">
              {{ candidateStatus === 'approved' ? '✓ Application Approved!' :
                 candidateStatus === 'pending_president_approval' ? '⏳ Pending President Approval' :
                 existingApplicationData?.status === 'submitted' ? '⏳ Pending CeSA Admin Review' :
                 'Application Status: ' + (existingApplicationData?.status ?? '').toUpperCase() }}
            </p>
            <p class="text-sm text-gray-600 mt-0.5">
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
        <div v-if="existingApplicationData" class="bg-[#F0F8FF] border border-[#66CCFF]/50 rounded-xl p-4 space-y-3">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <p class="text-xs text-gray-500 uppercase tracking-wide mb-1">Position Applied</p>
              <p class="text-[#003399] font-bold">{{ existingApplicationData.positionApplying }}</p>
            </div>
            <div>
              <p class="text-xs text-gray-500 uppercase tracking-wide mb-1">Party</p>
              <p class="text-[#003399] font-bold">{{ existingApplicationData.partyAffiliation || '—' }}</p>
            </div>
            <div>
              <p class="text-xs text-gray-500 uppercase tracking-wide mb-1">Date Submitted</p>
              <p class="text-gray-800 font-semibold text-sm">
                {{ existingApplicationData.submittedDate ? new Date(existingApplicationData.submittedDate).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : '—' }}
              </p>
            </div>
            <div v-if="existingApplicationData.reviewedBy">
              <p class="text-xs text-gray-500 uppercase tracking-wide mb-1">Approved By</p>
              <p class="text-gray-800 font-semibold text-sm">{{ existingApplicationData.reviewedBy }}</p>
            </div>
          </div>
          <div v-if="existingApplicationData.platformStatement">
            <p class="text-xs text-gray-500 uppercase tracking-wide mb-1">Platform Statement</p>
            <p class="text-gray-700 text-sm line-clamp-3">{{ existingApplicationData.platformStatement }}</p>
          </div>
        </div>

        <!-- Download info note (always shown when there's an application) -->
        <div v-if="existingApplicationData" class="flex items-start gap-2 p-3 bg-blue-50 border border-blue-200 rounded-lg">
          <Info class="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
          <p class="text-xs text-blue-800">You can download a copy of your candidacy application as a PDF. Use your browser's <strong>"Save as PDF"</strong> option when the print dialog opens.</p>
        </div>
      </div>

      <!-- Action Buttons -->
      <div class="px-4 sm:px-6 pb-4 sm:pb-6 flex flex-col xs:flex-row gap-3 flex-wrap">
        <!-- Withdraw button — always shown when application exists -->
        <button
          v-if="existingApplicationData"
          @click="handleWithdrawCandidacy"
          :disabled="isSubmitting"
          class="flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 active:bg-red-800 text-white font-bold py-3 px-4 rounded-xl transition-all shadow-md w-full sm:w-auto sm:min-w-[140px]"
        >
          <XCircle class="w-4 h-4" />
          Withdraw / Backout
        </button>
        <!-- Download button — always shown when application exists -->
        <button
          v-if="existingApplicationData"
          @click="downloadApplication"
          class="flex-1 flex items-center justify-center gap-2 bg-gradient-to-r from-green-600 to-green-500 hover:from-green-700 hover:to-green-600 text-white font-bold py-3 px-4 rounded-xl transition-all shadow-lg w-full sm:w-auto"
        >
          <Download class="w-4 h-4" />
          Download Application
        </button>
        <button
          @click="$emit('close')"
          :class="[
            'font-bold py-3 px-4 rounded-xl transition-all shadow-sm flex items-center justify-center gap-2',
            existingApplicationData
              ? 'flex-none bg-gray-100 hover:bg-gray-200 text-gray-700'
              : 'flex-1 bg-gradient-to-r from-[#003399] to-[#0044CC] hover:from-[#002266] hover:to-[#003399] text-white shadow-lg'
          ]"
        >
          <X class="w-4 h-4" />
          Close
        </button>
      </div>
  </BaseModal>

  <BaseModal v-else :open="true" @update:open="!$event && handleClose()" :maxWidth="latestRequest?.status !== 'fulfilled' ? '2xl' : '5xl'" :maxHeight="true">
      <template #header>
        <!-- Header -->
      <div class="bg-gradient-to-r from-[#003399] via-[#0044CC] to-[#0055BB] text-white px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between rounded-t-2xl z-10">
        <!-- Left: Logo + Title -->
        <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
          <div style="width: 42px; height: 42px; min-width: 42px; max-width: 42px; flex-shrink: 0; background-color: #ffffff; border-radius: 10px; padding: 5px; box-shadow: 0 4px 6px rgba(0,0,0,0.12); display: flex; align-items: center; justify-content: center;">
            <img :src="mmaLogo" alt="MMA Logo" style="width: 100%; height: 100%; object-fit: contain;" />
          </div>
          <div class="min-w-0 flex-1">
            <h2 class="text-base sm:text-xl font-bold leading-tight truncate">
              Candidacy Application Form
            </h2>
            <p class="text-[#66CCFF] text-xs sm:text-sm leading-snug truncate mt-0.5">
              Student Council Election • Automatic Eligibility
            </p>
          </div>
        </div>

        <!-- Right: Close Button (flex-aligned, cannot overlap) -->
        <button
          @click="handleClose"
          class="text-white/80 hover:text-white hover:bg-white/20 rounded-lg p-1.5 sm:p-2 transition-all cursor-pointer flex-shrink-0 -mr-1"
          aria-label="Close"
        >
          <X class="w-5 h-5 sm:w-6 sm:h-6" />
        </button>
      </div>
      </template>

      <div class="px-4 sm:px-8 py-4 sm:py-6 bg-gradient-to-b from-gray-50/30 to-white">
        
        <!-- BLOCK FORM IF NOT FULFILLED -->
        <template v-if="latestRequest?.status !== 'fulfilled'">
          <div class="max-w-md mx-auto py-6 sm:py-10 text-center">
              <div class="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mx-auto mb-5">
                <ClipboardList class="w-8 h-8 text-[#003399]" />
              </div>
              <h3 class="text-xl font-extrabold text-[#003399] mb-3">Information Update Required</h3>
              <p class="text-gray-600 mb-8 max-w-lg mx-auto">Before you can apply for candidacy, the registrar needs to fill in your supplementary information (GWA, Behaviour Grade, Religion, etc.) to verify your eligibility.</p>
              
              <div v-if="latestRequest?.status === 'pending'" class="bg-amber-50 border-2 border-amber-200 rounded-xl p-5 inline-flex flex-col sm:flex-row items-center gap-4 max-w-md mx-auto text-left w-full">
                <div class="w-12 h-12 bg-amber-100 rounded-full flex items-center justify-center flex-shrink-0">
                  <Clock class="w-6 h-6 text-amber-600" />
                </div>
                <div>
                  <p class="text-amber-800 font-bold text-base">Request is Pending</p>
                  <p class="text-amber-700 text-sm mt-1">Submitted on {{ new Date(latestRequest.createdAt).toLocaleDateString() }}</p>
                  <p class="text-amber-600 text-xs mt-1.5">Please wait for the registrar to review and fill in your records.</p>
                </div>
              </div>
              
              <button
                v-else
                @click="showRequestModal = true"
                class="inline-flex items-center justify-center gap-2 px-8 py-3.5 bg-gradient-to-r from-[#003399] to-[#0044CC] hover:from-[#002266] hover:to-[#003399] text-white rounded-xl font-bold transition-all shadow-md hover:shadow-lg w-full sm:w-auto"
              >
                <Send class="w-5 h-5" />
                Send Request to Registrar
              </button>
          </div>
        </template>

        <template v-else>
        <!-- Student Info - Compact Grid -->
        <div class="bg-gradient-to-br from-white to-[#F0F8FF] border-2 border-[#66CCFF]/40 rounded-xl p-6 mb-6 shadow-sm">
          <div class="flex items-center gap-3 mb-4 pb-3 border-b-2 border-[#66CCFF]/20">
            <div class="w-10 h-10 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-lg flex items-center justify-center shadow-md">
              <User class="w-5 h-5 text-white" />
            </div>
            <h3 class="text-[#003399] font-bold text-lg">Student Information</h3>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-4">
            <div class="bg-gray-50 rounded-xl p-3 border border-gray-100">
              <p class="text-xs text-gray-500 uppercase tracking-wide mb-0.5">Full Name</p>
              <p class="font-semibold text-gray-900 text-sm break-words">{{ currentStudent?.fullName }}</p>
            </div>
            <div class="bg-gray-50 rounded-xl p-3 border border-gray-100">
              <p class="text-xs text-gray-500 uppercase tracking-wide mb-0.5">Student ID</p>
              <p class="font-semibold text-gray-900 font-mono text-sm break-words">{{ currentStudent?.studentId }}</p>
            </div>
            <div class="bg-gray-50 rounded-xl p-3 border border-gray-100">
              <p class="text-xs text-gray-500 uppercase tracking-wide mb-0.5">Email</p>
              <p class="font-semibold text-gray-900 text-sm break-words truncate" :title="currentStudent?.email">{{ currentStudent?.email }}</p>
            </div>
            <div class="bg-gray-50 rounded-xl p-3 border border-gray-100">
              <p class="text-xs text-gray-500 uppercase tracking-wide mb-0.5">Grade Level</p>
              <p class="font-semibold text-gray-900 text-sm break-words">{{ currentStudent?.gradeLevel }}</p>
            </div>
            <div class="bg-gray-50 rounded-xl p-3 border border-gray-100">
              <p class="text-xs text-gray-500 uppercase tracking-wide mb-0.5">Current Section</p>
              <p class="font-semibold text-gray-900 text-sm break-words">{{ currentStudent?.currentSection || currentStudent?.section || 'Not set' }}</p>
            </div>

            <!-- Read-only Registrar fields -->
            <div class="bg-blue-50/50 rounded-xl p-3 border border-blue-100">
              <p class="text-xs text-blue-600 uppercase tracking-wide mb-0.5 flex items-center gap-1.5"><Lock class="w-3 h-3"/> General Average (GWA %)</p>
              <p class="font-semibold text-gray-900 text-sm break-words">{{ currentStudent?.gwa ? currentStudent.gwa.toFixed(2) + '%' : 'Not set' }}</p>
            </div>
            <div class="bg-blue-50/50 rounded-xl p-3 border border-blue-100">
              <p class="text-xs text-blue-600 uppercase tracking-wide mb-0.5 flex items-center gap-1.5"><Lock class="w-3 h-3"/> Behavior Grade</p>
              <template v-if="currentStudent?.behaviorGrade">
                <span :class="[
                  'inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold mt-0.5',
                  currentStudent.behaviorGrade === 'A' ? 'bg-green-100 text-green-800' :
                  currentStudent.behaviorGrade === 'B' ? 'bg-blue-100 text-blue-800' :
                  currentStudent.behaviorGrade === 'C' ? 'bg-yellow-100 text-yellow-800' :
                  'bg-red-100 text-red-800'
                ]">
                  Grade {{ currentStudent.behaviorGrade }}
                </span>
              </template>
              <p v-else class="text-gray-500 text-sm">Not set</p>
            </div>
            <div class="bg-blue-50/50 rounded-xl p-3 border border-blue-100">
              <p class="text-xs text-blue-600 uppercase tracking-wide mb-0.5 flex items-center gap-1.5"><Lock class="w-3 h-3"/> Religion</p>
              <p class="font-semibold text-gray-900 text-sm break-words">{{ currentStudent?.religion || 'Not set' }}</p>
            </div>

            <div class="bg-blue-50/50 rounded-xl p-3 border border-blue-100 flex flex-col justify-center">
              <div class="flex items-center gap-2 mb-2">
                <div class="w-4 h-4 rounded border flex items-center justify-center bg-gray-100 border-gray-300">
                  <CheckCircle2 v-if="currentStudent?.isBaptized" class="w-3 h-3 text-[#003399]" />
                </div>
                <span class="text-xs font-semibold text-blue-800 flex items-center gap-1.5">Baptized? <Lock class="w-3 h-3 text-blue-400" /></span>
              </div>
              <div class="flex items-center gap-2">
                <div class="w-4 h-4 rounded border flex items-center justify-center bg-gray-100 border-gray-300">
                  <CheckCircle2 v-if="currentStudent?.isTransferee" class="w-3 h-3 text-[#003399]" />
                </div>
                <span class="text-xs font-semibold text-blue-800 flex items-center gap-1.5">Transferee? <Lock class="w-3 h-3 text-blue-400" /></span>
              </div>
            </div>

            <div v-if="currentStudent?.isTransferee" class="bg-blue-50/50 rounded-xl p-3 border border-blue-100">
              <p class="text-xs text-blue-600 uppercase tracking-wide mb-0.5 flex items-center gap-1.5"><Lock class="w-3 h-3"/> Transfer Date</p>
              <p class="font-semibold text-gray-900 text-sm break-words">{{ currentStudent.transferDate ? new Date(currentStudent.transferDate).toLocaleDateString() : 'Not set' }}</p>
            </div>
          </div>
        </div>

        <!-- Position Selection -->
        <div class="mb-6">
          <label class="block text-[#003399] font-bold mb-3 flex items-center gap-2">
            <Award class="w-5 h-5" />
            Position Applying For *
          </label>
          <div v-if="qualifiedPositions.length === 0" class="bg-red-50 border-2 border-red-300 rounded-xl p-4">
            <div class="flex items-start gap-3">
              <XCircle class="w-6 h-6 text-red-600 flex-shrink-0 mt-0.5" />
              <div class="flex-1">
                <p class="text-red-700 font-bold mb-2">No Positions Available</p>
                <p class="text-red-600 text-sm mb-3">
                  You do not currently meet the eligibility requirements for any available positions.
                </p>
                <p class="text-gray-700 font-semibold text-sm mb-2">
                  Requirements Status:
                </p>
                <ul class="space-y-2">
                  <!-- General Average Check -->
                  <li :class="['flex items-start gap-2 text-sm', currentStudent?.gwa && currentStudent.gwa >= 80 ? 'text-green-700' : 'text-red-600']">
                    <CheckCircle2 v-if="currentStudent?.gwa && currentStudent.gwa >= 80" class="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <XCircle v-else class="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>
                      General Average ≥ 80% 
                      <span v-if="currentStudent?.gwa" class="font-semibold ml-1">
                        (Your GWA: {{ currentStudent.gwa.toFixed(2) }}%)
                      </span>
                    </span>
                  </li>

                  <!-- Behavior Records Check -->
                  <li :class="['flex items-start gap-2 text-sm', !hasBehaviorRecords ? 'text-green-700' : 'text-red-600']">
                    <CheckCircle2 v-if="!hasBehaviorRecords" class="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <XCircle v-else class="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>No behavior records in Student Affairs</span>
                  </li>

                  <!-- Behavior Grade Check -->
                  <li :class="['flex items-start gap-2 text-sm', currentStudent?.behaviorGrade && ['A', 'B'].includes(currentStudent.behaviorGrade) ? 'text-green-700' : 'text-red-600']">
                    <CheckCircle2 v-if="currentStudent?.behaviorGrade && ['A', 'B'].includes(currentStudent.behaviorGrade)" class="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <XCircle v-else class="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>
                      Behavior Grade A or B
                      <span v-if="currentStudent?.behaviorGrade" class="font-semibold ml-1">
                        (Your Grade: {{ currentStudent.behaviorGrade }})
                      </span>
                    </span>
                  </li>

                  <!-- Teacher Recommendations Check -->
                  <li :class="['flex items-start gap-2 text-sm', receivedRecommendations.length >= MINIMUM_RECOMMENDATIONS ? 'text-green-700' : 'text-red-600']">
                    <CheckCircle2 v-if="receivedRecommendations.length >= MINIMUM_RECOMMENDATIONS" class="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <XCircle v-else class="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>
                      At least {{ MINIMUM_RECOMMENDATIONS }} teacher recommendations
                      <span class="font-semibold ml-1">
                        (You have: {{ receivedRecommendations.length }})
                      </span>
                    </span>
                  </li>

                  <!-- Transferee 1-Year Check (Only shows if student is a transferee) -->
                  <li v-if="currentStudent?.isTransferee" :class="['flex items-start gap-2 text-sm', (() => {
                    if (!currentStudent?.transferDate) return false;
                    const d = new Date(currentStudent.transferDate);
                    d.setFullYear(d.getFullYear() + 1);
                    return new Date() >= d;
                  })() ? 'text-green-700' : 'text-red-600']">
                    <CheckCircle2 v-if="(() => {
                      if (!currentStudent?.transferDate) return false;
                      const d = new Date(currentStudent.transferDate);
                      d.setFullYear(d.getFullYear() + 1);
                      return new Date() >= d;
                    })()" class="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <XCircle v-else class="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>
                      Transferee: Must have studied at MMA for at least one school year
                      <span class="font-semibold ml-1">
                        (Since: {{ currentStudent?.transferDate ? new Date(currentStudent.transferDate).toLocaleDateString() : 'Not Set' }})
                      </span>
                    </span>
                  </li>

                  <!-- President/VP Specific Requirements -->
                  <li class="flex items-start gap-2 text-sm text-gray-600">
                    <AlertCircle class="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>
                      For President/VP: Must be SDA Baptized and Senior High (Grade 11-12)
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
          <template v-else>
            <BaseSelect
              v-model="formData.positionApplying"
              :options="qualifiedPositions.map(p => ({ value: p.title, label: p.title }))"
              placeholder="Select a position"
              rounded="rounded-xl"
              className="py-3 px-4 font-semibold text-gray-700"
            />
            <div v-if="qualifiedPositions.length < positions.length" class="mt-3 bg-yellow-50 border-2 border-yellow-300 rounded-xl p-3">
              <div class="flex items-start gap-2">
                <Info class="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
                <p class="text-yellow-800 text-sm">
                  <strong>Note:</strong> Only positions you qualify for are shown. 
                  {{ positions.length - qualifiedPositions.length }} position(s) hidden due to eligibility requirements.
                </p>
              </div>
            </div>
          </template>
        </div>

        <!-- Automatic Eligibility Check Results -->
        <div v-if="formData.positionApplying" class="mb-6">
          <h3 class="text-[#003399] font-bold text-lg mb-4 flex items-center gap-2">
            <Shield class="w-6 h-6" />
            Automatic Eligibility Verification
          </h3>
          
          <div class="space-y-3">
            <div
              v-for="(check, index) in eligibilityChecks"
              :key="index"
              :class="['flex items-start gap-3 p-4 rounded-xl border-2',
                check.icon === 'verified'
                  ? 'bg-[#33AA33]/10 border-[#33AA33]'
                  : 'bg-red-50 border-red-300'
              ]"
            >
              <CheckCircle2 v-if="check.icon === 'verified'" class="w-6 h-6 text-[#33AA33] flex-shrink-0 mt-0.5" />
              <XCircle v-else class="w-6 h-6 text-red-600 flex-shrink-0 mt-0.5" />
              <div class="flex-1">
                <p :class="['font-semibold', check.icon === 'verified' ? 'text-[#33AA33]' : 'text-red-700']">
                  {{ check.label }}
                </p>
                <p v-if="check.reason" class="text-red-600 text-sm mt-1">{{ check.reason }}</p>
              </div>
            </div>
          </div>

          <!-- Overall Eligibility Status -->
          <div :class="['mt-4 p-6 rounded-xl border-2',
            isEligible 
              ? 'bg-gradient-to-r from-[#33AA33]/20 to-[#66CC66]/20 border-[#33AA33]'
              : 'bg-gradient-to-r from-red-100 to-red-200 border-red-400'
          ]">
            <div class="flex items-center gap-3">
              <template v-if="isEligible">
                <CheckCircle2 class="w-8 h-8 text-[#33AA33]" />
                <div>
                  <p class="text-[#33AA33] font-bold text-lg">✓ Eligible - Application will be automatically approved</p>
                  <p class="text-gray-700 text-sm mt-1">All requirements met! Your application will be approved immediately upon submission.</p>
                </div>
              </template>
              <template v-else>
                <XCircle class="w-8 h-8 text-red-600" />
                <div>
                  <p class="text-red-700 font-bold text-lg">✗ Not Eligible - Application will be automatically rejected</p>
                  <p class="text-red-600 text-sm mt-1">Reason: {{ rejectionReason }}</p>
                </div>
              </template>
            </div>
          </div>
        </div>

        <!-- Party Affiliation - Only show if position is selected -->
        <div v-if="formData.positionApplying" class="mb-6">
          <label class="block text-[#003399] font-bold mb-2">
            <Users class="w-5 h-5 inline mr-2" />
            Party Affiliation *
          </label>
          
          <div v-if="formData.positionApplying === 'President'">
            <p class="text-gray-600 text-sm mb-3">
              As a Presidential candidate, you can create your own party or run as Independent.
            </p>

            <!-- Party already created — show success state -->
            <div v-if="formData.partyAffiliation && formData.partyAffiliation !== 'Independent' && !showCreateParty" class="bg-green-50 border-2 border-[#33AA33] rounded-xl p-5">
              <div class="flex items-center justify-between gap-3">
                <div class="flex items-center gap-3">
                  <CheckCircle2 class="w-7 h-7 text-[#33AA33] flex-shrink-0" />
                  <div>
                    <p class="text-[#33AA33] font-bold text-base">Party Created!</p>
                    <p class="text-gray-700 font-semibold text-lg">{{ formData.partyAffiliation }}</p>
                    <p class="text-gray-500 text-xs mt-0.5">This party will become official once your application is approved.</p>
                  </div>
                </div>
                <button
                  @click="handleCancelParty"
                  class="text-xs text-gray-500 hover:text-red-600 underline flex-shrink-0 transition-colors"
                >
                  Change
                </button>
              </div>
            </div>

            <!-- Independent selected -->
            <div v-else-if="formData.partyAffiliation === 'Independent' && !showCreateParty" class="bg-gray-50 border-2 border-gray-300 rounded-xl p-5">
              <div class="flex items-center justify-between gap-3">
                <div class="flex items-center gap-3">
                  <User class="w-7 h-7 text-gray-500 flex-shrink-0" />
                  <div>
                    <p class="text-gray-700 font-bold text-base">Running as Independent</p>
                    <p class="text-gray-500 text-xs mt-0.5">You will not be affiliated with any party.</p>
                  </div>
                </div>
                <button
                  @click="formData.partyAffiliation = ''"
                  class="text-xs text-gray-500 hover:text-red-600 underline flex-shrink-0 transition-colors"
                >
                  Change
                </button>
              </div>
            </div>

            <!-- Not yet created and not showing form -->
            <div v-else-if="!showCreateParty">
              <div class="flex flex-col sm:flex-row gap-3">
                <button
                  @click="showCreateParty = true"
                  class="flex-1 bg-gradient-to-r from-[#33AA33] to-[#66CC66] hover:from-[#2a8c2a] hover:to-[#33AA33] text-white font-bold px-6 py-4 rounded-xl transition-all shadow-lg flex items-center justify-center gap-2"
                >
                  <Users class="w-5 h-5" />
                  Create New Party
                </button>
                <button
                  @click="formData.partyAffiliation = 'Independent'"
                  class="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold px-6 py-4 rounded-xl transition-all shadow-md flex items-center justify-center gap-2 border-2 border-gray-200"
                >
                  <User class="w-5 h-5" />
                  Run as Independent
                </button>
              </div>
            </div>

            <!-- Create party form -->
            <div v-else class="space-y-3">
              <input
                type="text"
                v-model="newPartyName"
                placeholder="Enter new party name"
                class="w-full border-2 border-[#66CCFF] rounded-xl px-4 py-3 focus:outline-none focus:border-[#003399] transition-colors"
              />
              <div class="flex gap-2">
                <button
                  @click="handleCreateParty"
                  class="flex-1 bg-gradient-to-r from-[#003399] to-[#0044CC] hover:from-[#002266] hover:to-[#003399] text-white font-bold py-3 px-6 rounded-xl transition-all shadow-lg"
                >
                  Create Party
                </button>
                <button
                  @click="showCreateParty = false; newPartyName = ''"
                  class="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold py-3 px-6 rounded-xl transition-all"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
          <div v-else>
            <!-- Independent selected -->
            <div v-if="formData.partyAffiliation === 'Independent'" class="bg-gray-50 border-2 border-gray-300 rounded-xl p-5 mb-4">
              <div class="flex items-center justify-between gap-3">
                <div class="flex items-center gap-3">
                  <User class="w-7 h-7 text-gray-500 flex-shrink-0" />
                  <div>
                    <p class="text-gray-700 font-bold text-base">Running as Independent</p>
                    <p class="text-gray-500 text-xs mt-0.5">You will not be affiliated with any party.</p>
                  </div>
                </div>
                <button
                  @click="formData.partyAffiliation = ''"
                  class="text-xs text-gray-500 hover:text-red-600 underline flex-shrink-0 transition-colors"
                >
                  Change
                </button>
              </div>
            </div>

            <!-- Party selected (not independent) -->
            <div v-else-if="formData.partyAffiliation" class="bg-blue-50 border-2 border-[#003399] rounded-xl p-5 mb-4">
              <div class="flex items-center justify-between gap-3">
                <div class="flex items-center gap-3">
                  <Users class="w-7 h-7 text-[#003399] flex-shrink-0" />
                  <div>
                    <p class="text-[#003399] font-bold text-base">Applying to Join Party</p>
                    <p class="text-gray-700 font-semibold text-lg">{{ formData.partyAffiliation }}</p>
                  </div>
                </div>
                <button
                  @click="formData.partyAffiliation = ''"
                  class="text-xs text-gray-500 hover:text-red-600 underline flex-shrink-0 transition-colors"
                >
                  Change
                </button>
              </div>
            </div>

            <!-- Nothing selected yet -->
            <div v-else>
              <p class="text-gray-600 text-sm mb-3">
                Select a party to join, or choose to run as an independent candidate.
              </p>
              <div class="flex flex-col sm:flex-row gap-3 items-stretch">
                <div class="flex-1">
                  <BaseSelect
                    v-model="formData.partyAffiliation"
                    :options="availableParties.map(p => ({ value: p, label: p }))"
                    placeholder="Select an existing party"
                    rounded="rounded-xl"
                    className="py-3 px-4 font-bold text-gray-700"
                  />
                </div>
                <button
                  @click="formData.partyAffiliation = 'Independent'"
                  class="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold px-6 py-3 rounded-xl transition-all shadow-sm flex items-center justify-center gap-2 border-2 border-gray-200"
                >
                  <User class="w-5 h-5" />
                  Run as Independent
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Platform Statement -->
        <div v-if="formData.positionApplying && formData.partyAffiliation" class="mb-6">
          <label class="block text-[#003399] font-bold mb-2">
            1. I would like to be on the Central Student Assembly because: * (Minimum 50 characters)
          </label>
          <textarea
            v-model="formData.platformStatement"
            placeholder="Describe your vision, goals, and how you plan to contribute to the student body..."
            rows="6"
            class="w-full border-2 border-[#66CCFF] rounded-xl px-4 py-3 focus:outline-none focus:border-[#003399] transition-colors resize-none"
          />
          <p class="text-gray-500 text-sm mt-1">
            {{ formData.platformStatement.length }} / 50 characters minimum
          </p>
        </div>

        <!-- Question 2 (Three Things) -->
        <div v-if="formData.positionApplying && formData.partyAffiliation" class="mb-6">
          <label class="block text-[#003399] font-bold mb-2">
            2. List three things you think the Central Student Assembly can do to help Mindanao Mission Academy and our community: *
          </label>

          <div class="border-2 border-[#66CCFF] rounded-xl bg-white p-3.5 sm:p-4 focus-within:border-[#003399] transition-all shadow-xs">
            <div class="space-y-2.5">
              <!-- Item 1 -->
              <div
                @click="handleThreeThingsClick(0)"
                class="flex items-start gap-2.5 p-2 rounded-lg transition-all"
                :class="activeItemIndex === 0 ? 'bg-blue-50/70 ring-1 ring-[#003399]/20' : 'hover:bg-gray-50/60'"
              >
                <span class="flex-shrink-0 w-6 font-bold text-sm sm:text-base pt-1 select-none transition-colors"
                  :class="threeThings[0].trim() ? 'text-[#003399]' : 'text-gray-400'">
                  1.
                </span>
                <textarea
                  ref="item0Ref"
                  v-model="threeThings[0]"
                  @focus="handleThreeThingsFocus(0)"
                  @input="handleThreeThingsInput(0)"
                  @keydown.enter.exact.prevent="handleThreeThingsEnter(0)"
                  rows="2"
                  placeholder="Enter the first thing..."
                  class="flex-1 bg-transparent text-sm sm:text-base text-gray-800 placeholder-gray-400 focus:outline-none resize-none leading-relaxed"
                />
                <span v-if="threeThings[0].trim()" class="text-emerald-600 pt-1 flex-shrink-0">
                  <CheckCircle2 class="w-4 h-4" />
                </span>
              </div>

              <!-- Item 2 -->
              <div
                @click="handleThreeThingsClick(1)"
                class="flex items-start gap-2.5 p-2 rounded-lg transition-all cursor-pointer"
                :class="[
                  activeItemIndex === 1 ? 'bg-blue-50/70 ring-1 ring-[#003399]/20' : 'hover:bg-gray-50/60',
                  !threeThings[0].trim() ? 'opacity-55' : ''
                ]"
              >
                <span class="flex-shrink-0 w-6 font-bold text-sm sm:text-base pt-1 select-none transition-colors"
                  :class="threeThings[1].trim() ? 'text-[#003399]' : 'text-gray-400'">
                  2.
                </span>
                <textarea
                  ref="item1Ref"
                  v-model="threeThings[1]"
                  @focus="handleThreeThingsFocus(1)"
                  @input="handleThreeThingsInput(1)"
                  @keydown.enter.exact.prevent="handleThreeThingsEnter(1)"
                  @keydown.backspace="handleThreeThingsBackspace(1, $event)"
                  :disabled="!threeThings[0].trim()"
                  rows="2"
                  :placeholder="threeThings[0].trim() ? 'Enter the second thing...' : 'Complete #1 first...'"
                  class="flex-1 bg-transparent text-sm sm:text-base text-gray-800 placeholder-gray-400 focus:outline-none resize-none leading-relaxed disabled:cursor-not-allowed"
                />
                <span v-if="threeThings[1].trim()" class="text-emerald-600 pt-1 flex-shrink-0">
                  <CheckCircle2 class="w-4 h-4" />
                </span>
              </div>

              <!-- Item 3 -->
              <div
                @click="handleThreeThingsClick(2)"
                class="flex items-start gap-2.5 p-2 rounded-lg transition-all cursor-pointer"
                :class="[
                  activeItemIndex === 2 ? 'bg-blue-50/70 ring-1 ring-[#003399]/20' : 'hover:bg-gray-50/60',
                  (!threeThings[0].trim() || !threeThings[1].trim()) ? 'opacity-55' : ''
                ]"
              >
                <span class="flex-shrink-0 w-6 font-bold text-sm sm:text-base pt-1 select-none transition-colors"
                  :class="threeThings[2].trim() ? 'text-[#003399]' : 'text-gray-400'">
                  3.
                </span>
                <textarea
                  ref="item2Ref"
                  v-model="threeThings[2]"
                  @focus="handleThreeThingsFocus(2)"
                  @input="handleThreeThingsInput(2)"
                  @keydown.enter.exact.prevent="handleThreeThingsEnter(2)"
                  @keydown.backspace="handleThreeThingsBackspace(2, $event)"
                  :disabled="!threeThings[0].trim() || !threeThings[1].trim()"
                  rows="2"
                  :placeholder="(threeThings[0].trim() && threeThings[1].trim()) ? 'Enter the third thing...' : 'Complete #1 and #2 first...'"
                  class="flex-1 bg-transparent text-sm sm:text-base text-gray-800 placeholder-gray-400 focus:outline-none resize-none leading-relaxed disabled:cursor-not-allowed"
                />
                <span v-if="threeThings[2].trim()" class="text-emerald-600 pt-1 flex-shrink-0">
                  <CheckCircle2 class="w-4 h-4" />
                </span>
              </div>
            </div>

            <!-- Helper text & status footer -->
            <div class="mt-2.5 pt-2 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div v-if="threeThingsWarning" class="text-amber-600 font-semibold flex items-center gap-1.5 animate-pulse">
                <AlertCircle class="w-3.5 h-3.5 flex-shrink-0" />
                <span>{{ threeThingsWarning }}</span>
              </div>
              <div v-else class="text-gray-400 flex items-center gap-1">
                <span>Press</span>
                <kbd class="px-1.5 py-0.5 rounded bg-gray-100 border border-gray-200 text-[10px] font-mono text-gray-600">Enter ↵</kbd>
                <span>or click to advance to next number</span>
              </div>
              <span class="font-bold text-xs" :class="threeThingsFilledCount === 3 ? 'text-emerald-600' : 'text-gray-400'">
                {{ threeThingsFilledCount }} / 3 completed
              </span>
            </div>
          </div>
        </div>

        <!-- Teacher Recommendations Count -->
        <div v-if="formData.positionApplying" class="mb-6">
          <div class="bg-[#F0F8FF] border-2 border-[#66CCFF] rounded-2xl p-4">
            <p class="text-[#003399] font-bold mb-2">Teacher Recommendations</p>
            <p class="text-gray-700">
              You have <span class="font-bold text-[#003399]">{{ receivedRecommendations.length }}</span> recommendation(s).
              <span v-if="receivedRecommendations.length >= MINIMUM_RECOMMENDATIONS" class="text-[#33AA33] font-semibold"> ✓ Requirement met!</span>
              <span v-else class="text-red-600 font-semibold"> Need {{ MINIMUM_RECOMMENDATIONS - receivedRecommendations.length }} more.</span>
            </p>
          </div>
        </div>

        <!-- Action Buttons -->
        <div class="mt-8 bg-white border-t-2 border-gray-100 pt-6 pb-8">
          <button
            @click="handleSubmit"
            :disabled="!formData.positionApplying || !formData.partyAffiliation || formData.platformStatement.length < 50 || isSubmitting"
            class="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-[#003399] to-[#0044CC] hover:from-[#002266] hover:to-[#003399] text-white font-bold py-4 px-8 rounded-xl transition-all shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:shadow-lg"
          >
            <Send class="w-5 h-5" />
            {{ isSubmitting ? 'Submitting…' : 'Submit Application' }}
          </button>
        </div>
        </template>
      </div>
  </BaseModal>

  <!-- Request Info Modal -->
  <BaseModal v-model:open="showRequestModal" maxWidth="md">
    <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] text-white px-6 py-5 flex items-center justify-between shadow-sm relative overflow-hidden">
      <!-- Abstract pattern for header -->
      <div class="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-white via-transparent to-transparent"></div>
      <div class="relative z-10 flex items-center gap-3">
        <div class="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center backdrop-blur-sm shadow-inner">
          <ClipboardList class="w-5 h-5 text-white" />
        </div>
        <div>
          <h3 class="font-extrabold text-lg tracking-wide leading-tight">Request Info Update</h3>
          <p class="text-blue-200 text-xs mt-0.5">Registrar Verification</p>
        </div>
      </div>
      <button @click="showRequestModal = false" class="relative z-10 p-2 hover:bg-white/20 rounded-full transition-colors"><X class="w-5 h-5" /></button>
    </div>

    <div class="p-6 sm:p-8 space-y-6 bg-[#F8FAFC]">
      <p class="text-gray-600 text-sm text-center leading-relaxed max-w-[420px] mx-auto">
        The registrar will securely verify and update your records for your application. 
        <span class="block mt-2 text-amber-700 bg-amber-50 rounded-lg p-2.5 font-medium border border-amber-200 shadow-sm text-xs">
          Note: Your GWA and Behaviour will be based on your grades from the last school year.
        </span>
      </p>

      <!-- Notes field -->
      <div class="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden focus-within:border-[#003399] focus-within:ring-1 focus-within:ring-[#003399] transition-all">
        <div class="px-4 py-2 bg-gray-50/50 border-b border-gray-100">
          <label class="text-xs font-bold text-gray-500 uppercase tracking-wider">Additional Notes <span class="font-normal normal-case opacity-70">(optional)</span></label>
        </div>
        <textarea
          v-model="requestNotes"
          rows="2"
          placeholder="e.g. I am a transferee from ABC School..."
          class="w-full bg-transparent border-0 focus:ring-0 text-sm px-4 py-3 outline-none resize-none placeholder-gray-400"
        />
      </div>

      <!-- Buttons -->
      <div class="flex flex-col-reverse sm:flex-row items-center gap-3 pt-2">
        <button @click="showRequestModal = false" class="w-full sm:w-1/3 py-3 rounded-xl text-gray-500 font-bold hover:bg-gray-200 hover:text-gray-700 transition-all text-sm">
          Cancel
        </button>
        <button
          @click="handleSubmitRequest"
          :disabled="isSubmittingRequest"
          class="w-full sm:flex-1 py-3 rounded-xl bg-gradient-to-r from-[#003399] to-[#0044CC] hover:from-[#002266] hover:to-[#003399] text-white font-bold transition-all text-sm disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-md hover:shadow-lg hover:-translate-y-0.5"
        >
          <Send class="w-4 h-4" />
          {{ isSubmittingRequest ? 'Submitting...' : 'Submit Request' }}
        </button>
      </div>
    </div>
  </BaseModal>

</template>
