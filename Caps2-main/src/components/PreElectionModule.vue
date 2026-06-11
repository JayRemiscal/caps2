<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from 'vue';
import { CheckCircle2, AlertCircle, FileText, UserCheck, Download, XCircle } from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
import CandidacyForm from './CandidacyForm.vue';
import PartyApplicationManagement from './PartyApplicationManagement.vue';
import PageContainer from './ui/page-container.vue';
import PageHeader from './ui/page-header.vue';
import InfoCard from './ui/info-card.vue';
import ActionButton from './ui/action-button.vue';
import { Card } from './ui/card';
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
      if (candidateApprovalStatus.value === 'approved' && app.partyAffiliation) {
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
        .platform-text { font-family: 'Arial', sans-serif; font-size: 10pt; color: #111; margin: 5px 0 10px 20px; white-space: pre-wrap; font-style: italic; }
        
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
  <PageContainer>
    <div class="space-y-8">
      <PageHeader
        title="Apply as Candidate"
        description="Submit your candidacy application for the Student Council Election"
        :icon="FileText"
      />

      <CandidacyForm 
        v-if="showCandidacyForm"
        :currentStudent="currentStudent"
        @close="handleCloseForm"
      />

      <template v-else>
        <div v-if="currentPhase === 'none'" class="max-w-2xl mx-auto">
          <InfoCard
            title="No Active Election"
            variant="neutral"
            :icon="AlertCircle"
          >
            <p class="mb-4">
              There is currently no election scheduled. Candidacy applications are not being accepted at this time.
            </p>
            <div class="p-4 bg-gradient-to-r from-[#F0F8FF] to-white border-2 border-[#66CCFF]/30 rounded-lg">
              <p class="text-sm text-[#003399]">
                Please check back later or contact the administration for more information about upcoming elections.
              </p>
            </div>
          </InfoCard>
        </div>

        <div v-if="currentPhase === 'voting' || currentPhase === 'post-election'" class="max-w-2xl mx-auto mb-8">
          <InfoCard
            title="Candidacy Application Closed"
            variant="warning"
            :icon="AlertCircle"
          >
            <p class="mb-4">
              {{ currentPhase === 'voting' 
                ? 'The candidacy application period has ended. Voting is currently in progress.'
                : 'The election has concluded. Candidacy applications are no longer being accepted.' }}
            </p>
            <div class="p-4 bg-gradient-to-r from-[#F0F8FF] to-white border-2 border-[#66CCFF]/30 rounded-lg">
              <p class="text-sm text-[#003399]">
                {{ currentPhase === 'voting'
                  ? 'You can cast your vote during the voting process.'
                  : 'Please check the results to see the elected Student Council members.' }}
              </p>
            </div>
          </InfoCard>
        </div>

        <!-- Permanently Rejected by Admin -->
        <div v-if="candidateApprovalStatus === 'rejected'" class="max-w-2xl mx-auto">
          <div class="bg-white border-2 border-red-300 rounded-2xl shadow-lg overflow-hidden">
            <div class="bg-gradient-to-r from-red-600 to-red-500 px-6 py-5 flex items-center gap-4">
              <div class="w-12 h-12 bg-white/20 rounded-full flex items-center justify-center flex-shrink-0">
                <XCircle class="w-7 h-7 text-white" />
              </div>
              <div>
                <h2 class="text-white font-bold text-xl">Application Rejected</h2>
                <p class="text-red-100 text-sm">Your candidacy application has been reviewed and rejected by the CeSA Admin.</p>
              </div>
            </div>
            <div class="p-6 space-y-4">
              <div class="grid grid-cols-2 gap-3 text-sm bg-red-50 rounded-xl p-4 border border-red-200">
                <div>
                  <span class="text-gray-500">Position Applied:</span>
                  <p class="font-semibold text-gray-800">{{ (existingApplication as any)?.positionApplying || '—' }}</p>
                </div>
                <div>
                  <span class="text-gray-500">Application Status:</span>
                  <p class="font-bold text-red-600">REJECTED</p>
                </div>
              </div>
              <div v-if="rejectionReason" class="bg-red-50 border-2 border-red-200 rounded-xl p-5">
                <p class="text-sm font-bold text-red-700 mb-1 flex items-center gap-2">
                  <AlertCircle class="w-4 h-4" />
                  Reason for Rejection:
                </p>
                <p class="text-red-800 text-sm italic">"{{ rejectionReason }}"</p>
              </div>
              <div class="bg-gray-50 border border-gray-200 rounded-xl p-4">
                <p class="text-sm text-gray-600 font-medium">
                  ⚠️ Your application has been permanently rejected. You are no longer eligible to reapply for this election. Please contact the CeSA Administration for more information.
                </p>
              </div>
            </div>
          </div>
        </div>

        <template v-if="currentPhase === 'pre-election' && candidateApprovalStatus !== 'rejected'">
          <div v-if="!existingApplication && hasDraft" class="max-w-2xl mx-auto">
            <Card class="bg-white border-2 border-[#FFCC33]/40 p-8 rounded-2xl shadow-lg text-center">
              <div class="w-20 h-20 bg-gradient-to-br from-[#FFCC33] to-[#FFB800] rounded-full flex items-center justify-center mx-auto mb-6 shadow-lg">
                <FileText class="w-10 h-10 text-white" />
              </div>
              <h2 class="text-[#003399] mb-3">Continue Your Application</h2>
              <p class="text-gray-600 mb-6">
                You have a saved draft. Click below to continue where you left off and complete your candidacy application.
              </p>
              <ActionButton
                @click="showCandidacyForm = true"
                variant="primary"
                :icon="FileText"
                size="lg"
              >
                Continue Draft
              </ActionButton>
            </Card>
          </div>

          <div v-if="!existingApplication && !hasDraft" class="max-w-2xl mx-auto">
            <Card class="bg-white border-2 border-[#003399]/20 p-8 rounded-2xl shadow-lg text-center">
              <div class="w-20 h-20 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-full flex items-center justify-center mx-auto mb-6 shadow-lg">
                <FileText class="w-10 h-10 text-white" />
              </div>
              <h2 class="text-[#003399] mb-3">Ready to Lead?</h2>
              <p class="text-gray-600 mb-6">
                Apply as a candidate for the Student Council Election. Complete the application form to get started.
              </p>
              <ActionButton
                @click="showCandidacyForm = true"
                variant="primary"
                :icon="FileText"
                size="lg"
              >
                Start Application
              </ActionButton>
            </Card>
          </div>

        </template>

        <div v-if="existingApplication && candidateApprovalStatus !== 'rejected'" class="max-w-2xl mx-auto">
          <InfoCard
            :title="currentPhase === 'pre-election' ? 'Application Submitted' : 'Your Candidacy Status'"
              variant="success"
              :icon="CheckCircle2"
            >
              <div class="space-y-4">
                <p>
                  Your candidacy application has been successfully submitted and is currently under review.
                </p>
                
                <div class="bg-gradient-to-r from-[#F0F8FF] to-white border-2 border-[#66CCFF]/30 rounded-lg p-4 space-y-2">
                  <div class="flex flex-wrap justify-between items-start gap-1">
                    <span class="text-sm text-gray-600">Position:</span>
                    <span class="text-[#003399] font-semibold text-right">{{ existingApplication.positionApplying }}</span>
                  </div>
                  <div v-if="candidateApprovalStatus === 'approved' && existingApplication.partyAffiliation" class="flex flex-wrap justify-between items-start gap-1">
                    <span class="text-sm text-gray-600">Party:</span>
                    <span class="text-[#003399] font-semibold text-right break-words max-w-[60%]">{{ existingApplication.partyAffiliation }}</span>
                  </div>
                  <div class="flex flex-wrap justify-between items-center gap-2">
                    <span class="text-sm text-gray-600">Application Status:</span>
                    <span :class="['px-3 py-1 rounded-full text-xs font-semibold',
                      candidateApprovalStatus === 'approved'
                        ? 'bg-green-100 border-2 border-green-500 text-green-700'
                        : candidateApprovalStatus === 'rejected'
                        ? 'bg-red-100 border-2 border-red-500 text-red-700'
                        : candidateApprovalStatus === 'pending_president_approval'
                        ? 'bg-purple-100 border-2 border-purple-500 text-purple-700'
                        : 'bg-amber-100 border-2 border-amber-500 text-amber-700'
                    ]">
                      {{ candidateApprovalStatus === 'approved' 
                        ? 'APPROVED' 
                        : candidateApprovalStatus === 'rejected'
                        ? 'REJECTED'
                        : candidateApprovalStatus === 'pending_president_approval'
                        ? 'PENDING PRESIDENT APPROVAL'
                        : 'PENDING REVIEW' }}
                    </span>
                  </div>
                  <div v-if="existingApplication.submittedDate" class="flex flex-wrap justify-between items-center gap-1">
                    <span class="text-sm text-gray-600">Submitted:</span>
                    <span class="text-[#003399] text-sm">
                      {{ new Date(existingApplication.submittedDate).toLocaleDateString() }}
                    </span>
                  </div>
                </div>

                <div v-if="candidateApprovalStatus === 'approved'" class="p-4 bg-gradient-to-r from-green-50 to-white border-2 border-green-200 rounded-lg">
                  <p class="text-sm text-green-700 font-semibold flex items-center gap-2">
                    <CheckCircle2 class="w-4 h-4" />
                    Congratulations! Your application has been approved. You are now officially a candidate!
                  </p>
                </div>

                <div v-if="candidateApprovalStatus === 'rejected'" class="p-4 bg-gradient-to-r from-red-50 to-white border-2 border-red-200 rounded-lg space-y-2">
                  <p class="text-sm text-red-700 font-semibold flex items-center gap-2">
                    <XCircle class="w-4 h-4" />
                    Unfortunately, your application was not approved by the CeSA Admin.
                  </p>
                  <div v-if="rejectionReason" class="mt-2 bg-white border border-red-200 rounded-lg px-4 py-3">
                    <p class="text-xs text-red-500 font-bold uppercase tracking-wide mb-1">Reason:</p>
                    <p class="text-sm text-red-800 italic">"{{ rejectionReason }}"</p>
                  </div>
                  <p class="text-xs text-gray-500 mt-1">You may not reapply. Please contact the administration for further assistance.</p>
                </div>

                <p v-if="candidateApprovalStatus === 'pending'" class="text-sm text-gray-600 pt-2">
                  The administration will review your application and notify you of the decision. Good luck!
                </p>

                <div v-if="candidateApprovalStatus === 'pending_president_approval'" class="p-4 bg-gradient-to-r from-purple-50 to-white border-2 border-purple-200 rounded-lg">
                  <p class="text-sm text-purple-700 font-semibold flex items-center gap-2">
                    <CheckCircle2 class="w-4 h-4" />
                    CeSA Admin has approved your application! It's now awaiting final approval from the party president.
                  </p>
                </div>

                <p v-if="!candidateApprovalStatus" class="text-sm text-gray-600 pt-2">
                  Your application is being processed. Please check back later for updates.
                </p>

                <!-- Action Buttons -->
                <div class="pt-4 border-t border-gray-100 mt-4 flex flex-col sm:flex-row gap-3">
                  <button
                    v-if="currentPhase === 'pre-election' && candidateApprovalStatus !== 'rejected'"
                    @click="handleWithdrawCandidacy"
                    class="w-full sm:w-1/2 flex items-center justify-center gap-2 bg-gradient-to-r from-red-600 to-red-500 hover:from-red-700 hover:to-red-600 text-white font-bold py-3 px-6 rounded-xl transition-all shadow-lg"
                  >
                    <XCircle class="w-5 h-5" />
                    Withdraw / Backout
                  </button>
                  <button
                    v-if="candidateApprovalStatus === 'approved'"
                    @click="downloadApplication"
                    :class="['flex items-center justify-center gap-2 bg-gradient-to-r from-[#003399] to-[#0044CC] hover:from-[#002266] hover:to-[#003399] text-white font-bold py-3 px-6 rounded-xl transition-all shadow-lg', currentPhase === 'pre-election' ? 'w-full sm:w-1/2' : 'w-full']"
                  >
                    <Download class="w-5 h-5" />
                    Download Form
                  </button>
                </div>
                <p v-if="candidateApprovalStatus === 'approved'" class="text-xs text-gray-500 text-center mt-2">Select "Save as PDF" in the print dialog to save a copy.</p>
              </div>
            </InfoCard>
          </div>

          <!-- Party Roster (for regular approved members, or for presidents during elections since management is disabled) -->
          <div v-if="candidateApprovalStatus === 'approved' && partyMates.length > 0 && (!isPresidentialCandidate || currentPhase !== 'pre-election')" class="max-w-2xl mx-auto mt-8">
            <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] rounded-t-2xl p-6 text-white">
              <h2 class="text-xl font-bold">Party Members</h2>
              <p class="text-blue-100 text-sm">Approved members of <span class="font-bold">{{ existingApplication?.partyAffiliation }}</span></p>
            </div>
            <div class="bg-white border-2 border-t-0 border-[#003399] rounded-b-2xl overflow-hidden divide-y divide-gray-200">
              <div
                v-for="mate in partyMates"
                :key="mate.id"
                class="p-5 hover:bg-[#F0F8FF] transition-colors"
              >
                <div class="flex items-center gap-3 mb-2 flex-wrap">
                  <h3 class="text-lg font-bold text-[#003399]">
                    {{ mate.fullName }} <span v-if="mate.studentId === currentStudent?.studentId" class="text-sm text-gray-500 font-normal">(You)</span>
                  </h3>
                  <span class="px-3 py-1 rounded-full text-xs font-bold bg-green-100 text-green-800">
                    APPROVED
                  </span>
                  <span class="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-[#003399] text-white">
                    <svg class="w-3 h-3" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>
                    {{ mate.position }}
                  </span>
                </div>
                <div class="flex items-center gap-1.5 text-sm text-gray-600">
                  <svg class="w-4 h-4" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>
                  {{ mate.gradeLevel }}
                </div>
              </div>
            </div>
          </div>

          <div
            v-if="currentPhase === 'pre-election' && (isPresidentialCandidate || (existingApplication && (existingApplication as any).positionApplying === 'President')) && currentStudent"
            class="max-w-4xl mx-auto mt-8"
          >
            <PartyApplicationManagement :currentStudent="currentStudent" />
          </div>
      </template>
    </div>
  </PageContainer>
</template>
