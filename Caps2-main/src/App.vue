<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch, computed } from 'vue';
import { 
  Vote, 
  User, 
  Settings, 
  X, 
  LogOut,
  Home,
  FileCheck,
  Trophy,
  LayoutDashboard,
  UserCog,
  Award,
  Users,
  BarChart3,
  Menu,
  ClipboardList,
  Bell
} from 'lucide-vue-next';
import { candidateService } from './services/candidateService';
import { studentService } from './services/studentService';
import { electionService } from './services/electionService';
import { rbacService } from './services/rbacService';
import { activityLogService } from './services/activityLogService';
import { authService } from './services/authService';
import { infoRequestService } from './services/infoRequestService';

import MonitoringDashboard from './components/MonitoringDashboard.vue';
import CandidateManagement from './components/CandidateManagement.vue';
import AdminLayout from './components/AdminLayout.vue';
import LoginPage from './components/LoginPage.vue';
import SubAdminManagement from './components/SubAdminManagement.vue';
import PasswordManagement from './components/PasswordManagement.vue';
import StudentProfile from './components/StudentProfile.vue';
import DashboardModule from './components/DashboardModule.vue';
import ElectionSetup from './components/ElectionSetup.vue';
import GlobalAlert from './components/GlobalAlert.vue';
import VotersManagement from './components/VotersManagement.vue';
import PositionManagement from './components/PositionManagement.vue';
import ApprovalModule from './components/ApprovalModule.vue';
import PostElectionModule from './components/PostElectionModule.vue';
import StudentHome from './components/StudentHome.vue';
import PreElectionModule from './components/PreElectionModule.vue';
import VotingModule from './components/VotingModule.vue';
import TeacherDashboard from './components/TeacherDashboard.vue';
import RegistrarDashboard from './components/RegistrarDashboard.vue';
import StudentAffairDashboard from './components/StudentAffairDashboard.vue';
import ActivityLogs from './components/ActivityLogs.vue';

type Module = 'home' | 'dashboard' | 'pre-election' | 'approval' | 'voting' | 'monitoring' | 'post-election' | 'candidate-management' | 'student-management' | 'sub-admin-management' | 'password-management' | 'election' | 'positions' | 'profile' | 'teacher-dashboard' | 'registrar-dashboard' | 'info-requests' | 'studentaffair-dashboard' | 'activity-logs';
type UserRole = 'voter' | 'admin' | 'teacher' | 'principal' | 'registrar' | 'studentaffair' | null;

export type ApprovalHistoryEntry = {
  role: string;
  approver: string;
  action: 'approved' | 'rejected';
  timestamp: string;
  comments?: string;
};

export type ApprovalStage = {
  role: 'teacher' | 'cesa-admin';
  status: 'pending' | 'approved' | 'rejected';
  approvedBy?: string;
  approvedAt?: string;
  comments?: string;
};

export type Candidate = {
  id: string;
  studentId: string;
  fullName: string;
  email: string;
  phone: string;
  gradeLevel: string;
  position: string;
  platform: string;
  status: 'pending' | 'approved' | 'rejected' | 'pending_president_approval';
  applicationDate: string;
  photo?: string;
  religion?: string;
  partyAffiliation?: string;
  approvalStages?: ApprovalStage[];
  currentApprovalStage?: 'teacher' | 'cesa-admin' | 'completed';
  approvalHistory?: ApprovalHistoryEntry[];
  eligibilityDocuments?: { requirementLabel: string; fileUrl: string; submittedAt: string }[];
  teacherRecommendations?: { id: string; teacherName: string; teacherEmail: string; remarks: string; dateSubmitted: string }[];
  age?: number;
  lrn?: string;
  homeAddress?: string;
  reasonForApplying?: string;
  contributionStatement?: string;
  isTransferee?: boolean;
  autoApproved?: boolean;
};

// --- Session Persistence Helpers ---
const SESSION_KEY = 'app_session';

function saveSession() {
  const session = {
    isLoggedIn: isLoggedIn.value,
    userRole: userRole.value,
    activeModule: activeModule.value,
    userName: userName.value,
    currentStudentId: currentStudentId.value,
    currentStudentEmail: currentStudentEmail.value,
    currentUserId: currentUserId.value,
    userGradeLevel: userGradeLevel.value,
    userSection: userSection.value,
    userSubject: userSubject.value,
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

function restoreSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return;
    const session = JSON.parse(raw);
    if (!session.isLoggedIn) return;
    isLoggedIn.value = session.isLoggedIn;
    userRole.value = session.userRole;
    activeModule.value = session.activeModule || 'home';
    userName.value = session.userName;
    currentStudentId.value = session.currentStudentId || '';
    currentStudentEmail.value = session.currentStudentEmail || '';
    currentUserId.value = session.currentUserId || '';
    userGradeLevel.value = session.userGradeLevel || '';
    userSection.value = session.userSection || '';
    userSubject.value = session.userSubject || '';
    // Reload student photo if voter
    if (session.userRole === 'voter' && session.currentStudentId) {
      studentService.getById(session.currentStudentId).then(s => {
        if (s) currentStudentPhoto.value = (s as any).profilePhoto || '';
      }).catch(() => {});
    }
    // Re-fetch sub-admin profile from Supabase so direct DB edits
    // (e.g. grade level changed in Supabase) are reflected immediately.
    const subAdminRoles = ['teacher', 'principal', 'registrar', 'studentaffair'];
    if (subAdminRoles.includes(session.userRole) && session.currentUserId) {
      authService.getAllSubAdmins(true).then(admins => {
        const me = admins.find(a => a.id === session.currentUserId);
        if (me) {
          userGradeLevel.value = me.gradeLevel || '';
          userSection.value = me.section || '';
          userSubject.value = me.subjectField || '';
          userName.value = me.fullName || userName.value;
          saveSession();
        }
      }).catch(() => {});
    }
  } catch {
    clearSession();
  }
}
// -----------------------------------

