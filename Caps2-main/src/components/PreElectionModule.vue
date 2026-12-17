<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from 'vue';
import {
  CheckCircle2,
  AlertCircle,
  FileText,
  Download,
  XCircle,
  AlertTriangle,
  Users,
  Trophy,
  GraduationCap,
  Clock
} from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
import CandidacyForm from './CandidacyForm.vue';
import PartyApplicationManagement from './PartyApplicationManagement.vue';
import { studentService } from '../services/studentService';
import { candidateService } from '../services/candidateService';
import { electionService } from '../services/electionService';
import { recommendationService } from '../services/recommendationService';
import { supabase } from '../lib/supabase';

interface CandidacyApplication {
  id: string;
  studentId: string;
  positionApplying: string;
  status: 'draft' | 'submitted';
  submittedDate?: string;
  partyAffiliation?: string;
}

interface Props {
  studentEmail: string;
  studentId?: string;
}

const props = defineProps<Props>();

const showCandidacyForm = ref(false);
const currentStudent = ref<any>(null);
const currentPhase = ref<'pre-election' | 'voting' | 'post-election' | 'none'>('none');
const existingApplication = ref<CandidacyApplication | null>(null);
const candidateApprovalStatus = ref<'pending' | 'pending_president_approval' | 'approved' | 'rejected' | null>(null);
const rejectionReason = ref<string>('');
const hasDraft = ref(false);
const isPresidentialCandidate = ref(false);
const receivedRecommendations = ref<any[]>([]);
const partyMates = ref<any[]>([]);

const loadStudentData = async () => {
  if (!props.studentId && !props.studentEmail) return;
  try {
    const student = props.studentId
      ? await studentService.getById(props.studentId)
      : await studentService.getByEmail(props.studentEmail);
    if (student) currentStudent.value = student;
  } catch (error) {
    console.error('Failed to load student data:', error);
  }
};

// Always re-fetch fresh student data from Supabase before opening the form
// so eligibility fields (GWA, behavior grade, religion) reflect the true DB state.
const openCandidacyForm = async () => {
  await loadStudentData();
  showCandidacyForm.value = true;
};

