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
  Bell,
  GraduationCap
} from 'lucide-vue-next';
import mmaLogo from './assets/logo.png';
import { candidateService } from './services/candidateService';
import { studentService } from './services/studentService';
import { electionService } from './services/electionService';
import { rbacService } from './services/rbacService';
import { activityLogService } from './services/activityLogService';
import { authService } from './services/authService';
import { infoRequestService } from './services/infoRequestService';
import { notificationService } from './services/notificationService';

import MonitoringDashboard from './components/MonitoringDashboard.vue';
import CandidateManagement from './components/CandidateManagement.vue';
import AdminLayout from './components/AdminLayout.vue';
import LandingPage from './components/LandingPage.vue';
import LoginPage from './components/LoginPage.vue';
import SubAdminManagement from './components/SubAdminManagement.vue';
import CandidacyOfficialsManagement from './components/CandidacyOfficialsManagement.vue';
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
import MaintenancePage from './components/MaintenancePage.vue';
import { isMaintenanceActive } from './config/maintenance';

type Module = 'home' | 'dashboard' | 'pre-election' | 'approval' | 'voting' | 'monitoring' | 'post-election' | 'candidate-management' | 'student-management' | 'sub-admin-management' | 'form-officials' | 'password-management' | 'election' | 'positions' | 'profile' | 'teacher-dashboard' | 'registrar-dashboard' | 'info-requests' | 'studentaffair-dashboard' | 'activity-logs';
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
  photoUrl?: string;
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
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (key && key.startsWith('cesa_voter_otp_')) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach(k => sessionStorage.removeItem(k));
  } catch {}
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

const LOGIN_VIEW_KEY = 'app_show_login';

function getSavedLoginView(): boolean {
  try {
    return sessionStorage.getItem(LOGIN_VIEW_KEY) === '1';
  } catch {
    return false;
  }
}

function setSavedLoginView(show: boolean) {
  try {
    if (show) {
      sessionStorage.setItem(LOGIN_VIEW_KEY, '1');
    } else {
      sessionStorage.removeItem(LOGIN_VIEW_KEY);
    }
  } catch {}
}

const isLoggedIn = ref(false);
const showLoginPage = ref(getSavedLoginView());

const openLoginPage = () => {
  showLoginPage.value = true;
  setSavedLoginView(true);
  window.scrollTo({ top: 0 });
};

const openLandingPage = () => {
  showLoginPage.value = false;
  setSavedLoginView(false);
  window.scrollTo({ top: 0 });
};
const userRole = ref<UserRole>(null);
const activeModule = ref<Module>('pre-election');
const userName = ref('');
const currentStudentId = ref('');
const currentStudentEmail = ref('');
const currentUserId = ref(''); // sub-admin UUID
const userGradeLevel = ref('');
const userSection = ref('');
const userSubject = ref('');
const candidates = ref<Candidate[]>([]);
const studentDataVersion = ref(0);
const showAccountSettings = ref(false);
const globalAlertRef = ref<InstanceType<typeof GlobalAlert>>();
const isMobileMenuOpen = ref(false);
const electionPhase = ref('No Active Election');
const currentStudentPhoto = ref(''); // profile photo for logged-in student
const hasPendingPresidentApprovals = ref(false);