const isLoggedIn = ref(false);
const userRole = ref<UserRole>(null);
const activeModule = ref<Module>('pre-election');
const userName = ref('');
const currentStudentId = ref('');
const currentStudentEmail = ref('');
const currentUserId = ref(''); // sub-admin UUID
const userGradeLevel = ref('');
const userSection = ref('');
const userSubject = ref('');
const candidates = ref<Candidate[]>([
  // ── Alay Puso Party ──────────────────────────────────────────────────
  {
    id: 'mock-ap-1',
    studentId: '2024-1001',
    fullName: 'Maria Theresa Santos',
    email: 'maria.santos@mma.edu.ph',
    phone: '09171234567',
    gradeLevel: 'Grade 11',
    position: 'President',
    platform: 'I will advocate for better student facilities, transparent governance, and inclusive programs for all grade levels. Together we rise — Alay Puso!',
    status: 'pending',
    applicationDate: '2026-09-10T08:00:00.000Z',
    partyAffiliation: 'Alay Puso',
    religion: 'Adventist',
    isTransferee: false,
    age: 17,
    lrn: '123456789012',
    reasonForApplying: 'I want to serve as President to represent every student at MMA and bring real change to our campus.',
    contributionStatement: 'I will lead programs that uplift all students academically, spiritually, and socially.',
    currentApprovalStage: 'cesa-admin',
    approvalStages: [{ role: 'cesa-admin', status: 'pending' }],
    approvalHistory: [],
    eligibilityDocuments: [
      { requirementLabel: 'Report Card (GWA)', fileUrl: '#', submittedAt: '2026-09-10T08:30:00.000Z' },
      { requirementLabel: 'Certificate of Good Moral', fileUrl: '#', submittedAt: '2026-09-10T08:32:00.000Z' },
    ],
  },
  {
    id: 'mock-ap-2',
    studentId: '2024-1002',
    fullName: 'Juan Paolo dela Cruz',
    email: 'jpaolo.delacruz@mma.edu.ph',
    phone: '09181234567',
    gradeLevel: 'Grade 11',
    position: 'Vice President for Religious Affairs',
    platform: 'Strengthening the faith community at MMA through weekly devotions, spiritual retreats, and outreach.',
    status: 'pending',
    applicationDate: '2026-09-10T09:00:00.000Z',
    partyAffiliation: 'Alay Puso',
    religion: 'Adventist',
    isTransferee: false,
    age: 16,
    lrn: '123456789013',
    reasonForApplying: 'My faith drives me to serve and uplift my fellow students spiritually.',
    contributionStatement: 'I will organize meaningful worship activities and connect students to their spiritual roots.',
    currentApprovalStage: 'cesa-admin',
    approvalStages: [{ role: 'cesa-admin', status: 'pending' }],
    approvalHistory: [],
    eligibilityDocuments: [
      { requirementLabel: 'Report Card (GWA)', fileUrl: '#', submittedAt: '2026-09-10T09:10:00.000Z' },
    ],
  },
  {
    id: 'mock-ap-3',
    studentId: '2024-1003',
    fullName: 'Clarisse Anne Reyes',
    email: 'clarisse.reyes@mma.edu.ph',
    phone: '09191234567',
    gradeLevel: 'Grade 12',
    position: 'Vice President for Social Affairs',
    platform: 'Building a stronger, more connected MMA community through events, teamwork, and student welfare.',
    status: 'approved',
    applicationDate: '2026-09-10T09:30:00.000Z',
    partyAffiliation: 'Alay Puso',
    religion: 'Adventist',
    isTransferee: false,
    age: 18,
    lrn: '123456789014',
    reasonForApplying: 'I believe in bringing people together and fostering a warm school community.',
    contributionStatement: 'I will plan engaging and inclusive social activities for every student.',
    currentApprovalStage: 'completed',
    approvalStages: [{ role: 'cesa-admin', status: 'approved' }],
    approvalHistory: [
      { role: 'CeSA Admin', approver: 'Admin User', action: 'approved', timestamp: '2026-09-12T10:00:00.000Z' },
    ],
    eligibilityDocuments: [
      { requirementLabel: 'Report Card (GWA)', fileUrl: '#', submittedAt: '2026-09-10T09:35:00.000Z' },
      { requirementLabel: 'Certificate of Good Moral', fileUrl: '#', submittedAt: '2026-09-10T09:36:00.000Z' },
    ],
  },
  {
    id: 'mock-ap-4',
    studentId: '2024-1004',
    fullName: 'Renzo Miguel Lim',
    email: 'renzo.lim@mma.edu.ph',
    phone: '09201234567',
    gradeLevel: 'Grade 10',
    position: 'Vice President for Records',
    platform: 'Accurate, transparent, and accessible records for all students and officers.',
    status: 'rejected',
    applicationDate: '2026-09-10T10:00:00.000Z',
    partyAffiliation: 'Alay Puso',
    religion: 'Adventist',
    isTransferee: false,
    age: 16,
    lrn: '123456789015',
    reasonForApplying: 'I am organized and detail-oriented, making me the right fit for this role.',
    contributionStatement: 'I will maintain meticulous records and ensure full transparency in documentation.',
    currentApprovalStage: 'cesa-admin',
    approvalStages: [{ role: 'cesa-admin', status: 'rejected' }],
    approvalHistory: [
      { role: 'CeSA Admin', approver: 'Admin User', action: 'rejected', timestamp: '2026-09-12T11:00:00.000Z', comments: 'GWA requirement not met (below 80%).' },
    ],
    eligibilityDocuments: [],
  },
  {
    id: 'mock-ap-5',
    studentId: '2024-1005',
    fullName: 'Patricia Joy Mendoza',
    email: 'patricia.mendoza@mma.edu.ph',
    phone: '09211234567',
    gradeLevel: 'Grade 12',
    position: 'Vice President for Business and Finance',
    platform: 'Responsible financial management, transparent budgeting, and student-driven fund allocation.',
    status: 'pending',
    applicationDate: '2026-09-10T10:30:00.000Z',
    partyAffiliation: 'Alay Puso',
    religion: 'Adventist',
    isTransferee: false,
    age: 18,
    lrn: '123456789016',
    reasonForApplying: 'Finance is my strength, and I want to use it to benefit the whole school.',
    contributionStatement: 'I will ensure every fund is accounted for and used wisely for student programs.',
    currentApprovalStage: 'cesa-admin',
    approvalStages: [{ role: 'cesa-admin', status: 'pending' }],
    approvalHistory: [],
    eligibilityDocuments: [
      { requirementLabel: 'Report Card (GWA)', fileUrl: '#', submittedAt: '2026-09-10T10:35:00.000Z' },
    ],
  },

  // ── Bagong Ligaya Party ───────────────────────────────────────────────
  {
    id: 'mock-bl-1',
    studentId: '2024-2001',
    fullName: 'Gabriel Andrei Torres',
    email: 'gabriel.torres@mma.edu.ph',
    phone: '09221234567',
    gradeLevel: 'Grade 11',
    position: 'President',
    platform: 'A new era of hope, unity, and progress for all MMA students. Bagong Ligaya — new joy for everyone.',
    status: 'approved',
    applicationDate: '2026-09-11T08:00:00.000Z',
    partyAffiliation: 'Bagong Ligaya',
    religion: 'Adventist',
    isTransferee: false,
    age: 17,
    lrn: '223456789012',
    reasonForApplying: 'I have a vision for MMA that is bold, inclusive, and driven by genuine student voice.',
    contributionStatement: 'I will lead our student assembly with integrity, passion, and a servant\'s heart.',
    currentApprovalStage: 'completed',
    approvalStages: [{ role: 'cesa-admin', status: 'approved' }],
    approvalHistory: [
      { role: 'CeSA Admin', approver: 'Admin User', action: 'approved', timestamp: '2026-09-13T09:00:00.000Z' },
    ],
    eligibilityDocuments: [
      { requirementLabel: 'Report Card (GWA)', fileUrl: '#', submittedAt: '2026-09-11T08:30:00.000Z' },
      { requirementLabel: 'Certificate of Good Moral', fileUrl: '#', submittedAt: '2026-09-11T08:32:00.000Z' },
      { requirementLabel: 'Baptismal Certificate', fileUrl: '#', submittedAt: '2026-09-11T08:34:00.000Z' },
    ],
  },
  {
    id: 'mock-bl-2',
    studentId: '2024-2002',
    fullName: 'Sophia Nicole Bautista',
    email: 'sophia.bautista@mma.edu.ph',
    phone: '09231234567',
    gradeLevel: 'Grade 12',
    position: 'Vice President for Religious Affairs',
    platform: 'Nurturing the spiritual growth of every student through prayer, service, and community.',
    status: 'pending',
    applicationDate: '2026-09-11T09:00:00.000Z',
    partyAffiliation: 'Bagong Ligaya',
    religion: 'Adventist',
    isTransferee: false,
    age: 18,
    lrn: '223456789013',
    reasonForApplying: 'Spiritual leadership is my calling, and I want to serve MMA in that capacity.',
    contributionStatement: 'I will cultivate a spiritually vibrant campus through weekly programs and partnerships.',
    currentApprovalStage: 'cesa-admin',
    approvalStages: [{ role: 'cesa-admin', status: 'pending' }],
    approvalHistory: [],
    eligibilityDocuments: [
      { requirementLabel: 'Report Card (GWA)', fileUrl: '#', submittedAt: '2026-09-11T09:10:00.000Z' },
    ],
  },
  {
    id: 'mock-bl-3',
    studentId: '2024-2003',
    fullName: 'Ethan James Villanueva',
    email: 'ethan.villanueva@mma.edu.ph',
    phone: '09241234567',
    gradeLevel: 'Grade 10',
    position: 'Executive Director for Sports',
    platform: 'Promoting physical fitness, sportsmanship, and healthy competition across all grade levels.',
    status: 'pending',
    applicationDate: '2026-09-11T10:00:00.000Z',
    partyAffiliation: 'Bagong Ligaya',
    religion: 'Adventist',
    isTransferee: false,
    age: 16,
    lrn: '223456789014',
    reasonForApplying: 'Sports taught me discipline and teamwork — values I want to pass on to every student.',
    contributionStatement: 'I will organize intramurals, sports clinics, and inter-school competitions.',
    currentApprovalStage: 'cesa-admin',
    approvalStages: [{ role: 'cesa-admin', status: 'pending' }],
    approvalHistory: [],
    eligibilityDocuments: [],
  },
  {
    id: 'mock-bl-4',
    studentId: '2024-2004',
    fullName: 'Isabelle Marie Garcia',
    email: 'isabelle.garcia@mma.edu.ph',
    phone: '09251234567',
    gradeLevel: 'Grade 11',
    position: 'Executive Director for Literature, Music and Arts',
    platform: 'Celebrating creativity, culture, and artistic excellence for every student at MMA.',
    status: 'approved',
    applicationDate: '2026-09-11T10:30:00.000Z',
    partyAffiliation: 'Bagong Ligaya',
    religion: 'Adventist',
    isTransferee: false,
    age: 17,
    lrn: '223456789015',
    reasonForApplying: 'I am passionate about the arts and want every student to discover their creative potential.',
    contributionStatement: 'I will launch literary fests, music showcases, and art exhibits that highlight our students\' talents.',
    currentApprovalStage: 'completed',
    approvalStages: [{ role: 'cesa-admin', status: 'approved' }],
    approvalHistory: [
      { role: 'CeSA Admin', approver: 'Admin User', action: 'approved', timestamp: '2026-09-13T10:30:00.000Z' },
    ],
    eligibilityDocuments: [
      { requirementLabel: 'Report Card (GWA)', fileUrl: '#', submittedAt: '2026-09-11T10:35:00.000Z' },
      { requirementLabel: 'Certificate of Good Moral', fileUrl: '#', submittedAt: '2026-09-11T10:36:00.000Z' },
    ],
  },
  {
    id: 'mock-bl-5',
    studentId: '2024-2005',
    fullName: 'Lorenzo Rafael Aquino',
    email: 'lorenzo.aquino@mma.edu.ph',
    phone: '09261234567',
    gradeLevel: 'Grade 12',
    position: 'Executive Director of Publication',
    platform: 'Keeping MMA informed through a vibrant, reliable, and student-driven publication.',
    status: 'pending',
    applicationDate: '2026-09-11T11:00:00.000Z',
    partyAffiliation: 'Bagong Ligaya',
    religion: 'Adventist',
    isTransferee: false,
    age: 18,
    lrn: '223456789016',
    reasonForApplying: 'As an aspiring journalist, I want to give our campus a credible, student-led voice.',
    contributionStatement: 'I will launch a school newsletter and social media updates that keep every student informed.',
    currentApprovalStage: 'cesa-admin',
    approvalStages: [{ role: 'cesa-admin', status: 'pending' }],
    approvalHistory: [],
    eligibilityDocuments: [
      { requirementLabel: 'Report Card (GWA)', fileUrl: '#', submittedAt: '2026-09-11T11:05:00.000Z' },
    ],
  },

  // ── Independent Candidates ────────────────────────────────────────────
  {
    id: 'mock-ind-1',
    studentId: '2024-3001',
    fullName: 'Andrea Nicole Flores',
    email: 'andrea.flores@mma.edu.ph',
    phone: '09271234567',
    gradeLevel: 'Grade 11',
    position: 'Vice President for Social Affairs',
    platform: 'Independent voice for social change — no party politics, just genuine student service.',
    status: 'pending',
    applicationDate: '2026-09-12T08:00:00.000Z',
    partyAffiliation: 'Independent',
    religion: 'Adventist',
    isTransferee: false,
    age: 17,
    lrn: '323456789012',
    reasonForApplying: 'I choose to run independently so I can represent every student without bias.',
    contributionStatement: 'I will focus on inclusivity and genuine student welfare without partisan interests.',
    currentApprovalStage: 'cesa-admin',
    approvalStages: [{ role: 'cesa-admin', status: 'pending' }],
    approvalHistory: [],
    eligibilityDocuments: [
      { requirementLabel: 'Report Card (GWA)', fileUrl: '#', submittedAt: '2026-09-12T08:20:00.000Z' },
    ],
  },
  {
    id: 'mock-ind-2',
    studentId: '2024-3002',
    fullName: 'Dominic Rael Ocampo',
    email: 'dominic.ocampo@mma.edu.ph',
    phone: '09281234567',
    gradeLevel: 'Grade 10',
    position: 'Executive Director for Sports',
    platform: 'Sports for all — not just the elite. Every student deserves to play, compete, and win.',
    status: 'approved',
    applicationDate: '2026-09-12T09:00:00.000Z',
    partyAffiliation: 'Independent',
    religion: 'Adventist',
    isTransferee: true,
    age: 16,
    lrn: '323456789013',
    reasonForApplying: 'As a transferee who found belonging through sports, I want to give others the same experience.',
    contributionStatement: 'I will expand the sports program to include all levels and skill types.',
    currentApprovalStage: 'completed',
    approvalStages: [{ role: 'cesa-admin', status: 'approved' }],
    approvalHistory: [
      { role: 'CeSA Admin', approver: 'Admin User', action: 'approved', timestamp: '2026-09-14T09:00:00.000Z' },
    ],
    eligibilityDocuments: [
      { requirementLabel: 'Report Card (GWA)', fileUrl: '#', submittedAt: '2026-09-12T09:15:00.000Z' },
      { requirementLabel: 'Transfer Certificate', fileUrl: '#', submittedAt: '2026-09-12T09:17:00.000Z' },
    ],
  },
]);
const studentDataVersion = ref(0);
const showAccountSettings = ref(false);
const globalAlertRef = ref<InstanceType<typeof GlobalAlert>>();
const isMobileMenuOpen = ref(false);
const electionPhase = ref('No Active Election');
const currentStudentPhoto = ref(''); // profile photo for logged-in student
const hasPendingPresidentApprovals = ref(false);