const loadApplicationData = async () => {
  if (!currentStudent.value) return;
  try {
    const app = await candidateService.getApplicationByStudent(currentStudent.value.studentId);
    if (app) {
      existingApplication.value = app as any;
      const appStatus = app.status as string;

      // If the candidacy_application itself is rejected, show that immediately (admin-level rejection)
      if (appStatus === 'rejected') {
        candidateApprovalStatus.value = 'rejected';
        // Directly fetch from DB to get the most up-to-date reviewer_note
        try {
          const { data: noteRow } = await supabase
            .from('candidacy_applications')
            .select('reviewer_note')
            .eq('student_id', currentStudent.value.studentId)
            .maybeSingle();
          rejectionReason.value = noteRow?.reviewer_note || (app as any).reviewerNote || '';
        } catch {
          rejectionReason.value = (app as any).reviewerNote || '';
        }
        hasDraft.value = false;
        isPresidentialCandidate.value = false;
        receivedRecommendations.value = [];
        partyMates.value = [];
        return;
      }

      rejectionReason.value = '';
      // Start as null — only the candidates table (president's approval) can set the final status
      candidateApprovalStatus.value = null;

      const allCandidates = await candidateService.getAllCandidates();
      const candidateRecord = allCandidates.find(c => c.studentId === currentStudent.value.studentId);

      if (candidateRecord) {
        if (candidateRecord.status === 'approved') {
          // President approved — fully approved
          candidateApprovalStatus.value = 'approved';
        } else if (candidateRecord.status === 'rejected') {
          candidateApprovalStatus.value = 'rejected';
          // Fetch rejection reason directly from DB
          try {
            const { data: noteRow } = await supabase
              .from('candidacy_applications')
              .select('reviewer_note')
              .eq('student_id', currentStudent.value.studentId)
              .maybeSingle();
            rejectionReason.value = noteRow?.reviewer_note || (app as any).reviewerNote || '';
          } catch {
            rejectionReason.value = (app as any).reviewerNote || '';
          }
        } else if (candidateRecord.status === 'pending_president_approval') {
          // Admin approved (forwarded), waiting for president
          candidateApprovalStatus.value = 'pending_president_approval';
        } else if (appStatus === 'approved') {
          // candidacy_applications approved but candidate record still 'pending' — also waiting for president
          candidateApprovalStatus.value = 'pending_president_approval';
        }
        isPresidentialCandidate.value = (
          candidateRecord.position === 'President' &&
          candidateRecord.status === 'approved'
        );
      } else if (appStatus === 'approved') {
        // Admin forwarded but no candidate record yet — waiting for president
        candidateApprovalStatus.value = 'pending_president_approval';
        isPresidentialCandidate.value = false;
      }

      hasDraft.value = app.isDraft === true && app.status === 'draft';
      // Load teacher recommendations for this student
      try {
        receivedRecommendations.value = await recommendationService.getByStudent(currentStudent.value.studentId);
      } catch { receivedRecommendations.value = []; }

      // Party members ONLY shown when president has fully approved (both admin + president)
      if (candidateApprovalStatus.value === 'approved' && app.partyAffiliation && app.partyAffiliation !== 'Independent') {
        try {
          const positionOrder = ['President', 'Vice President for Religious Affairs', 'Vice President for Social Affairs', 'Vice President for Records', 'Vice President for Business and Finance', 'Executive Director for Sports', 'Executive Director for Literature, Music and Arts', 'Executive Director of Publication'];
          partyMates.value = allCandidates
            .filter(c => c.partyAffiliation === app.partyAffiliation && c.status === 'approved')
            .sort((a, b) => {
              const ai = positionOrder.indexOf(a.position);
              const bi = positionOrder.indexOf(b.position);
              return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
            });
        } catch { partyMates.value = []; }
      } else {
        partyMates.value = [];
      }
    } else {
      existingApplication.value = null;
      candidateApprovalStatus.value = null;
      rejectionReason.value = '';
      isPresidentialCandidate.value = false;
      hasDraft.value = false;
      receivedRecommendations.value = [];
      partyMates.value = [];
    }
  } catch (error) {
    console.error('Failed to load application data:', error);
  }
};

const checkPhase = async () => {
  try {
    const config = await electionService.getConfig();
    if (!config) { currentPhase.value = 'none'; return; }
    const now = new Date();
    const preStart = new Date(config.preElectionStart);
    const preEnd = new Date(config.preElectionEnd);
    const votingStart = new Date(config.votingStart);
    const votingEnd = new Date(config.votingEnd);
    const postStart = new Date(config.postElectionStart);
    if (now >= preStart && now <= preEnd) currentPhase.value = 'pre-election';
    else if (now >= votingStart && now <= votingEnd) currentPhase.value = 'voting';
    else if (now >= postStart) currentPhase.value = 'post-election';
    else currentPhase.value = 'none';
  } catch { currentPhase.value = 'none'; }
};

watch(() => [props.studentEmail, props.studentId], async () => {
  await loadStudentData();
}, { immediate: true });

watch(() => currentStudent.value, async () => {
  if (currentStudent.value) await loadApplicationData();
});

onMounted(async () => {
  await loadApplicationData();

  window.addEventListener('candidatesUpdated', loadApplicationData);
  window.addEventListener('studentsUpdated', loadApplicationData);
  window.addEventListener('partyApplicationsUpdated', loadApplicationData);

  await checkPhase();
  window.addEventListener('ballotSetupChanged', checkPhase);

  const interval = setInterval(checkPhase, 30000);

  onUnmounted(() => {
    window.removeEventListener('candidatesUpdated', loadApplicationData);
    window.removeEventListener('studentsUpdated', loadApplicationData);
    window.removeEventListener('partyApplicationsUpdated', loadApplicationData);
    window.removeEventListener('ballotSetupChanged', checkPhase);
    clearInterval(interval);
  });
});

const handleCloseForm = async () => {
  showCandidacyForm.value = false;
  if (currentStudent.value) {
    await loadApplicationData();
  }
};

