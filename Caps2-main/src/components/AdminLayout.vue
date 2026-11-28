<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { authService } from '../services/authService';
import { compressImage } from '../utils/imageUtils';
import { rbacService } from '../services/rbacService';
import { 
  LayoutDashboard, 
  Settings, 
  List, 
  Users, 
  UserCheck, 
  BarChart3,
  User,
  LogOut,
  ClipboardList,
  X,
  Shield,
  Menu,
  Eye,
  EyeOff,
  Edit2,
  Lock,
  Activity,
  Bell,
  ChevronRight,
  ArrowLeft,
  Save,
  CheckCircle,
  Loader2,
  Upload,
  Camera,
  FileText,
  TrendingUp,
  Award,
  Trophy,
  GraduationCap,
  Vote,
  KeyRound,
  Key,
  Clock,
  Check
} from 'lucide-vue-next';
import BaseModal from './common/BaseModal.vue';
import { getAcademicYear } from '../utils/academicYear';

interface Props {
  activeModule: string;
  userName: string;
  userEmail?: string;
  userRole?: 'admin' | 'teacher' | 'principal' | 'registrar' | 'studentaffair';
  userId?: string; // sub_admins.id for non-admin roles
  userGradeLevel?: string;
  userSection?: string;
  userSubject?: string;
  organizationName?: string;
  electionPhase?: string;
}

const props = withDefaults(defineProps<Props>(), {
  userRole: 'admin',
  organizationName: 'Mindanao Mission Academy',
  electionPhase: 'No Active Election',
});

const emit = defineEmits<{
  moduleChange: [module: string];
  logout: [];
  nameUpdated: [newName: string];
}>();

const showUserMenu = ref(false);
const isMobileMenuOpen = ref(false);
const showNotificationsDropdown = ref(false);
const activeSettingsView = ref<'menu' | 'profile' | 'edit-profile' | 'change-password' | 'notifications' | 'notifications-list'>('menu');

// Local override for display name — updates immediately after save without waiting for prop cycle
const localDisplayName = ref('');
const displayName = computed(() => localDisplayName.value || props.userName);
// Keep in sync when parent userName prop changes (e.g. after re-login)
watch(() => props.userName, (newVal) => { localDisplayName.value = newVal; }, { immediate: true });

// Edit profile state
const editName = ref('');
const isSavingName = ref(false);

// Change password state
const currentPassword = ref('');
const newPassword = ref('');
const confirmPassword = ref('');
const showCurrentPw = ref(false);
const showNewPw = ref(false);
const showConfirmPw = ref(false);
const isSavingPassword = ref(false);

// Profile photo (stored in localStorage per email)
const profilePhoto = ref('');
const photoInput = ref<HTMLInputElement | null>(null);
const loadPhoto = () => {
  if (props.userEmail) {
    profilePhoto.value = localStorage.getItem(`profile_photo_${props.userEmail}`) ?? '';
  }
};
const handlePhotoChange = async (e: Event) => {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { alert('Photo must be under 5 MB'); return; }
  try {
    profilePhoto.value = await compressImage(file, 200, 0.75);
  } catch {
    alert('Failed to process image');
  }
};

import { candidateService } from '../services/candidateService';
import { studentService } from '../services/studentService';
import { notificationService } from '../services/notificationService';
import { emailService } from '../services/emailService';
import { supabase } from '../lib/supabase';

// Notification preferences — persisted in localStorage & Supabase database
const notificationPrefs = ref({
  system: localStorage.getItem('admin_notif_system') !== 'false',
  email: localStorage.getItem('admin_notif_email') !== 'false'
});
let prefsChannel: any = null;

// Password Management state
const subAdminsList = ref<any[]>([]);
const studentsList = ref<any[]>([]);
const isLoadingSubAdmins = ref(false);
const pwMgmtSearch = ref('');
const resetTarget = ref<{id: string; name: string; email: string; role?: string; type: 'subadmin' | 'student'} | null>(null);
const resetNewPassword = ref('');
const resetConfirmPassword = ref('');
const showResetPw = ref(false);
const isResetting = ref(false);

const targetDefaultPassword = computed(() => {
  if (!resetTarget.value) return 'password123';
  if (resetTarget.value.type === 'student') {
    return resetTarget.value.id;
  }
  return 'password123';
});

const filteredSubAdmins = computed(() => {
  const q = pwMgmtSearch.value.toLowerCase();
  if (isRegistrar.value) {
    return studentsList.value.filter(s =>
      s.fullName.toLowerCase().includes(q) ||
      s.studentId.toLowerCase().includes(q) ||
      (s.email || '').toLowerCase().includes(q)
    );
  }
  return subAdminsList.value.filter(s =>
    s.fullName.toLowerCase().includes(q) || s.email.toLowerCase().includes(q)
  );
});

const loadSubAdminsForReset = async () => {
  isLoadingSubAdmins.value = true;
  try {
    if (isRegistrar.value) {
      const students = await studentService.getAll(true);
      studentsList.value = students.filter(s => s.status === 'active');
    } else {
      subAdminsList.value = await authService.getAllSubAdmins(true);
    }
  } catch (e) {
    console.error('Failed to load accounts:', e);
  } finally {
    isLoadingSubAdmins.value = false;
  }
};

const handleForceReset = async () => {
  if (!resetTarget.value) return;
  const defaultPw = targetDefaultPassword.value;
  isResetting.value = true;
  try {
    if (resetTarget.value.type === 'student') {
      await authService.forceResetStudentPassword(resetTarget.value.id, defaultPw);

      // Notify student back via email and in-app notification
      try {
        if (resetTarget.value.email && resetTarget.value.email.includes('@')) {
          await emailService.sendPasswordResetConfirmationToStudent(
            resetTarget.value.name,
            resetTarget.value.id,
            resetTarget.value.email,
            defaultPw
          );
        }
        await notificationService.create({
          id: 'pwd-reset-' + Date.now(),
          recipientType: 'student',
          recipientId: resetTarget.value.id,
          title: 'Password Reset Completed',
          message: `Your password has been reset to default by the Registrar. Your temporary password is: ${defaultPw}. Please log in and update it in your profile if you wish.`,
          isRead: false,
          notificationType: 'password_reset_completed',
          relatedId: resetTarget.value.id,
        });
        await notificationService.markPasswordResetRequestsAsRead(resetTarget.value.id);
      } catch (notifErr) {
        console.warn('Failed to dispatch student reset notification:', notifErr);
      }
    } else {
      await authService.forceResetSubAdminPassword(resetTarget.value.id, defaultPw);

      // Notify sub-admin back via SES email and in-app notification
      try {
        const roleLabel = rbacService.getRoleLabel(resetTarget.value.role as any) || resetTarget.value.role || 'Sub-Admin';
        if (resetTarget.value.email && resetTarget.value.email.includes('@')) {
          await emailService.sendPasswordResetConfirmationToSubAdmin(
            resetTarget.value.name,
            roleLabel,
            resetTarget.value.email,
            defaultPw
          );
        }
        await notificationService.create({
          id: 'pwd-reset-subadmin-' + Date.now(),
          recipientType: 'admin',
          recipientId: resetTarget.value.id,
          title: 'Password Reset Completed',
          message: `Your account password has been reset to default by the System Administrator. Your temporary password is: ${defaultPw}. Please log in and update it in your profile if you wish.`,
          isRead: false,
          notificationType: 'password_reset_completed',
          relatedId: resetTarget.value.id,
        });
        await notificationService.markPasswordResetRequestsAsRead(resetTarget.value.id);
        if (resetTarget.value.email) {
          await notificationService.markPasswordResetRequestsAsRead(resetTarget.value.email);
        }
      } catch (notifErr) {
        console.warn('Failed to dispatch sub-admin reset notification:', notifErr);
      }
    }
    await loadAdminPasswordResets();
    alert(`✅ Password for "${resetTarget.value.name}" has been reset to default (${defaultPw})! An automated email notification has been dispatched to ${resetTarget.value.email || 'the user'}.`);
    resetTarget.value = null;
    resetNewPassword.value = '';
    resetConfirmPassword.value = '';
  } catch (e: any) {
    alert('❌ Failed to reset password: ' + (e.message || 'Unknown error'));
  } finally {
    isResetting.value = false;
  }
};