// Registrar notification bell — pending info request count
const registrarPendingCount = ref(0);
let registrarPollTimer: ReturnType<typeof setInterval> | null = null;
const loadRegistrarPending = async () => {
  if (userRole.value !== 'registrar') return;
  try {
    registrarPendingCount.value = await infoRequestService.getPendingCount();
  } catch { /* ignore */ }
};

// Restore session immediately on app load
restoreSession();

// Legacy data migration is no longer needed — Supabase is the source of truth.

// ── Viewport height fix (works on ALL devices) ──
const setAppHeight = () => {
  document.documentElement.style.setProperty('--app-h', `${window.innerHeight}px`);
};

onMounted(() => {
  setAppHeight();
  window.addEventListener('resize', setAppHeight);
  window.addEventListener('orientationchange', setAppHeight);

  // Override native browser alert with styled popup
  window.alert = (msg: string) => { globalAlertRef.value?.show(msg ?? ''); };
  // Override native confirm with styled confirm popup
  (window as any).$confirm = (msg: string): Promise<boolean> =>
    globalAlertRef.value?.showConfirm(msg) ?? Promise.resolve(false);

  const handleStudentsUpdated = async () => {
    if (currentStudentId.value && userRole.value === 'voter') {
      try {
        const allStudents = await studentService.getAll();
        const currentStudent = allStudents.find(s => String(s.studentId).trim() === String(currentStudentId.value).trim());
        if (currentStudent) {
          if (currentStudent.fullName !== userName.value) userName.value = currentStudent.fullName;
          userGradeLevel.value = currentStudent.gradeLevel;
          userSection.value = currentStudent.section;
          currentStudentPhoto.value = (currentStudent as any).profilePhoto || '';
        }
      } catch (error) {
        console.error('Failed to refresh student data:', error);
      }
    }
  };

  const handleApprovalsCheck = () => {
    if (currentStudentId.value) {
      calculatePendingPresidentApprovals();
    }
  };

  window.addEventListener('studentsUpdated', handleStudentsUpdated);
  window.addEventListener('partyApplicationsUpdated', handleApprovalsCheck);
  window.addEventListener('candidatesUpdated', handleApprovalsCheck);
  
  onUnmounted(() => {
    window.removeEventListener('resize', setAppHeight);
    window.removeEventListener('orientationchange', setAppHeight);
    window.removeEventListener('studentsUpdated', handleStudentsUpdated);
    window.removeEventListener('partyApplicationsUpdated', handleApprovalsCheck);
    window.removeEventListener('candidatesUpdated', handleApprovalsCheck);
  });
});

