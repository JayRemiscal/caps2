<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed, watch } from 'vue';
import { X, CheckCircle2, XCircle, AlertTriangle, Shield, Users, Award, Info, Clock, AlertCircle, Send, User, Download, FileText } from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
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
}
import { electionService } from '../services/electionService';
import { candidateService } from '../services/candidateService';
import { recommendationService } from '../services/recommendationService';
import { partyService } from '../services/partyService';
import { incidentService } from '../services/incidentService';
import { studentService } from '../services/studentService';
import { secondaryEmailService } from '../services/secondaryEmailService';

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
      alert(`You already created "${existing.partyName}". Each President can only create ONE party.`); return;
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
watch([() => formData.value.positionApplying, receivedRecommendations, () => props.currentStudent], () => {
  if (formData.value.positionApplying && props.currentStudent) {
    const result = checkEligibility();
    eligibilityChecks.value = result.checks;
    isEligible.value = result.eligible;
    rejectionReason.value = result.rejectionReason;
  }
});

onMounted(async () => {
  await Promise.all([
    loadPositions(),
    loadTeacherRecommendations(),
    loadPartyList(),
    checkForExistingApplication(),
    checkPartyMembershipStatus(),
  ]);
  try {
    const incidents = await incidentService.getAll();
    const affairIncidents = incidents.filter((r: any) => r.recordType === 'incident');
    affairIncidentStudentIds.value = [...new Set(affairIncidents.map((r: any) => r.studentId))];
  } catch (e) { console.error('Failed to load incident records:', e); }

  window.addEventListener('recommendationsUpdated', loadTeacherRecommendations);

  // Load profile photo for the candidate photo
  if (props.currentStudent?.studentId) {
    try {
      const s = await studentService.getById(props.currentStudent.studentId);
      if (s) studentProfilePhoto.value = (s as any).profilePhoto || '';
    } catch { /* ignore */ }
  }
});

onUnmounted(() => {
  window.removeEventListener('recommendationsUpdated', loadTeacherRecommendations);
});