// Registrar notification bell — pending info requests + password reset requests
const registrarPendingCount = ref(0);
let registrarPollTimer: ReturnType<typeof setInterval> | null = null;
const loadRegistrarPending = async () => {
  if (userRole.value !== 'registrar') return;
  try {
    const infoCount = await infoRequestService.getPendingCount();
    const pwRequests = await notificationService.getStudentPasswordResetRequests();
    const unreadStudentIds = new Set(pwRequests.filter((r: any) => !r.isRead).map((r: any) => r.relatedId || r.id));
    registrarPendingCount.value = infoCount + unreadStudentIds.size;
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
  notificationService.cleanupOrphanedNotifications();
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
        const allStudents = await studentService.getAll(true);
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
  window.addEventListener('registrarPendingUpdated', loadRegistrarPending);
  
  onUnmounted(() => {
    window.removeEventListener('resize', setAppHeight);
    window.removeEventListener('orientationchange', setAppHeight);
    window.removeEventListener('studentsUpdated', handleStudentsUpdated);
    window.removeEventListener('partyApplicationsUpdated', handleApprovalsCheck);
    window.removeEventListener('candidatesUpdated', handleApprovalsCheck);
    window.removeEventListener('registrarPendingUpdated', loadRegistrarPending);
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

// ── Student Notifications (mirrors AdminLayout Notification Center) ──
const studentNotifications = ref<any[]>([]);
const showStudentNotifications = ref(false);
const studentNotifDropdownRef = ref<HTMLElement | null>(null);

const unreadStudentNotifCount = computed(() => {
  return studentNotifications.value.filter(n => !n.read).length;
});

const getDismissedIds = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(`dismissed_notifs_${currentStudentId.value}`) || '[]');
  } catch {
    return [];
  }
};

const saveDismissedId = (id: string) => {
  try {
    const list = getDismissedIds();
    if (!list.includes(id)) {
      list.push(id);
      localStorage.setItem(`dismissed_notifs_${currentStudentId.value}`, JSON.stringify(list));
    }
  } catch {}
};

const loadStudentNotifications = async () => {
  if (userRole.value !== 'voter' || !currentStudentId.value) {
    studentNotifications.value = [];
    return;
  }
  try {
    const raw = await notificationService.getByRecipient(currentStudentId.value, 'student');
    const dismissed = getDismissedIds();
    studentNotifications.value = raw.filter(n => !dismissed.includes(n.id));
  } catch (e) {
    console.error('Failed to load student notifications:', e);
  }
};

const handleMarkStudentNotifRead = async (id: string) => {
  try {
    await notificationService.markAsRead(id);
    await loadStudentNotifications();
    window.dispatchEvent(new Event('notificationsUpdated'));
  } catch (e) {
    console.error('Failed to mark notification read:', e);
  }
};

const handleDismissStudentNotif = async (id: string) => {
  try {
    const target = studentNotifications.value.find(n => n.id === id);
    if (target?.recipientId === 'all') {
      saveDismissedId(id);
    } else {
      await notificationService.delete(id);
    }
    await loadStudentNotifications();
    window.dispatchEvent(new Event('notificationsUpdated'));
  } catch (e) {
    console.error('Failed to dismiss notification:', e);
  }
};

const handleMarkAllStudentNotifsRead = async () => {
  try {
    const unread = studentNotifications.value.filter(n => !n.read);
    await Promise.all(unread.map(n => notificationService.markAsRead(n.id)));
    await loadStudentNotifications();
    window.dispatchEvent(new Event('notificationsUpdated'));
  } catch (e) {
    console.error('Failed to mark all read:', e);
  }
};

const handleClearReadStudentNotifs = async () => {
  try {
    const readOnes = studentNotifications.value.filter(n => n.read);
    for (const n of readOnes) {
      if (n.recipientId === 'all') {
        saveDismissedId(n.id);
      } else {
        await notificationService.delete(n.id);
      }
    }
    await loadStudentNotifications();
    window.dispatchEvent(new Event('notificationsUpdated'));
  } catch (e) {
    console.error('Failed to clear read notifications:', e);
  }
};

const handleStudentNotifClickOutside = (e: MouseEvent) => {
  if (showStudentNotifications.value && studentNotifDropdownRef.value && !studentNotifDropdownRef.value.contains(e.target as Node)) {
    showStudentNotifications.value = false;
  }
};

const handleStudentNotifEscape = (e: KeyboardEvent) => {
  if (e.key === 'Escape' && showStudentNotifications.value) {
    showStudentNotifications.value = false;
  }
};

watch([currentStudentId, userRole], () => {
  if (currentStudentId.value && userRole.value === 'voter') {
    loadStudentNotifications();
  }
}, { immediate: true });

onMounted(() => {
  window.addEventListener('notificationsUpdated', loadStudentNotifications);
  window.addEventListener('recommendationsUpdated', loadStudentNotifications);
  document.addEventListener('mousedown', handleStudentNotifClickOutside);
  document.addEventListener('keydown', handleStudentNotifEscape);
});

onUnmounted(() => {
  window.removeEventListener('notificationsUpdated', loadStudentNotifications);
  window.removeEventListener('recommendationsUpdated', loadStudentNotifications);
  document.removeEventListener('mousedown', handleStudentNotifClickOutside);
  document.removeEventListener('keydown', handleStudentNotifEscape);
});

const calculateElectionPhase = async (): Promise<string> => {
  return electionService.getCurrentPhase(true);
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
      const fromDb = (await candidateService.getAllCandidates(true)) as any[];
      // Only replace mock data if Supabase actually returns candidates
      if (fromDb && fromDb.length > 0) {
        candidates.value = fromDb.map(c => ({
          ...c,
          photo: c.photo || c.photoUrl || '',
          photoUrl: c.photoUrl || c.photo || '',
        }));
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
  window.addEventListener('studentsUpdated', handleCandidatesUpdate);
  window.addEventListener('ballotSetupChanged', handleCandidatesUpdate);

  onUnmounted(() => {
    window.removeEventListener('candidatesUpdated', handleCandidatesUpdate);
    window.removeEventListener('studentsUpdated', handleCandidatesUpdate);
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
  showLoginPage.value = false;
  setSavedLoginView(false);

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
  showLoginPage.value = false;
  setSavedLoginView(false);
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
      { id: 'activity-logs' as Module, label: 'Audit Logs', icon: ClipboardList },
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
    case 'Filing of Candidacy': return 'st-phase--filing';
    case 'Voting': return 'st-phase--voting';
    case 'Result': return 'st-phase--result';
    case 'Election Not Started': return 'st-phase--idle';
    case 'Between Phases': return 'st-phase--between';
    default: return 'st-phase--ended';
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

const pendingArchiveId = ref<string | null>(null);

/** RBAC-guarded module switch — silently blocks unauthorized access */
const setActiveModule = (module: Module | string, archiveId: string | null = null) => {
  if (!rbacService.canAccessModule(userRole.value, module as string)) {
    console.warn(`[RBAC] Role '${userRole.value}' cannot access module '${module}'`);
    return;
  }
  pendingArchiveId.value = archiveId;
  activeModule.value = module as Module;
};

const handleAuditNavigate = (payload: { module: string; archiveId?: string }) => {
  setActiveModule(payload.module, payload.archiveId ?? null);
};

const studentPageTitle = computed(() => {
  if (activeModule.value === 'profile') return 'Student Profile';
  const item = getNavigationItems().find(i => i.id === activeModule.value);
  return item ? item.label : 'Student Portal';
});

const currentStudentHeaderInfo = computed(() => {
  switch (activeModule.value) {
    case 'home':
      return {
        title: 'Student Portal',
        subtitle: 'Welcome to the MMA Student Council Election System'
      };
    case 'profile':
      return {
        title: 'Student Profile',
        subtitle: 'Manage your profile and account settings'
      };
    case 'pre-election':
      return {
        title: 'Apply as Candidate',
        subtitle: 'Submit your candidacy application for the Student Council Election'
      };
    case 'voting':
      return {
        title: 'Official Ballot',
        subtitle: 'Cast your vote for the Student Council Election'
      };
    case 'post-election':
      return {
        title: 'Election Results',
        subtitle: 'Official tallies and certified winners'
      };
    default:
      return {
        title: studentPageTitle.value,
        subtitle: 'Mindanao Mission Academy · CeSA Portal'
      };
  }
});

const isBypassed = computed(() => {
  return typeof window !== 'undefined' && sessionStorage.getItem('maintenance_bypass') === 'true';
});

const shouldShowMaintenance = computed(() => {
  if (isBypassed.value) return false;
  return isMaintenanceActive();
});
</script>

<template>

  <!-- Maintenance Mode Screen (activates on Vercel when enabled) -->
  <MaintenancePage v-if="shouldShowMaintenance" />

  <div v-else-if="!isLoggedIn && !showLoginPage">
    <LandingPage @sign-in="openLoginPage" />
  </div>

  <div v-else-if="!isLoggedIn">
    <LoginPage @login="handleLogin" @back="openLandingPage" />
  </div>

  <div v-else-if="userRole === 'admin' || userRole === 'teacher' || userRole === 'principal' || userRole === 'registrar' || userRole === 'studentaffair'">
    <AdminLayout 
      :activeModule="activeModule" 
      @moduleChange="setActiveModule"
      :userName="userName"
      :userEmail="currentStudentEmail"
      :userRole="userRole"
      :userId="currentUserId"
      :userGradeLevel="userGradeLevel"
      :userSection="userSection"
      :userSubject="userSubject"
      @logout="handleLogout"
      @nameUpdated="handleNameUpdated"
      :electionPhase="electionPhase"
    >
      <!-- Registrar: notification bell in top bar -->
      <template v-if="userRole === 'registrar'" #header-actions>
        <div class="relative inline-flex">
          <button
            type="button"
            @click="handleOpenRegistrarRequests"
            class="topbar-bell al-bell"
            :aria-label="`${registrarPendingCount} pending notification${registrarPendingCount !== 1 ? 's' : ''}`"
            :title="`${registrarPendingCount} pending notification${registrarPendingCount !== 1 ? 's' : ''}`"
          >
            <Bell aria-hidden="true" />
            <span
              v-if="registrarPendingCount > 0"
              class="topbar-bell-count al-bell-count pointer-events-none"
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
      
      <ApprovalModule
        v-if="activeModule === 'approval' && rbacService.canAccessModule(userRole, 'approval')"
        :userName="userName"
      />
      
      <CandidateManagement 
        v-if="activeModule === 'candidate-management' && rbacService.canAccessModule(userRole, 'candidate-management')"
        :candidates="candidates" 
        @update:candidates="setCandidates"
        :userRole="(userRole as any)"
        :userName="userName"
      />
      
      <MonitoringDashboard v-if="activeModule === 'monitoring' && rbacService.canAccessModule(userRole, 'monitoring')" />
      
      <PostElectionModule
        v-if="activeModule === 'post-election' && rbacService.canAccessModule(userRole, 'post-election')"
        :userRole="userRole"
        :userName="userName"
        :initialArchiveId="pendingArchiveId"
        @archiveOpened="pendingArchiveId = null"
      />
      
      <SubAdminManagement 
        v-if="activeModule === 'sub-admin-management' && rbacService.canAccessModule(userRole, 'sub-admin-management')"
        :adminEmail="currentStudentEmail" 
        :userRole="(userRole as any)" 
      />

      <CandidacyOfficialsManagement
        v-if="activeModule === 'form-officials' && rbacService.canAccessModule(userRole, 'form-officials')"
        :adminEmail="currentStudentEmail"
        :adminName="userName"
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
      
      <div v-show="activeModule === 'registrar-dashboard' || activeModule === 'info-requests'">
        <RegistrarDashboard 
          v-if="(userRole === 'registrar' || activeModule === 'registrar-dashboard' || activeModule === 'info-requests') && rbacService.canAccessModule(userRole, 'registrar-dashboard')"
          :registrarName="userName"
          :registrarEmail="currentStudentEmail"
          :activeView="activeModule"
        />
      </div>
      
      <StudentAffairDashboard 
        v-if="activeModule === 'studentaffair-dashboard' && rbacService.canAccessModule(userRole, 'studentaffair-dashboard')"
        :studentAffairName="userName"
        :studentAffairEmail="currentStudentEmail"
      />

      <ActivityLogs
        v-if="activeModule === 'activity-logs' && rbacService.canAccessModule(userRole, 'activity-logs')"
        @navigate="handleAuditNavigate"
      />
    </AdminLayout>
  </div>

  <template v-else>
    <div class="st-root" style="height: var(--app-h, 100vh);">
      <!-- Mobile Overlay -->
      <div
        v-if="isMobileMenuOpen"
        @click="isMobileMenuOpen = false"
        @touchstart="isMobileMenuOpen = false"
        class="st-overlay md:hidden"
      ></div>

      <!-- Sidebar matching AdminLayout & LandingPage -->
      <aside
        :class="[
          'app-sidebar st-sidebar fixed top-0 left-0 z-50 w-[240px] flex-shrink-0 flex flex-col overflow-hidden transition-transform duration-300 ease-in-out',
          isMobileMenuOpen ? 'translate-x-0' : 'mobile-sidebar-hide md:translate-x-0'
        ]"
        style="height: var(--app-h, 100vh);"
      >
        <div class="st-sidebar-head">
          <div class="st-brand">
            <img :src="mmaLogo" alt="MMA Logo" class="st-brand-logo" />
            <div class="st-brand-text">
              <h1>Mindanao Mission Academy</h1>
              <span>CeSA Student Portal</span>
            </div>
          </div>
        </div>

        <nav class="st-nav [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]" aria-label="Student Navigation">
          <ul class="st-nav-list">
            <li v-for="item in getNavigationItems()" :key="item.id">
              <button
                type="button"
                @click="setActiveModule(item.id); isMobileMenuOpen = false"
                :class="['st-nav-btn', { 'st-nav-btn--active': activeModule === item.id }]"
              >
                <component :is="item.icon" class="st-nav-ico" aria-hidden="true" />
                <span class="st-nav-label">{{ item.label }}</span>

                <span
                  v-if="item.id === 'pre-election' && hasPendingPresidentApprovals"
                  title="Applications awaiting your approval in your party"
                  class="st-nav-dot"
                ></span>
              </button>
            </li>
          </ul>
        </nav>

        <div class="st-account-wrap">
          <button
            type="button"
            @click="setActiveModule('profile'); isMobileMenuOpen = false"
            :class="['st-account-btn', { 'st-account-btn--active': activeModule === 'profile' }]"
          >
            <div class="st-account-avatar">
              <img v-if="currentStudentPhoto" :src="currentStudentPhoto" alt="Photo" />
              <User v-else aria-hidden="true" />
            </div>
            <div class="st-account-info">
              <p class="st-account-name">{{ userName }}</p>
              <p class="st-account-role">Student</p>
            </div>
          </button>
        </div>
      </aside>

      <!-- Main Content -->
      <div class="st-main-col desktop-content-margin">
        <!-- Top Bar matching LandingPage Header & AdminLayout -->
        <header class="app-topbar st-topbar">
          <!-- Left: Mobile Menu + Dynamic Module Header -->
          <div class="topbar-left st-topbar-left">
            <button
              type="button"
              @click="isMobileMenuOpen = true"
              class="topbar-menu-btn hide-on-desktop st-menu-btn"
              aria-label="Open navigation menu"
            >
              <Menu aria-hidden="true" />
            </button>
            <div class="st-title-block">
              <h1 class="topbar-title st-topbar-title">
                {{ currentStudentHeaderInfo.title }}
              </h1>
              <p class="topbar-subtitle st-topbar-subtitle">
                {{ currentStudentHeaderInfo.subtitle }}
              </p>
            </div>
          </div>

          <!-- Right: Phase Indicator, Notification Bell & Logout -->
          <div class="topbar-actions st-topbar-actions">
            <span
              :class="[
                'phase-indicator-badge st-phase',
                getStudentPhaseColor()
              ]"
            >
              <i aria-hidden="true"></i>
              <span>{{ electionPhase }}</span>
            </span>

            <!-- Student Notifications Bell -->
            <div class="st-notif-wrap" ref="studentNotifDropdownRef">
              <button
                type="button"
                @click="showStudentNotifications = !showStudentNotifications"
                class="topbar-bell st-bell"
                :aria-expanded="showStudentNotifications"
                :aria-label="`${unreadStudentNotifCount} unread notification${unreadStudentNotifCount !== 1 ? 's' : ''}`"
                :title="`${unreadStudentNotifCount} unread notification${unreadStudentNotifCount !== 1 ? 's' : ''}`"
              >
                <Bell aria-hidden="true" />
                <span
                  v-if="unreadStudentNotifCount > 0"
                  class="topbar-bell-count st-bell-count"
                >{{ unreadStudentNotifCount }}</span>
              </button>

              <!-- Notifications Dropdown (LandingPage Ballot / Card Aesthetic) -->
              <Transition name="st-notif-pop">
                <div
                  v-if="showStudentNotifications"
                  class="notif-dropdown st-notif-panel"
                  role="dialog"
                  aria-label="Notifications"
                >
                  <div class="st-notif-head">
                    <div class="st-notif-head-left">
                      <span class="st-notif-head-ico" aria-hidden="true">
                        <Bell />
                      </span>
                      <div class="min-w-0">
                        <div class="st-notif-head-title-row">
                          <h3>Notifications</h3>
                          <span class="st-notif-new-pill">
                            {{ unreadStudentNotifCount > 0 ? `${unreadStudentNotifCount} new` : 'Up to date' }}
                          </span>
                        </div>
                        <p class="st-notif-head-sub">Election updates &amp; personal alerts</p>
                      </div>
                    </div>
                    <div class="st-notif-head-actions">
                      <button
                        v-if="unreadStudentNotifCount > 0"
                        type="button"
                        @click="handleMarkAllStudentNotifsRead"
                        class="st-notif-mark-all"
                      >
                        Mark all read
                      </button>
                      <button
                        type="button"
                        @click="showStudentNotifications = false"
                        aria-label="Close notifications"
                        class="st-notif-close"
                      >
                        <X aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div class="st-notif-body">
                    <div v-if="studentNotifications.length === 0" class="st-notif-empty">
                      <span class="st-notif-empty-badge" aria-hidden="true">
                        <Bell />
                      </span>
                      <p class="st-notif-empty-title">All caught up</p>
                      <p class="st-notif-empty-sub">No notifications right now.</p>
                    </div>

                    <div
                      v-for="notif in studentNotifications"
                      :key="notif.id"
                      :class="[
                        'st-notif-card group',
                        !notif.read ? 'st-notif-card--unread' : 'st-notif-card--read'
                      ]"
                    >
                      <div
                        :class="[
                          'st-notif-avatar',
                          !notif.read ? 'st-notif-avatar--unread' : 'st-notif-avatar--read'
                        ]"
                      >
                        <GraduationCap v-if="notif.from === 'Recommendation' || (notif.title || '').includes('Recommendation')" aria-hidden="true" />
                        <Bell v-else aria-hidden="true" />
                      </div>

                      <div class="st-notif-content">
                        <div class="st-notif-title-row">
                          <div class="st-notif-title-wrap">
                            <span v-if="!notif.read" class="st-unread-dot" aria-hidden="true"></span>
                            <p class="st-notif-title">{{ notif.title }}</p>
                          </div>
                          <button
                            type="button"
                            @click.stop="handleDismissStudentNotif(notif.id)"
                            class="st-notif-dismiss"
                            title="Dismiss"
                            aria-label="Dismiss notification"
                          >
                            <X aria-hidden="true" />
                          </button>
                        </div>
                        <p class="st-notif-msg">{{ notif.message }}</p>

                        <div class="st-notif-foot">
                          <span class="st-notif-time">
                            {{ new Date(notif.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) }}
                          </span>

                          <button
                            v-if="!notif.read"
                            type="button"
                            @click.stop="handleMarkStudentNotifRead(notif.id)"
                            class="st-notif-read-btn"
                          >
                            Mark read
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div v-if="studentNotifications.length > 0" class="st-notif-footer">
                    <span class="st-notif-total">
                      {{ studentNotifications.length }} total notification{{ studentNotifications.length !== 1 ? 's' : '' }}
                    </span>
                    <button
                      v-if="studentNotifications.some(n => n.read)"
                      type="button"
                      @click="handleClearReadStudentNotifs"
                      class="st-notif-clear-btn"
                    >
                      Clear read
                    </button>
                  </div>
                </div>
              </Transition>
            </div>

            <button
              type="button"
              @click="handleLogout"
              class="topbar-logout st-logout-btn"
              title="Logout"
              aria-label="Logout"
            >
              <LogOut aria-hidden="true" />
              <span class="topbar-logout-label">Logout</span>
            </button>
          </div>
        </header>

        <!-- Content Area -->
        <main class="st-main">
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
          
          <div
            v-if="activeModule === 'post-election' && electionPhase !== 'Result'"
            class="min-h-full p-6 sm:p-10 flex items-center justify-center"
            style="background: radial-gradient(900px 420px at 88% 0%, rgba(214, 230, 255, 0.72) 0%, transparent 65%), linear-gradient(180deg, rgba(238, 244, 255, 0.78), rgba(255, 255, 255, 0.65));"
          >
            <div class="max-w-lg w-full bg-white rounded-[22px] shadow-sm p-8 sm:p-10 text-center border border-[#d5deee]">
              <div class="w-16 h-16 bg-[#f5b700] rounded-2xl flex items-center justify-center mx-auto mb-5 text-[#1a1300]">
                <Trophy class="w-8 h-8" />
              </div>
              <h2 class="text-[#0f1b3d] text-xl font-bold mb-2">Results Not Available Yet</h2>
              <p class="text-[#475569] text-sm mb-6 leading-relaxed">
                Election results will be available after the voting process ends and the Post-Election phase begins.
              </p>
              <button
                @click="setActiveModule('home')"
                class="px-6 py-2.5 bg-[#1d4ed8] hover:bg-[#1741b8] text-white text-sm font-semibold rounded-full transition-colors cursor-pointer"
              >
                Return to Home
              </button>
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
.st-root {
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
  display: flex;
  overflow: hidden;
  font-family: var(--body);
  color: var(--fg);
  background: #f8fafc;
}

.st-overlay {
  position: fixed;
  inset: 0;
  background: rgba(15, 27, 61, 0.45);
  backdrop-filter: blur(2px);
  z-index: 40;
  cursor: pointer;
}

/* Sidebar matching LandingPage */
.st-sidebar {
  background: #ffffff;
  border-right: 1px solid var(--line);
  box-shadow: 4px 0 24px rgba(15, 27, 61, 0.05);
}

.st-sidebar-head {
  height: 76px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  padding: 0 16px;
  background: rgba(255, 255, 255, 0.96);
  border-bottom: 3px solid var(--gold);
}

.st-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}

