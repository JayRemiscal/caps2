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

watch([currentStudentId, userRole], () => {
  if (currentStudentId.value && userRole.value === 'voter') {
    loadStudentNotifications();
  }
}, { immediate: true });

onMounted(() => {
  window.addEventListener('notificationsUpdated', loadStudentNotifications);
  window.addEventListener('recommendationsUpdated', loadStudentNotifications);
  document.addEventListener('mousedown', handleStudentNotifClickOutside);
});

onUnmounted(() => {
  window.removeEventListener('notificationsUpdated', loadStudentNotifications);
  window.removeEventListener('recommendationsUpdated', loadStudentNotifications);
  document.removeEventListener('mousedown', handleStudentNotifClickOutside);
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
            @click="handleOpenRegistrarRequests"
            class="relative p-3 hover:bg-gray-100 rounded-full transition-colors cursor-pointer"
            :title="`${registrarPendingCount} pending notification${registrarPendingCount !== 1 ? 's' : ''}`"
          >
            <Bell class="w-6 h-6 text-[#003399]" />
            <span
              v-if="registrarPendingCount > 0"
              class="absolute top-1 right-1 flex items-center justify-center w-5 h-5 bg-red-500 text-white text-xs font-bold rounded-full border-2 border-white pointer-events-none"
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
        class="fixed inset-0 bg-black/50 z-40 md:hidden cursor-pointer"
      ></div>

      <!-- Sidebar -->
      <aside :class="[
        'app-sidebar fixed top-0 left-0 z-50 w-[240px] flex-shrink-0 bg-gradient-to-b from-[#003399] to-[#0044CC] border-r-4 border-[#FFCC33] flex flex-col shadow-2xl overflow-hidden transition-transform duration-300 ease-in-out',
        isMobileMenuOpen ? 'translate-x-0' : 'mobile-sidebar-hide md:translate-x-0'
      ]" style="height: var(--app-h, 100vh);">
        <div class="h-20 flex items-center justify-between border-b-4 border-[#FFCC33] pl-3.5 pr-2 bg-white/10 flex-shrink-0 gap-2" style="padding-left: 14px; padding-right: 8px;">
          <div class="flex items-center gap-2 min-w-0 flex-1">
            <img src="./assets/logo.png" alt="MMA Logo" class="w-7.5 h-7.5 object-contain drop-shadow-md flex-shrink-0" style="width: 30px; height: 30px;" />
            <h1 class="text-white font-bold text-sm leading-tight tracking-tight flex-1" style="font-size: 14px; line-height: 1.25;">Mindanao Mission Academy</h1>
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
            <div 
              class="w-8 h-8 rounded-full overflow-hidden flex-shrink-0 border"
              :class="activeModule === 'profile' ? 'border-[#003399]/20' : 'border-white/30'"
            >
              <img v-if="currentStudentPhoto" :src="currentStudentPhoto" alt="Photo" class="w-full h-full object-cover" />
              <div 
                v-else 
                class="w-full h-full flex items-center justify-center"
                :class="activeModule === 'profile' ? 'bg-[#003399]/10 text-[#003399]' : 'bg-white/20 text-white'"
              >
                <User class="w-4 h-4" />
              </div>
            </div>
            <div class="flex-1 text-left min-w-0">
              <p class="text-sm font-semibold leading-tight truncate">{{ userName }}</p>
              <p 
                class="text-[11px] leading-tight font-medium"
                :class="activeModule === 'profile' ? 'text-[#003399]/70' : 'text-white/70'"
              >
                Student
              </p>
            </div>
          </button>
        </div>
      </aside>

      <!-- Main Content -->
      <div class="flex-1 flex flex-col min-w-0 desktop-content-margin overflow-x-hidden">
        <!-- Top Bar (Mirrors AdminLayout design exactly) -->
        <header class="app-topbar sticky top-0 z-30 h-20 bg-white border-b-4 border-[#FFCC33] shadow-md flex items-center justify-between px-4 md:px-8 flex-shrink-0">
          <!-- Left: Mobile Menu + Dynamic Module Header in Top Bar -->
          <div class="topbar-left flex items-center gap-3 min-w-0 flex-1">
            <button 
              @click="isMobileMenuOpen = true" 
              class="topbar-menu-btn hide-on-desktop p-2 -ml-2 text-[#003399] hover:bg-gray-100 rounded-lg transition-colors flex-shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu class="w-6 h-6" />
            </button>
            <div class="min-w-0">
              <h1 class="topbar-title text-[#003399] text-base sm:text-lg md:text-xl font-bold leading-tight truncate">
                {{ currentStudentHeaderInfo.title }}
              </h1>
              <p class="topbar-subtitle text-gray-500 font-medium text-xs sm:text-sm mt-0.5 leading-snug truncate">
                {{ currentStudentHeaderInfo.subtitle }}
              </p>
            </div>
          </div>
          
          <!-- Right: Phase Indicator, Notification Bell & Logout Actions (matching Admin exactly) -->
          <div class="topbar-actions flex items-center gap-2 sm:gap-3 flex-shrink-0 shrink-0 ml-3">
            <span 
              :class="[
                'phase-indicator-badge inline-flex items-center justify-center rounded-full font-semibold whitespace-nowrap shrink-0 select-none shadow-xs',
                getStudentPhaseColor()
              ]"
            >
              {{ electionPhase }}
            </span>

            <!-- Student Notifications Bell (mirrors Admin) -->
            <div class="relative" ref="studentNotifDropdownRef">
              <button
                @click="showStudentNotifications = !showStudentNotifications"
                class="topbar-bell relative p-2.5 sm:p-3 hover:bg-gray-100 rounded-full transition-colors cursor-pointer"
                :title="`${unreadStudentNotifCount} unread notification${unreadStudentNotifCount !== 1 ? 's' : ''}`"
              >
                <Bell class="w-5 h-5 sm:w-6 sm:h-6 text-[#003399]" />
                <span
                  v-if="unreadStudentNotifCount > 0"
                  class="topbar-bell-count absolute top-1 right-1 flex items-center justify-center w-5 h-5 bg-red-500 text-white text-xs font-bold rounded-full border-2 border-white animate-pulse"
                >{{ unreadStudentNotifCount }}</span>
              </button>

              <!-- Notifications Dropdown -->
              <div 
                v-if="showStudentNotifications" 
                class="notif-dropdown absolute top-12 right-0 bg-white rounded-2xl shadow-2xl border border-gray-200 z-50 overflow-hidden flex flex-col"
              >
                <!-- Header -->
                <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] px-4 py-3 flex justify-between items-center text-white">
                  <div class="flex items-center gap-2">
                    <Bell class="w-4 h-4 text-[#FFCC33]" />
                    <h3 class="font-bold text-sm">Notifications</h3>
                    <span v-if="unreadStudentNotifCount > 0" class="text-[11px] bg-white/20 px-2 py-0.5 rounded-full font-semibold">
                      {{ unreadStudentNotifCount }} new
                    </span>
                  </div>
                  <div class="flex items-center gap-2">
                    <button
                      v-if="unreadStudentNotifCount > 0"
                      @click="handleMarkAllStudentNotifsRead"
                      class="text-xs hover:underline text-white/90 font-medium cursor-pointer"
                    >
                      Mark all read
                    </button>
                    <button @click="showStudentNotifications = false" class="text-white/80 hover:text-white p-1 cursor-pointer">
                      <X class="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <!-- Notification Items List -->
                <div class="p-3 max-h-[60vh] overflow-y-auto space-y-2.5">
                  <div v-if="studentNotifications.length === 0" class="text-center py-10 text-gray-400">
                    <Bell class="w-10 h-10 mx-auto mb-2 opacity-30 text-[#003399]" />
                    <p class="text-sm font-medium text-gray-600">All caught up!</p>
                    <p class="text-xs text-gray-400 mt-0.5">No notifications right now.</p>
                  </div>

                  <div
                    v-for="notif in studentNotifications"
                    :key="notif.id"
                    :class="[
                      'flex items-start gap-3 p-3 border rounded-xl relative overflow-hidden group transition-all',
                      !notif.read ? 'bg-blue-50/70 border-blue-200' : 'bg-white border-gray-200 hover:bg-gray-50'
                    ]"
                  >
                    <!-- Left Accent Strip -->
                    <div 
                      class="absolute left-0 top-0 bottom-0 w-1" 
                      :class="!notif.read ? 'bg-[#003399]' : 'bg-transparent'"
                    ></div>

                    <!-- Icon Avatar -->
                    <div 
                      class="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
                      :class="!notif.read ? 'bg-blue-100 text-[#003399]' : 'bg-gray-100 text-gray-500'"
                    >
                      <GraduationCap v-if="notif.from === 'Recommendation' || (notif.title || '').includes('Recommendation')" class="w-4 h-4" />
                      <Bell v-else class="w-4 h-4" />
                    </div>

                    <!-- Content -->
                    <div class="flex-1 min-w-0">
                      <div class="flex items-center justify-between gap-2">
                        <p class="text-sm font-bold text-gray-800 truncate">{{ notif.title }}</p>
                        <button
                          @click.stop="handleDismissStudentNotif(notif.id)"
                          class="opacity-0 group-hover:opacity-100 p-1 text-gray-400 hover:text-red-500 transition-opacity rounded cursor-pointer"
                          title="Dismiss"
                        >
                          <X class="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p class="text-xs text-gray-600 mt-0.5 leading-snug break-words">{{ notif.message }}</p>
                      
                      <div class="flex items-center justify-between mt-2 pt-1 border-t border-gray-100">
                        <span class="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">
                          {{ new Date(notif.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) }}
                        </span>
                        
                        <button
                          v-if="!notif.read"
                          @click.stop="handleMarkStudentNotifRead(notif.id)"
                          class="text-[11px] text-[#003399] hover:underline font-bold cursor-pointer"
                        >
                          Mark read
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- Footer -->
                <div v-if="studentNotifications.length > 0" class="px-4 py-2.5 bg-gray-50 border-t border-gray-100 flex items-center justify-between text-xs">
                  <span class="text-gray-400 font-medium">
                    {{ studentNotifications.length }} total notification{{ studentNotifications.length !== 1 ? 's' : '' }}
                  </span>
                  <button
                    v-if="studentNotifications.some(n => n.read)"
                    @click="handleClearReadStudentNotifs"
                    class="text-red-500 hover:text-red-700 font-semibold cursor-pointer"
                  >
                    Clear read
                  </button>
                </div>
              </div>
            </div>

            <button
              @click="handleLogout"
              class="topbar-logout flex items-center justify-center gap-2 px-4 py-2 bg-white hover:bg-red-50 text-gray-700 hover:text-red-700 rounded-lg border-2 border-gray-300 hover:border-red-300 transition-all shadow-md font-semibold text-sm cursor-pointer"
              title="Logout"
              aria-label="Logout"
            >
              <LogOut class="w-4 h-4" />
              <span class="topbar-logout-label">Logout</span>
            </button>
          </div>
        </header>

        <!-- Content Area -->
        <main class="flex-1 overflow-auto">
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
.phase-indicator-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 72px;
  padding: 4px 16px;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.25rem;
  white-space: nowrap;
  flex-shrink: 0;
  user-select: none;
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
}
</style>
