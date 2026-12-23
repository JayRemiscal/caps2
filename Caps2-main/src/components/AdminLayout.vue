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
  Check,
  CheckCircle2,
  XCircle,
  FileSignature
} from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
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
const adminNotifDropdownRef = ref<HTMLElement | null>(null);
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
  if (
    props.electionPhase &&
    props.electionPhase !== 'Election Not Started' &&
    props.electionPhase !== 'No Active Election' &&
    props.electionPhase !== lastSeenPhase.value
  ) {
    count += 1;
  }
  count += pendingApps.value.filter(
    app => app.resolvedStatus === 'pending' && !readNotifs.value.includes(app.id)
  ).length;
  count += uniqueAdminPasswordResetRequests.value.filter(r => !r.isRead).length;
  return count;
});

const hasUnreadNotifications = computed(() => unreadNotifCount.value > 0);

const getAppNotifStatusMeta = (status?: string) => {
  switch (status) {
    case 'approved':
      return { label: 'Approved', badgeClass: 'al-status-badge--green', icon: CheckCircle2 };
    case 'waiting_president':
      return { label: 'Awaiting President', badgeClass: 'al-status-badge--blue', icon: Clock };
    case 'rejected':
      return { label: 'Rejected', badgeClass: 'al-status-badge--red', icon: XCircle };
    default:
      return { label: 'Pending', badgeClass: 'al-status-badge--amber', icon: Clock };
  }
};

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
    // Mark all currently listed candidate applications as seen
    pendingApps.value.forEach(app => markAsRead(app.id));
  }
};

const handleAdminNotifClickOutside = (e: MouseEvent) => {
  if (
    showNotificationsDropdown.value &&
    adminNotifDropdownRef.value &&
    !adminNotifDropdownRef.value.contains(e.target as Node)
  ) {
    showNotificationsDropdown.value = false;
  }
};

const handleAdminNotifEscape = (e: KeyboardEvent) => {
  if (e.key === 'Escape' && showNotificationsDropdown.value) {
    showNotificationsDropdown.value = false;
  }
};