const handleWithdrawCandidacy = async () => {
  if (!currentStudent.value || !existingApplication.value) return;
  const isPresident = existingApplication.value.positionApplying === 'President';
  const party = existingApplication.value.partyAffiliation;

  if (isPresident) {
    if (!await (window as any).$confirm('WARNING: As a Presidential candidate, withdrawing will also delete your party and remove all applications under it.\n\nAre you absolutely sure you want to withdraw?')) return;
  } else {
    if (!await (window as any).$confirm('Are you sure you want to withdraw your candidacy? Your application will be deleted and you will be removed from your party.')) return;
  }

  try {
    await candidateService.withdrawCandidacy(currentStudent.value.studentId, party, isPresident);
    alert('You have successfully withdrawn your candidacy.');
    await loadApplicationData();
    window.dispatchEvent(new Event('candidatesUpdated'));
    window.dispatchEvent(new Event('partyApplicationsUpdated'));
  } catch (e) {
    console.error('Failed to withdraw candidacy:', e);
    alert('Failed to withdraw candidacy. Please try again.');
  }
};

const downloadApplication = async () => {
  const app = existingApplication.value as any;
  const studentProp = currentStudent.value;
  if (!app || !studentProp) return;

  // Fetch fresh student data to ensure all extended fields (homeAddress, lrn) are available
  let student: any = studentProp;
  try {
    const fresh = await studentService.getById(studentProp.studentId);
    if (fresh) student = fresh;
  } catch { /* fallback to currentStudent if fetch fails */ }

  let recos: any[] = [];
  try {
    recos = await recommendationService.getByStudent(student.studentId);
  } catch { /* ignore */ }

  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Candidacy Application - ${student.fullName}</title>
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
          <td style="width:20%;">Age: <span style="font-weight:bold;margin-left:5px;">${(student as any).age || ''}</span></td>
          <td style="width:30%;">LRN: <span style="font-weight:bold;margin-left:5px;">${(student as any).lrn || ''}</span></td>
        </tr>
        <tr>
          <td colspan="4">Present Address: <span style="font-weight:bold;margin-left:5px;">${(student as any).homeAddress || ''}</span></td>
        </tr>
        <tr>
          <td colspan="4">Home Address: <span style="font-weight:bold;margin-left:5px;">${(student as any).homeAddress || ''}</span></td>
        </tr>
        <tr>
          <td colspan="4">Contact Number: <span style="font-weight:bold;margin-left:5px;">${(student as any).contactNumber || ''}</span></td>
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
            <div class="sig-name">Ihsar Dan S. Ompoc, LPT</div>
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
        <div class="sig-name">Ihsar Dan S. Ompoc, LPT</div>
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

  const printWindow = window.open('', '_blank', 'width=900,height=750');
  if (printWindow) {
    printWindow.document.write(htmlContent);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 600);
  }
};
</script>