.st-brand-logo {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  object-fit: cover;
  flex: none;
}

.st-brand-text {
  min-width: 0;
}

.st-brand-text h1 {
  margin: 0;
  font-family: var(--head);
  font-size: 0.9rem;
  font-weight: 700;
  line-height: 1.18;
  color: var(--fg);
}

.st-brand-text span {
  display: block;
  margin-top: 1px;
  font-size: 0.72rem;
  color: var(--muted);
}

/* Sidebar Nav */
.st-nav {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 10px;
}

.st-nav-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.st-nav-btn {
  position: relative;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  border-radius: 12px;
  border: 0;
  background: transparent;
  color: #334155;
  font-family: var(--body);
  font-size: 0.86rem;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
}

.st-nav-btn:hover {
  background: var(--soft);
  color: var(--brand);
}

.st-nav-btn--active {
  background: var(--brand);
  color: #ffffff;
  box-shadow: 0 6px 16px rgba(29, 78, 216, 0.24);
}

.st-nav-btn--active:hover {
  background: var(--brand-h);
  color: #ffffff;
}

.st-nav-ico {
  width: 17px;
  height: 17px;
  flex: none;
}

.st-nav-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.st-nav-dot {
  margin-left: auto;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #dc2626;
  box-shadow: 0 0 0 3px rgba(220, 38, 38, 0.22);
  flex: none;
}