const checkPendingApplications = async () => {
  try {
    const [apps, allCandidates] = await Promise.all([
      candidateService.getAllApplications(true),
      candidateService.getAllCandidates(true),
    ]);

    // Cross-reference live candidate statuses so approved/rejected candidates never display as Pending
    pendingApps.value = apps
      .filter(app => app.status !== 'draft')
      .map(app => {
        const candidateMatches = allCandidates.filter(
          c => c.id === app.id || c.studentId === app.studentId
        );
        const matchedCandidate =
          candidateMatches.find(c => c.id === app.id) ||
          candidateMatches.find(c => c.status === 'approved') ||
          candidateMatches.find(c => c.status === 'rejected') ||
          candidateMatches.find(c => c.status === 'pending_president_approval') ||
          candidateMatches[0];
        const isIndependent = !app.partyAffiliation || app.partyAffiliation.trim().toLowerCase() === 'independent';
        const isPresident = app.positionApplying === 'President';

        let resolvedStatus: 'approved' | 'rejected' | 'waiting_president' | 'pending' = 'pending';
        if (matchedCandidate?.status === 'approved') {
          resolvedStatus = 'approved';
        } else if (matchedCandidate?.status === 'rejected' || app.status === 'rejected') {
          resolvedStatus = 'rejected';
        } else if (
          matchedCandidate?.status === 'pending_president_approval' ||
          (app.status === 'approved' && !isIndependent && !isPresident)
        ) {
          resolvedStatus = 'waiting_president';
        } else if (app.status === 'approved' && (isIndependent || isPresident) && !matchedCandidate) {
          resolvedStatus = 'approved';
        }

        return {
          ...app,
          photoUrl: app.photoUrl || matchedCandidate?.photoUrl || matchedCandidate?.photo,
          resolvedStatus,
        };
      })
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
  loadPhoto();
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
    document.addEventListener('mousedown', handleAdminNotifClickOutside);
    document.addEventListener('keydown', handleAdminNotifEscape);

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
  document.removeEventListener('mousedown', handleAdminNotifClickOutside);
  document.removeEventListener('keydown', handleAdminNotifEscape);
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
      return 'al-phase--filing';
    case 'Voting':
      return 'al-phase--voting';
    case 'Result':
      return 'al-phase--result';
    case 'Election Not Started':
      return 'al-phase--idle';
    case 'Between Phases':
      return 'al-phase--between';
    default:
      return 'al-phase--ended';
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
  { id: 'form-officials',           label: 'Form Officials',        icon: FileSignature },
  { id: 'password-management',      label: 'Passwords',             icon: Lock },
  { id: 'monitoring-header',        label: 'MONITORING', isHeader: true },
  { id: 'monitoring',               label: 'Live Dashboard',        icon: BarChart3 },
  { id: 'post-election',            label: 'Results',               icon: BarChart3 },
  { id: 'oversight-header',         label: 'OVERSIGHT',  isHeader: true },
  { id: 'activity-logs',            label: 'Audit Logs',            icon: ClipboardList },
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
    case 'form-officials':
      return {
        title: 'Candidacy Form Officials',
        subtitle: 'Edit registrars, certifying officers, CeSA sponsors, and COMELEC signatories',
        icon: FileSignature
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
        title: 'Audit Logs',
        subtitle: 'Track election schedule updates, candidate decisions, tie breakers, publications, and archived trails',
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
  <div class="al-root" style="height: var(--app-h, 100vh);">
    <!-- Mobile Overlay -->
    <div
      v-if="isMobileMenuOpen"
      @click="isMobileMenuOpen = false"
      @touchstart="isMobileMenuOpen = false"
      class="al-overlay md:hidden"
    ></div>

    <!-- Sidebar -->
    <aside
      :class="[
        'app-sidebar al-sidebar fixed top-0 left-0 z-50 w-[240px] flex-shrink-0 flex flex-col overflow-hidden transition-transform duration-300 ease-in-out',
        isMobileMenuOpen ? 'translate-x-0' : 'mobile-sidebar-hide md:translate-x-0'
      ]"
      style="height: var(--app-h, 100vh);"
    >
      <!-- Sidebar Brand Header -->
      <div class="al-sidebar-head">
        <div class="al-brand">
          <img :src="mmaLogo" alt="MMA Logo" class="al-brand-logo" />
          <div class="al-brand-text">
            <h1>Mindanao Mission Academy</h1>
            <span>CeSA Election System</span>
          </div>
        </div>
      </div>

      <!-- Navigation -->
      <nav class="al-nav [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]" aria-label="Portal Navigation">
        <ul class="al-nav-list">
          <li
            v-for="(item, index) in menuItems"
            :key="item.id"
            :class="[item.isHeader ? (index !== 0 ? 'al-nav-section al-nav-section--spaced' : 'al-nav-section') : 'al-nav-item']"
          >
            <span v-if="item.isHeader" class="al-nav-header">{{ item.label }}</span>
            <button
              v-else
              type="button"
              @click="emit('moduleChange', item.id); isMobileMenuOpen = false"
              :class="['al-nav-btn', { 'al-nav-btn--active': activeModule === item.id }]"
            >
              <component :is="item.icon" class="al-nav-ico" aria-hidden="true" />
              <span class="al-nav-label">{{ item.label }}</span>
            </button>
          </li>
        </ul>
      </nav>

      <!-- Account Section (pinned to bottom) -->
      <div class="al-account-wrap">
        <button
          type="button"
          @click="openSettings()"
          class="al-account-btn"
        >
          <div class="al-account-avatar">
            <img v-if="profilePhoto" :src="profilePhoto" alt="Profile" />
            <User v-else aria-hidden="true" />
          </div>
          <div class="al-account-info">
            <p class="al-account-name">{{ displayName }}</p>
            <p class="al-account-role">{{ getRoleDisplayName }}</p>
          </div>
        </button>
      </div>
    </aside>

    <!-- Main Content Column -->
    <div class="al-main-col desktop-content-margin">
      <!-- Top Bar matching LandingPage header -->
      <header class="app-topbar al-topbar">
        <!-- Left: Mobile Menu + Header Title -->
        <div class="topbar-left al-topbar-left">
          <button
            type="button"
            @click="isMobileMenuOpen = true"
            class="topbar-menu-btn hide-on-desktop al-menu-btn"
            aria-label="Open navigation menu"
          >
            <Menu aria-hidden="true" />
          </button>

          <slot name="header">
            <div class="al-title-block">
              <h1 class="topbar-title al-topbar-title">
                {{ currentHeaderInfo.title }}
              </h1>
              <p class="topbar-subtitle al-topbar-subtitle">
                {{ currentHeaderInfo.subtitle }}
              </p>
            </div>
          </slot>
        </div>

        <!-- Right: Phase Pill & Notification Bell -->
        <div class="topbar-actions al-topbar-actions">
          <span
            :class="[
              'phase-indicator-badge al-phase',
              phaseColor
            ]"
          >
            <i aria-hidden="true"></i>
            <span>{{ electionPhase }}</span>
          </span>

          <template v-if="isMainAdmin">
            <div class="al-notif-wrap" ref="adminNotifDropdownRef">
              <button
                type="button"
                @click="toggleNotificationsMenu"
                class="topbar-bell al-bell"
                :aria-expanded="showNotificationsDropdown"
                :aria-label="`${unreadNotifCount} unread notification${unreadNotifCount !== 1 ? 's' : ''}`"
                :title="`${unreadNotifCount} unread notification${unreadNotifCount !== 1 ? 's' : ''}`"
              >
                <Bell aria-hidden="true" />
                <span
                  v-if="unreadNotifCount > 0"
                  class="topbar-bell-count al-bell-count"
                >{{ unreadNotifCount }}</span>
              </button>

              <!-- Notifications Dropdown (LandingPage Ballot / Card Aesthetic) -->
              <Transition name="al-notif-pop">
                <div v-if="showNotificationsDropdown" class="notif-dropdown notif-dropdown--admin al-notif-panel" role="dialog" aria-label="Notifications">
                  <div class="al-notif-head">
                    <div class="al-notif-head-left">
                      <span class="al-notif-head-ico" aria-hidden="true">
                        <Bell />
                      </span>
                      <div class="min-w-0">
                        <div class="al-notif-title-row">
                          <h3>Notifications</h3>
                          <span class="al-notif-chip">
                            {{ unreadNotifCount > 0 ? `${unreadNotifCount} new` : 'Up to date' }}
                          </span>
                        </div>
                        <p class="al-notif-head-sub">Election alerts, applications &amp; resets</p>
                      </div>
                    </div>
                    <button type="button" @click="showNotificationsDropdown = false" aria-label="Close notifications" class="al-notif-close">
                      <X aria-hidden="true" />
                    </button>
                  </div>

                  <div class="al-notif-body">
                    <div v-if="!notificationPrefs.system" class="al-notif-empty">
                      <span class="al-notif-empty-badge" aria-hidden="true">
                        <Bell />
                      </span>
                      <p class="al-notif-empty-title">Notifications are paused</p>
                      <p class="al-notif-empty-sub">System alerts are currently disabled in your preferences.</p>
                      <button
                        type="button"
                        @click="showNotificationsDropdown = false; activeSettingsView = 'notifications'; showUserMenu = true"
                        class="al-btn al-btn--soft al-btn--sm"
                      >
                        Enable in Settings
                      </button>
                    </div>
                    <div
                      v-else-if="allAdminNotifications.length === 0 && (electionPhase === 'Election Not Started' || electionPhase === 'No Active Election')"
                      class="al-notif-empty"
                    >
                      <span class="al-notif-empty-badge" aria-hidden="true">
                        <Bell />
                      </span>
                      <p class="al-notif-empty-title">All caught up</p>
                      <p class="al-notif-empty-sub">New applications and reset requests will appear here.</p>
                    </div>
                    <div v-else class="al-notif-list">
                      <!-- Election Phase Notification -->
                      <div
                        v-if="electionPhase !== 'Election Not Started' && electionPhase !== 'No Active Election'"
                        class="al-notif-phase-card"
                      >
                        <div class="al-notif-phase-ico" aria-hidden="true">
                          <Settings />
                        </div>
                        <div class="al-notif-phase-copy">
                          <div class="al-notif-phase-top">
                            <p class="al-notif-phase-title">Election Status Update</p>
                            <span :class="['al-notif-phase-pill', phaseColor]">
                              <i aria-hidden="true"></i>
                              <span>{{ electionPhase }}</span>
                            </span>
                          </div>
                          <p class="al-notif-phase-desc">
                            The current election phase is <strong>{{ electionPhase }}</strong>.
                          </p>
                        </div>
                      </div>

                      <!-- Unified Notifications Sorted by Most Recent -->
                      <template v-for="item in allAdminNotifications" :key="item.id">
                        <!-- 1. Password Reset Request Card -->
                        <div
                          v-if="item.type === 'password_reset'"
                          class="al-pw-notif-card"
                          :class="item.data.isRead ? 'al-pw-notif-card--read' : 'al-pw-notif-card--unread'"
                        >
                          <div class="al-pw-notif-top">
                            <div class="al-pw-notif-user">
                              <div
                                class="al-pw-notif-ico"
                                :class="item.data.isRead ? 'al-pw-notif-ico--read' : 'al-pw-notif-ico--unread'"
                              >
                                <KeyRound aria-hidden="true" />
                              </div>
                              <div class="min-w-0 flex-1">
                                <div class="al-pw-notif-name-row">
                                  <span v-if="!item.data.isRead" class="al-unread-dot" aria-hidden="true"></span>
                                  <p class="al-pw-notif-name">
                                    {{ getSubAdminInfo(item.data).name }}
                                  </p>
                                </div>
                                <p class="al-pw-notif-sub">Sub-Admin Password Reset Request</p>
                              </div>
                            </div>

                            <div class="al-pw-notif-status-col">
                              <span
                                class="al-pw-status-pill"
                                :class="item.data.isRead ? 'al-pw-status-pill--read' : 'al-pw-status-pill--unread'"
                              >
                                <Check v-if="item.data.isRead" aria-hidden="true" />
                                <Clock v-else aria-hidden="true" />
                                {{ item.data.isRead ? 'Resolved' : 'Pending' }}
                              </span>
                              <p class="al-pw-notif-date">{{ formatNotifDate(item.data.createdAt) }}</p>
                            </div>
                          </div>

                          <div class="al-pw-notif-meta">
                            <span :class="['al-pw-role-pill', getRoleBadgeClass(getSubAdminInfo(item.data).role)]">
                              {{ getSubAdminInfo(item.data).roleLabel }}
                            </span>
                            <span v-if="item.data.requestCount > 1" class="al-pw-count-pill">
                              {{ item.data.requestCount }} requests
                            </span>
                            <span v-if="getSubAdminInfo(item.data).email" class="al-pw-notif-email" :title="getSubAdminInfo(item.data).email">
                              {{ getSubAdminInfo(item.data).email }}
                            </span>
                          </div>

                          <div v-if="getCustomNotes(item.data)" class="al-pw-note-box">
                            "{{ getCustomNotes(item.data) }}"
                          </div>
                          <p v-else class="al-pw-note-muted">
                            Requested a password reset for administrative portal access.
                          </p>

                          <div class="al-pw-notif-foot">
                            <template v-if="!item.data.isRead">
                              <button
                                type="button"
                                @click="promptResetSubAdmin(item.data)"
                                class="al-btn al-btn--brand al-btn--sm al-btn--full"
                              >
                                <KeyRound aria-hidden="true" />
                                <span>Reset Password</span>
                              </button>
                              <button
                                type="button"
                                @click="showNotificationsDropdown = false; emit('moduleChange', 'password-management')"
                                class="al-pw-link-btn"
                              >
                                Open in Password Management
                              </button>
                            </template>
                            <div v-else class="al-pw-resolved-box">
                              <CheckCircle aria-hidden="true" />
                              <span>Password reset completed &amp; notified</span>
                            </div>
                          </div>
                        </div>

                        <!-- 2. Candidate Application Card -->
                        <button
                          v-else-if="item.type === 'candidacy_application'"
                          type="button"
                          class="al-app-notif-card group"
                          :class="readNotifs.includes(item.data.id) ? 'al-app-notif-card--read' : 'al-app-notif-card--unread'"
                          @click="markAsRead(item.data.id); showNotificationsDropdown = false; emit('moduleChange', 'candidate-management')"
                        >
                          <div class="al-app-notif-avatar">
                            <img v-if="item.data.photoUrl" :src="item.data.photoUrl" alt="" />
                            <span v-else>{{ (item.data.fullName || '').split(' ').filter(Boolean).map((n: string) => n[0]).slice(0, 2).join('').toUpperCase() || 'CA' }}</span>
                          </div>
                          <div class="al-app-notif-body">
                            <div class="al-app-notif-top">
                              <div class="al-app-notif-title-wrap">
                                <span v-if="!readNotifs.includes(item.data.id)" class="al-unread-dot" aria-hidden="true"></span>
                                <p class="al-app-notif-title">{{ item.data.fullName }}</p>
                              </div>
                              <span :class="['al-status-badge', getAppNotifStatusMeta(item.data.resolvedStatus).badgeClass]">
                                <component :is="getAppNotifStatusMeta(item.data.resolvedStatus).icon" aria-hidden="true" />
                                <span>{{ getAppNotifStatusMeta(item.data.resolvedStatus).label }}</span>
                              </span>
                            </div>
                            <p class="al-app-notif-msg">
                              Applied for <strong class="al-app-pos">{{ item.data.positionApplying }}</strong><template v-if="item.data.partyAffiliation"> · {{ item.data.partyAffiliation }}</template>
                            </p>
                            <div class="al-app-notif-meta">
                              <span>Candidate Application</span>
                              <span v-if="formatNotifDate(item.data.submittedDate)" aria-hidden="true">·</span>
                              <span v-if="formatNotifDate(item.data.submittedDate)">{{ formatNotifDate(item.data.submittedDate) }}</span>
                            </div>
                          </div>
                          <ChevronRight class="al-app-arrow" aria-hidden="true" />
                        </button>
                      </template>
                    </div>
                  </div>
                </div>
              </Transition>
            </div>
          </template>
          <template v-else>
            <slot name="header-actions"></slot>
          </template>
        </div>
      </header>

      <!-- Content Area -->
      <main class="al-main">
        <slot></slot>
      </main>
    </div>

    <!-- Account Settings Modal -->
    <BaseModal v-model:open="showUserMenu" maxWidth="md">
      <header class="al-modal-head">
        <div class="al-modal-head-left">
          <button
            v-if="activeSettingsView !== 'menu'"
            type="button"
            @click="goBack()"
            aria-label="Back to settings menu"
            class="al-modal-back"
          >
            <ArrowLeft aria-hidden="true" />
          </button>
          <span v-else class="al-modal-ico" aria-hidden="true"><User /></span>
          <div>
            <h2>
              {{ activeSettingsView === 'menu' ? 'Account Settings' :
                 activeSettingsView === 'profile' ? 'View Profile' :
                 activeSettingsView === 'edit-profile' ? 'Edit Profile' :
                 activeSettingsView === 'change-password' ? 'Change Password' :
                 activeSettingsView === 'notifications-list' ? 'Notifications' : 'Notification Settings' }}
            </h2>
            <p>{{ displayName }} · {{ getRoleDisplayName }}</p>
          </div>
        </div>
        <button type="button" @click="closeSettings()" aria-label="Close modal" class="al-modal-close">
          <X aria-hidden="true" />
        </button>
      </header>

      <div class="al-modal-scroll">
        <!-- MAIN MENU -->
        <div v-if="activeSettingsView === 'menu'" class="al-modal-body">
          <div class="al-settings-profile-summary">
            <div class="al-settings-avatar">
              <img v-if="profilePhoto" :src="profilePhoto" alt="Profile" />
              <div v-else class="al-settings-avatar-fallback">
                <User aria-hidden="true" />
              </div>
            </div>
            <div>
              <p class="al-settings-name">{{ displayName }}</p>
              <p class="al-settings-role">{{ getRoleDisplayName }}</p>
              <p v-if="userEmail" class="al-settings-email">{{ userEmail }}</p>
            </div>
          </div>

          <div class="al-settings-list">
            <button type="button" @click="activeSettingsView = 'profile'" class="al-settings-row">
              <div class="al-settings-row-left">
                <span class="al-row-ico al-row-ico--blue" aria-hidden="true"><Eye /></span>
                <span>View Profile</span>
              </div>
              <ChevronRight class="al-row-chevron" aria-hidden="true" />
            </button>

            <button type="button" @click="editName = displayName; activeSettingsView = 'edit-profile'" class="al-settings-row">
              <div class="al-settings-row-left">
                <span class="al-row-ico al-row-ico--green" aria-hidden="true"><Edit2 /></span>
                <span>Edit Profile / Name</span>
              </div>
              <ChevronRight class="al-row-chevron" aria-hidden="true" />
            </button>

            <button type="button" @click="currentPassword = ''; newPassword = ''; confirmPassword = ''; activeSettingsView = 'change-password'" class="al-settings-row">
              <div class="al-settings-row-left">
                <span class="al-row-ico al-row-ico--amber" aria-hidden="true"><Lock /></span>
                <span>Change Password</span>
              </div>
              <ChevronRight class="al-row-chevron" aria-hidden="true" />
            </button>

            <button v-if="isMainAdmin" type="button" @click="activeSettingsView = 'notifications'" class="al-settings-row">
              <div class="al-settings-row-left">
                <span class="al-row-ico al-row-ico--gold" aria-hidden="true"><Bell /></span>
                <span>Notification Settings</span>
              </div>
              <ChevronRight class="al-row-chevron" aria-hidden="true" />
            </button>

            <div class="al-settings-divider">
              <button type="button" @click="emit('logout')" class="al-settings-row al-settings-row--danger">
                <div class="al-settings-row-left">
                  <span class="al-row-ico al-row-ico--red" aria-hidden="true"><LogOut /></span>
                  <span>Sign Out</span>
                </div>
              </button>
            </div>
          </div>
        </div>

        <!-- VIEW PROFILE -->
        <div v-else-if="activeSettingsView === 'profile'" class="al-modal-body">
          <div class="al-profile-hero">
            <div class="al-profile-avatar-lg">
              <img v-if="profilePhoto" :src="profilePhoto" alt="Profile" />
              <div v-else class="al-settings-avatar-fallback">
                <User aria-hidden="true" />
              </div>
            </div>
          </div>

          <div class="al-kv-list">
            <div class="al-kv-item">
              <span class="al-kv-label">Full Name</span>
              <span class="al-kv-val">{{ displayName }}</span>
            </div>
            <div class="al-kv-item">
              <span class="al-kv-label">Role</span>
              <span class="al-kv-val">{{ getRoleDisplayName }}</span>
            </div>

            <template v-if="userRole === 'teacher'">
              <div class="al-kv-item">
                <span class="al-kv-label">Teacher Position</span>
                <span class="al-kv-val al-kv-val--brand">{{ teacherPositionLabel }}</span>
              </div>

              <div v-if="teacherPositionLabel !== 'Adviser' && teacherSubject" class="al-kv-item">
                <span class="al-kv-label">Subject Field</span>
                <span class="al-kv-val">{{ teacherSubject }}</span>
              </div>

              <div v-if="teacherGrade" class="al-kv-item">
                <span class="al-kv-label">Advisory Grade Level</span>
                <span class="al-kv-val">Grade {{ teacherGrade }}</span>
              </div>

              <div v-if="teacherSectionName" class="al-kv-item">
                <span class="al-kv-label">Advisory Section</span>
                <span class="al-kv-val">{{ teacherSectionName }}</span>
              </div>
            </template>

            <div v-if="userEmail" class="al-kv-item">
              <span class="al-kv-label">Email Address</span>
              <span class="al-kv-val">{{ userEmail }}</span>
            </div>
          </div>
        </div>

        <!-- EDIT PROFILE -->
        <div v-else-if="activeSettingsView === 'edit-profile'" class="al-modal-body">
          <div class="al-edit-photo-wrap">
            <div class="al-profile-avatar-lg al-profile-avatar-lg--interactive">
              <img v-if="profilePhoto" :src="profilePhoto" alt="Profile" />
              <div v-else class="al-settings-avatar-fallback">
                <User aria-hidden="true" />
              </div>
              <button
                type="button"
                @click="photoInput?.click()"
                aria-label="Upload new profile photo"
                class="al-photo-overlay"
              >
                <Camera aria-hidden="true" />
              </button>
            </div>
            <input ref="photoInput" type="file" accept="image/*" class="al-hidden-input" @change="handlePhotoChange" />
            <button
              type="button"
              @click="photoInput?.click()"
              class="al-btn al-btn--soft al-btn--sm"
            >
              <Upload aria-hidden="true" />
              <span>{{ profilePhoto ? 'Change Photo' : 'Upload Photo' }}</span>
            </button>
            <p class="al-hint">Max 2 MB · JPG, PNG, or WEBP</p>
          </div>

          <div class="al-form-stack">
            <div class="al-field">
              <label for="al-edit-name" class="al-label">Display Name</label>
              <input id="al-edit-name" v-model="editName" type="text" class="al-input" placeholder="Enter your name" />
            </div>
            <div v-if="userEmail" class="al-field">
              <label for="al-edit-email" class="al-label">Email Address</label>
              <input id="al-edit-email" :value="userEmail" disabled type="text" class="al-input al-input--disabled" />
              <p class="al-hint">Email cannot be changed here</p>
            </div>
          </div>

          <button
            type="button"
            @click="saveProfile"
            :disabled="isSavingName"
            class="al-btn al-btn--brand al-btn--full"
          >
            <Loader2 v-if="isSavingName" class="al-spin" aria-hidden="true" />
            <Save v-else aria-hidden="true" />
            <span>{{ isSavingName ? 'Saving…' : 'Save Changes' }}</span>
          </button>
        </div>

        <!-- CHANGE PASSWORD -->
        <div v-else-if="activeSettingsView === 'change-password'" class="al-modal-body">
          <div class="al-form-stack">
            <div class="al-field">
              <label for="al-curr-pw" class="al-label">Current Password</label>
              <div class="al-pw-wrap">
                <input
                  id="al-curr-pw"
                  v-model="currentPassword"
                  :type="showCurrentPw ? 'text' : 'password'"
                  class="al-input al-input--pw"
                  placeholder="Enter current password"
                />
                <button type="button" @click="showCurrentPw = !showCurrentPw" aria-label="Toggle current password visibility" class="al-pw-toggle">
                  <EyeOff v-if="showCurrentPw" aria-hidden="true" />
                  <Eye v-else aria-hidden="true" />
                </button>
              </div>
            </div>

            <div class="al-field">
              <label for="al-new-pw" class="al-label">New Password</label>
              <div class="al-pw-wrap">
                <input
                  id="al-new-pw"
                  v-model="newPassword"
                  :type="showNewPw ? 'text' : 'password'"
                  class="al-input al-input--pw"
                  placeholder="Enter new password"
                />
                <button type="button" @click="showNewPw = !showNewPw" aria-label="Toggle new password visibility" class="al-pw-toggle">
                  <EyeOff v-if="showNewPw" aria-hidden="true" />
                  <Eye v-else aria-hidden="true" />
                </button>
              </div>
            </div>

            <div class="al-field">
              <label for="al-confirm-pw" class="al-label">Confirm New Password</label>
              <div class="al-pw-wrap">
                <input
                  id="al-confirm-pw"
                  v-model="confirmPassword"
                  :type="showConfirmPw ? 'text' : 'password'"
                  class="al-input al-input--pw"
                  placeholder="Confirm new password"
                />
                <button type="button" @click="showConfirmPw = !showConfirmPw" aria-label="Toggle confirm password visibility" class="al-pw-toggle">
                  <EyeOff v-if="showConfirmPw" aria-hidden="true" />
                  <Eye v-else aria-hidden="true" />
                </button>
              </div>
              <p v-if="confirmPassword && newPassword !== confirmPassword" class="al-pw-mismatch">Passwords do not match</p>
              <p v-else-if="confirmPassword && newPassword === confirmPassword" class="al-pw-match">
                <CheckCircle aria-hidden="true" /> Passwords match
              </p>
            </div>
          </div>

          <button
            type="button"
            @click="changePassword"
            :disabled="isSavingPassword"
            class="al-btn al-btn--brand al-btn--full"
          >
            <Loader2 v-if="isSavingPassword" class="al-spin" aria-hidden="true" />
            <Lock v-else aria-hidden="true" />
            <span>{{ isSavingPassword ? 'Updating…' : 'Update Password' }}</span>
          </button>
        </div>

        <!-- NOTIFICATION SETTINGS -->
        <div v-else-if="activeSettingsView === 'notifications'" class="al-modal-body">
          <p class="al-hint">Select notification types to enable or disable</p>

          <button
            type="button"
            @click="toggleNotif('system')"
            :class="['al-toggle-card', { 'al-toggle-card--on': notificationPrefs.system }]"
          >
            <div>
              <p class="al-toggle-title">System &amp; Candidacy Alerts</p>
              <p class="al-toggle-sub">Election updates, alerts, and new applications</p>
            </div>
            <div :class="['al-toggle-check', { 'al-toggle-check--on': notificationPrefs.system }]">
              <CheckCircle v-if="notificationPrefs.system" aria-hidden="true" />
            </div>
          </button>

          <button
            type="button"
            @click="toggleNotif('email')"
            :class="['al-toggle-card', { 'al-toggle-card--on': notificationPrefs.email }]"
          >
            <div>
              <p class="al-toggle-title">Email Notifications</p>
              <p class="al-toggle-sub">Get notified via email</p>
            </div>
            <div :class="['al-toggle-check', { 'al-toggle-check--on': notificationPrefs.email }]">
              <CheckCircle v-if="notificationPrefs.email" aria-hidden="true" />
            </div>
          </button>
        </div>
      </div>
    </BaseModal>

    <!-- Reset Sub-Admin Password Modal -->
    <BaseModal :open="!!resetTarget" @update:open="!$event && (resetTarget = null)" maxWidth="md">
      <template #header>
        <div class="al-modal-head">
          <div class="al-modal-head-left">
            <span class="al-modal-ico" aria-hidden="true"><KeyRound /></span>
            <div>
              <h2>Reset Sub-Admin Password</h2>
              <p>Reset to default password</p>
            </div>
          </div>
          <button type="button" @click="resetTarget = null" aria-label="Close modal" class="al-modal-close">
            <X aria-hidden="true" />
          </button>
        </div>
      </template>

      <div v-if="resetTarget" class="al-modal-body">
        <div class="al-reset-target-box">
          <div>
            <p class="al-reset-target-sub">Administrator Account</p>
            <p class="al-reset-target-name">{{ resetTarget.name }}</p>
            <p class="al-reset-target-email">{{ resetTarget.email }}</p>
          </div>
          <span :class="['px-2.5 py-1 rounded-full text-xs font-bold border shadow-xs', getRoleBadgeClass(resetTarget.role)]">
            {{ rbacService.getRoleLabel(resetTarget.role as any) || resetTarget.role || 'Sub-Admin' }}
          </span>
        </div>

        <p class="al-reset-copy">
          The administrator's password will be reset to their default password (<code class="al-code-pill">{{ targetDefaultPassword }}</code>). An automated confirmation email containing their updated credentials will be securely dispatched to <strong>{{ resetTarget.email }}</strong>.
        </p>

        <div class="al-warn-box">
          <Shield aria-hidden="true" />
          <span>The sub-administrator will immediately use this default password to log in and can update it in their profile settings.</span>
        </div>

        <div class="al-modal-actions">
          <button
            type="button"
            @click="resetTarget = null"
            class="al-btn al-btn--ghost al-btn--flex"
            :disabled="isResetting"
          >
            Cancel
          </button>
          <button
            type="button"
            @click="handleForceReset"
            :disabled="isResetting"
            class="al-btn al-btn--brand al-btn--flex"
          >
            <Loader2 v-if="isResetting" class="al-spin" aria-hidden="true" />
            <KeyRound v-else aria-hidden="true" />
            <span>{{ isResetting ? 'Resetting…' : 'Confirm Reset' }}</span>
          </button>
        </div>
      </div>
    </BaseModal>
  </div>
</template>

<style scoped>
.al-root {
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

.al-overlay {
  position: fixed;
  inset: 0;
  background: rgba(15, 27, 61, 0.45);
  backdrop-filter: blur(2px);
  z-index: 40;
  cursor: pointer;
}

/* Sidebar matching LandingPage */
.al-sidebar {
  background: #ffffff;
  border-right: 1px solid var(--line);
  box-shadow: 4px 0 24px rgba(15, 27, 61, 0.05);
}

.al-sidebar-head {
  height: 76px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  padding: 0 16px;
  background: rgba(255, 255, 255, 0.96);
  border-bottom: 3px solid var(--gold);
}

.al-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}

.al-brand-logo {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  object-fit: cover;
  flex: none;
}

.al-brand-text {
  min-width: 0;
}

.al-brand-text h1 {
  margin: 0;
  font-family: var(--head);
  font-size: 0.9rem;
  font-weight: 700;
  line-height: 1.18;
  color: var(--fg);
}

.al-brand-text span {
  display: block;
  margin-top: 1px;
  font-size: 0.72rem;
  color: var(--muted);
}

/* Sidebar Nav */
.al-nav {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: none;
  -ms-overflow-style: none;
  padding: 8px 10px;
}

.al-nav::-webkit-scrollbar {
  display: none;
}

.al-nav-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 1.5px;
}