<template>
  <div class="sp-root">
    <!-- 30% Opacity School Seal Watermark matching LandingPage -->
    <div class="sp-watermark-sticky" aria-hidden="true">
      <div class="sp-watermark-frame">
        <img :src="mmaLogo" alt="" />
      </div>
    </div>

    <div class="sp-inner">
      <CandidacyForm
        v-if="showCandidacyForm"
        :currentStudent="currentStudent"
        @close="handleCloseForm"
      />

      <template v-else>
        <!-- No Active Election -->
        <section v-if="currentPhase === 'none'" class="sp-center-card">
          <div class="sp-card">
            <div class="sp-status-body">
              <span class="ico ico--blue" aria-hidden="true"><AlertCircle /></span>
              <h1>No Active Election</h1>
              <p class="sp-copy">
                There is currently no election scheduled. Candidacy applications are not being accepted at this time.
              </p>
              <div class="sp-note sp-note--blue">
                Please check back later or contact the administration for information about upcoming elections.
              </div>
            </div>
          </div>
        </section>

        <!-- Closed Notice -->
        <section v-if="currentPhase === 'voting' || currentPhase === 'post-election'" class="sp-center-card">
          <div class="sp-card">
            <div class="sp-status-body">
              <span class="ico ico--gold" aria-hidden="true"><AlertCircle /></span>
              <h1>Candidacy Application Closed</h1>
              <p class="sp-copy">
                {{ currentPhase === 'voting'
                  ? 'The candidacy application period has ended. Voting is currently in progress.'
                  : 'The election has concluded. Candidacy applications are no longer being accepted.' }}
              </p>
              <div class="sp-note sp-note--blue">
                {{ currentPhase === 'voting'
                  ? 'You can cast your vote during the voting process.'
                  : 'Please check the results to see the elected Student Council members.' }}
              </div>
            </div>
          </div>
        </section>

        <!-- Permanently Rejected by Admin -->
        <section v-if="candidateApprovalStatus === 'rejected'" class="sp-center-card">
          <div class="sp-card">
            <header class="sp-card-head sp-card-head--red">
              <div class="sp-head-left">
                <span class="ico ico--red" aria-hidden="true"><XCircle /></span>
                <div>
                  <h2>Application Rejected</h2>
                  <p class="sp-sub-red">Your candidacy application has been reviewed and rejected by the CeSA Admin.</p>
                </div>
              </div>
            </header>

            <div class="sp-card-body">
              <div class="sp-kv-grid">
                <div class="sp-kv-box">
                  <span>Position Applied</span>
                  <b>{{ (existingApplication as any)?.positionApplying || '—' }}</b>
                </div>
                <div class="sp-kv-box">
                  <span>Application Status</span>
                  <b class="sp-txt-red">REJECTED</b>
                </div>
              </div>

              <div v-if="rejectionReason" class="sp-note sp-note--red">
                <p class="sp-note-title"><AlertCircle aria-hidden="true" /> Reason for Rejection</p>
                <p class="sp-note-italic">"{{ rejectionReason }}"</p>
              </div>

              <div class="sp-note sp-note--muted">
                <p class="sp-note-title"><AlertTriangle aria-hidden="true" /> Notice</p>
                <p>
                  Your application has been permanently rejected. You are no longer eligible to reapply for this election. Please contact the CeSA Administration for more information.
                </p>
              </div>
            </div>
          </div>
        </section>

        <!-- Filing of Candidacy CTA Cards -->
        <template v-if="currentPhase === 'pre-election' && candidateApprovalStatus !== 'rejected'">
          <section v-if="!existingApplication && hasDraft" class="sp-center-card">
            <div class="sp-card">
              <div class="sp-status-body">
                <span class="ico ico--gold ico--lg" aria-hidden="true"><FileText /></span>
                <h1>Continue Your Application</h1>
                <p class="sp-copy">
                  You have a saved draft. Click below to continue where you left off and complete your candidacy application.
                </p>
                <button type="button" @click="openCandidacyForm" class="sp-btn sp-btn--brand">
                  <FileText aria-hidden="true" />
                  <span>Continue Draft</span>
                </button>
              </div>
            </div>
          </section>

          <section v-if="!existingApplication && !hasDraft" class="sp-center-card">
            <div class="sp-card">
              <div class="sp-status-body">
                <span class="ico ico--brand ico--lg" aria-hidden="true"><FileText /></span>
                <h1>Ready to Lead?</h1>
                <p class="sp-copy">
                  Apply as a candidate for the Student Council Election. Complete the application form to get started.
                </p>
                <button type="button" @click="openCandidacyForm" class="sp-btn sp-btn--brand">
                  <FileText aria-hidden="true" />
                  <span>Start Application</span>
                </button>
              </div>
            </div>
          </section>
        </template>

        <!-- Submitted Candidacy Status Card -->
        <section v-if="existingApplication && candidateApprovalStatus !== 'rejected'" class="sp-center-card">
          <div class="sp-card">
            <header class="sp-card-head">
              <div class="sp-head-left">
                <span class="ico ico--green" aria-hidden="true"><CheckCircle2 /></span>
                <div>
                  <h2>{{ currentPhase === 'pre-election' ? 'Application Submitted' : 'Your Candidacy Status' }}</h2>
                  <p class="sp-sub">Summary and review status of your filed candidacy form</p>
                </div>
              </div>
            </header>

            <div class="sp-card-body">
              <p class="sp-copy-left">
                Your candidacy application has been submitted and is tracked below.
              </p>

              <div class="sp-kv-list">
                <div class="sp-kv-row">
                  <span>Position</span>
                  <b>{{ existingApplication.positionApplying }}</b>
                </div>
                <div v-if="candidateApprovalStatus === 'approved' && existingApplication.partyAffiliation" class="sp-kv-row">
                  <span>Party</span>
                  <b>{{ existingApplication.partyAffiliation }}</b>
                </div>
                <div class="sp-kv-row">
                  <span>Application Status</span>
                  <span :class="[
                    'sp-status-pill',
                    candidateApprovalStatus === 'approved'
                      ? 'sp-status-pill--green'
                      : candidateApprovalStatus === 'pending_president_approval'
                        ? 'sp-status-pill--purple'
                        : 'sp-status-pill--amber'
                  ]">
                    {{ candidateApprovalStatus === 'approved'
                      ? 'APPROVED'
                      : candidateApprovalStatus === 'pending_president_approval'
                        ? 'PENDING PRESIDENT APPROVAL'
                        : 'PENDING REVIEW' }}
                  </span>
                </div>
                <div v-if="existingApplication.submittedDate" class="sp-kv-row">
                  <span>Submitted</span>
                  <b>{{ new Date(existingApplication.submittedDate).toLocaleDateString() }}</b>
                </div>
              </div>

              <div v-if="candidateApprovalStatus === 'approved'" class="sp-note sp-note--green">
                <p class="sp-note-title"><CheckCircle2 aria-hidden="true" /> Congratulations! Your application has been approved. You are now officially a candidate.</p>
              </div>

              <div v-if="candidateApprovalStatus === 'pending'" class="sp-note sp-note--amber">
                <p class="sp-note-title"><Clock aria-hidden="true" /> The administration will review your application and notify you of the decision. Good luck!</p>
              </div>

              <div v-if="candidateApprovalStatus === 'pending_president_approval'" class="sp-note sp-note--purple">
                <p class="sp-note-title"><CheckCircle2 aria-hidden="true" /> CeSA Admin approved your application! It is awaiting final approval from the party president.</p>
              </div>

              <p v-if="!candidateApprovalStatus" class="sp-hint-left">
                Your application is being processed. Please check back later for updates.
              </p>

              <div v-if="currentPhase === 'pre-election' || candidateApprovalStatus === 'approved'" class="sp-action-row">
                <button
                  v-if="currentPhase === 'pre-election'"
                  type="button"
                  @click="handleWithdrawCandidacy"
                  class="sp-btn sp-btn--danger"
                >
                  <XCircle aria-hidden="true" />
                  <span>Withdraw / Backout</span>
                </button>
                <button
                  v-if="candidateApprovalStatus === 'approved'"
                  type="button"
                  @click="downloadApplication"
                  class="sp-btn sp-btn--brand"
                >
                  <Download aria-hidden="true" />
                  <span>Download Form</span>
                </button>
              </div>

              <p v-if="candidateApprovalStatus === 'approved'" class="sp-print-hint">
                Select "Save as PDF" in the print dialog to save a copy.
              </p>
            </div>
          </div>
        </section>

        <!-- Party Members Roster -->
        <section
          v-if="candidateApprovalStatus === 'approved' && partyMates.length > 0 && (!isPresidentialCandidate || currentPhase !== 'pre-election')"
          class="sp-center-card"
        >
          <div class="sp-card">
            <header class="sp-card-head">
              <div class="sp-head-left">
                <span class="ico ico--blue" aria-hidden="true"><Users /></span>
                <div>
                  <h2>Party Members</h2>
                  <p class="sp-sub">Approved members of <strong>{{ existingApplication?.partyAffiliation }}</strong></p>
                </div>
              </div>
            </header>

            <div class="sp-mates-list">
              <div v-for="mate in partyMates" :key="mate.id" class="sp-mate-row">
                <div class="sp-mate-top">
                  <h3>
                    {{ mate.fullName }}
                    <span v-if="mate.studentId === currentStudent?.studentId" class="sp-you-tag">(You)</span>
                  </h3>
                  <div class="sp-mate-pills">
                    <span class="sp-status-pill sp-status-pill--green">APPROVED</span>
                    <span class="sp-status-pill sp-status-pill--blue">
                      <Trophy aria-hidden="true" /> {{ mate.position }}
                    </span>
                  </div>
                </div>
                <p class="sp-mate-grade">
                  <GraduationCap aria-hidden="true" />
                  <span>{{ mate.gradeLevel }}</span>
                </p>
              </div>
            </div>
          </div>
        </section>

        <!-- Party President Application Management -->
        <section
          v-if="currentPhase === 'pre-election' && candidateApprovalStatus !== 'rejected' && (isPresidentialCandidate || (existingApplication && (existingApplication as any).positionApplying === 'President')) && currentStudent"
          class="sp-wide-card"
        >
          <PartyApplicationManagement :currentStudent="currentStudent" />
        </section>
      </template>
    </div>
  </div>