const calculatePendingPresidentApprovals = async () => {
  if (userRole.value !== 'voter' || !currentStudentId.value) {
    hasPendingPresidentApprovals.value = false;
    return;
  }
  
  try {
    const { partyService } = await import('./services/partyService');
    const myParty = await partyService.getPartyByCreator(currentStudentId.value);
    if (!myParty) {
      hasPendingPresidentApprovals.value = false;
      return;
    }

    const { candidateService } = await import('./services/candidateService');
    const allApps = await candidateService.getAllApplications();
    const allCandidates = await candidateService.getAllCandidates();
    const memberIds = await partyService.getMembers(myParty.id);

    const partyNameLower = myParty.partyName.toLowerCase().trim();

    const getBestCandidateEntry = (studentId: string) => {
      const matches = allCandidates.filter(c => c.studentId === studentId);
      if (!matches.length) return undefined;
      return matches.find(c => c.status !== 'pending') || matches[0];
    };

    const isInParty = (a: any, candidateEntry: any): boolean => {
      if (a.partyAffiliation?.toLowerCase().trim() === partyNameLower) return true;
      if (candidateEntry?.partyAffiliation?.toLowerCase().trim() === partyNameLower) return true;
      if (memberIds.includes(a.studentId)) return true;
      return false;
    };

    let pendingCount = 0;
    for (const a of allApps) {
      if (a.studentId === currentStudentId.value) continue;
      const candidateEntry = getBestCandidateEntry(a.studentId);
      if (!isInParty(a, candidateEntry)) continue;
      
      const ok = a.status === 'approved' || 
                 (candidateEntry && (
                   candidateEntry.status === 'pending_president_approval' ||
                   candidateEntry.status === 'approved' ||
                   candidateEntry.status === 'rejected'
                 ));
                 
      if (ok) {
         const presidentStatus = candidateEntry?.status === 'approved' ? 'approved' :
                                 candidateEntry?.status === 'rejected' ? 'rejected' :
                                 'pending';
         if (presidentStatus === 'pending') {
           pendingCount++;
         }
      }
    }
    
    hasPendingPresidentApprovals.value = pendingCount > 0;
  } catch (error) {
    hasPendingPresidentApprovals.value = false;
  }
};