const handleSubmit = async () => {
  if (isSubmitting.value) return;
  if (!props.currentStudent) { alert('Student data not found'); return; }
  if (!formData.value.positionApplying) { alert('Please select a position you are applying for'); return; }
  if (!formData.value.partyAffiliation) { alert('Please select or create a party affiliation'); return; }
  if (!formData.value.platformStatement || formData.value.platformStatement.trim().length < 50) {
    alert('Platform statement must be at least 50 characters'); return;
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
    
    // Trigger admin email alert
    try {
      const dateStr = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      await secondaryEmailService.sendAdminAlert(
        props.currentStudent.fullName,
        formData.value.positionApplying,
        formData.value.partyAffiliation || 'Independent',
        dateStr
      );
    } catch (e: any) {
      console.error('Failed to send admin email alert:', e);
      alert('Debug: EmailJS failed to send the notification. Error: ' + (e.message || 'Unknown error'));
    }

    alert('📋 Application submitted! Your application is now under review by the CeSA admin. You will be notified once a decision is made.');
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
    await candidateService.withdrawCandidacy(props.currentStudent.studentId, party, isPresident);
    
    // Reset state locally
    hasExistingApplication.value = false;
    existingApplicationData.value = null;
    candidateStatus.value = null;
    formData.value = { positionApplying: '', partyAffiliation: '', platformStatement: '' };
    
    alert('You have successfully withdrawn your candidacy.');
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

const downloadApplication = () => {
  const app = existingApplicationData.value;
  const student = props.currentStudent;
  if (!app || !student) return;

  const statusColor = app.status === 'approved' ? '#16a34a' : app.status === 'submitted' ? '#d97706' : '#dc2626';
  const statusLabel = app.status === 'approved' ? 'APPROVED' : app.status === 'submitted' ? 'PENDING APPROVAL' : app.status.toUpperCase();
  const submittedDate = app.submittedDate ? new Date(app.submittedDate).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : 'N/A';
  const printDate = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Candidacy Application - ${student.fullName}</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: 'Arial', sans-serif; color: #1e293b; background: #fff; padding: 40px; }
        .header { background: linear-gradient(135deg, #003399, #0044CC); color: white; padding: 28px 32px; border-radius: 12px; margin-bottom: 28px; display: flex; align-items: center; gap: 20px; border-bottom: 4px solid #FFCC33; }
        .header-text h1 { font-size: 22px; font-weight: 800; margin-bottom: 4px; }
        .header-text p { font-size: 13px; opacity: 0.8; }
        .status-badge { display: inline-block; padding: 6px 16px; border-radius: 999px; font-size: 13px; font-weight: 700; letter-spacing: 1px; color: white; background: ${statusColor}; margin-top: 10px; }
        .section { background: #f8fafc; border: 1.5px solid #e2e8f0; border-radius: 10px; padding: 22px 24px; margin-bottom: 20px; }
        .section-title { font-size: 14px; font-weight: 700; color: #003399; text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 16px; padding-bottom: 10px; border-bottom: 2px solid #e2e8f0; }
        .info-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px; }
        .info-item label { font-size: 10px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px; display: block; margin-bottom: 3px; }
        .info-item span { font-size: 14px; font-weight: 600; color: #1e293b; }
        .platform-text { font-size: 14px; line-height: 1.7; color: #374151; white-space: pre-wrap; }
        .signature-row { display: flex; justify-content: space-between; margin-top: 32px; padding-top: 20px; border-top: 1.5px solid #e2e8f0; }
        .signature-box { text-align: center; width: 40%; }
        .signature-line { border-top: 1.5px solid #1e293b; margin-bottom: 6px; width: 100%; }
        .signature-label { font-size: 11px; color: #64748b; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; }
        .footer { text-align: center; margin-top: 28px; font-size: 11px; color: #94a3b8; }
        .highlight { background: #EEF2FF; border: 1.5px solid #003399; border-radius: 8px; padding: 14px 18px; }
        .highlight .info-item span { color: #003399; font-size: 16px; }
        @media print { body { padding: 20px; } }
      </style>
    </head>
    <body>
      <div class="header">
        <div class="header-text">
          <h1>Candidacy Application Form</h1>
          <p>Mindanao Mission Academy • Student Council Election</p>
          <div class="status-badge">${statusLabel}</div>
        </div>
      </div>

      <div class="section">
        <div class="section-title">Student Information</div>
        <div class="info-grid">
          <div class="info-item"><label>Full Name</label><span>${student.fullName}</span></div>
          <div class="info-item"><label>Student ID</label><span>${student.studentId}</span></div>
          <div class="info-item"><label>Email</label><span>${student.email || 'N/A'}</span></div>
          <div class="info-item"><label>Grade Level</label><span>${student.gradeLevel}</span></div>
          <div class="info-item"><label>Section</label><span>${(student as any).currentSection || (student as any).section || 'N/A'}</span></div>
          <div class="info-item"><label>Age / Gender</label><span>${(student as any).age || 'N/A'} / ${(student as any).gender || 'N/A'}</span></div>
          <div class="info-item"><label>General Average</label><span>${student.gwa ? student.gwa.toFixed(2) + '%' : 'N/A'}</span></div>
          <div class="info-item"><label>Behavior Grade</label><span>${student.behaviorGrade || 'N/A'}</span></div>
          <div class="info-item"><label>Religion / Baptized</label><span>${(student as any).religion || 'N/A'} ${(student as any).isBaptized ? '✓' : ''}</span></div>
        </div>
      </div>

      <div class="section highlight">
        <div class="section-title">Application Details</div>
        <div class="info-grid">
          <div class="info-item"><label>Position Applied For</label><span>${app.positionApplying}</span></div>
          <div class="info-item"><label>Party Affiliation</label><span>${app.partyAffiliation || 'N/A'}</span></div>
          <div class="info-item"><label>Date Submitted</label><span>${submittedDate}</span></div>
        </div>
      </div>

      <div class="section">
        <div class="section-title">Platform / Contribution Statement</div>
        <p class="platform-text">${app.platformStatement || 'No platform statement provided.'}</p>
      </div>

      ${app.reviewerNote ? `
      <div class="section">
        <div class="section-title">Reviewer Notes</div>
        <p class="platform-text">${app.reviewerNote}</p>
        ${app.reviewedBy ? `<p style="margin-top:8px;font-size:12px;color:#64748b;">Reviewed by: <strong>${app.reviewedBy}</strong></p>` : ''}
      </div>` : ''}

      <div class="signature-row">
        <div class="signature-box">
          <div class="signature-line"></div>
          <div class="signature-label">Student Applicant's Signature</div>
          <div style="font-size:12px;color:#374151;margin-top:4px;">${student.fullName}</div>
        </div>
        <div class="signature-box">
          <div class="signature-line"></div>
          <div class="signature-label">CeSA Admin / Authorized Signatory</div>
        </div>
      </div>

      <div class="footer">
        <p>MMA CeSA Election System • This document is computer-generated</p>
        <p>Printed on: ${printDate}</p>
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
  <div v-if="hasExistingApplication" class="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
    <div class="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden">
      <!-- Header -->
      <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] text-white px-6 py-5 border-b-4 border-[#FFCC33]">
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
          class="flex items-center justify-center gap-2 bg-gradient-to-r from-red-600 to-red-500 hover:from-red-700 hover:to-red-600 text-white font-bold py-3 px-4 rounded-xl transition-all shadow-lg w-full sm:w-auto sm:min-w-[140px]"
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
    </div>
  </div>

  <div v-else class="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
    <div class="bg-white rounded-2xl shadow-2xl max-w-5xl w-full max-h-[92vh] overflow-hidden flex flex-col overflow-x-hidden">
      <!-- Header -->
      <div class="bg-gradient-to-r from-[#003399] via-[#0044CC] to-[#0055BB] text-white px-4 sm:px-8 py-4 sm:py-6 relative flex-shrink-0 border-b-4 border-[#FFCC33]">
        <button
          @click="handleClose"
          class="absolute top-4 right-4 text-white/80 hover:text-white hover:bg-white/20 rounded-lg p-2 transition-all"
          aria-label="Close"
        >
          <X class="w-6 h-6" />
        </button>
        
        <div class="flex items-center gap-4">
          <div class="w-14 h-14 bg-white rounded-xl p-2 shadow-lg flex-shrink-0">
            <img :src="mmaLogo" alt="MMA Logo" class="w-full h-full object-contain" />
          </div>
          <div>
            <h2 class="text-lg sm:text-2xl font-bold mb-1">Candidacy Application Form</h2>
            <p class="text-[#66CCFF] text-sm">Student Council Election • Automatic Eligibility Verification</p>
          </div>
        </div>
      </div>

      <div class="px-4 sm:px-8 py-4 sm:py-6 overflow-y-auto flex-1 bg-gradient-to-b from-gray-50/30 to-white">
        <!-- Student Info - Compact Grid -->
        <div class="bg-gradient-to-br from-white to-[#F0F8FF] border-2 border-[#66CCFF]/40 rounded-xl p-6 mb-6 shadow-sm">
          <div class="flex items-center gap-3 mb-4 pb-3 border-b-2 border-[#66CCFF]/20">
            <div class="w-10 h-10 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-lg flex items-center justify-center shadow-md">
              <User class="w-5 h-5 text-white" />
            </div>
            <h3 class="text-[#003399] font-bold text-lg">Student Information</h3>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-4">
            <div>
              <p class="text-xs text-gray-500 uppercase tracking-wide mb-1">Full Name</p>
              <p class="text-gray-900 font-semibold">{{ currentStudent?.fullName }}</p>
            </div>
            <div>
              <p class="text-xs text-gray-500 uppercase tracking-wide mb-1">Student ID</p>
              <p class="text-gray-900 font-semibold font-mono text-sm">{{ currentStudent?.studentId }}</p>
            </div>
            <div>
              <p class="text-xs text-gray-500 uppercase tracking-wide mb-1">Email</p>
              <p class="text-gray-900 font-semibold text-sm truncate" :title="currentStudent?.email">{{ currentStudent?.email }}</p>
            </div>
            <div>
              <p class="text-xs text-gray-500 uppercase tracking-wide mb-1">Grade Level</p>
              <p class="text-gray-900 font-semibold">{{ currentStudent?.gradeLevel }}</p>
            </div>
            <div>
              <p class="text-xs text-gray-500 uppercase tracking-wide mb-1">Current Section</p>
              <p class="text-gray-900 font-semibold">{{ currentStudent?.currentSection || currentStudent?.section || 'Not set' }}</p>
            </div>
            <div>
              <p class="text-xs text-gray-500 uppercase tracking-wide mb-1">Age / Gender</p>
              <p class="text-gray-900 font-semibold">{{ currentStudent?.age || 'N/A' }} / {{ currentStudent?.gender || 'N/A' }}</p>
            </div>
            <div>
              <p class="text-xs text-gray-500 uppercase tracking-wide mb-1">General Average</p>
              <p class="text-gray-900 font-semibold">{{ currentStudent?.gwa ? currentStudent.gwa.toFixed(2) + '%' : 'Not set' }}</p>
            </div>
            <div>
              <p class="text-xs text-gray-500 uppercase tracking-wide mb-1">Behavior Grade</p>
              <template v-if="currentStudent?.behaviorGrade">
                <span :class="[
                  'inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold',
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
            <div>
              <p class="text-xs text-gray-500 uppercase tracking-wide mb-1">Religion / Baptized</p>
              <p class="text-gray-900 font-semibold text-sm">
                {{ currentStudent?.religion || 'N/A' }} {{ currentStudent?.isBaptized ? '✓' : '' }}
              </p>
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
            <select
              v-model="formData.positionApplying"
              class="w-full border-2 border-[#66CCFF] rounded-xl px-4 py-3 focus:outline-none focus:border-[#003399] transition-colors"
            >
              <option value="">Select a position</option>
              <option v-for="position in qualifiedPositions" :key="position.id" :value="position.title">
                {{ position.title }}
              </option>
            </select>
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
              As a Presidential candidate, you must create your own party. You cannot join existing parties.
            </p>

            <!-- Party already created — show success state -->
            <div v-if="formData.partyAffiliation && !showCreateParty" class="bg-green-50 border-2 border-[#33AA33] rounded-xl p-5">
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

            <!-- Not yet created and not showing form -->
            <div v-else-if="!showCreateParty">
              <button
                @click="showCreateParty = true"
                class="w-full bg-gradient-to-r from-[#33AA33] to-[#66CC66] hover:from-[#2a8c2a] hover:to-[#33AA33] text-white font-bold px-6 py-4 rounded-xl transition-all shadow-lg flex items-center justify-center gap-2"
              >
                <Users class="w-5 h-5" />
                Create New Party
              </button>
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
            <p class="text-gray-600 text-sm mb-3">
              Select a party to join. You can apply to join any existing party.
            </p>
            <select
              v-model="formData.partyAffiliation"
              class="w-full border-2 border-[#66CCFF] rounded-xl px-4 py-3 focus:outline-none focus:border-[#003399] transition-colors"
            >
              <option value="">Select a party</option>
              <option v-for="party in availableParties" :key="party" :value="party">{{ party }}</option>
            </select>
          </div>
        </div>

        <!-- Platform Statement -->
        <div v-if="formData.positionApplying && formData.partyAffiliation" class="mb-6">
          <label class="block text-[#003399] font-bold mb-2">
            Platform / Contribution Statement * (Minimum 50 characters)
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
        <div class="mt-8 bg-white border-t-2 border-gray-100 pt-6 pb-4">
          <button
            @click="handleSubmit"
            :disabled="!formData.positionApplying || !formData.partyAffiliation || formData.platformStatement.length < 50 || isSubmitting"
            class="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-[#003399] to-[#0044CC] hover:from-[#002266] hover:to-[#003399] text-white font-bold py-4 px-8 rounded-xl transition-all shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:shadow-lg"
          >
            <Send class="w-5 h-5" />
            {{ isSubmitting ? 'Submitting…' : 'Submit Application' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