const toggleNotif = async (key: 'system' | 'email') => {
  notificationPrefs.value[key] = !notificationPrefs.value[key];
  await notificationService.setAdminPreferences({
    system: notificationPrefs.value.system,
    email: notificationPrefs.value.email
  });
};

// Check for pending candidacy applications
const pendingApps = ref<any[]>([]);
const lastSeenPhase = ref(localStorage.getItem('admin_last_seen_phase') || '');

let initialReadNotifs: string[] = [];
try {
  const stored = localStorage.getItem('admin_read_notifs');
  if (stored) {
    const parsed = JSON.parse(stored);
    if (Array.isArray(parsed)) {
      initialReadNotifs = parsed;
    }
  }
} catch(e) {
  console.error('Failed to parse admin_read_notifs', e);
}
const readNotifs = ref<string[]>(initialReadNotifs);

const markAsRead = (id: string) => {
  if (!id) return;
  if (!readNotifs.value.includes(id)) {
    readNotifs.value.push(id);
    localStorage.setItem('admin_read_notifs', JSON.stringify(readNotifs.value));
  }
};

let adminPollTimer: any = null;
const adminPasswordResetRequests = ref<any[]>([]);
const loadAdminPasswordResets = async () => {
  try {
    adminPasswordResetRequests.value = await notificationService.getSubAdminPasswordResetRequests();
  } catch {}
};

// Deduplicate and aggregate multiple reset requests from the same user
const uniqueAdminPasswordResetRequests = computed(() => {
  const map = new Map<string, any>();
  for (const req of adminPasswordResetRequests.value) {
    const key = req.relatedId || req.id;
    if (!map.has(key)) {
      map.set(key, { ...req, requestCount: 1 });
    } else {
      const existing = map.get(key);
      existing.requestCount += 1;
      if (!req.isRead) existing.isRead = false;
      if (new Date(req.createdAt).getTime() > new Date(existing.createdAt).getTime()) {
        existing.createdAt = req.createdAt;
        existing.message = req.message;
      }
    }
  }
  return Array.from(map.values());
});

interface AdminNotifItem {
  id: string;
  type: 'password_reset' | 'candidacy_application';
  timestamp: number;
  data: any;
}

// Unified, chronological feed sorted with the most recent notifications at the top
const allAdminNotifications = computed<AdminNotifItem[]>(() => {
  const items: AdminNotifItem[] = [];

  for (const pwReq of uniqueAdminPasswordResetRequests.value) {
    items.push({
      id: `pw_${pwReq.relatedId || pwReq.id}`,
      type: 'password_reset',
      timestamp: new Date(pwReq.createdAt || 0).getTime(),
      data: pwReq,
    });
  }

  for (const app of pendingApps.value) {
    items.push({
      id: `app_${app.id}`,
      type: 'candidacy_application',
      timestamp: new Date(app.submittedDate || 0).getTime(),
      data: app,
    });
  }

  return items.sort((a, b) => b.timestamp - a.timestamp);
});

const getSubAdminInfo = (req: any) => {
  const targetId = req.relatedId;
  const subAdmin = subAdminsList.value.find(
    s => s.id === targetId || s.email?.toLowerCase() === targetId?.toLowerCase()
  );
  if (subAdmin) {
    return {
      name: subAdmin.fullName,
      role: subAdmin.role,
      roleLabel: rbacService.getRoleLabel(subAdmin.role) || subAdmin.role,
      email: subAdmin.email,
      id: subAdmin.id
    };
  }

  // Fallback parsing from message
  let name = req.title || 'Sub-Admin';
  let role = 'Staff';
  let email = req.relatedId || '';
  if (req.message) {
    const match = req.message.match(/^([^(]+)\s*\(([^)]+)\)/);
    if (match) {
      name = match[1].trim();
      role = match[2].trim();
    }
  }
  return {
    name,
    role,
    roleLabel: role,
    email,
    id: req.relatedId
  };
};

const getRoleBadgeClass = (role?: string) => {
  switch (role?.toLowerCase()) {
    case 'principal':
      return 'bg-purple-100 text-purple-800 border-purple-200';
    case 'teacher':
      return 'bg-blue-100 text-blue-800 border-blue-200';
    case 'registrar':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case 'studentaffair':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    default:
      return 'bg-indigo-100 text-indigo-800 border-indigo-200';
  }
};

const promptResetSubAdmin = (req: any) => {
  showNotificationsDropdown.value = false;
  const info = getSubAdminInfo(req);
  resetTarget.value = {
    id: info.id,
    name: info.name,
    email: info.email,
    role: info.role,
    type: 'subadmin'
  };
  resetNewPassword.value = '';
  resetConfirmPassword.value = '';
  showResetPw.value = false;
};

const getCustomNotes = (req: any) => {
  if (!req?.message) return '';
  const quoteMatch = req.message.match(/"([^"]+)"/);
  if (quoteMatch && quoteMatch[1]) return quoteMatch[1].trim();
  const notesMatch = req.message.match(/notes?:\s*(.+)$/i);
  if (notesMatch && notesMatch[1]) return notesMatch[1].trim();
  if (req.message.includes('requested a password reset') && (req.message.includes('Please review') || req.message.includes('Registered email'))) {
    return '';
  }
  return req.message.trim();
};

const formatNotifDate = (dateStr?: string) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return 'Today';
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

// Single source of truth — badge only shows when count > 0
const unreadNotifCount = computed(() => {
  if (!notificationPrefs.value.system) return 0;
  let count = 0;
  if (props.electionPhase && props.electionPhase !== 'Election Not Started' && props.electionPhase !== lastSeenPhase.value) {
    count += 1;
  }
  count += pendingApps.value.filter(app => !readNotifs.value.includes(app.id)).length;
  count += uniqueAdminPasswordResetRequests.value.filter(r => !r.isRead).length;
  return count;
});

const hasUnreadNotifications = computed(() => unreadNotifCount.value > 0);

const toggleNotificationsMenu = () => {
  showNotificationsDropdown.value = !showNotificationsDropdown.value;
  if (showNotificationsDropdown.value) {
    checkPendingApplications();
    loadAdminPasswordResets();
    if (subAdminsList.value.length === 0) {
      loadSubAdminsForReset();
    }
    // Dismiss phase notification by marking current phase as seen
    if (props.electionPhase) {
      lastSeenPhase.value = props.electionPhase;
      localStorage.setItem('admin_last_seen_phase', props.electionPhase);
    }
    // Mark all pending apps as seen — mirrors student profile red-dot behavior
    // where opening the notification panel clears the unread indicator
    pendingApps.value.forEach(app => markAsRead(app.id));
  }
};

const checkPendingApplications = async () => {
  try {
    const apps = await candidateService.getAllApplications(true);
    // Include pending and recent applications sorted newest first
    pendingApps.value = apps
      .sort((a, b) => new Date(b.submittedDate || 0).getTime() - new Date(a.submittedDate || 0).getTime());
  } catch (e) {
    console.error('Failed to check pending applications:', e);
  }
};

// ── Viewport height fix (works on ALL devices incl. iOS Safari, Android, desktop-mode phones) ──
// CSS 100vh is unreliable on mobile — window.innerHeight is the only safe value.
const setAppHeight = () => {
  document.documentElement.style.setProperty('--app-h', `${window.innerHeight}px`);
};

const subAdminDetails = ref<any>(null);