/* Sidebar Bottom Account Card */
.st-account-wrap {
  padding: 12px;
  border-top: 1px solid var(--line);
  flex-shrink: 0;
  background: #ffffff;
}

.st-account-btn {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 10px;
  border-radius: 14px;
  background: var(--soft);
  border: 1px solid #c7d9f8;
  color: var(--fg);
  text-align: left;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}

.st-account-btn:hover {
  background: #e0ecff;
  border-color: var(--brand);
}

.st-account-btn--active {
  background: var(--brand);
  border-color: var(--brand);
  color: #ffffff;
  box-shadow: 0 6px 16px rgba(29, 78, 216, 0.24);
}

.st-account-btn--active:hover {
  background: var(--brand-h);
  border-color: var(--brand-h);
}

.st-account-avatar {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: var(--brand);
  color: #ffffff;
  display: grid;
  place-items: center;
  overflow: hidden;
  flex: none;
}

.st-account-btn--active .st-account-avatar {
  background: rgba(255, 255, 255, 0.22);
}

.st-account-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.st-account-avatar svg {
  width: 17px;
  height: 17px;
}

.st-account-info {
  min-width: 0;
  flex: 1;
}

.st-account-name {
  margin: 0;
  font-family: var(--head);
  font-size: 0.84rem;
  font-weight: 700;
  color: var(--fg);
  line-height: 1.2;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.st-account-role {
  margin: 1px 0 0;
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--brand);
  line-height: 1.2;
}