const handleOpenRegistrarRequests = () => {
  window.dispatchEvent(new Event('openRegistrarRequests'));
  loadRegistrarPending();
};

watch(currentStudentId, () => {
  if (currentStudentId.value) {
    calculatePendingPresidentApprovals();
  }
}, { immediate: true });

const calculateElectionPhase = async (): Promise<string> => {
  try {
    const config = await electionService.getConfig();
    if (!config) return 'No Active Election';
    const now = new Date();
    const preStart = new Date(config.preElectionStart);
    const preEnd = new Date(config.preElectionEnd);
    const votingStart = new Date(config.votingStart);
    const votingEnd = new Date(config.votingEnd);
    const postStart = new Date(config.postElectionStart);
    const postEnd = config.postElectionEnd ? new Date(config.postElectionEnd) : null;
    if (postEnd && now > postEnd) return 'Result (Ended - Ready to Archive)';
    if (now < preStart) return 'Election Not Started';
    if (now >= preStart && now <= preEnd) return 'Filing of Candidacy';
    if (now > preEnd && now < votingStart) return 'Between Phases';
    if (now >= votingStart && now <= votingEnd) return 'Voting';
    if (now > votingEnd && now < postStart) return 'Between Phases';
    if (now >= postStart) return (!postEnd || now <= postEnd) ? 'Result' : 'No Active Election';
    return 'Between Phases';
  } catch {
    return 'No Active Election';
  }
};

onMounted(() => {
  const updatePhase = async () => {
    const newPhase = await calculateElectionPhase();
    electionPhase.value = newPhase;
  };

  updatePhase();
  const interval = setInterval(updatePhase, 30000);

  window.addEventListener('ballotSetupChanged', updatePhase);

  onUnmounted(() => {
    clearInterval(interval);
    window.removeEventListener('ballotSetupChanged', updatePhase);
  });
});

onMounted(() => {
  const checkElectionEnd = () => {
    const ballotSetupStr = localStorage.getItem('ballot_setup');
    if (!ballotSetupStr) return;

    try {
      const ballotSetup = JSON.parse(ballotSetupStr);
      const now = new Date();
      
      const postStart = ballotSetup.postElectionStartDate;
      if (!postStart) return;

      const postStartDate = new Date(postStart + 'T00:00:00');
      
      const clearDate = new Date(postStartDate);
      clearDate.setDate(clearDate.getDate() + 7);
      
      if (now >= clearDate) {
        const lastClearDate = localStorage.getItem('election_last_clear');
        const electionId = `${ballotSetup.preElectionStartDate}_${ballotSetup.votingEndDate}`;
        
        if (lastClearDate !== electionId) {
          localStorage.removeItem('election_config');
          localStorage.removeItem('ballot_setup');
          localStorage.removeItem('election_candidates');
          localStorage.removeItem('election_votes');
          localStorage.removeItem('candidacy_applications');
          localStorage.removeItem('ballot_published');
          
          localStorage.setItem('election_last_clear', electionId);
          window.dispatchEvent(new Event('ballotSetupChanged'));
        }
      }
    } catch (error) {
      console.error('Failed to check election end:', error);
    }
  };

  checkElectionEnd();
  const interval = setInterval(checkElectionEnd, 60 * 60 * 1000);

  onUnmounted(() => {
    clearInterval(interval);
  });
});

onMounted(() => {
  const loadCandidates = async () => {
    try {
      const fromDb = (await candidateService.getAllCandidates()) as any[];
      // Only replace mock data if Supabase actually returns candidates
      if (fromDb && fromDb.length > 0) {
        candidates.value = fromDb;
      }
      // If DB is empty, keep the rich mock data for dev/demo purposes
    } catch (error) {
      console.error('Failed to load candidates from Supabase:', error);
      // Keep existing mock data on error instead of blanking the list
    }
  };

  loadCandidates();

  const handleCandidatesUpdate = () => loadCandidates();

  window.addEventListener('candidatesUpdated', handleCandidatesUpdate);
  window.addEventListener('ballotSetupChanged', handleCandidatesUpdate);

  onUnmounted(() => {
    window.removeEventListener('candidatesUpdated', handleCandidatesUpdate);
    window.removeEventListener('ballotSetupChanged', handleCandidatesUpdate);
  });
});