</template>

<style scoped>
.sp-root {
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

.sp-watermark-sticky {
  position: sticky;
  top: 0;
  height: 0;
  z-index: 0;
  pointer-events: none;
  overflow: visible;
}

.sp-watermark-frame {
  height: calc(100vh - 80px);
  display: grid;
  place-items: center;
  overflow: hidden;
}

.sp-watermark-frame img {
  width: min(56vw, 460px);
  height: min(56vw, 460px);
  max-width: none;
  object-fit: contain;
  opacity: 0.3;
}

.sp-inner {
  position: relative;
  z-index: 1;
  width: 100%;
  padding: 20px 16px 36px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.sp-center-card {
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
}

.sp-wide-card {
  width: 100%;
  max-width: 960px;
  margin: 0 auto;
}

.sp-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 22px;
  box-shadow: 0 14px 32px rgba(15, 27, 61, 0.05);
  overflow: hidden;
}

.sp-card-head {
  padding: 18px 22px;
  background: var(--soft);
  border-bottom: 1px solid var(--line);
}

.sp-card-head--red {
  background: #fef2f2;
  border-bottom-color: #fecaca;
}

.sp-head-left {
  display: flex;
  align-items: center;
  gap: 14px;
}

.sp-card-head h2 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.2rem;
  font-weight: 700;
  color: var(--fg);
  line-height: 1.2;
}

