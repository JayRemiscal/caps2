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
      candidateApprovalStatus.value = (appStatus === 'approved' || appStatus === 'rejected')
        ? (appStatus as 'approved' | 'rejected')
        : null;
      const allCandidates = await candidateService.getAllCandidates();
      const candidateRecord = allCandidates.find(c => c.studentId === currentStudent.value.studentId);
      if (candidateRecord) {
        if (candidateRecord.status === 'approved' || candidateRecord.status === 'rejected' || candidateRecord.status === 'pending_president_approval') {
          candidateApprovalStatus.value = candidateRecord.status as 'approved' | 'rejected' | 'pending_president_approval';
        }
        isPresidentialCandidate.value = (
          candidateRecord.position === 'President' &&
          (candidateRecord.status === 'approved' || appStatus === 'approved')
        );
      } else {
        isPresidentialCandidate.value = appStatus === 'approved' && app.positionApplying === 'President';
      }
      hasDraft.value = app.isDraft === true && app.status === 'draft';
      // Load teacher recommendations for this student
      try {
        receivedRecommendations.value = await recommendationService.getByStudent(currentStudent.value.studentId);
      } catch { receivedRecommendations.value = []; }

      // If approved and part of a party, get party mates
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

const downloadApplication = () => {
  const app = existingApplication.value as any;
  const student = currentStudent.value;
  if (!app || !student) return;

  const now = new Date();
  const day = now.getDate();
  const month = now.toLocaleString('en-US', { month: 'long' });
  const year = now.getFullYear();

  const recs = receivedRecommendations.value;
  const recRows = [0, 1, 2].map(i => {
    const r = recs[i];
    return `<tr style="height:56px;">
      <td style="border:1px solid #000;padding:6px 8px;width:28%;">${i + 1}. ${r ? r.teacherName : ''}</td>
      <td style="border:1px solid #000;padding:6px 8px;width:56%;">${r ? r.remarks || '' : ''}</td>
      <td style="border:1px solid #000;padding:6px 8px;width:16%;"></td>
    </tr>`;
  }).join('');

  const platformLines = (app.platformStatement || '').split('\n').slice(0, 5);
  while (platformLines.length < 5) platformLines.push('');
  const platformHTML = platformLines.map((line: string) =>
    `<div style="border-bottom:1px solid #000;height:22px;margin-bottom:2px;font-size:11px;padding:2px 4px;">${line}</div>`
  ).join('');

  const html = `<!DOCTYPE html>
<html><head>
<meta charset="UTF-8">
<title>CSA Application for Candidacy - ${student.fullName}</title>
<style>
  *{margin:0;padding:0;box-sizing:border-box;}
  body{font-family:Arial,sans-serif;font-size:12px;color:#000;background:#fff;}
  .page{width:210mm;min-height:297mm;padding:12mm 16mm;margin:0 auto;}
  .page-break{page-break-before:always;}
  .hdr{display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:6px;}
  .hdr-center{text-align:center;flex:1;line-height:1.5;}
  .id-box{border:1px solid #000;width:70px;height:85px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:10px;flex-shrink:0;}
  .main-title{text-align:center;font-size:15px;font-weight:bold;letter-spacing:1px;margin:8px 0 2px;}
  .sub-title{text-align:center;font-size:13px;font-weight:bold;margin-bottom:8px;}
  table.info{width:100%;border-collapse:collapse;margin-bottom:10px;}
  table.info td{border:1px solid #000;padding:4px 7px;font-size:11.5px;}
  .decl{margin:8px 0;font-size:11.5px;line-height:1.6;}
  .decl ol{padding-left:28px;}
  .decl li{margin-bottom:2px;}
  .q{font-size:11.5px;font-weight:normal;margin:10px 0 4px;}
  .sig-center{margin-top:18px;text-align:center;}
  .sig-line{border-top:1px solid #000;width:55%;margin:0 auto 3px;}
  .cert-title{text-align:center;font-size:14px;font-weight:bold;letter-spacing:1px;margin:18px 0 6px;border-top:2px solid #000;padding-top:12px;}
  .cert-note{text-align:center;font-size:11.5px;color:#b8860b;margin-bottom:8px;}
  .cert-box{border:1px solid #000;padding:6px 10px;margin-bottom:8px;min-height:36px;}
  .reg-row{display:flex;gap:14px;margin-bottom:8px;}
  .reg-box{border:1px solid #000;flex:1;padding:6px 10px;min-height:40px;}
  .reg-name{text-align:right;font-weight:bold;color:#00008b;font-size:11px;}
  .reg-title{text-align:right;font-style:italic;font-size:10.5px;color:#00008b;}
  .no-guilty{font-size:11px;color:#c00;margin:8px 0;}
  .bot-sigs{display:flex;justify-content:space-between;margin-top:16px;}
  .bot-sig{text-align:center;width:30%;}
  .bot-line{border-top:1px solid #000;margin-bottom:3px;}
  .bot-name{font-weight:bold;color:#00008b;font-size:11px;}
  .bot-title{font-size:10.5px;font-style:italic;}
  .rec-title{text-align:center;font-size:15px;font-weight:bold;letter-spacing:1px;margin:10px 0 6px;}
  .rec-note{font-size:11.5px;color:#b8860b;margin-bottom:10px;}
  table.rec{width:100%;border-collapse:collapse;margin-bottom:14px;}
  table.rec th{border:1px solid #000;padding:5px 8px;font-size:11.5px;font-weight:bold;background:#f5f5f5;text-align:center;}
  table.rec td{border:1px solid #000;padding:5px 8px;font-size:11.5px;vertical-align:top;}
  .notes{font-size:11.5px;margin-top:10px;}
  .notes ol{padding-left:22px;}
  .notes li{margin-bottom:5px;}
  @media print{body{margin:0;}.page{padding:8mm 14mm;}}
</style>
</head><body>

<div class="page">
  <div class="hdr">
    <img src="${mmaLogo}" style="width:68px;height:68px;border-radius:50%;object-fit:cover;flex-shrink:0;" alt="MMA Logo" />
    <div class="hdr-center">
      <p style="font-size:11px;">Republic of the Philippines</p>
      <p style="font-size:15px;font-weight:bold;">Mindanao Mission Academy</p>
      <p style="font-style:italic;color:#b8860b;font-size:11px;">"The School that Offers Something Better"</p>
      <p style="font-size:11px;">9024 Manticao, Misamis Oriental</p>
    </div>
    <div class="id-box">2x2 ID Photo</div>
  </div>

  <div class="main-title">CENTRAL STUDENT ASSEMBLY</div>
  <div class="sub-title">APPLICATION FOR CANDIDACY</div>

  <table class="info">
    <tr>
      <td style="width:30%;">Name:</td>
      <td style="width:42%;font-weight:bold;">${student.fullName}</td>
      <td style="width:9%;">Age:</td>
      <td style="width:9%;font-weight:bold;">${student.age || ''}</td>
      <td style="width:5%;">LRN:</td>
      <td style="font-weight:bold;">${student.lrn || student.studentId || ''}</td>
    </tr>
    <tr><td>Present Address:</td><td colspan="5" style="font-weight:bold;">${student.address || ''}</td></tr>
    <tr><td>Home Address:</td><td colspan="5" style="font-weight:bold;">${student.address || ''}</td></tr>
    <tr><td>Contact Number:</td><td colspan="5" style="font-weight:bold;">${student.contactNumber || ''}</td></tr>
    <tr><td>Position Applying for:</td><td colspan="5" style="font-weight:bold;">${app.positionApplying || ''}</td></tr>
    <tr><td>Political Party Affiliation:</td><td colspan="5" style="font-weight:bold;">${app.partyAffiliation || ''}</td></tr>
  </table>

  <div class="decl">
    <p>I further declare the following:</p>
    <ol type="a">
      <li>I am a bona fide member of the Assembly;</li>
      <li>I am of good moral and academic standing;</li>
      <li>I have a conduct grade not lower than B-;</li>
      <li>I have a grade point average of at least 80% in each subject including Pathfinder and Work Education of the previous school year;</li>
      <li>For the President and the Vice-President for Religious Affairs: I am a baptized SDA member.</li>
      <li>For the President, Vice President for Religious Affairs and Vice President for Social Affairs: I am a senior high school student.</li>
      <li>I have been a student of MMA for at least one school year.</li>
    </ol>
    <p style="margin-top:10px;font-size:11.5px;">
      Signed on this <u>&nbsp;&nbsp;${day}&nbsp;&nbsp;</u> day of <u>&nbsp;&nbsp;${month}&nbsp;&nbsp;</u>, 20<u>&nbsp;${String(year).slice(-2)}&nbsp;</u>, at Mindanao Mission Academy, Manticao, Misamis Oriental.
    </p>
  </div>

  <p class="q">1. &nbsp; I would like to be on the Central Student Assembly because:</p>
  ${platformHTML}

  <p class="q">2. &nbsp; List three things you think the Central Student Assembly can do to help Mindanao Mission Academy and our community.</p>
  <div style="border-bottom:1px solid #000;height:22px;margin-bottom:2px;"></div>
  <div style="border-bottom:1px solid #000;height:22px;margin-bottom:2px;"></div>
  <div style="border-bottom:1px solid #000;height:22px;margin-bottom:2px;"></div>
  <div style="border-bottom:1px solid #000;height:22px;margin-bottom:2px;"></div>
  <div style="border-bottom:1px solid #000;height:22px;margin-bottom:2px;"></div>

  <div class="sig-center">
    <div class="sig-line"></div>
    <div style="font-size:10.5px;">Applicant's signature above printed name</div>
    <div style="font-size:11px;margin-top:2px;">${student.fullName}</div>
  </div>

  <div class="cert-title">CERTIFICATION</div>
  <div class="cert-note">The applicant has good moral character and is currently carrying the normal load prescribed by this institution.</div>
  <div style="font-size:11.5px;margin-bottom:4px;">Remarks:</div>
  <div class="cert-box"></div>

  <div class="reg-row">
    <div class="reg-box">
      <div class="reg-name">Evelyn C. Abecia, LPT</div>
      <div class="reg-title">JHS School Registrar</div>
    </div>
    <div class="reg-box">
      <div class="reg-name">Darlene C. Dulana, LPT, MAT</div>
      <div class="reg-title">SHS School Registrar</div>
    </div>
  </div>

  <div class="no-guilty">The applicant has <u>not</u> been found guilty of any disciplinary case or any act of moral turpitude, as defined in the Student Behavior Code.</div>

  <div class="bot-sigs">
    <div class="bot-sig"><div class="bot-line"></div><div class="bot-name">Ilsar Dan S. Ompoc, LPT</div><div class="bot-title">Chairperson, CeSA</div></div>
    <div class="bot-sig"><div class="bot-line"></div><div class="bot-name">Ronnel E. Ramos, LPT</div><div class="bot-title">Students Affair Coordinator</div></div>
    <div class="bot-sig"><div class="bot-line"></div><div class="bot-name">Jeoneffler L. Blanza, JD</div><div class="bot-title">School Principal</div></div>
  </div>
</div>

<div class="page page-break">
  <div class="rec-title">RECOMMENDATIONS</div>
  <div class="rec-note">The faculty members have the option to use a separated sheet and place it in a sealed envelope addressed to Mr. Ilsar Dan S. Ompoc, CeSA Chairperson.</div>
  <table class="rec">
    <thead>
      <tr>
        <th style="width:28%;">Name of Teacher</th>
        <th style="width:56%;">Remarks/Recommendations</th>
        <th style="width:16%;">Signature</th>
      </tr>
    </thead>
    <tbody>${recRows}</tbody>
  </table>
  <div class="notes">
    <p><strong>Note:</strong></p>
    <ol>
      <li>At least three (3) teachers of the candidate must attest to his/her scholastic, character and leadership abilities.</li>
      <li>Failure on the part of any candidate for any position to comply with any of the requirements specified above shall be ground for his/her disqualification from running in the election.</li>
      <li>Misrepresentation of facts, or tampering with/falsifying official records will be a basis for disqualification as a candidate and he/she shall be subjected for disciplinary measures.</li>
      <li>After filing this application, no candidate can change party affiliation before or during the election period.</li>
    </ol>
  </div>
</div>

</body></html>`;

  const w = window.open('', '_blank', 'width=900,height=750');
  if (w) {
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => { w.print(); }, 600);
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

        <template v-if="currentPhase === 'pre-election'">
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

        <div v-if="existingApplication" class="max-w-2xl mx-auto">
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

                <div v-if="candidateApprovalStatus === 'rejected'" class="p-4 bg-gradient-to-r from-red-50 to-white border-2 border-red-200 rounded-lg">
                  <p class="text-sm text-red-700 font-semibold">
                    Unfortunately, your application was not approved. Please contact the administration for more information.
                  </p>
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
                    v-if="currentPhase === 'pre-election'"
                    @click="handleWithdrawCandidacy"
                    class="w-full sm:w-1/2 flex items-center justify-center gap-2 bg-gradient-to-r from-red-600 to-red-500 hover:from-red-700 hover:to-red-600 text-white font-bold py-3 px-6 rounded-xl transition-all shadow-lg"
                  >
                    <XCircle class="w-5 h-5" />
                    Withdraw / Backout
                  </button>
                  <button
                    @click="downloadApplication"
                    :class="['flex items-center justify-center gap-2 bg-gradient-to-r from-[#003399] to-[#0044CC] hover:from-[#002266] hover:to-[#003399] text-white font-bold py-3 px-6 rounded-xl transition-all shadow-lg', currentPhase === 'pre-election' ? 'w-full sm:w-1/2' : 'w-full']"
                  >
                    <Download class="w-5 h-5" />
                    Download Form
                  </button>
                </div>
                <p class="text-xs text-gray-500 text-center mt-2">Select "Save as PDF" in the print dialog to save a copy.</p>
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