const loadSubAdminDetails = async () => {
  if (props.userRole === 'teacher' || props.userId) {
    try {
      const admins = await authService.getAllSubAdmins();
      const me = admins.find(a => 
        (props.userId && a.id === props.userId) || 
        (props.userEmail && a.email?.toLowerCase().trim() === props.userEmail.toLowerCase().trim())
      );
      if (me) {
        subAdminDetails.value = me;
      }
    } catch (e) {
      console.warn('Could not load sub-admin details:', e);
    }
  }
};

onMounted(async () => {
  setAppHeight();
  window.addEventListener('resize', setAppHeight);
  window.addEventListener('orientationchange', setAppHeight);
  loadSubAdminDetails();

  // Load admin notification preferences from database across all devices
  try {
    const remotePrefs = await notificationService.getAdminPreferences();
    notificationPrefs.value = remotePrefs;
  } catch (err) {
    console.warn('Failed to load remote notification preferences:', err);
  }

  // Subscribe to realtime changes so all open devices stay in sync
  try {
    prefsChannel = supabase
      .channel('admin_prefs_sync')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: 'id=eq.admin_notification_preferences'
        },
        (payload: any) => {
          if (payload.new && payload.new.message) {
            try {
              const remotePrefs = JSON.parse(payload.new.message);
              notificationPrefs.value = {
                system: remotePrefs.system !== false,
                email: remotePrefs.email !== false,
              };
              localStorage.setItem('admin_notif_system', String(notificationPrefs.value.system));
              localStorage.setItem('admin_notif_email', String(notificationPrefs.value.email));
            } catch (e) {
              console.error('Failed to parse realtime preferences update:', e);
            }
          }
        }
      )
      .subscribe();
  } catch (chanErr) {
    console.warn('Failed to subscribe to preference updates:', chanErr);
  }

  if (isMainAdmin.value) {
    checkPendingApplications();
    loadAdminPasswordResets();
    loadSubAdminsForReset();
    window.addEventListener('partyApplicationsUpdated', checkPendingApplications);
    window.addEventListener('candidatesUpdated', checkPendingApplications);
    window.addEventListener('registrarPendingUpdated', loadAdminPasswordResets);

    // Auto-refresh applications and resets every 10 seconds for real-time notification badge
    adminPollTimer = setInterval(() => {
      checkPendingApplications();
      loadAdminPasswordResets();
    }, 10000);
  }
});

onUnmounted(() => {
  if (adminPollTimer) {
    clearInterval(adminPollTimer);
    adminPollTimer = null;
  }
  if (prefsChannel) {
    supabase.removeChannel(prefsChannel);
  }
  window.removeEventListener('resize', setAppHeight);
  window.removeEventListener('orientationchange', setAppHeight);
  window.removeEventListener('partyApplicationsUpdated', checkPendingApplications);
  window.removeEventListener('candidatesUpdated', checkPendingApplications);
  window.removeEventListener('registrarPendingUpdated', loadAdminPasswordResets);
});

const openSettings = () => {
  activeSettingsView.value = 'menu';
  loadPhoto();
  loadSubAdminDetails();
  showUserMenu.value = true;
};
const closeSettings = () => {
  showUserMenu.value = false;
  activeSettingsView.value = 'menu';
};
const goBack = () => { activeSettingsView.value = 'menu'; };

const isMainAdmin = computed(() => props.userRole === 'admin');
const isPrincipal = computed(() => props.userRole === 'principal');
const isTeacher = computed(() => props.userRole === 'teacher');
const isRegistrar = computed(() => props.userRole === 'registrar');
const isStudentAffair = computed(() => props.userRole === 'studentaffair');

const getRoleDisplayName = computed(() => rbacService.getRoleLabel(props.userRole));

const teacherPositionLabel = computed(() => {
  const teacher = subAdminDetails.value;
  const grade = props.userGradeLevel || teacher?.gradeLevel;
  const type = teacher?.teacherType || (grade ? 'adviser' : 'subject');
  if (type === 'adviser' || grade) {
    return 'Adviser';
  }
  return 'Subject Teacher';
});

const teacherSubject = computed(() => {
  if (teacherPositionLabel.value === 'Adviser') return '';
  return props.userSubject || subAdminDetails.value?.subjectField || '';
});

const teacherGrade = computed(() => {
  return props.userGradeLevel || subAdminDetails.value?.gradeLevel || '';
});

const teacherSectionName = computed(() => {
  return props.userSection || subAdminDetails.value?.section || '';
});

const phaseColor = computed(() => {
  switch (props.electionPhase) {
    case 'Filing of Candidacy':
      return 'bg-blue-500 text-white';
    case 'Voting':
      return 'bg-green-500 text-white';
    case 'Result':
      return 'bg-purple-500 text-white';
    case 'Election Not Started':
      return 'bg-gray-500 text-white';
    case 'Between Phases':
      return 'bg-amber-500 text-white';
    default:
      return 'bg-red-500 text-white';
  }
});

/** All possible admin sidebar items — filtered by RBAC at runtime. */
const ALL_MENU_ITEMS = [
  // Role-specific dashboards — appear first for their respective roles
  { id: 'teacher-dashboard',        label: 'Dashboard',             icon: LayoutDashboard },
  { id: 'registrar-dashboard',      label: 'Dashboard',             icon: LayoutDashboard },
  { id: 'info-requests',            label: 'Info Requests',         icon: FileText },
  { id: 'studentaffair-dashboard',  label: 'Dashboard',             icon: LayoutDashboard },
  { id: 'core-header',              label: 'CORE',        isHeader: true },
  { id: 'dashboard',                label: 'Dashboard',            icon: LayoutDashboard },
  { id: 'election',                 label: 'Election Setup',        icon: Settings },
  { id: 'positions',                label: 'Positions',             icon: List },
  { id: 'candidate-management',     label: 'Candidates',            icon: Users },
  { id: 'student-management',       label: 'Students',              icon: UserCheck },
  { id: 'management-header',        label: 'MANAGEMENT', isHeader: true },
  { id: 'sub-admin-management',     label: 'Sub-Admins',            icon: Shield },
  { id: 'password-management',      label: 'Passwords',             icon: Lock },
  { id: 'monitoring-header',        label: 'MONITORING', isHeader: true },
  { id: 'monitoring',               label: 'Live Dashboard',        icon: BarChart3 },
  { id: 'post-election',            label: 'Results',               icon: BarChart3 },
];

const menuItems = computed(() => {
  const role = props.userRole;
  const filtered: typeof ALL_MENU_ITEMS = [];
  let lastWasHeader = false;

  for (const item of ALL_MENU_ITEMS) {
    if (item.isHeader) {
      // Defer adding the header until we know there's at least one visible item after it
      lastWasHeader = true;
      filtered.push(item);
      continue;
    }
    if (rbacService.canAccessModule(role, item.id)) {
      lastWasHeader = false;
      filtered.push(item);
    }
  }

  // Remove any trailing header with no items after it
  while (filtered.length > 0 && filtered[filtered.length - 1].isHeader) {
    filtered.pop();
  }
  // Remove consecutive headers (header immediately followed by another header)
  return filtered.filter((item, i) => {
    if (!item.isHeader) return true;
    const next = filtered[i + 1];
    return next && !next.isHeader;
  });
});

const pageTitle = computed(() => {
  const current = menuItems.value.find(item => item.id === props.activeModule);
  return current ? current.label : props.organizationName;
});