.al-nav-section {
  padding: 2px 10px;
}

.al-nav-section--spaced {
  margin-top: 6px;
}

.al-nav-header {
  display: block;
  font-size: 0.66rem;
  font-weight: 700;
  line-height: 1.15;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #64748b;
}

.al-nav-btn {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7.5px 12px;
  border-radius: 11px;
  border: 0;
  background: transparent;
  color: #334155;
  font-family: var(--body);
  font-size: 0.87rem;
  font-weight: 600;
  line-height: 1.25;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
}

.al-nav-btn:hover {
  background: var(--soft);
  color: var(--brand);
}

.al-nav-btn--active {
  background: var(--brand);
  color: #ffffff;
  box-shadow: 0 5px 14px rgba(29, 78, 216, 0.24);
}

.al-nav-btn--active:hover {
  background: var(--brand-h);
  color: #ffffff;
}

.al-nav-ico {
  width: 18px;
  height: 18px;
  flex: none;
}

.al-nav-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Sidebar Bottom Account Card */
.al-account-wrap {
  padding: 9px 10px;
  border-top: 1px solid var(--line);
  flex-shrink: 0;
  background: #ffffff;
}

.al-account-btn {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 13px;
  background: var(--soft);
  border: 1px solid #c7d9f8;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease;
}