// Auto-save session whenever any auth state changes so refresh always works
watch(
  [isLoggedIn, userRole, activeModule, userName, currentStudentId, currentStudentEmail, currentUserId, userGradeLevel, userSection, userSubject],
  () => {
    if (isLoggedIn.value) saveSession();
  }
);

watch(candidates, (newVal) => {
  localStorage.setItem('election_candidates', JSON.stringify(newVal));
  
  const savedStudents = localStorage.getItem('election_students');
  if (savedStudents) {
    try {
      const students = JSON.parse(savedStudents);
      let studentsUpdated = false;
      
      const updatedStudents = students.map((student: any) => {
        const candidate = newVal.find(c => c.email === student.email);
        
        if (candidate) {
          if (!student.isCandidate || 
              student.candidatePosition !== candidate.position || 
              student.candidateStatus !== candidate.status) {
            studentsUpdated = true;
            return {
              ...student,
              isCandidate: true,
              candidatePosition: candidate.position,
              candidateStatus: candidate.status,
            };
          }
        } else if (student.isCandidate) {
          studentsUpdated = true;
          return {
            ...student,
            isCandidate: false,
            candidatePosition: undefined,
            candidateStatus: undefined,
          };
        }
        return student;
      });
      
      if (studentsUpdated) {
        localStorage.setItem('election_students', JSON.stringify(updatedStudents));
        studentDataVersion.value++;
      }
    } catch (error) {
      console.error('Failed to sync candidates with students:', error);
    }
  }
}, { deep: true });

const handleAddCandidate = (candidate: Candidate) => {
  candidates.value.push(candidate);
};

const handleLogin = (role: 'voter' | 'admin' | 'teacher' | 'principal' | 'registrar' | 'studentaffair', name: string, email?: string, studentId?: string, gradeLevel?: string, section?: string, userId?: string) => {
  userRole.value = role;
  userName.value = name;
  currentStudentEmail.value = email || '';
  currentStudentId.value = studentId || '';
  currentUserId.value = userId || '';
  userGradeLevel.value = gradeLevel || '';
  userSection.value = section || '';
  currentStudentPhoto.value = '';
  isLoggedIn.value = true;

  // Load student photo after login
  if (role === 'voter' && studentId) {
    studentService.getById(studentId).then(s => {
      if (s) currentStudentPhoto.value = (s as any).profilePhoto || '';
    }).catch(() => {});
  }
  
  activeModule.value = rbacService.getDefaultModule(role) as any;

  // Log the login action
  activityLogService.log(name || email || 'Unknown', role, 'LOGIN', `Logged in as ${rbacService.getRoleLabel(role)}`);

  // Persist session so it survives page refresh
  saveSession();
};

const handleNameUpdated = (newName: string) => {
  userName.value = newName;
};

const handleLogout = async () => {
  const confirmed = await (window as any).$confirm('Are you sure you want to sign out?');
  if (!confirmed) return;
  // Log before clearing state so we still have actor info
  activityLogService.log(userName.value || 'Unknown', userRole.value || 'admin', 'LOGOUT', `Logged out from the system`);
  isLoggedIn.value = false;
  userRole.value = null;
  userName.value = '';
  activeModule.value = 'home';
  // Clear persisted session on logout
  clearSession();
};

const getNavigationItems = () => {
  if (userRole.value === 'admin') {
    return [
      { id: 'dashboard' as Module, label: 'Dashboard', icon: LayoutDashboard },
      { id: 'candidate-management' as Module, label: 'Candidate Management', icon: Award },
      { id: 'approval' as Module, label: 'Ballot Setup', icon: Users },
      { id: 'monitoring' as Module, label: 'Live Dashboard', icon: BarChart3 },
      { id: 'post-election' as Module, label: 'Results', icon: Trophy },
      { id: 'activity-logs' as Module, label: 'Activity Logs', icon: ClipboardList },
    ];
  } else {
    const baseItems = [
      { id: 'home' as Module, label: 'Home', icon: Home },
      { id: 'pre-election' as Module, label: 'Apply as Candidate', icon: FileCheck },
      { id: 'voting' as Module, label: 'Cast Vote', icon: Vote },
    ];
    
    if (electionPhase.value === 'Result') {
      baseItems.push({ id: 'post-election' as Module, label: 'View Results', icon: Trophy });
    }
    
    return baseItems;
  }
};

const getStudentPhaseColor = () => {
  switch (electionPhase.value) {
    case 'Filing of Candidacy': return 'bg-blue-500 text-white';
    case 'Voting': return 'bg-green-500 text-white';
    case 'Result': return 'bg-purple-500 text-white';
    case 'Election Not Started': return 'bg-gray-400 text-white';
    case 'Between Phases': return 'bg-amber-500 text-white';
    default: return 'bg-red-400 text-white';
  }
};


const setCandidates = (newCandidates: Candidate[]) => {
  candidates.value = newCandidates;
};

const isMainAdmin = () => userRole.value === 'admin';
const isPrincipal = () => userRole.value === 'principal';
const isRegistrar = () => userRole.value === 'registrar';
const isStudentAffair = () => userRole.value === 'studentaffair';

// Start/stop registrar poll based on role
watch(userRole, (role) => {
  if (role === 'registrar') {
    loadRegistrarPending();
    registrarPollTimer = setInterval(loadRegistrarPending, 30_000);
  } else {
    if (registrarPollTimer) { clearInterval(registrarPollTimer); registrarPollTimer = null; }
    registrarPendingCount.value = 0;
  }
}, { immediate: true });

/** RBAC-guarded module switch — silently blocks unauthorized access */
const setActiveModule = (module: Module | string) => {
  if (!rbacService.canAccessModule(userRole.value, module as string)) {
    console.warn(`[RBAC] Role '${userRole.value}' cannot access module '${module}'`);
    return;
  }
  activeModule.value = module as Module;
};