const currentHeaderInfo = computed(() => {
  switch (props.activeModule) {
    case 'dashboard':
      return {
        title: 'Election Dashboard',
        subtitle: `Overview of Student Council Election System • Academic Year ${getAcademicYear()} • Mindanao Mission Academy`,
        icon: TrendingUp
      };
    case 'election':
      return {
        title: 'Election Setup',
        subtitle: 'Configure your election settings and timeline',
        icon: Settings
      };
    case 'positions':
      return {
        title: 'Council Positions List',
        subtitle: 'View official positions and candidate counts for the election',
        icon: List
      };
    case 'candidate-management':
      return {
        title: isMainAdmin.value ? 'Candidate Management' : isPrincipal.value ? 'Candidate Overview' : 'Approval Dashboard',
        subtitle: isMainAdmin.value
          ? 'Review applications, manage candidate approvals, and track status'
          : isPrincipal.value ? 'View-only access to all candidate applications'
          : 'Review applications as ' + getRoleDisplayName.value,
        icon: Award
      };
    case 'student-management':
      return {
        title: 'Student List',
        subtitle: 'Manage registered student voters, import records, and monitor turnout',
        icon: UserCheck
      };
    case 'sub-admin-management':
      return {
        title: 'Sub-Admin Management',
        subtitle: 'Manage staff accounts, assign roles, and configure system permissions',
        icon: Shield
      };
    case 'password-management':
      return {
        title: 'Password Management',
        subtitle: isRegistrar.value ? 'Force reset passwords for students' : 'Force reset passwords for sub-admins',
        icon: Lock
      };
    case 'monitoring':
      return {
        title: 'Live Monitoring Dashboard',
        subtitle: 'Real-time voter turnout and statistics',
        icon: BarChart3
      };
    case 'post-election':
      return {
        title: 'Election Results',
        subtitle: 'Official results of the CeSA Student Council Election',
        icon: Trophy
      };
    case 'activity-logs':
      return {
        title: 'Activity Logs',
        subtitle: 'Admin action history — all major events are recorded here',
        icon: ClipboardList
      };
    case 'approval':
      return {
        title: 'Ballot Setup & Approvals',
        subtitle: 'Configure election timelines, review candidate applications, and publish the official ballot',
        icon: Vote
      };
    case 'teacher-dashboard':
      return {
        title: 'Teacher Dashboard',
        subtitle: 'Recommend students for Student Council positions',
        icon: GraduationCap
      };
    case 'registrar-dashboard':
    case 'info-requests':
      return {
        title: 'Registrar Dashboard',
        subtitle: 'Manage student records, verify eligibility, and process information requests',
        icon: FileText
      };
    case 'studentaffair-dashboard':
      return {
        title: 'Student Affairs Dashboard',
        subtitle: 'Monitor student candidacy conduct, discipline status, and election integrity',
        icon: UserCheck
      };
    default:
      return {
        title: pageTitle.value,
        subtitle: props.organizationName || 'Student Council Election System • Mindanao Mission Academy',
        icon: LayoutDashboard
      };
  }
});

// ── Save profile name ──────────────────────────────────────────────
const saveProfile = async () => {
  const trimmed = editName.value.trim();
  if (!trimmed) {
    alert('Name cannot be empty.');
    return;
  }
  isSavingName.value = true;
  try {
    if (isMainAdmin.value) {
      // Admin account — update by email
      if (!props.userEmail) throw new Error('No email found for admin account.');
      await authService.updateAdminName(props.userEmail, trimmed);
    } else {
      // Sub-admin — update by id
      if (!props.userId) throw new Error('No user ID found for this account.');
      await authService.updateSubAdminName(props.userId, trimmed);
    }
    localDisplayName.value = trimmed;
    emit('nameUpdated', trimmed);
    if (profilePhoto.value && props.userEmail) {
      localStorage.setItem(`profile_photo_${props.userEmail}`, profilePhoto.value);
    }
    alert('Profile updated successfully!');
    activeSettingsView.value = 'menu';
  } catch (err: any) {
    console.error('[Account Settings] saveProfile error:', err);
    alert(err?.message ?? 'Failed to update profile name.');
  } finally {
    isSavingName.value = false;
  }
};

// ── Change password ────────────────────────────────────────────────
const changePassword = async () => {
  if (!currentPassword.value) {
    alert('Please enter your current password.');
    return;
  }
  if (newPassword.value.length < 6) {
    alert('New password must be at least 6 characters.');
    return;
  }
  if (newPassword.value !== confirmPassword.value) {
    alert('New passwords do not match.');
    return;
  }
  isSavingPassword.value = true;
  try {
    if (isMainAdmin.value) {
      if (!props.userEmail) throw new Error('No email found for admin account.');
      await authService.updateAdminPassword(props.userEmail, currentPassword.value, newPassword.value);
    } else {
      if (!props.userId) throw new Error('No user ID found for this account.');
      await authService.updateSubAdminPassword(props.userId, currentPassword.value, newPassword.value);
    }
    currentPassword.value = '';
    newPassword.value = '';
    confirmPassword.value = '';
    alert('Password changed successfully!');
    activeSettingsView.value = 'menu';
  } catch (err: any) {
    console.error('[Account Settings] changePassword error:', err);
    alert(err?.message ?? 'Failed to change password.');
  } finally {
    isSavingPassword.value = false;
  }
};
</script>