.al-account-btn:hover {
  background: #e0ecff;
  border-color: var(--brand);
}

.al-account-avatar {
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

/* Give slightly more breathing room on medium/tall screens while keeping zero scroll */
@media (min-height: 700px) {
  .al-nav {
    padding: 10px 10px;
  }
  .al-nav-list {
    gap: 2.5px;
  }
  .al-nav-section--spaced {
    margin-top: 8px;
  }
  .al-nav-btn {
    padding: 8.5px 12px;
    font-size: 0.89rem;
  }
  .al-account-wrap {
    padding: 10px 12px;
  }
}

@media (min-height: 820px) {
  .al-nav {
    padding: 12px 10px;
  }
  .al-nav-list {
    gap: 3px;
  }
  .al-nav-section--spaced {
    margin-top: 10px;
  }
  .al-nav-btn {
    padding: 9.5px 12px;
    font-size: 0.9rem;
  }
  .al-account-wrap {
    padding: 12px;
  }
}

/* Compact fallback on very short windows */
@media (max-height: 615px) {
  .al-nav {
    padding: 6px 8px;
  }
  .al-nav-section--spaced {
    margin-top: 4px;
  }
  .al-nav-btn {
    padding: 6px 10px;
    font-size: 0.82rem;
  }
  .al-nav-ico {
    width: 16px;
    height: 16px;
  }
  .al-account-wrap {
    padding: 6px 8px;
  }
  .al-account-btn {
    padding: 6px 8px;
  }
}

.al-account-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.al-account-avatar svg {
  width: 17px;
  height: 17px;
}

.al-account-info {
  min-width: 0;
  flex: 1;
}

.al-account-name {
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

.al-account-role {
  margin: 1px 0 0;
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--brand);
  line-height: 1.2;
}

/* Main Content Area & Top Bar matching LandingPage Header */
.al-main-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow-x: hidden;
}