.sp-sub {
  margin: 2px 0 0;
  font-size: 0.84rem;
  color: var(--muted);
}

.sp-sub-red {
  margin: 2px 0 0;
  font-size: 0.84rem;
  color: #991b1b;
}

.sp-status-body {
  padding: 36px 26px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 12px;
}

.sp-status-body h1 {
  margin: 4px 0 0;
  font-family: var(--head);
  font-size: 1.4rem;
  font-weight: 700;
  color: var(--fg);
}

.sp-copy {
  margin: 0;
  max-width: 48ch;
  font-size: 0.9rem;
  color: var(--muted);
  line-height: 1.5;
}

.sp-copy-left {
  margin: 0;
  font-size: 0.88rem;
  color: var(--muted);
  line-height: 1.5;
}

.ico {
  width: 46px;
  height: 46px;
  border-radius: 14px;
  display: grid;
  place-items: center;
  flex: none;
}

.ico--lg {
  width: 60px;
  height: 60px;
  border-radius: 18px;
}

.ico svg {
  width: 22px;
  height: 22px;
}

.ico--lg svg {
  width: 28px;
  height: 28px;
}

.ico--gold {
  background: var(--gold);
  color: #1a1300;
}

.ico--blue {
  background: var(--soft);
  border: 1px solid #c7d9f8;
  color: var(--brand);
}

.ico--brand {
  background: var(--brand);
  color: #ffffff;
}

.ico--green {
  background: #dcfce7;
  color: #15803d;
}

.ico--red {
  background: #fee2e2;
  color: #dc2626;
}

.sp-card-body {
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.sp-kv-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.sp-kv-box {
  padding: 12px 14px;
  border-radius: 14px;
  background: #f8fafc;
  border: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.sp-kv-box span {
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--muted);
}

.sp-kv-box b {
  font-family: var(--head);
  font-size: 0.96rem;
  font-weight: 700;
  color: var(--fg);
}

.sp-txt-red {
  color: #dc2626 !important;
}

.sp-kv-list {
  padding: 14px 16px;
  border-radius: 16px;
  background: var(--soft);
  border: 1px solid #c7d9f8;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sp-kv-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 0.86rem;
}

.sp-kv-row span:first-child {
  color: var(--muted);
  font-weight: 500;
}

.sp-kv-row b {
  color: var(--fg);
  font-weight: 700;
}

.sp-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 11px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 700;
  border: 1px solid;
}