<template>
  <div class="flex overflow-hidden bg-gradient-to-br from-white to-[#F0F8FF]" style="height: var(--app-h, 100vh);">
    
    <!-- Mobile Overlay -->
    <div 
      v-if="isMobileMenuOpen" 
      @click="isMobileMenuOpen = false"
      @touchstart="isMobileMenuOpen = false" 
      class="fixed inset-0 bg-black/50 z-40 md:hidden cursor-pointer"
    ></div>

    <!-- Sidebar -->
    <aside
      :class="[
        'app-sidebar fixed top-0 left-0 z-50 w-[240px] flex-shrink-0 bg-gradient-to-b from-[#003399] to-[#0044CC] border-r-4 border-[#FFCC33] flex flex-col shadow-2xl overflow-hidden transition-transform duration-300 ease-in-out',
        isMobileMenuOpen ? 'translate-x-0' : 'mobile-sidebar-hide md:translate-x-0'
      ]"
      style="height: var(--app-h, 100vh);"
    >
      <!-- Logo -->
      <div class="h-20 flex items-center justify-between border-b-4 border-[#FFCC33] pl-3.5 pr-2 bg-white/10 flex-shrink-0 gap-2" style="padding-left: 14px; padding-right: 8px;">
        <div class="flex items-center gap-2 min-w-0 flex-1">
          <img src="../assets/logo.png" alt="MMA Logo" class="w-7.5 h-7.5 object-contain drop-shadow-md flex-shrink-0" style="width: 30px; height: 30px;" />
          <h1 class="text-white font-bold text-sm leading-tight tracking-tight flex-1" style="font-size: 14px; line-height: 1.25;">Mindanao Mission Academy</h1>
        </div>

      </div>

      <!-- Navigation -->
      <nav class="flex-1 px-2 py-2 overflow-y-auto min-h-0 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
        <ul class="space-y-0.5">
          <li v-for="(item, index) in menuItems" :key="item.id" :class="[item.isHeader && (index !== 0 ? 'mt-3 px-2 pt-1 pb-0.5' : 'mt-0 px-2 pt-1 pb-0.5')]">
            <span v-if="item.isHeader" class="text-[10px] font-bold text-[#FFCC33] tracking-widest">{{ item.label }}</span>
            <button
              v-else
              @click="emit('moduleChange', item.id); isMobileMenuOpen = false"
              :class="[
                'w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-all font-semibold text-sm',
                activeModule === item.id 
                  ? 'bg-white text-[#003399] shadow-lg' 
                  : 'text-white hover:text-[#FFCC33] hover:bg-white/10'
              ]"
            >
              <component :is="item.icon" class="w-4 h-4 flex-shrink-0" />
              <span class="truncate">{{ item.label }}</span>
            </button>
          </li>
        </ul>
      </nav>

      <!-- Account Section (always pinned to bottom) -->
      <div class="px-3 py-2 border-t-2 border-white/20 flex-shrink-0">
        <button
          @click="openSettings()"
          class="w-full flex items-center gap-3 px-3 py-1.5 rounded-lg text-white hover:bg-white/10 transition-all"
        >
          <div class="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center flex-shrink-0">
            <User class="w-4 h-4" />
          </div>
          <div class="flex-1 text-left">
            <p class="text-sm font-semibold leading-tight">{{ displayName }}</p>
            <p class="text-[11px] text-white/70 leading-tight">{{ getRoleDisplayName }}</p>
          </div>
        </button>
      </div>
    </aside>

    <!-- Main Content -->
    <div class="flex-1 flex flex-col min-w-0 desktop-content-margin overflow-x-hidden">
      <!-- Top Bar -->
      <header class="app-topbar sticky top-0 z-30 h-20 bg-white border-b-4 border-[#FFCC33] shadow-md flex items-center justify-between px-4 md:px-8 flex-shrink-0">
        <!-- Left: Mobile Menu + Header -->
        <div class="topbar-left flex items-center gap-3 min-w-0 flex-1">
          <button 
            @click="isMobileMenuOpen = true" 
            class="topbar-menu-btn hide-on-desktop p-2 -ml-2 text-[#003399] hover:bg-gray-100 rounded-lg transition-colors flex-shrink-0"
            aria-label="Open navigation menu"
          >
            <Menu class="w-6 h-6" />
          </button>

          <slot name="header">
            <!-- Dynamic Module Header in Top Bar (Title & Subtitle without icon) -->
            <div class="min-w-0">
              <h1 class="topbar-title text-[#003399] text-base sm:text-lg md:text-xl font-bold leading-tight truncate">
                {{ currentHeaderInfo.title }}
              </h1>
              <p class="topbar-subtitle text-gray-500 font-medium text-xs sm:text-sm mt-0.5 leading-snug truncate">
                {{ currentHeaderInfo.subtitle }}
              </p>
            </div>
          </slot>
        </div>
        
        <!-- Right: Phase Indicator near Notification Icon & Actions -->
        <div class="topbar-actions flex items-center gap-2 sm:gap-3 flex-shrink-0 shrink-0 ml-3">
          <!-- Phase Indicator badge moved near notification icon -->
          <span 
            :class="[
              'phase-indicator-badge inline-flex items-center justify-center rounded-full font-semibold whitespace-nowrap shrink-0 select-none shadow-xs',
              phaseColor
            ]"
          >
            {{ electionPhase }}
          </span>

          <template v-if="isMainAdmin">
            <div class="relative">
              <button
                @click="toggleNotificationsMenu"
                class="topbar-bell relative p-2.5 sm:p-3 hover:bg-gray-100 rounded-full transition-colors"
                :title="`${unreadNotifCount} unread notification${unreadNotifCount !== 1 ? 's' : ''}`"
              >
                <Bell class="w-5 h-5 sm:w-6 sm:h-6 text-[#003399]" />
                <span
                  v-if="unreadNotifCount > 0"
                  class="topbar-bell-count absolute top-1 right-1 flex items-center justify-center w-5 h-5 bg-red-500 text-white text-xs font-bold rounded-full border-2 border-white"
                >{{ unreadNotifCount }}</span>
              </button>

              <!-- Notifications Dropdown -->
              <div v-if="showNotificationsDropdown" class="notif-dropdown notif-dropdown--admin absolute top-12 right-0 bg-white rounded-2xl shadow-2xl border border-gray-200 z-50 overflow-hidden flex flex-col">
                <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] px-4 py-3 flex justify-between items-center">
                  <h3 class="text-white font-bold">Notifications</h3>
                  <button @click="showNotificationsDropdown = false" class="text-white/80 hover:text-white transition-colors">
                    <X class="w-4 h-4" />
                  </button>
                </div>
                
                <div class="p-4 max-h-[60vh] overflow-y-auto">
                  <div v-if="!notificationPrefs.system" class="text-center py-6 text-gray-400">
                    <Bell class="w-10 h-10 mx-auto mb-2 opacity-30" />
                    <p class="text-sm">System notifications disabled.</p>
                    <button @click="showNotificationsDropdown = false; activeSettingsView = 'notifications'; showUserMenu = true" class="text-[#003399] hover:underline mt-2 text-xs">Enable in Settings</button>
                  </div>
                  <div v-else-if="allAdminNotifications.length === 0 && electionPhase === 'Election Not Started'" class="text-center py-8 text-gray-400">
                    <Bell class="w-10 h-10 mx-auto mb-2 opacity-30" />
                    <p class="text-sm">No new notifications</p>
                  </div>
                  <div v-else class="space-y-3">
                    <!-- Election Phase Notification -->
                    <div v-if="electionPhase !== 'Election Not Started'" class="flex items-start gap-3 p-3 bg-orange-50 border border-orange-200 rounded-xl relative overflow-hidden">
                      <div class="w-8 h-8 bg-orange-100 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                        <Settings class="w-4 h-4 text-orange-600" />
                      </div>
                      <div class="flex-1 min-w-0">
                        <p class="text-sm font-bold text-gray-800 truncate">Election Status Update</p>
                        <p class="text-xs text-gray-600 mt-0.5 break-words">The current election phase is <strong class="text-orange-700">{{ electionPhase }}</strong>.</p>
                      </div>
                    </div>

                    <!-- Unified Notifications Sorted by Most Recent -->
                    <template v-for="item in allAdminNotifications" :key="item.id">
                      <!-- 1. Password Reset Request Card -->
                      <div 
                        v-if="item.type === 'password_reset'"
                        class="rounded-2xl p-4 transition-all duration-200 border"
                        :class="item.data.isRead 
                          ? 'bg-slate-50/70 border-slate-200 text-slate-600' 
                          : 'bg-gradient-to-br from-amber-50/50 via-white to-white border-amber-200 shadow-sm'"
                      >
                        <!-- Header Row: Icon + Name + Role + Status + Date -->
                        <div class="flex items-start justify-between gap-3">
                          <div class="flex items-center gap-3 min-w-0">
                            <div 
                              class="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-xs flex-shrink-0 transition-transform duration-200"
                              :class="item.data.isRead 
                                ? 'bg-slate-100 text-slate-500 border border-slate-200' 
                                : 'bg-amber-500/10 text-amber-600 border border-amber-500/20 shadow-xs'"
                            >
                              <KeyRound class="w-5 h-5" />
                            </div>
                            <div class="min-w-0">
                              <div class="flex items-center gap-2 flex-wrap">
                                <p class="text-sm font-bold text-slate-900 leading-tight truncate">
                                  {{ getSubAdminInfo(item.data).name }}
                                </p>
                                <span
                                  v-if="item.data.requestCount > 1"
                                  class="bg-amber-100 text-amber-900 text-[10px] font-extrabold px-1.5 py-0.5 rounded-full"
                                >
                                  {{ item.data.requestCount }} requests
                                </span>
                              </div>
                              <div class="flex items-center gap-2 mt-1">
                                <span :class="['inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border tracking-wide uppercase', getRoleBadgeClass(getSubAdminInfo(item.data).role)]">
                                  {{ getSubAdminInfo(item.data).roleLabel }}
                                </span>
                                <span class="text-xs text-slate-400 truncate max-w-[170px]" :title="getSubAdminInfo(item.data).email">
                                  {{ getSubAdminInfo(item.data).email }}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div class="text-right flex-shrink-0">
                            <span
                              class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                              :class="item.data.isRead ? 'bg-slate-100 text-slate-600 border border-slate-200' : 'bg-amber-100 text-amber-800 border border-amber-200'"
                            >
                              <Check v-if="item.data.isRead" class="w-3 h-3" />
                              <Clock v-else class="w-3 h-3" />
                              {{ item.data.isRead ? 'Resolved' : 'Pending' }}
                            </span>
                            <p class="text-slate-400 text-[10px] font-medium mt-1">{{ formatNotifDate(item.data.createdAt) }}</p>
                          </div>
                        </div>

                        <!-- Context Message / Custom Notes -->
                        <div v-if="getCustomNotes(item.data)" class="mt-3 bg-white/90 border border-amber-100 rounded-xl px-3 py-2 text-xs text-slate-700 italic">
                          "{{ getCustomNotes(item.data) }}"
                        </div>
                        <p v-else class="mt-2.5 text-xs text-slate-500 leading-relaxed">
                          Requested a password reset for administrative portal access.
                        </p>

                        <!-- Action Button Area -->
                        <div class="mt-3 pt-2.5 border-t border-slate-100">
                          <template v-if="!item.data.isRead">
                            <div class="space-y-1.5">
                              <button
                                @click="promptResetSubAdmin(item.data)"
                                class="w-full py-2 px-3 text-xs font-bold text-white bg-[#003399] hover:bg-[#002266] active:bg-[#00194d] rounded-xl transition-all shadow-sm hover:shadow flex items-center justify-center gap-2 group cursor-pointer"
                              >
                                <KeyRound class="w-3.5 h-3.5 text-blue-200 group-hover:rotate-12 transition-transform" />
                                <span>Reset Password</span>
                              </button>
                              <button
                                @click="showNotificationsDropdown = false; emit('moduleChange', 'password-management')"
                                class="w-full text-center py-1 text-[11px] font-semibold text-slate-400 hover:text-[#003399] transition-colors cursor-pointer"
                              >
                                Open in Password Management →
                              </button>
                            </div>
                          </template>
                          <div v-else class="w-full py-2 px-3 text-xs text-emerald-700 font-semibold flex items-center justify-center gap-1.5 bg-emerald-50 border border-emerald-200 rounded-xl">
                            <CheckCircle class="w-4 h-4 text-emerald-600" />
                            <span>Password reset completed &amp; notified</span>
                          </div>
                        </div>
                      </div>

                      <!-- 2. Candidate Application Card -->
                      <div 
                        v-else-if="item.type === 'candidacy_application'"
                        class="flex items-start gap-3 p-3 border rounded-xl relative overflow-hidden group cursor-pointer transition-colors"
                        :class="readNotifs.includes(item.data.id) ? 'bg-white border-gray-200 hover:bg-gray-50' : 'bg-blue-50/70 border-blue-200 hover:bg-blue-100/70'"
                        @click="markAsRead(item.data.id); showNotificationsDropdown = false; emit('moduleChange', 'candidate-management')"
                      >
                        <div class="w-8 h-8 rounded-full bg-[#003399] text-white flex items-center justify-center font-bold text-xs flex-shrink-0 mt-0.5 overflow-hidden shadow-xs">
                          <img v-if="item.data.photoUrl" :src="item.data.photoUrl" class="w-full h-full object-cover" />
                          <span v-else>{{ (item.data.fullName || '').split(' ').filter(Boolean).map((n: string) => n[0]).slice(0, 2).join('').toUpperCase() || 'CA' }}</span>
                        </div>
                        <div class="flex-1 min-w-0">
                          <div class="flex items-center justify-between gap-2">
                            <div class="flex items-center gap-1.5 min-w-0">
                              <span v-if="!readNotifs.includes(item.data.id)" class="w-2 h-2 rounded-full bg-blue-600 inline-block flex-shrink-0"></span>
                              <p class="text-xs font-bold text-slate-900 truncate">New Candidate Application</p>
                            </div>
                            <div class="flex items-center gap-1.5 flex-shrink-0">
                              <span 
                                v-if="item.data.status === 'approved'"
                                class="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-1.5 py-0.5 rounded-full"
                              >Approved</span>
                              <span 
                                v-else-if="item.data.status === 'rejected'"
                                class="bg-red-100 text-red-800 text-[10px] font-bold px-1.5 py-0.5 rounded-full"
                              >Rejected</span>
                              <span 
                                v-else
                                class="bg-blue-100 text-blue-800 text-[10px] font-bold px-1.5 py-0.5 rounded-full"
                              >Pending</span>
                              <span class="text-[10px] text-slate-400">
                                {{ formatNotifDate(item.data.submittedDate) }}
                              </span>
                            </div>
                          </div>
                          <p class="text-xs text-slate-600 mt-0.5 break-words">
                            <strong class="text-slate-800">{{ item.data.fullName }}</strong> applied for <strong class="text-[#003399]">{{ item.data.positionApplying }}</strong>.
                          </p>
                        </div>
                        <ChevronRight class="w-4 h-4 text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity absolute right-2 top-1/2 -translate-y-1/2 flex-shrink-0" />
                      </div>
                    </template>
                  </div>
                </div>
              </div>
            </div>
          </template>
          <template v-else>
            <slot name="header-actions"></slot>
          </template>
        </div>
      </header>

      <!-- Content Area -->
      <main class="flex-1 overflow-auto">
        <slot></slot>
      </main>
    </div>

    <!-- Account Settings Modal -->
    <BaseModal v-model:open="showUserMenu" maxWidth="md" contentClass="border border-[#66CCFF]/30">
        
        <!-- Header -->
        <div class="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-[#003399] to-[#0044CC]">
          <div class="flex items-center gap-2">
            <button v-if="activeSettingsView !== 'menu'" @click="goBack()" class="p-1.5 hover:bg-white/20 rounded-lg transition-colors mr-1">
              <ArrowLeft class="w-4 h-4 text-white" />
            </button>
            <h3 class="text-white text-lg font-bold">
              {{ activeSettingsView === 'menu' ? 'Account Settings' :
                 activeSettingsView === 'profile' ? 'View Profile' :
                 activeSettingsView === 'edit-profile' ? 'Edit Profile' :
                 activeSettingsView === 'change-password' ? 'Change Password' :
                 activeSettingsView === 'notifications-list' ? 'Notifications' : 'Notification Settings' }}
            </h3>
          </div>
          <button @click="closeSettings()" class="p-2 hover:bg-white/20 rounded-lg transition-colors">
            <X class="w-5 h-5 text-white" />
          </button>
        </div>

        <!-- Scrollable content wrapper -->
        <div class="flex-1 overflow-y-auto">

        <!-- MAIN MENU -->
        <div v-if="activeSettingsView === 'menu'" class="p-4">
          <!-- Profile summary -->
          <div class="flex items-center gap-4 px-3 py-4 mb-2">
            <div class="w-14 h-14 rounded-full overflow-hidden flex-shrink-0 border-2 border-[#66CCFF] shadow">
              <img v-if="profilePhoto" :src="profilePhoto" alt="Profile" class="w-full h-full object-cover" />
              <div v-else class="w-full h-full bg-gradient-to-br from-[#003399] to-[#0044CC] flex items-center justify-center">
                <User class="w-7 h-7 text-white" />
              </div>
            </div>
            <div>
              <p class="text-[#003399] font-bold text-base">{{ displayName }}</p>
              <p class="text-sm text-gray-500">{{ getRoleDisplayName }}</p>
              <p v-if="userEmail" class="text-xs text-gray-400">{{ userEmail }}</p>
            </div>
          </div>

          <!-- Menu items -->
          <div class="space-y-1">
            <button @click="activeSettingsView = 'profile'" class="w-full flex items-center justify-between px-4 py-3 rounded-xl hover:bg-[#F0F8FF] transition-colors group">
              <div class="flex items-center gap-3">
                <div class="w-9 h-9 bg-blue-50 rounded-lg flex items-center justify-center group-hover:bg-blue-100 transition-colors">
                  <Eye class="w-4 h-4 text-[#003399]" />
                </div>
                <span class="text-gray-700 font-medium">View Profile</span>
              </div>
              <ChevronRight class="w-4 h-4 text-gray-400" />
            </button>

            <button @click="editName = displayName; activeSettingsView = 'edit-profile'" class="w-full flex items-center justify-between px-4 py-3 rounded-xl hover:bg-[#F0F8FF] transition-colors group">
              <div class="flex items-center gap-3">
                <div class="w-9 h-9 bg-green-50 rounded-lg flex items-center justify-center group-hover:bg-green-100 transition-colors">
                  <Edit2 class="w-4 h-4 text-green-600" />
                </div>
                <span class="text-gray-700 font-medium">Edit Profile / Name</span>
              </div>
              <ChevronRight class="w-4 h-4 text-gray-400" />
            </button>

            <button @click="currentPassword = ''; newPassword = ''; confirmPassword = ''; activeSettingsView = 'change-password'" class="w-full flex items-center justify-between px-4 py-3 rounded-xl hover:bg-[#F0F8FF] transition-colors group">
              <div class="flex items-center gap-3">
                <div class="w-9 h-9 bg-yellow-50 rounded-lg flex items-center justify-center group-hover:bg-yellow-100 transition-colors">
                  <Lock class="w-4 h-4 text-yellow-600" />
                </div>
                <span class="text-gray-700 font-medium">Change Password</span>
              </div>
              <ChevronRight class="w-4 h-4 text-gray-400" />
            </button>


            <button v-if="isMainAdmin" @click="activeSettingsView = 'notifications'" class="w-full flex items-center justify-between px-4 py-3 rounded-xl hover:bg-[#F0F8FF] transition-colors group">
              <div class="flex items-center gap-3">
                <div class="w-9 h-9 bg-orange-50 rounded-lg flex items-center justify-center group-hover:bg-orange-100 transition-colors">
                  <Bell class="w-4 h-4 text-orange-500" />
                </div>
                <span class="text-gray-700 font-medium">Notification Settings</span>
              </div>
              <ChevronRight class="w-4 h-4 text-gray-400" />
            </button>

            <div class="pt-2 border-t border-gray-100 mt-2">
              <button @click="emit('logout')" class="w-full flex items-center justify-between px-4 py-3 rounded-xl hover:bg-red-50 transition-colors group">
                <div class="flex items-center gap-3">
                  <div class="w-9 h-9 bg-red-50 rounded-lg flex items-center justify-center group-hover:bg-red-100 transition-colors">
                    <LogOut class="w-4 h-4 text-red-500" />
                  </div>
                  <span class="text-red-600 font-medium">Sign Out</span>
                </div>
              </button>
            </div>
          </div>
        </div>

        <!-- VIEW PROFILE -->
        <div v-else-if="activeSettingsView === 'profile'" class="p-6 space-y-4">
          <div class="flex justify-center">
            <div class="w-24 h-24 rounded-full overflow-hidden border-4 border-[#66CCFF] shadow-lg">
              <img v-if="profilePhoto" :src="profilePhoto" alt="Profile" class="w-full h-full object-cover" />
              <div v-else class="w-full h-full bg-gradient-to-br from-[#003399] to-[#0044CC] flex items-center justify-center">
                <User class="w-12 h-12 text-white" />
              </div>
            </div>
          </div>
          <div class="space-y-3">
            <div class="bg-gray-50 rounded-xl px-4 py-3">
              <p class="text-xs text-gray-400 mb-1">Full Name</p>
              <p class="text-gray-800 font-semibold">{{ displayName }}</p>
            </div>
            <div class="bg-gray-50 rounded-xl px-4 py-3">
              <p class="text-xs text-gray-400 mb-1">Role</p>
              <p class="text-gray-800 font-semibold">{{ getRoleDisplayName }}</p>
            </div>

            <!-- Teacher Position & Details -->
            <template v-if="userRole === 'teacher'">
              <div class="bg-gray-50 rounded-xl px-4 py-3">
                <p class="text-xs text-gray-400 mb-1">Teacher Position</p>
                <p class="text-[#003399] font-bold">{{ teacherPositionLabel }}</p>
              </div>

              <!-- If Subject Teacher -->
              <div v-if="teacherPositionLabel !== 'Adviser' && teacherSubject" class="bg-gray-50 rounded-xl px-4 py-3">
                <p class="text-xs text-gray-400 mb-1">Subject Field</p>
                <p class="text-gray-800 font-semibold">{{ teacherSubject }}</p>
              </div>

              <!-- If Adviser -->
              <div v-if="teacherGrade" class="bg-gray-50 rounded-xl px-4 py-3">
                <p class="text-xs text-gray-400 mb-1">Advisory Grade Level</p>
                <p class="text-gray-800 font-semibold">Grade {{ teacherGrade }}</p>
              </div>

              <div v-if="teacherSectionName" class="bg-gray-50 rounded-xl px-4 py-3">
                <p class="text-xs text-gray-400 mb-1">Advisory Section</p>
                <p class="text-gray-800 font-semibold">{{ teacherSectionName }}</p>
              </div>
            </template>

            <div v-if="userEmail" class="bg-gray-50 rounded-xl px-4 py-3">
              <p class="text-xs text-gray-400 mb-1">Email Address</p>
              <p class="text-gray-800 font-semibold">{{ userEmail }}</p>
            </div>
          </div>
        </div>

        <!-- EDIT PROFILE -->
        <div v-else-if="activeSettingsView === 'edit-profile'" class="p-6 space-y-4">
          <!-- Photo Upload -->
          <div class="flex flex-col items-center gap-3">
            <div class="relative w-24 h-24 rounded-full overflow-hidden border-4 border-[#66CCFF] shadow-lg">
              <img v-if="profilePhoto" :src="profilePhoto" alt="Profile" class="w-full h-full object-cover" />
              <div v-else class="w-full h-full bg-gradient-to-br from-[#003399] to-[#0044CC] flex items-center justify-center">
                <User class="w-12 h-12 text-white" />
              </div>
              <button
                @click="photoInput?.click()"
                class="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity rounded-full"
              >
                <Camera class="w-7 h-7 text-white" />
              </button>
            </div>
            <input ref="photoInput" type="file" accept="image/*" class="hidden" @change="handlePhotoChange" />
            <button
              @click="photoInput?.click()"
              class="flex items-center gap-2 px-4 py-2 text-sm bg-[#F0F8FF] text-[#003399] border-2 border-[#66CCFF] rounded-xl hover:bg-[#e0f0ff] transition-colors font-semibold"
            >
              <Upload class="w-4 h-4" />
              {{ profilePhoto ? 'Change Photo' : 'Upload Photo' }}
            </button>
            <p class="text-xs text-gray-400">Max 2 MB · JPG, PNG, or WEBP</p>
          </div>

          <div class="space-y-3">
            <div>
              <label class="text-sm font-medium text-gray-600 mb-1 block">Display Name</label>
              <input v-model="editName" type="text" class="w-full border-2 border-[#66CCFF] focus:border-[#003399] rounded-xl px-4 py-3 outline-none transition-colors" placeholder="Enter your name" />
            </div>
            <div v-if="userEmail">
              <label class="text-sm font-medium text-gray-600 mb-1 block">Email Address</label>
              <input :value="userEmail" disabled type="text" class="w-full border-2 border-gray-200 rounded-xl px-4 py-3 outline-none bg-gray-50 text-gray-400 cursor-not-allowed" />
              <p class="text-xs text-gray-400 mt-1">Email cannot be changed here</p>
            </div>
          </div>
          <button
            @click="saveProfile"
            :disabled="isSavingName"
            class="w-full flex items-center justify-center gap-2 px-4 py-3 bg-[#003399] text-white rounded-xl hover:bg-[#002266] disabled:opacity-60 disabled:cursor-not-allowed transition-colors font-semibold"
          >
            <Loader2 v-if="isSavingName" class="w-4 h-4 animate-spin" />
            <Save v-else class="w-4 h-4" />
            {{ isSavingName ? 'Saving...' : 'Save Changes' }}
          </button>
        </div>

        <!-- CHANGE PASSWORD -->
        <div v-else-if="activeSettingsView === 'change-password'" class="p-6 space-y-4">
          <div class="space-y-3">
            <div>
              <label class="text-sm font-medium text-gray-600 mb-1 block">Current Password</label>
              <div class="relative">
                <input v-model="currentPassword" :type="showCurrentPw ? 'text' : 'password'" class="w-full border-2 border-[#66CCFF] focus:border-[#003399] rounded-xl px-4 py-3 outline-none transition-colors pr-12" placeholder="Enter current password" />
                <button type="button" @click="showCurrentPw = !showCurrentPw" class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  <EyeOff v-if="showCurrentPw" class="w-4 h-4" />
                  <Eye v-else class="w-4 h-4" />
                </button>
              </div>
            </div>
            <div>
              <label class="text-sm font-medium text-gray-600 mb-1 block">New Password</label>
              <div class="relative">
                <input v-model="newPassword" :type="showNewPw ? 'text' : 'password'" class="w-full border-2 border-[#66CCFF] focus:border-[#003399] rounded-xl px-4 py-3 outline-none transition-colors pr-12" placeholder="Enter new password" />
                <button type="button" @click="showNewPw = !showNewPw" class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  <EyeOff v-if="showNewPw" class="w-4 h-4" />
                  <Eye v-else class="w-4 h-4" />
                </button>
              </div>
            </div>
            <div>
              <label class="text-sm font-medium text-gray-600 mb-1 block">Confirm New Password</label>
              <div class="relative">
                <input v-model="confirmPassword" :type="showConfirmPw ? 'text' : 'password'" class="w-full border-2 border-[#66CCFF] focus:border-[#003399] rounded-xl px-4 py-3 outline-none transition-colors pr-12" placeholder="Confirm new password" />
                <button type="button" @click="showConfirmPw = !showConfirmPw" class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  <EyeOff v-if="showConfirmPw" class="w-4 h-4" />
                  <Eye v-else class="w-4 h-4" />
                </button>
              </div>
              <p v-if="confirmPassword && newPassword !== confirmPassword" class="text-xs text-red-500 mt-1">Passwords do not match</p>
              <p v-else-if="confirmPassword && newPassword === confirmPassword" class="text-xs text-green-600 mt-1 flex items-center gap-1"><CheckCircle class="w-3 h-3" /> Passwords match</p>
            </div>
          </div>
          <button
            @click="changePassword"
            :disabled="isSavingPassword"
            class="w-full flex items-center justify-center gap-2 px-4 py-3 bg-[#003399] text-white rounded-xl hover:bg-[#002266] disabled:opacity-60 disabled:cursor-not-allowed transition-colors font-semibold"
          >
            <Loader2 v-if="isSavingPassword" class="w-4 h-4 animate-spin" />
            <Lock v-else class="w-4 h-4" />
            {{ isSavingPassword ? 'Updating...' : 'Update Password' }}
          </button>
        </div>


        <div v-else-if="activeSettingsView === 'notifications'" class="p-6 space-y-3">
          <p class="text-xs text-gray-400 mb-1">Select notification types to enable or disable</p>

          <button
            type="button"
            @click="toggleNotif('system')"
            :class="['w-full flex items-center justify-between p-4 rounded-xl border-2 transition-all text-left', notificationPrefs.system ? 'bg-[#F0F8FF] border-[#003399]' : 'bg-gray-50 border-transparent hover:border-gray-200']"
          >
            <div>
              <p :class="['text-sm font-medium', notificationPrefs.system ? 'text-[#003399]' : 'text-gray-700']">System & Candidacy Alerts</p>
              <p class="text-xs text-gray-400">Election updates, alerts, and new applications</p>
            </div>
            <div :class="['w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-all', notificationPrefs.system ? 'border-[#003399] bg-[#003399]' : 'border-gray-300 bg-white']"
            >
              <CheckCircle v-if="notificationPrefs.system" class="w-3 h-3 text-white" />
            </div>
          </button>

          <button
            type="button"
            @click="toggleNotif('email')"
            :class="['w-full flex items-center justify-between p-4 rounded-xl border-2 transition-all text-left', notificationPrefs.email ? 'bg-[#F0F8FF] border-[#003399]' : 'bg-gray-50 border-transparent hover:border-gray-200']"
          >
            <div>
              <p :class="['text-sm font-medium', notificationPrefs.email ? 'text-[#003399]' : 'text-gray-700']">Email Notifications</p>
              <p class="text-xs text-gray-400">Get notified via email</p>
            </div>
            <div :class="['w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-all', notificationPrefs.email ? 'border-[#003399] bg-[#003399]' : 'border-gray-300 bg-white']"
            >
              <CheckCircle v-if="notificationPrefs.email" class="w-3 h-3 text-white" />
            </div>
          </button>
        </div><!-- end notifications settings -->

        </div><!-- end scrollable content wrapper -->

      </BaseModal><!-- end Account Settings Modal -->

    <!-- Reset Sub-Admin Password Modal -->
    <BaseModal :open="!!resetTarget" @update:open="!$event && (resetTarget = null)" maxWidth="md">
      <template #header>
        <div class="sticky top-0 bg-gradient-to-r from-[#003399] to-[#0044CC] px-6 py-4 flex items-center justify-between rounded-t-2xl text-white">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
              <KeyRound class="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 class="text-white font-bold text-lg leading-tight">Reset Sub-Admin Password</h2>
              <p class="text-blue-200 text-xs mt-0.5">Reset to default password</p>
            </div>
          </div>
          <button @click="resetTarget = null" class="p-1.5 hover:bg-white/20 rounded-lg text-white transition-colors">
            <X class="w-5 h-5" />
          </button>
        </div>
      </template>

      <div v-if="resetTarget" class="p-6 space-y-4">
        <!-- Target Info Summary Box -->
        <div class="bg-blue-50/70 border border-blue-200/80 rounded-xl p-4 flex items-center justify-between">
          <div>
            <p class="text-[11px] text-blue-800 font-semibold uppercase tracking-wider mb-0.5">Administrator Account</p>
            <p class="text-base font-bold text-slate-900">{{ resetTarget.name }}</p>
            <p class="text-xs text-gray-500 mt-0.5">{{ resetTarget.email }}</p>
          </div>
          <span :class="['px-2.5 py-1 rounded-full text-xs font-bold border shadow-xs', getRoleBadgeClass(resetTarget.role)]">
            {{ rbacService.getRoleLabel(resetTarget.role as any) || resetTarget.role || 'Sub-Admin' }}
          </span>
        </div>

        <p class="text-xs text-slate-600 leading-relaxed">
          The administrator's password will be reset to their default password (<code class="bg-slate-100 px-1.5 py-0.5 rounded font-mono font-bold text-[#003399]">{{ targetDefaultPassword }}</code>). An automated confirmation email containing their updated credentials will be securely dispatched to <strong>{{ resetTarget.email }}</strong>.
        </p>

        <div class="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800 flex items-start gap-2">
          <Shield class="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
          <span>The sub-administrator will immediately use this default password to log in and can update it in their profile settings.</span>
        </div>

        <div class="flex items-center gap-2 pt-2">
          <button
            type="button"
            @click="resetTarget = null"
            class="flex-1 py-2.5 px-4 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition-all"
            :disabled="isResetting"
          >
            Cancel
          </button>
          <button
            type="button"
            @click="handleForceReset"
            :disabled="isResetting"
            class="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 bg-[#003399] hover:bg-[#002266] text-white font-bold rounded-xl text-sm transition-all shadow-sm disabled:opacity-50"
          >
            <Loader2 v-if="isResetting" class="w-4 h-4 animate-spin" />
            <KeyRound v-else class="w-4 h-4" />
            <span>{{ isResetting ? 'Resetting…' : 'Confirm Reset' }}</span>
          </button>
        </div>
      </div>
    </BaseModal>
  </div><!-- end root -->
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