.st-account-btn--active .st-account-name,
.st-account-btn--active .st-account-role {
  color: #ffffff;
}

/* Main Content Area & Top Bar matching LandingPage Header */
.st-main-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow-x: hidden;
}

.st-topbar {
  position: sticky;
  top: 0;
  z-index: 30;
  height: 76px;
  flex-shrink: 0;
  background: rgba(255, 255, 255, 0.94);
  backdrop-filter: blur(8px);
  border-bottom: 3px solid var(--gold);
  box-shadow: 0 4px 18px rgba(15, 27, 61, 0.06);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
  gap: 12px;
}

.st-topbar-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  flex: 1;
}

.st-menu-btn {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: #ffffff;
  color: var(--brand);
  display: grid;
  place-items: center;
  flex: none;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease;
}

.st-menu-btn:hover {
  background: var(--soft);
  border-color: var(--brand);
}

.st-menu-btn svg {
  width: 20px;
  height: 20px;
}

.st-title-block {
  min-width: 0;
}

.st-topbar-title {
  margin: 0;
  font-family: var(--head);
  font-size: 1.15rem;
  font-weight: 700;
  letter-spacing: -0.015em;
  line-height: 1.2;
  color: #0b2a8a;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.st-topbar-subtitle {
  margin: 2px 0 0;
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--muted);
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.st-topbar-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