const studentPageTitle = computed(() => {
  if (activeModule.value === 'profile') return 'Student Profile';
  const item = getNavigationItems().find(i => i.id === activeModule.value);
  return item ? item.label : 'Student Portal';
});
</script>

<template>

  <div v-if="!isLoggedIn">
    <LoginPage @login="handleLogin" />
  </div>

  <div v-else-if="userRole === 'admin' || userRole === 'teacher' || userRole === 'principal' || userRole === 'registrar' || userRole === 'studentaffair'">
    <AdminLayout 
      :activeModule="activeModule" 
      @moduleChange="setActiveModule"
      :userName="userName"
      :userEmail="currentStudentEmail"
      :userRole="userRole"
      :userId="currentUserId"
      @logout="handleLogout"
      @nameUpdated="handleNameUpdated"
      :electionPhase="electionPhase"
    >
      <!-- Registrar: notification bell in top bar -->
      <template v-if="userRole === 'registrar'" #header-actions>
        <div class="relative inline-flex">
          <button
            @click="handleOpenRegistrarRequests"
            class="relative p-3 hover:bg-gray-100 rounded-full transition-colors"
            :title="`${registrarPendingCount} pending info request${registrarPendingCount !== 1 ? 's' : ''}`"
          >
            <Bell class="w-6 h-6 text-[#003399]" />
            <span
              v-if="registrarPendingCount > 0"
              class="absolute top-1 right-1 flex items-center justify-center w-5 h-5 bg-red-500 text-white text-xs font-bold rounded-full border-2 border-white"
            >{{ registrarPendingCount > 99 ? '99+' : registrarPendingCount }}</span>
          </button>
        </div>
      </template>

      <DashboardModule v-if="activeModule === 'dashboard' && rbacService.canAccessModule(userRole, 'dashboard')" />
      
      <ElectionSetup 
        v-if="activeModule === 'election' && rbacService.canAccessModule(userRole, 'election')" 
        :userRole="(userRole as any)"
        :adminEmail="currentStudentEmail"
        :adminName="userName"
      />
      
      <VotersManagement 
        v-if="activeModule === 'student-management' && rbacService.canAccessModule(userRole, 'student-management')"
        :key="studentDataVersion" 
        :userRole="(userRole as any)"
        :currentUserEmail="currentStudentEmail"
        :currentUserName="userName"
      />
      
      <PositionManagement v-if="activeModule === 'positions' && rbacService.canAccessModule(userRole, 'positions')" :userRole="(userRole as any)" />
      
      <ApprovalModule v-if="activeModule === 'approval' && rbacService.canAccessModule(userRole, 'approval')" />
      
      <CandidateManagement 
        v-if="activeModule === 'candidate-management' && rbacService.canAccessModule(userRole, 'candidate-management')"
        :candidates="candidates" 
        @update:candidates="setCandidates"
        :userRole="(userRole as any)"
        :userName="userName"
      />
      
      <MonitoringDashboard v-if="activeModule === 'monitoring' && rbacService.canAccessModule(userRole, 'monitoring')" />
      
      <PostElectionModule v-if="activeModule === 'post-election' && rbacService.canAccessModule(userRole, 'post-election')" :userRole="userRole" />
      
      <SubAdminManagement 
        v-if="activeModule === 'sub-admin-management' && rbacService.canAccessModule(userRole, 'sub-admin-management')"
        :adminEmail="currentStudentEmail" 
        :userRole="(userRole as any)" 
      />

      <PasswordManagement 
        v-if="activeModule === 'password-management' && rbacService.canAccessModule(userRole, 'password-management')"
        :userRole="(userRole as any)" 
      />
      
      <TeacherDashboard 
        v-if="activeModule === 'teacher-dashboard' && rbacService.canAccessModule(userRole, 'teacher-dashboard')"
        :teacherName="userName"
        :teacherEmail="currentStudentEmail"
        :teacherGradeLevel="userGradeLevel"
        :teacherSection="userSection"
      />
      
      <RegistrarDashboard 
        v-if="(activeModule === 'registrar-dashboard' || activeModule === 'info-requests') && rbacService.canAccessModule(userRole, 'registrar-dashboard')"
        :registrarName="userName"
        :registrarEmail="currentStudentEmail"
        :activeView="activeModule"
      />
      
      <StudentAffairDashboard 
        v-if="activeModule === 'studentaffair-dashboard' && rbacService.canAccessModule(userRole, 'studentaffair-dashboard')"
        :studentAffairName="userName"
        :studentAffairEmail="currentStudentEmail"
      />

      <ActivityLogs
        v-if="activeModule === 'activity-logs' && rbacService.canAccessModule(userRole, 'activity-logs')"
      />
    </AdminLayout>
  </div>

  <template v-else>
    <div class="flex overflow-hidden bg-gradient-to-br from-white to-[#F0F8FF]" style="height: var(--app-h, 100vh);">
      
      <!-- Mobile Overlay -->
      <div 
        v-if="isMobileMenuOpen" 
        @click="isMobileMenuOpen = false"
        @touchstart="isMobileMenuOpen = false" 
        class="fixed inset-0 bg-black/50 z-40 md:hidden backdrop-blur-sm cursor-pointer"
      ></div>

      <!-- Sidebar -->
      <aside :class="[
        'fixed top-0 left-0 z-50 w-[240px] flex-shrink-0 bg-gradient-to-b from-[#003399] to-[#0044CC] border-r-4 border-[#FFCC33] flex flex-col shadow-2xl overflow-hidden transition-transform duration-300 ease-in-out',
        isMobileMenuOpen ? 'translate-x-0' : 'mobile-sidebar-hide md:translate-x-0'
      ]" style="height: var(--app-h, 100vh);">
        <div class="h-20 flex items-center justify-between border-b-4 border-[#FFCC33] px-2 bg-white/10 flex-shrink-0 gap-1.5">
          <div class="flex items-center gap-2 min-w-0 flex-1">
            <img src="./assets/logo.png" alt="MMA Logo" class="w-7 h-7 object-contain drop-shadow-md flex-shrink-0" />
            <h1 class="text-white font-bold text-[11px] leading-tight tracking-tighter flex-1">Mindanao Mission Academy</h1>
          </div>

        </div>

        <nav class="flex-1 px-2 py-2 overflow-y-auto min-h-0 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          <ul class="space-y-0.5">
            <li v-for="item in getNavigationItems()" :key="item.id" class="mt-0 px-2 pt-1 pb-0.5">
              <button
                @click="setActiveModule(item.id); isMobileMenuOpen = false"
                :class="`relative w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-all font-semibold text-sm ${
                  activeModule === item.id 
                    ? 'bg-white text-[#003399] shadow-lg' 
                    : 'text-white hover:text-[#FFCC33] hover:bg-white/10'
                }`"
              >
                <component :is="item.icon" class="w-4 h-4 flex-shrink-0" />
                <span>{{ item.label }}</span>
                
                <!-- Notification Dot for Presidential Applications -->
                <div 
                  v-if="item.id === 'pre-election' && hasPendingPresidentApprovals"
                  title="Applications awaiting your approval in your party"
                  class="absolute right-4 w-3 h-3 bg-red-500 rounded-full shadow-[0_0_8px_rgba(239,68,68,0.8)] animate-pulse"
                ></div>
              </button>
            </li>
          </ul>
        </nav>

        <div class="px-3 py-2 border-t-2 border-white/20 flex-shrink-0">
          <button
            @click="setActiveModule('profile'); isMobileMenuOpen = false"
            :class="`w-full flex items-center gap-3 px-3 py-1.5 rounded-lg transition-all ${
              activeModule === 'profile'
                ? 'bg-white text-[#003399] shadow-lg'
                : 'text-white hover:bg-white/10'
            }`"
          >
            <div class="w-8 h-8 rounded-full overflow-hidden flex-shrink-0 border border-white/30">
              <img v-if="currentStudentPhoto" :src="currentStudentPhoto" alt="Photo" class="w-full h-full object-cover" />
              <div v-else class="w-full h-full bg-white/20 flex items-center justify-center">
                <User class="w-4 h-4" />
              </div>
            </div>
            <div class="flex-1 text-left">
              <p class="text-sm font-semibold leading-tight">{{ userName }}</p>
              <p class="text-[11px] text-white/70 leading-tight">Student</p>
            </div>
          </button>
        </div>
      </aside>

      <!-- Main Content -->
      <div class="flex-1 flex flex-col min-w-0 desktop-content-margin overflow-x-hidden">
        <!-- Top Bar -->
        <header class="sticky top-0 z-30 h-20 bg-white border-b-4 border-[#FFCC33] shadow-md flex items-center justify-between px-4 md:px-8">
          <div class="flex items-center gap-3">
            <button 
              @click="isMobileMenuOpen = true" 
              class="hide-on-desktop p-2 -ml-2 text-[#003399] hover:bg-gray-100 rounded-lg transition-colors"
            >
              <Menu class="w-6 h-6" />
            </button>
            <div>
              <h2 class="text-[#003399] text-lg md:text-2xl font-bold line-clamp-1">{{ studentPageTitle }}</h2>
              <div class="flex items-center gap-2 mt-1">
                <span :class="`px-3 py-1 rounded-full text-xs font-semibold ${getStudentPhaseColor()}`">
                  {{ electionPhase }}
                </span>
              </div>
            </div>
          </div>
          
          <button
            @click="handleLogout"
            class="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-red-100 hover:text-red-700 transition-colors"
          >
            <LogOut class="w-4 h-4" />
            <span>Logout</span>
          </button>
        </header>

        <!-- Content Area -->
        <main class="flex-1 overflow-auto">
          <div class="p-3 sm:p-6">
            <StudentHome 
              v-if="activeModule === 'home'" 
              @logout="handleLogout" 
              :userName="userName" 
              :userEmail="currentStudentEmail"
              :studentId="currentStudentId"
              :userPhoto="currentStudentPhoto"
            />
            
            <StudentProfile 
              v-if="activeModule === 'profile'" 
              :studentId="currentStudentId" 
              :studentEmail="currentStudentEmail" 
            />
            
            <PreElectionModule 
              v-if="activeModule === 'pre-election'" 
              :studentEmail="currentStudentEmail" 
              :studentId="currentStudentId" 
            />
            
            <VotingModule 
              v-if="activeModule === 'voting'" 
              :currentStudentId="currentStudentId" 
              :currentStudentEmail="currentStudentEmail"
              @navigate="setActiveModule"
            />
            
            <PostElectionModule 
              v-if="activeModule === 'post-election' && electionPhase === 'Result'" 
              :userRole="userRole" 
            />
            
            <div v-if="activeModule === 'post-election' && electionPhase !== 'Result'" class="max-w-2xl mx-auto">
              <div class="bg-white rounded-2xl shadow-lg p-6 sm:p-12 text-center border-2 border-[#FFCC33]">
                <div class="w-20 h-20 bg-gradient-to-br from-[#FFCC33] to-[#FFDD66] rounded-full flex items-center justify-center mx-auto mb-6 shadow-lg">
                  <Trophy class="w-10 h-10 text-white" />
                </div>
                <h2 class="text-[#003399] mb-3">Results Not Available Yet</h2>
                <p class="text-gray-600 mb-6">
                  Election results will be available after the voting process ends and the Post-Election phase begins.
                </p>
                <button
                  @click="setActiveModule('home')"
                  class="px-6 py-3 bg-gradient-to-r from-[#003399] to-[#0044CC] text-white rounded-lg hover:shadow-xl transition-all"
                >
                  Return to Home
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  </template>
  <!-- Global styled alert — renders last in DOM to stack above everything -->
  <GlobalAlert ref="globalAlertRef" />
</template>

<style scoped>
@media (max-width: 767px) {
  .mobile-sidebar-hide {
    transform: translateX(-100%) !important;
  }
}
@media (min-width: 768px) {
  .desktop-content-margin {
    margin-left: 240px !important;
  }
  .hide-on-desktop {
    display: none !important;
  }
}
</style>