.al-topbar {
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

.al-topbar-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  flex: 1;
}

.al-menu-btn {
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

.al-menu-btn:hover {
  background: var(--soft);
  border-color: var(--brand);
}

.al-menu-btn svg {
  width: 20px;
  height: 20px;
}

.al-title-block {
  min-width: 0;
}

.al-topbar-title {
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

.al-topbar-subtitle {
  margin: 2px 0 0;
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--muted);
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.al-topbar-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

/* Phase Pill matching LandingPage .eyebrow */
.phase-indicator-badge.al-phase {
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

.al-phase i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: none;
}

.al-phase--filing { background: #eef4ff; border-color: #c7d9f8; color: #1d4ed8; }
.al-phase--filing i { background: #f5b700; }
.al-phase--voting { background: #dcfce7; border-color: #86efac; color: #15803d; }
.al-phase--voting i { background: #16a34a; }
.al-phase--result { background: #fef3c7; border-color: #fde68a; color: #92400e; }
.al-phase--result i { background: #f5b700; }
.al-phase--between { background: #fffbeb; border-color: #fde68a; color: #b45309; }
.al-phase--between i { background: #d97706; }
.al-phase--idle { background: #f1f5f9; border-color: #d5deee; color: #475569; }
.al-phase--idle i { background: #94a3b8; }
.al-phase--ended { background: #fef2f2; border-color: #fecaca; color: #b91c1c; }
.al-phase--ended i { background: #dc2626; }

/* Notification Bell */
.al-notif-wrap {
  position: relative;
}

/* Notifications Dropdown Panel — matches LandingPage .ballot & .card */
.al-notif-panel {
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

.al-notif-pop-enter-active,
.al-notif-pop-leave-active {
  transition: opacity 0.18s cubic-bezier(0.2, 0.7, 0.2, 1), transform 0.18s cubic-bezier(0.2, 0.7, 0.2, 1);
  transform-origin: top right;
}

.al-notif-pop-enter-from,
.al-notif-pop-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.98);
}

.al-notif-head {
  background: linear-gradient(180deg, #eef4ff 0%, #f6f9ff 100%);
  border-bottom: 1px solid var(--line);
  padding: 14px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.al-notif-head-left {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
  flex: 1;
}

.al-notif-head-ico {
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

.al-notif-head-ico svg {
  width: 18px;
  height: 18px;
}

.al-notif-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.al-notif-head h3 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.02rem;
  font-weight: 700;
  letter-spacing: -0.015em;
  color: #0b2a8a;
  line-height: 1.15;
}

.al-notif-chip {
  padding: 2px 10px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid #c7d9f8;
  color: var(--brand);
  font-size: 0.72rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1.3;
}

.al-notif-head-sub {
  margin: 2px 0 0;
  font-size: 0.74rem;
  color: var(--muted);
  line-height: 1.25;
}

.al-notif-close {
  width: 32px;
  height: 32px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: #ffffff;
  color: var(--muted);
  display: grid;
  place-items: center;
  flex: none;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}

.al-notif-close:hover {
  background: var(--soft);
  border-color: #93c5fd;
  color: var(--brand);
}

.al-notif-close:focus-visible {
  outline: 2.5px solid var(--brand);
  outline-offset: 2px;
}

.al-notif-close svg {
  width: 15px;
  height: 15px;
}

.al-notif-body {
  padding: 14px;
  max-height: min(64vh, 520px);
  overflow-y: auto;
  background: #ffffff;
  scrollbar-width: thin;
  scrollbar-color: #c7d9f8 transparent;
}

.al-notif-body::-webkit-scrollbar {
  width: 6px;
}

.al-notif-body::-webkit-scrollbar-track {
  background: transparent;
}

.al-notif-body::-webkit-scrollbar-thumb {
  background: #c7d9f8;
  border-radius: 999px;
}

.al-notif-empty {
  text-align: center;
  padding: 28px 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.al-notif-empty-badge {
  width: 48px;
  height: 48px;
  border-radius: 14px;
  background: var(--soft);
  border: 1px solid #c7d9f8;
  color: var(--brand);
  display: grid;
  place-items: center;
  margin-bottom: 2px;
}

.al-notif-empty-badge svg {
  width: 22px;
  height: 22px;
}

.al-notif-empty-title {
  margin: 0;
  font-family: var(--head);
  font-size: 0.94rem;
  font-weight: 700;
  color: var(--fg);
}

.al-notif-empty-sub {
  margin: 0 0 4px;
  font-size: 0.78rem;
  color: var(--muted);
  max-width: 26ch;
  line-height: 1.45;
}

.al-notif-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* Election Phase Banner matching LandingPage .eyebrow + .opt.on */
.al-notif-phase-card {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 13px 14px;
  border-radius: 16px;
  background: var(--soft);
  border: 1.5px solid #c7d9f8;
}

.al-notif-phase-ico {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  background: var(--gold);
  color: #1a1300;
  display: grid;
  place-items: center;
  flex: none;
}

.al-notif-phase-ico svg {
  width: 18px;
  height: 18px;
}

.al-notif-phase-copy {
  min-width: 0;
  flex: 1;
}

.al-notif-phase-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.al-notif-phase-title {
  margin: 0;
  font-family: var(--head);
  font-size: 0.88rem;
  font-weight: 700;
  color: var(--fg);
}

.al-notif-phase-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 9px;
  border-radius: 999px;
  border: 1px solid;
  font-size: 0.7rem;
  font-weight: 700;
  line-height: 1.3;
  white-space: nowrap;
}

.al-notif-phase-pill i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex: none;
}

.al-notif-phase-pill.al-phase--filing {
  background: #ffffff;
}

.al-notif-phase-desc {
  margin: 4px 0 0;
  font-size: 0.78rem;
  color: var(--muted);
  line-height: 1.45;
}

.al-notif-phase-desc strong {
  color: #0b2a8a;
  font-weight: 600;
}

/* Password Reset Notification Card — LandingPage .opt / .card language */
.al-pw-notif-card {
  border-radius: 16px;
  padding: 13px 14px;
  border: 1.5px solid;
  transition: border-color 0.2s ease, background-color 0.2s ease, box-shadow 0.2s ease;
}

.al-pw-notif-card--read {
  background: #ffffff;
  border-color: var(--line);
}

.al-pw-notif-card--unread {
  background: var(--soft);
  border-color: #93c5fd;
}

.al-pw-notif-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.al-pw-notif-user {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}

.al-pw-notif-ico {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  flex: none;
  border: 1px solid;
}

.al-pw-notif-ico svg {
  width: 17px;
  height: 17px;
}

.al-pw-notif-ico--read {
  background: var(--soft);
  border-color: #c7d9f8;
  color: var(--brand);
}

.al-pw-notif-ico--unread {
  background: var(--gold);
  border-color: #eab308;
  color: #1a1300;
}

.al-pw-notif-name-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.al-pw-notif-name {
  margin: 0;
  font-family: var(--head);
  font-size: 0.9rem;
  font-weight: 700;
  color: var(--fg);
  line-height: 1.25;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.al-pw-notif-sub {
  margin: 2px 0 0;
  font-size: 0.74rem;
  font-weight: 500;
  color: var(--muted);
  line-height: 1.25;
}

.al-pw-notif-meta {
  margin-top: 10px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.al-pw-role-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid;
  font-size: 0.66rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  line-height: 1.3;
}

.al-pw-count-pill {
  padding: 2px 9px;
  border-radius: 999px;
  background: #fef3c7;
  border: 1px solid #fde68a;
  color: #92400e;
  font-size: 0.68rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.al-pw-notif-email {
  font-size: 0.72rem;
  color: var(--muted);
  background: #f8fafc;
  border: 1px solid var(--line);
  border-radius: 999px;
  padding: 2px 9px;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.al-pw-notif-status-col {
  text-align: right;
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
}

.al-pw-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 0.68rem;
  font-weight: 700;
  border: 1px solid;
  white-space: nowrap;
}

.al-pw-status-pill svg {
  width: 11px;
  height: 11px;
}

.al-pw-status-pill--read {
  background: #dcfce7;
  border-color: #bbf7d0;
  color: #15803d;
}

.al-pw-status-pill--unread {
  background: #fef3c7;
  border-color: #fde68a;
  color: #92400e;
}

.al-pw-notif-date {
  margin: 0;
  font-size: 0.7rem;
  font-weight: 500;
  color: #64748b;
  font-variant-numeric: tabular-nums;
}

.al-pw-note-box {
  margin-top: 10px;
  padding: 9px 11px;
  border-radius: 12px;
  background: #f8fafc;
  border: 1px solid var(--line);
  font-size: 0.77rem;
  font-style: italic;
  color: #334155;
  line-height: 1.45;
}

.al-pw-notif-card--unread .al-pw-note-box {
  background: #ffffff;
  border-color: #c7d9f8;
}

.al-pw-note-muted {
  margin: 8px 0 0;
  font-size: 0.77rem;
  color: var(--muted);
  line-height: 1.45;
}

.al-pw-notif-foot {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid rgba(213, 222, 238, 0.85);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.al-pw-link-btn {
  border: 0;
  background: none;
  padding: 4px;
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--brand);
  cursor: pointer;
  border-radius: 8px;
}

.al-pw-link-btn:hover {
  text-decoration: underline;
}

.al-pw-resolved-box {
  padding: 7px 11px;
  border-radius: 12px;
  background: #f0fdf4;
  border: 1px solid #bbf7d0;
  color: #15803d;
  font-size: 0.75rem;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.al-pw-resolved-box svg {
  width: 15px;
  height: 15px;
  flex: none;
}

/* Candidate App Notification Card — LandingPage .opt / .dev-list li style */
.al-app-notif-card {
  width: 100%;
  text-align: left;
  font-family: inherit;
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 13px 14px;
  border-radius: 16px;
  border: 1.5px solid;
  cursor: pointer;
  transition: transform 0.2s cubic-bezier(0.2, 0.7, 0.2, 1), background-color 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}

.al-app-notif-card:focus-visible {
  outline: 2.5px solid var(--brand);
  outline-offset: 2px;
}

.al-app-notif-card--read {
  background: #ffffff;
  border-color: var(--line);
}

.al-app-notif-card--read:hover {
  background: #f8fbff;
  border-color: #93c5fd;
  transform: translateY(-1px);
  box-shadow: 0 10px 24px rgba(29, 78, 216, 0.08);
}

.al-app-notif-card--unread {
  background: var(--soft);
  border-color: #93c5fd;
}

.al-app-notif-card--unread:hover {
  background: #e4eeff;
  border-color: var(--brand);
  transform: translateY(-1px);
  box-shadow: 0 10px 24px rgba(29, 78, 216, 0.12);
}

.al-app-notif-avatar {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--brand);
  color: #ffffff;
  font-family: var(--head);
  font-size: 0.82rem;
  font-weight: 700;
  display: grid;
  place-items: center;
  overflow: hidden;
  flex: none;
  border: 2px solid #ffffff;
  box-shadow: 0 3px 10px rgba(29, 78, 216, 0.18);
}

.al-app-notif-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.al-app-notif-body {
  min-width: 0;
  flex: 1;
}

.al-app-notif-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.al-app-notif-title-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex: 1;
}

.al-unread-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--brand);
  flex: none;
}

.al-app-notif-title {
  margin: 0;
  font-family: var(--head);
  font-size: 0.9rem;
  font-weight: 700;
  color: var(--fg);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.al-status-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 9px;
  border-radius: 999px;
  border: 1px solid;
  font-size: 0.68rem;
  font-weight: 700;
  white-space: nowrap;
  flex: none;
}

.al-status-badge svg {
  width: 11px;
  height: 11px;
  flex: none;
}

.al-status-badge--green { background: #dcfce7; border-color: #bbf7d0; color: #15803d; }
.al-status-badge--red { background: #fee2e2; border-color: #fecaca; color: #b91c1c; }
.al-status-badge--blue { background: #eef4ff; border-color: #c7d9f8; color: #1d4ed8; }
.al-status-badge--amber { background: #fef3c7; border-color: #fde68a; color: #92400e; }

.al-app-notif-msg {
  margin: 3px 0 0;
  font-size: 0.79rem;
  color: var(--muted);
  line-height: 1.4;
}

.al-app-pos {
  color: var(--brand);
  font-weight: 600;
}

.al-app-notif-meta {
  margin-top: 5px;
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 0.7rem;
  font-weight: 500;
  color: #64748b;
  font-variant-numeric: tabular-nums;
}

.al-app-arrow {
  width: 16px;
  height: 16px;
  color: #94a3b8;
  flex: none;
  transition: transform 0.16s ease, color 0.16s ease;
}

.al-app-notif-card:hover .al-app-arrow {
  color: var(--brand);
  transform: translateX(2px);
}

.al-main {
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
  .al-topbar {
    padding: 0 28px;
  }
}
</style>

<style>
/* Shared Topbar Bell & Teleported Modals */
.al-bell {
  position: relative;
  width: 42px;
  height: 42px;
  border-radius: 999px;
  background: #eef4ff;
  border: 1px solid #c7d9f8;
  color: #1d4ed8;
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease;
}

.al-bell:hover {
  background: #dce8ff;
  border-color: #1d4ed8;
}

.al-bell svg {
  width: 20px;
  height: 20px;
}

.al-bell-count {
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

.al-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 42px;
  padding: 0 18px;
  border-radius: 999px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.86rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: transform 0.16s ease, background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}

.al-btn svg {
  width: 16px;
  height: 16px;
  flex: none;
}

.al-btn--sm {
  min-height: 36px;
  padding: 0 14px;
  font-size: 0.8rem;
}

.al-btn--full {
  width: 100%;
}

.al-btn--flex {
  flex: 1;
}

.al-btn--brand {
  background: #1d4ed8;
  border: 0;
  color: #ffffff;
  box-shadow: 0 6px 16px rgba(29, 78, 216, 0.24);
}

.al-btn--brand:hover:not(:disabled) {
  background: #1741b8;
  transform: translateY(-1px);
}

.al-btn--soft {
  background: #eef4ff;
  border: 1.5px solid #c7d9f8;
  color: #1d4ed8;
}

.al-btn--soft:hover:not(:disabled) {
  background: #dce8ff;
  border-color: #93c5fd;
}

.al-btn--ghost {
  background: #ffffff;
  border: 1.5px solid #d5deee;
  color: #0f1b3d;
}

.al-btn--ghost:hover:not(:disabled) {
  border-color: #1d4ed8;
  color: #1d4ed8;
}

.al-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.al-modal-head {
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

.al-modal-head-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.al-modal-ico {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  background: #f5b700;
  color: #1a1300;
  display: grid;
  place-items: center;
  flex: none;
}

.al-modal-ico svg {
  width: 19px;
  height: 19px;
}

.al-modal-back {
  width: 36px;
  height: 36px;
  border-radius: 999px;
  border: 0;
  background: rgba(255, 255, 255, 0.16);
  color: #ffffff;
  display: grid;
  place-items: center;
  cursor: pointer;
  flex: none;
}

.al-modal-back:hover {
  background: rgba(255, 255, 255, 0.24);
}

.al-modal-back svg {
  width: 17px;
  height: 17px;
}

.al-modal-head h2 {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.08rem;
  font-weight: 700;
  color: #ffffff;
}

.al-modal-head p {
  margin: 2px 0 0;
  font-size: 0.76rem;
  color: #dbeafe;
}

.al-modal-close {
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

.al-modal-close:hover {
  background: rgba(255, 255, 255, 0.16);
}

.al-modal-close svg {
  width: 18px;
  height: 18px;
}

.al-modal-scroll {
  flex: 1;
  overflow-y: auto;
}

.al-modal-body {
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  color: #0f1b3d;
}

.al-settings-profile-summary {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 14px;
  border-radius: 16px;
  background: #eef4ff;
  border: 1px solid #c7d9f8;
}

.al-settings-avatar {
  width: 54px;
  height: 54px;
  border-radius: 50%;
  overflow: hidden;
  border: 2px solid #ffffff;
  box-shadow: 0 4px 12px rgba(29, 78, 216, 0.18);
  flex: none;
}

.al-settings-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.al-settings-avatar-fallback {
  width: 100%;
  height: 100%;
  background: #1d4ed8;
  color: #ffffff;
  display: grid;
  place-items: center;
}

.al-settings-avatar-fallback svg {
  width: 24px;
  height: 24px;
}

.al-settings-name {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1rem;
  font-weight: 700;
  color: #0f1b3d;
}

.al-settings-role {
  margin: 2px 0 0;
  font-size: 0.8rem;
  font-weight: 600;
  color: #1d4ed8;
}

.al-settings-email {
  margin: 2px 0 0;
  font-size: 0.74rem;
  color: #475569;
}

.al-settings-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.al-settings-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 11px 14px;
  border-radius: 14px;
  border: 1px solid transparent;
  background: transparent;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.9rem;
  font-weight: 600;
  color: #0f1b3d;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.al-settings-row:hover {
  background: #eef4ff;
  border-color: #c7d9f8;
}

.al-settings-row--danger {
  color: #dc2626;
}

.al-settings-row--danger:hover {
  background: #fef2f2;
  border-color: #fecaca;
}

.al-settings-row-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.al-row-ico {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  flex: none;
}

.al-row-ico svg {
  width: 17px;
  height: 17px;
}

.al-row-ico--blue { background: #eef4ff; color: #1d4ed8; }
.al-row-ico--green { background: #dcfce7; color: #15803d; }
.al-row-ico--amber { background: #fef3c7; color: #b45309; }
.al-row-ico--gold { background: #fef3c7; color: #92400e; }
.al-row-ico--red { background: #fee2e2; color: #dc2626; }

.al-row-chevron {
  width: 16px;
  height: 16px;
  color: #64748b;
}

.al-settings-divider {
  padding-top: 8px;
  margin-top: 4px;
  border-top: 1px solid #d5deee;
}

.al-profile-hero {
  display: flex;
  justify-content: center;
}

.al-profile-avatar-lg {
  position: relative;
  width: 92px;
  height: 92px;
  border-radius: 50%;
  overflow: hidden;
  border: 3px solid #c7d9f8;
  box-shadow: 0 8px 20px rgba(29, 78, 216, 0.16);
}

.al-profile-avatar-lg img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.al-profile-avatar-lg .al-settings-avatar-fallback svg {
  width: 40px;
  height: 40px;
}

.al-kv-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.al-kv-item {
  padding: 11px 14px;
  border-radius: 12px;
  background: #f8fafc;
  border: 1px solid #d5deee;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.al-kv-label {
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #475569;
}

.al-kv-val {
  font-size: 0.9rem;
  font-weight: 600;
  color: #0f1b3d;
}

.al-kv-val--brand {
  color: #1d4ed8;
  font-weight: 700;
}

.al-edit-photo-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.al-photo-overlay {
  position: absolute;
  inset: 0;
  border: 0;
  background: rgba(15, 27, 61, 0.45);
  color: #ffffff;
  display: grid;
  place-items: center;
  opacity: 0;
  cursor: pointer;
  transition: opacity 0.16s ease;
}

.al-profile-avatar-lg--interactive:hover .al-photo-overlay {
  opacity: 1;
}

.al-photo-overlay svg {
  width: 24px;
  height: 24px;
}

.al-hidden-input {
  display: none;
}

.al-hint {
  margin: 0;
  font-size: 0.76rem;
  color: #64748b;
}

.al-form-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.al-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.al-label {
  font-size: 0.82rem;
  font-weight: 700;
  color: #0f1b3d;
}

.al-input {
  width: 100%;
  min-height: 42px;
  padding: 9px 14px;
  border: 1.5px solid #d5deee;
  border-radius: 12px;
  background: #ffffff;
  color: #0f1b3d;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.88rem;
  outline: none;
  box-sizing: border-box;
}

.al-input:focus {
  border-color: #1d4ed8;
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
}

.al-input--disabled {
  background: #f1f5f9;
  color: #475569;
  cursor: not-allowed;
}

.al-input--pw {
  padding-right: 42px;
}

.al-pw-wrap {
  position: relative;
}

.al-pw-toggle {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #64748b;
  display: grid;
  place-items: center;
  cursor: pointer;
}

.al-pw-toggle:hover {
  color: #1d4ed8;
  background: #eef4ff;
}

.al-pw-toggle svg {
  width: 16px;
  height: 16px;
}

.al-pw-mismatch {
  margin: 2px 0 0;
  font-size: 0.76rem;
  font-weight: 600;
  color: #dc2626;
}

.al-pw-match {
  margin: 2px 0 0;
  font-size: 0.76rem;
  font-weight: 600;
  color: #15803d;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.al-pw-match svg {
  width: 13px;
  height: 13px;
}

.al-toggle-card {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 14px;
  border: 1.5px solid #d5deee;
  background: #f8fafc;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.al-toggle-card--on {
  background: #eef4ff;
  border-color: #1d4ed8;
}

.al-toggle-title {
  margin: 0;
  font-size: 0.88rem;
  font-weight: 700;
  color: #0f1b3d;
}

.al-toggle-sub {
  margin: 2px 0 0;
  font-size: 0.76rem;
  color: #475569;
}

.al-toggle-check {
  width: 22px;
  height: 22px;
  border-radius: 7px;
  border: 2px solid #cbd5e1;
  background: #ffffff;
  color: #ffffff;
  display: grid;
  place-items: center;
  flex: none;
}

.al-toggle-check--on {
  border-color: #1d4ed8;
  background: #1d4ed8;
}

.al-toggle-check svg {
  width: 13px;
  height: 13px;
}

.al-reset-target-box {
  padding: 13px 15px;
  border-radius: 14px;
  background: #eef4ff;
  border: 1px solid #c7d9f8;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.al-reset-target-sub {
  margin: 0 0 2px;
  font-size: 0.68rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #1d4ed8;
}

.al-reset-target-name {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 0.98rem;
  font-weight: 700;
  color: #0f1b3d;
}

.al-reset-target-email {
  margin: 2px 0 0;
  font-size: 0.78rem;
  color: #475569;
}

.al-reset-copy {
  margin: 0;
  font-size: 0.82rem;
  line-height: 1.5;
  color: #475569;
}

.al-code-pill {
  padding: 2px 7px;
  border-radius: 6px;
  background: #eef4ff;
  color: #1d4ed8;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-weight: 700;
}

.al-warn-box {
  padding: 11px 13px;
  border-radius: 12px;
  background: #fffbeb;
  border: 1px solid #fde68a;
  color: #92400e;
  font-size: 0.78rem;
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.al-warn-box svg {
  width: 16px;
  height: 16px;
  flex: none;
  margin-top: 1px;
}

.al-modal-actions {
  display: flex;
  gap: 10px;
}

.al-spin {
  animation: alSpin 0.8s linear infinite;
}

@keyframes alSpin {
  to {
    transform: rotate(360deg);
  }
}
</style>