.sp-status-pill svg {
  width: 12px;
  height: 12px;
}

.sp-status-pill--green {
  background: #dcfce7;
  border-color: #86efac;
  color: #15803d;
}

.sp-status-pill--amber {
  background: #fef3c7;
  border-color: #fde68a;
  color: #92400e;
}

.sp-status-pill--purple {
  background: #f3e8ff;
  border-color: #d8b4fe;
  color: #6b21a8;
}

.sp-status-pill--blue {
  background: var(--soft);
  border-color: #c7d9f8;
  color: var(--brand);
}

.sp-note {
  width: 100%;
  padding: 13px 16px;
  border-radius: 14px;
  border: 1px solid;
  font-size: 0.84rem;
  line-height: 1.5;
  text-align: left;
}

.sp-note--blue {
  background: var(--soft);
  border-color: #c7d9f8;
  color: var(--fg);
}

.sp-note--red {
  background: #fef2f2;
  border-color: #fecaca;
  color: #991b1b;
}

.sp-note--green {
  background: #f0fdf4;
  border-color: #bbf7d0;
  color: #14532d;
}

.sp-note--amber {
  background: #fffbeb;
  border-color: #fde68a;
  color: #78350f;
}

.sp-note--purple {
  background: #faf5ff;
  border-color: #e9d5ff;
  color: #581c87;
}

.sp-note--muted {
  background: #f8fafc;
  border-color: var(--line);
  color: var(--muted);
}

.sp-note p {
  margin: 0;
}

.sp-note-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-weight: 700;
}

.sp-note-title svg {
  width: 15px;
  height: 15px;
  flex: none;
}

.sp-note-italic {
  margin-top: 4px !important;
  font-style: italic;
}

.sp-hint-left,
.sp-print-hint {
  margin: 0;
  font-size: 0.78rem;
  color: var(--muted);
}

.sp-print-hint {
  text-align: center;
}

.sp-action-row {
  padding-top: 12px;
  border-top: 1px solid #e7edf7;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.sp-action-row .sp-btn {
  flex: 1;
}

.sp-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 42px;
  padding: 0 22px;
  border-radius: 999px;
  font-family: var(--body);
  font-size: 0.88rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: transform 0.16s ease, background-color 0.16s ease;
}

.sp-btn svg {
  width: 16px;
  height: 16px;
}

.sp-btn--brand {
  background: var(--brand);
  border: 0;
  color: #ffffff;
  box-shadow: 0 6px 16px rgba(29, 78, 216, 0.24);
}

.sp-btn--brand:hover {
  background: var(--brand-h);
  transform: translateY(-1px);
}

.sp-btn--danger {
  background: #dc2626;
  border: 0;
  color: #ffffff;
}

.sp-btn--danger:hover {
  background: #b91c1c;
}

.sp-mates-list {
  display: flex;
  flex-direction: column;
}

.sp-mate-row {
  padding: 14px 22px;
  border-bottom: 1px solid #e7edf7;
}

.sp-mate-row:last-child {
  border-bottom: 0;
}

.sp-mate-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.sp-mate-top h3 {
  margin: 0;
  font-family: var(--head);
  font-size: 0.98rem;
  font-weight: 700;
  color: var(--fg);
}

.sp-you-tag {
  font-weight: 500;
  color: var(--muted);
  font-size: 0.84rem;
}

.sp-mate-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.sp-mate-grade {
  margin: 6px 0 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.8rem;
  color: var(--muted);
}

.sp-mate-grade svg {
  width: 14px;
  height: 14px;
  color: var(--brand);
}

@media (min-width: 640px) {
  .sp-inner {
    padding: 24px 24px 44px;
  }
}

@media (min-width: 960px) {
  .sp-inner {
    padding: 28px 28px 48px;
  }
}
</style>