/* Phase Pill matching LandingPage .eyebrow */
.phase-indicator-badge.st-phase {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 5px 13px;
  border-radius: 999px;
  border: 1px solid;
  font-size: 0.78rem;
  font-weight: 700;
  line-height: 1.2;
  white-space: nowrap;
  flex-shrink: 0;
  user-select: none;
}

.st-phase i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: none;
}

.st-phase--filing { background: #eef4ff; border-color: #c7d9f8; color: #1d4ed8; }
.st-phase--filing i { background: #f5b700; }
.st-phase--voting { background: #dcfce7; border-color: #86efac; color: #15803d; }
.st-phase--voting i { background: #16a34a; }
.st-phase--result { background: #fef3c7; border-color: #fde68a; color: #92400e; }
.st-phase--result i { background: #f5b700; }
.st-phase--between { background: #fffbeb; border-color: #fde68a; color: #b45309; }
.st-phase--between i { background: #d97706; }
.st-phase--idle { background: #f1f5f9; border-color: #d5deee; color: #475569; }
.st-phase--idle i { background: #94a3b8; }
.st-phase--ended { background: #fef2f2; border-color: #fecaca; color: #b91c1c; }
.st-phase--ended i { background: #dc2626; }

/* Notification Bell */
.st-notif-wrap {
  position: relative;
}

.st-bell {
  position: relative;
  width: 42px;
  height: 42px;
  border-radius: 999px;
  background: var(--soft);
  border: 1px solid #c7d9f8;
  color: var(--brand);
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease;
}

.st-bell:hover {
  background: #dce8ff;
  border-color: var(--brand);
}

.st-bell svg {
  width: 20px;
  height: 20px;
}

.st-bell-count {
  position: absolute;
  top: -3px;
  right: -3px;
  min-width: 19px;
  height: 19px;
  padding: 0 5px;
  border-radius: 999px;
  background: #dc2626;
  color: #ffffff;
  font-size: 0.68rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  display: grid;
  place-items: center;
  border: 2px solid #ffffff;
}

/* Notifications Dropdown Panel — matches LandingPage .ballot & .card */
.st-notif-panel {
  position: absolute;
  top: 54px;
  right: 0;
  background: #ffffff;
  border: 1.5px solid #c7d9f8;
  border-radius: 24px;
  box-shadow: 0 24px 60px rgba(29, 78, 216, 0.16);
  z-index: 50;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.st-notif-pop-enter-active,
.st-notif-pop-leave-active {
  transition: opacity 0.18s cubic-bezier(0.2, 0.7, 0.2, 1), transform 0.18s cubic-bezier(0.2, 0.7, 0.2, 1);
  transform-origin: top right;
}

.st-notif-pop-enter-from,
.st-notif-pop-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.98);
}

.st-notif-head {
  background: linear-gradient(180deg, #eef4ff 0%, #f6f9ff 100%);
  border-bottom: 1px solid var(--line);
  padding: 14px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.st-notif-head-left {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
  flex: 1;
}

.st-notif-head-ico {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  background: var(--gold);
  color: #1a1300;
  display: grid;
  place-items: center;
  flex: none;
  box-shadow: 0 4px 12px rgba(245, 183, 0, 0.26);
}

.st-notif-head-ico svg {
  width: 18px;
  height: 18px;
}

.st-notif-head-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.st-notif-head h3 {
  margin: 0;
  font-family: var(--head);
  font-size: 1rem;
  font-weight: 700;
  letter-spacing: -0.015em;
  color: #0b2a8a;
  line-height: 1.15;
}

.st-notif-new-pill {
  padding: 2px 9px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid #c7d9f8;
  color: var(--brand);
  font-size: 0.7rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.st-notif-head-sub {
  margin: 2px 0 0;
  font-size: 0.73rem;
  color: var(--muted);
  line-height: 1.25;
}

.st-notif-head-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
}

.st-notif-mark-all {
  border: 1px solid #c7d9f8;
  background: #ffffff;
  border-radius: 999px;
  padding: 4px 10px;
  color: var(--brand);
  font-size: 0.72rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease;
}

.st-notif-mark-all:hover {
  background: var(--soft);
  border-color: var(--brand);
}

.st-notif-close {
  width: 32px;
  height: 32px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: #ffffff;
  color: var(--muted);
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}

.st-notif-close:hover {
  background: var(--soft);
  border-color: #93c5fd;
  color: var(--brand);
}

.st-notif-close:focus-visible {
  outline: 2.5px solid var(--brand);
  outline-offset: 2px;
}

.st-notif-close svg {
  width: 15px;
  height: 15px;
}

.st-notif-body {
  padding: 14px;
  max-height: min(62vh, 480px);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: #ffffff;
  scrollbar-width: thin;
  scrollbar-color: #c7d9f8 transparent;
}

.st-notif-body::-webkit-scrollbar {
  width: 6px;
}

.st-notif-body::-webkit-scrollbar-thumb {
  background: #c7d9f8;
  border-radius: 999px;
}

.st-notif-empty {
  text-align: center;
  padding: 28px 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.st-notif-empty-badge {
  width: 48px;
  height: 48px;
  border-radius: 14px;
  background: var(--soft);
  border: 1px solid #c7d9f8;
  color: var(--brand);
  display: grid;
  place-items: center;
  margin-bottom: 4px;
}

.st-notif-empty-badge svg {
  width: 22px;
  height: 22px;
}

.st-notif-empty-title {
  margin: 0;
  font-family: var(--head);
  font-size: 0.94rem;
  font-weight: 700;
  color: var(--fg);
}

.st-notif-empty-sub {
  margin: 0;
  font-size: 0.78rem;
  color: var(--muted);
}

.st-notif-card {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 13px 14px;
  border-radius: 16px;
  border: 1.5px solid;
  transition: transform 0.2s cubic-bezier(0.2, 0.7, 0.2, 1), background-color 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}

.st-notif-card--unread {
  background: var(--soft);
  border-color: #93c5fd;
}

.st-notif-card--unread:hover {
  background: #e4eeff;
  border-color: var(--brand);
}

.st-notif-card--read {
  background: #ffffff;
  border-color: var(--line);
}

.st-notif-card--read:hover {
  background: #f8fbff;
  border-color: #c7d9f8;
}

.st-notif-avatar {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  flex: none;
}

.st-notif-avatar svg {
  width: 17px;
  height: 17px;
}

.st-notif-avatar--unread {
  background: var(--gold);
  color: #1a1300;
}

.st-notif-avatar--read {
  background: var(--soft);
  color: var(--brand);
}

.st-notif-content {
  min-width: 0;
  flex: 1;
}

.st-notif-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.st-notif-title-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.st-unread-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--brand);
  flex: none;
}

.st-notif-title {
  margin: 0;
  font-family: var(--head);
  font-size: 0.88rem;
  font-weight: 700;
  color: var(--fg);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.st-notif-dismiss {
  width: 24px;
  height: 24px;
  border-radius: 999px;
  border: 0;
  background: transparent;
  color: #94a3b8;
  display: grid;
  place-items: center;
  opacity: 0;
  cursor: pointer;
  transition: opacity 0.15s ease, color 0.15s ease, background-color 0.15s ease;
}

.st-notif-card:hover .st-notif-dismiss,
.st-notif-dismiss:focus-visible {
  opacity: 1;
}

.st-notif-dismiss:hover {
  background: #fef2f2;
  color: #dc2626;
}

.st-notif-dismiss svg {
  width: 14px;
  height: 14px;
}

.st-notif-msg {
  margin: 3px 0 0;
  font-size: 0.79rem;
  color: var(--muted);
  line-height: 1.45;
}

.st-notif-foot {
  margin-top: 8px;
  padding-top: 7px;
  border-top: 1px solid rgba(213, 222, 238, 0.75);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.st-notif-time {
  font-size: 0.7rem;
  font-weight: 600;
  color: #64748b;
  font-variant-numeric: tabular-nums;
}

.st-notif-read-btn {
  border: 1px solid #c7d9f8;
  background: #ffffff;
  border-radius: 999px;
  padding: 2px 10px;
  font-size: 0.7rem;
  font-weight: 700;
  color: var(--brand);
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.st-notif-read-btn:hover {
  background: var(--brand);
  border-color: var(--brand);
  color: #ffffff;
}

.st-notif-footer {
  padding: 11px 16px;
  background: linear-gradient(180deg, #f8fafc 0%, #eef4ff 100%);
  border-top: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.76rem;
}

.st-notif-total {
  color: var(--muted);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.st-notif-clear-btn {
  border: 1px solid #fecaca;
  background: #ffffff;
  border-radius: 999px;
  padding: 3px 10px;
  color: #dc2626;
  font-size: 0.72rem;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.st-notif-clear-btn:hover {
  background: #fef2f2;
}

/* Logout Pill Button */
.st-logout-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 40px;
  padding: 0 16px;
  border-radius: 999px;
  border: 1.5px solid var(--line);
  background: #ffffff;
  color: var(--fg);
  font-family: var(--body);
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}

.st-logout-btn:hover {
  background: #fef2f2;
  border-color: #fecaca;
  color: #dc2626;
}

.st-logout-btn svg {
  width: 15px;
  height: 15px;
  flex: none;
}

.st-main {
  flex: 1;
  overflow: auto;
}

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
  .st-topbar {
    padding: 0 28px;
  }
}
</style>
