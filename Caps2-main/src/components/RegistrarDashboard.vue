<script setup lang="ts">
import { ref, reactive, onMounted, onUnmounted, computed, nextTick, watch } from 'vue';
import {
  Users, UserPlus, Upload, Download, FileSpreadsheet,
  Trash2, Search, ChevronDown, Eye, User, Edit, X, FileDown, Bell, ClipboardList, CheckCircle, Clock, AlertTriangle, Check, Key, Loader2
} from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
import * as XLSX from 'xlsx';
import { studentService } from '../services/studentService';
import { authService } from '../services/authService';
import { recommendationService } from '../services/recommendationService';
import { emailService } from '../services/emailService';
import { notificationService } from '../services/notificationService';
import { infoRequestService, type InfoRequest } from '../services/infoRequestService';

import BaseModal from './common/BaseModal.vue';
import BaseSelect from './common/BaseSelect.vue';

interface Student {
  id: string;
  studentId: string;
  lastName: string;
  firstName: string;
  middleName: string;
  fullName: string;
  email: string;
  age?: string | number;
  gender?: string;
  gradeLevel: string;
  section: string;
  previousSection: string;
  currentSection: string;
  contactNumber: string;
  religion: string;
  isBaptized: boolean;
  lrn: string;
  homeAddress: string;
  status: 'active' | 'inactive';
  isTransferee: boolean;
  transferDate?: string;
  behaviorGrade?: 'A' | 'B' | 'C' | 'D';
  gwa?: number;
}

interface Connection {
  id: string;
  studentId: string;
  studentName: string;
  teacherEmail: string;
  teacherName: string;
  createdAt: string;
}


interface Props {
  registrarName: string;
  activeView?: string; // 'registrar-dashboard' | 'info-requests'
}

const props = defineProps<Props>();
const currentView = computed(() => props.activeView ?? 'registrar-dashboard');

const students = ref<Student[]>([]);
const connections = ref<Connection[]>([]);
const teachers = ref<any[]>([]);
const showAddForm = ref(false);
const religionSearch = ref('');
const showReligionDropdown = ref(false);
const religionDropdownRef = ref<HTMLElement | null>(null);
const showBehaviorDropdown = ref(false);
const behaviorDropdownRef = ref<HTMLElement | null>(null);
const viewingStudent = ref<Student | null>(null);
const gradeSearchTerms = reactive<Record<string, string>>({
  'Grade 7': '',
  'Grade 8': '',
  'Grade 9': '',
  'Grade 10': '',
  'Grade 11': '',
  'Grade 12': '',
});
const showExportFilter = ref(false);
const exportGrade = ref('');
const exportSection = ref('');
const showDeleteAllConfirm = ref(false);
const deleteGrade = ref('');
const deleteSection = ref('');
const isDeletingAll = ref(false);
const deleteProgress = ref({ deleted: 0, total: 0 });
const isImporting = ref(false);
const importProgress = ref({ done: 0, total: 0 });
const globalSearch = ref('');

const filteredDeleteStudents = computed(() => {
  return deleteGrade.value
    ? students.value.filter(s => s.gradeLevel === deleteGrade.value && (!deleteSection.value || (s.currentSection || s.section) === deleteSection.value))
    : students.value;
});

const filteredExportStudents = computed(() => {
  return exportGrade.value
    ? students.value.filter(s => s.gradeLevel === exportGrade.value && (!exportSection.value || (s.currentSection || s.section) === exportSection.value))
    : students.value;
});
// ── Info Requests ──────────────────────────────────────────────────────────
const showRequestsPanel = ref(false);
const pendingRequests = ref<InfoRequest[]>([]);
const fulfilledRequests = ref<InfoRequest[]>([]);
const pendingCount = computed(() => pendingRequests.value.length);
const fulfillingRequest = ref<InfoRequest | null>(null);
const fulfillForm = ref({ gwa: '' as string | number, behaviorGrade: '', religion: '', isBaptized: false, isTransferee: false, transferDate: '' });
const isFulfilling = ref(false);
const isEditMode = ref(false); // true when editing an already-fulfilled request
const infoRequestSearch = ref('');

const filteredPendingRequests = computed(() => {
  const q = infoRequestSearch.value.toLowerCase().trim();
  if (!q) return pendingRequests.value;
  return pendingRequests.value.filter(req => 
    req.studentName.toLowerCase().includes(q) || req.studentId.toLowerCase().includes(q)
  );
});

const filteredFulfilledRequests = computed(() => {
  const q = infoRequestSearch.value.toLowerCase().trim();
  if (!q) return fulfilledRequests.value;
  return fulfilledRequests.value.filter(req => 
    req.studentName.toLowerCase().includes(q) || req.studentId.toLowerCase().includes(q)
  );
});

const loadPendingRequests = async () => {
  try {
    pendingRequests.value = await infoRequestService.getPending();
    const all = await infoRequestService.getAll();
    fulfilledRequests.value = all.filter(r => r.status === 'fulfilled');
  } catch { /* ignore */ }
};

// ── Password Reset Requests ────────────────────────────────────────────────
const passwordResetRequests = ref<any[]>([]);

const uniquePasswordResetRequests = computed(() => {
  const map = new Map<string, any>();
  for (const req of passwordResetRequests.value) {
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

const unreadPasswordResetCount = computed(() => uniquePasswordResetRequests.value.filter(r => !r.isRead).length);
const totalNotificationsCount = computed(() => pendingCount.value + unreadPasswordResetCount.value);
const drawerActiveTab = ref<'passwords' | 'info'>('passwords');
const isDrawerResetting = ref<string | null>(null);

const confirmResetTarget = ref<{
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
} | null>(null);

const getStudentDisplayName = (req: any) => {
  const student = students.value.find(s => s.studentId === req.relatedId);
  if (student) return `${student.firstName} ${student.lastName}`;
  if (req.message) {
    const match = req.message.match(/^([^(]+)/);
    if (match && match[1]) return match[1].trim();
  }
  return req.title || `Student #${req.relatedId}`;
};

const loadPasswordResetRequests = async () => {
  try {
    const list = await notificationService.getStudentPasswordResetRequests();
    passwordResetRequests.value = list;
    if (list.some((r: any) => !r.isRead)) {
      drawerActiveTab.value = 'passwords';
    } else if (pendingCount.value > 0) {
      drawerActiveTab.value = 'info';
    }
  } catch (err) {
    console.warn('Failed to load password reset requests in registrar:', err);
  }
};

const promptQuickReset = (req: any) => {
  showRequestsPanel.value = false;
  const studentId = req.relatedId;
  const student = students.value.find(s => s.studentId === studentId);
  const studentName = getStudentDisplayName(req);
  const studentEmail = student?.email || '';

  confirmResetTarget.value = {
    id: req.id,
    studentId,
    studentName,
    studentEmail
  };
};

const executeConfirmedReset = async () => {
  if (!confirmResetTarget.value) return;
  showRequestsPanel.value = false;
  const { studentId, studentName, studentEmail } = confirmResetTarget.value;

  isDrawerResetting.value = studentId;
  try {
    await authService.forceResetStudentPassword(studentId, studentId);

    // Determine student's recipient email (from target or directly from students list / DB)
    let recipientEmail = (studentEmail || '').trim();
    if (!recipientEmail || !recipientEmail.includes('@')) {
      const match = students.value.find(s => s.studentId === studentId);
      if (match?.email) {
        recipientEmail = match.email.trim();
      }
    }

    // Send confirmation email directly to the student
    try {
      if (recipientEmail && recipientEmail.includes('@')) {
        await emailService.sendPasswordResetConfirmationToStudent(
          studentName,
          studentId,
          recipientEmail,
          studentId
        );
      }
      await notificationService.create({
        id: 'pwd-reset-' + Date.now(),
        recipientType: 'student',
        recipientId: studentId,
        title: 'Password Reset Completed',
        message: `Your password has been reset to default by the Registrar. Your temporary password is: ${studentId}.`,
        isRead: false,
        notificationType: 'password_reset_completed',
        relatedId: studentId,
      });
      await notificationService.markPasswordResetRequestsAsRead(studentId);
    } catch (notifErr) {
      console.warn('Failed to dispatch student reset notification:', notifErr);
    }

    await loadPasswordResetRequests();
    window.dispatchEvent(new Event('registrarPendingUpdated'));
    confirmResetTarget.value = null;
    alert(`✅ Password for ${studentName} (#${studentId}) has been reset to their Student ID. An email notification has been dispatched to ${recipientEmail || 'the student'}.`);
  } catch (err: any) {
    alert(`Failed to reset password: ${err?.message || String(err)}`);
  } finally {
    isDrawerResetting.value = null;
  }
};

const RELIGIONS_LIST = [
  'Roman Catholic', 'Born Again Christian', 'Iglesia ni Cristo (INC)',
  'Seventh-day Adventist', "Jehovah's Witnesses", 'Aglipayan (Philippine Independent Church)',
  'Jesus Is Lord (JIL)', 'Baptist', 'Methodist', 'Latter-day Saints (Mormons)',
  'Sunni Islam', 'Shia Islam', 'Buddhism', 'Hinduism', 'Judaism', 'Sikhism',
  'Atheist', 'Agnostic', 'Others/Not Specified'
];

const filteredReligionsList = computed(() => {
  if (!religionSearch.value) return RELIGIONS_LIST;
  const q = religionSearch.value.toLowerCase().trim();
  return RELIGIONS_LIST.filter(r => r.toLowerCase().includes(q));
});

const BEHAVIOR_GRADES = [
  { value: 'A', label: 'A — Excellent' },
  { value: 'B', label: 'B — Good' },
  { value: 'C', label: 'C — Fair' },
  { value: 'D', label: 'D — Needs Improvement' },
];

const openFulfillModal = (req: InfoRequest) => {
  showRequestsPanel.value = false;
  fulfillingRequest.value = req;
  isEditMode.value = false;
  showReligionDropdown.value = false;
  showBehaviorDropdown.value = false;
  religionSearch.value = '';
  // Pre-populate with the student's existing DB data so the registrar
  // can see current values and deliberately clear or update them.
  const existingStudent = students.value.find(s => s.studentId === req.studentId);
  fulfillForm.value = {
    gwa: existingStudent?.gwa ?? '',
    behaviorGrade: existingStudent?.behaviorGrade ?? '',
    religion: existingStudent?.religion ?? '',
    isBaptized: existingStudent?.isBaptized ?? false,
    isTransferee: existingStudent?.isTransferee ?? false,
    transferDate: existingStudent?.transferDate ?? '',
  };
};

const openEditFulfilledModal = (req: InfoRequest) => {
  showRequestsPanel.value = false;
  fulfillingRequest.value = req;
  isEditMode.value = true;
  showReligionDropdown.value = false;
  showBehaviorDropdown.value = false;
  religionSearch.value = '';
  // Pre-fill from the fulfilled request's saved data (not the live student record)
  fulfillForm.value = {
    gwa: req.gwa ?? '',
    behaviorGrade: req.behaviorGrade ?? '',
    religion: req.religion ?? '',
    isBaptized: req.isBaptized ?? false,
    isTransferee: req.isTransferee ?? false,
    transferDate: (req as any).transferDate ?? '',
  };
};

watch(fulfillingRequest, (val) => {
  if (!val) {
    showReligionDropdown.value = false;
    showBehaviorDropdown.value = false;
    religionSearch.value = '';
  }
});

const handleFulfillRequest = async () => {
  if (!fulfillingRequest.value) return;
  if (isFulfilling.value) return;
  isFulfilling.value = true;
  try {
    const fillData = {
      gwa: fulfillForm.value.gwa !== '' ? Number(fulfillForm.value.gwa) : null,
      behaviorGrade: (fulfillForm.value.behaviorGrade as any) || null,
      religion: fulfillForm.value.religion || null,
      isBaptized: fulfillForm.value.isBaptized,
      isTransferee: fulfillForm.value.isTransferee,
      transferDate: fulfillForm.value.isTransferee && fulfillForm.value.transferDate ? fulfillForm.value.transferDate : null,
    };

    if (isEditMode.value) {
      // Edit an already-fulfilled request — update fields but keep status as fulfilled
      await infoRequestService.updateFulfilled(fulfillingRequest.value.id, fillData);
    } else {
      // First time fulfilling — mark as fulfilled
      await infoRequestService.fulfill(fulfillingRequest.value.id, fillData);
    }

    // Also update the student record directly
    const student = students.value.find(s => s.studentId === fulfillingRequest.value!.studentId);
    if (student) {
      const updatePayload: any = {
        gwa: fillData.gwa,
        behaviorGrade: fillData.behaviorGrade,
        religion: fillData.religion,
        isBaptized: fillData.isBaptized,
        isTransferee: fillData.isTransferee,
        transferDate: fillData.transferDate,
      };
      await studentService.update(student.id, updatePayload);
      students.value = students.value.map(s => s.id === student.id ? { ...s, ...updatePayload } : s);
      
      // Auto email student if this is a first-time fulfillment
      if (!isEditMode.value && student.email) {
        emailService.sendStudentFulfillmentAlert(student.email, fulfillingRequest.value!.studentName)
          .catch(err => console.error("Failed to send fulfillment email:", err));
      }
    }
    await loadPendingRequests();
    fulfillingRequest.value = null;
    alert(isEditMode.value ? 'Student info updated successfully!' : 'Student info updated and request fulfilled!');
  } catch (err) {
    console.error(err);
    alert('Failed to save changes.');
  } finally {
    isFulfilling.value = false;
  }
};

// Grade Level → Section grouping
const GRADE_ORDER = ['Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'];
const groupedStudents = computed(() => {
  const map: Record<string, Record<string, Student[]>> = {};
  for (const s of students.value) {
    const g = s.gradeLevel || 'Unknown Grade';
    const sec = s.currentSection || s.section || 'Unknown Section';
    if (!map[g]) map[g] = {};
    if (!map[g][sec]) map[g][sec] = [];
    map[g][sec].push(s);
  }
  const grades = Object.keys(map).sort((a, b) => {
    const ia = GRADE_ORDER.indexOf(a); const ib = GRADE_ORDER.indexOf(b);
    if (ia === -1 && ib === -1) return a.localeCompare(b);
    if (ia === -1) return 1; if (ib === -1) return -1;
    return ia - ib;
  });
  const globalTerm = globalSearch.value.toLowerCase();
  return grades.map(grade => {
    const term = globalTerm || (gradeSearchTerms[grade] || '').toLowerCase();
    return {
      grade,
      sections: Object.keys(map[grade]).sort().map(sec => ({
        name: sec,
        students: term
          ? map[grade][sec].filter(s =>
              s.fullName.toLowerCase().includes(term) ||
              s.studentId.toLowerCase().includes(term)
            )
          : map[grade][sec]
      })).filter(sg => sg.students.length > 0)
    };
  }).filter(g => g.sections.length > 0);
});

// Auto-expand all grade/section accordions when global search is active
watch(globalSearch, (val) => {
  if (val) {
    expandedRGrades.value = new Set(GRADE_ORDER);
    const secs = new Set<string>();
    groupedStudents.value.forEach(g =>
      g.sections.forEach(s => secs.add(`${g.grade}|${s.name}`))
    );
    expandedRSections.value = secs;
  }
});

const getAdviser = (student: Student) =>
  teachers.value.find(t =>
    t.role === 'teacher' &&
    (t.gradeLevel || '').replace(/^Grade\s*/i,'').trim() === (student.gradeLevel || '').replace(/^Grade\s*/i,'').trim() &&
    (t.section || '') === (student.currentSection || student.section || '')
  ) ?? null;

const editingStudent = ref<Student | null>(null);
const editForm = ref<Partial<Student>>({});

const openEditModal = (student: Student) => {
  editingStudent.value = { ...student };
  editForm.value = { ...student };
};

const handleUpdateStudent = async () => {
  if (!editingStudent.value) return;
  if (!editForm.value.firstName || !editForm.value.lastName || !editForm.value.email || !editForm.value.gradeLevel || !editForm.value.currentSection || !editForm.value.gender) {
    alert('Please fill in all required fields (Last Name, First Name, Email, Grade Level, Section, Gender)');
    return;
  }
  try {
    // Rebuild fullName from the edited name parts using studentService
    const last = (editForm.value.lastName ?? '').trim();
    const first = (editForm.value.firstName ?? '').trim();
    const mid = (editForm.value.middleName ?? '').trim();
    const combinedFullName = studentService.buildFullName(last, first, mid);
    const updateData = { ...editForm.value, fullName: combinedFullName };

    await studentService.update(editingStudent.value.id, updateData as any);
    students.value = students.value.map(s =>
      s.id === editingStudent.value!.id ? { ...s, ...updateData } : s
    );
    alert('Student updated successfully');
    editingStudent.value = null;
    window.dispatchEvent(new Event('studentsUpdated'));
  } catch (error) {
    alert('Failed to update student');
  }
};
const expandedRGrades = ref<Set<string>>(new Set());
const expandedRSections = ref<Set<string>>(new Set());
const toggleRGrade = (g: string) => {
  expandedRGrades.value.has(g) ? expandedRGrades.value.delete(g) : expandedRGrades.value.add(g);
  expandedRGrades.value = new Set(expandedRGrades.value);
};
const toggleRSection = (k: string) => {
  expandedRSections.value.has(k) ? expandedRSections.value.delete(k) : expandedRSections.value.add(k);
  expandedRSections.value = new Set(expandedRSections.value);
};

// Auto-expand all sections in a grade when the user searches within it
const handleGradeSearch = (grade: string, value: string) => {
  gradeSearchTerms[grade] = value;
  if (value) {
    const gradeEntry = groupedStudents.value.find(g => g.grade === grade);
    if (gradeEntry) {
      const newSections = new Set(expandedRSections.value);
      gradeEntry.sections.forEach(sec => newSections.add(`${grade}|${sec.name}`));
      expandedRSections.value = newSections;
    }
  }
};

const generateStudentId = () => {
  const currentYear = new Date().getFullYear();
  // Use the in-memory students array to find the max sequence
  let maxSeq = 0;
  for (const s of students.value) {
    const id = String(s.studentId);
    const match = id.match(/^\d{4}(\d+)$/);
    if (match) {
      const seq = parseInt(match[1], 10);
      if (seq > maxSeq) maxSeq = seq;
    }
  }
  const nextSeq = (maxSeq + 1).toString().padStart(3, '0');
  return `${currentYear}${nextSeq}`;
};

const newStudent = ref<Student>({
  id: '',
  studentId: '',
  lastName: '',
  firstName: '',
  middleName: '',
  fullName: '',
  email: '',
  age: '',
  gender: '',
  gradeLevel: '',
  section: '',
  previousSection: '',
  currentSection: '',
  contactNumber: '',
  religion: '',
  isBaptized: false,
  lrn: '',
  homeAddress: '',
  status: 'active',
  isTransferee: false,
  transferDate: '',
  behaviorGrade: undefined,
  gwa: undefined
});

const RELIGIONS = [
  {
    category: "Christianity",
    options: [
      "Roman Catholic", "Born Again Christian", "Iglesia ni Cristo (INC)",
      "Seventh-day Adventist", "Jehovah's Witnesses", "Aglipayan (Philippine Independent Church)",
      "Jesus Is Lord (JIL)", "Baptist", "Methodist", "Latter-day Saints (Mormons)"
    ]
  },
  {
    category: "Islam",
    options: ["Sunni Islam", "Shia Islam"]
  },
  {
    category: "Other Religions",
    options: ["Buddhism", "Hinduism", "Judaism", "Sikhism"]
  },
  {
    category: "Others",
    options: ["Atheist", "Agnostic", "Others/Not Specified"]
  }
];

const filteredReligions = computed(() => {
  if (!religionSearch.value) return RELIGIONS;
  const searchLower = religionSearch.value.toLowerCase();
  
  return RELIGIONS.map(group => ({
    category: group.category,
    options: group.options.filter(opt => opt.toLowerCase().includes(searchLower))
  })).filter(group => group.options.length > 0);
});

const GRADE_SECTIONS: Record<string, string[]> = {
  'Grade 7': ['Onyx', 'Sapphire', 'Emerald'],
  'Grade 8': ['Chrysolite', 'Garnet', 'Amethyst', 'Alexandrite'],
  'Grade 9': ['Sardonyx', 'Beryl', 'Carnelian'],
  'Grade 10': ['Jacinth', 'Aquamarine'],
  'Grade 11': ['Citrine', 'Hyacinth', 'Opal', 'Ruby', 'Quartz', 'Flourite', 'Pearl', 'Topaz'],
  'Grade 12': ['Turquoise', 'Jasper', 'Moonstone', 'Azurite', 'Diamond', 'Ivory', 'Morion', 'Obsidian', 'Cobalt', 'Gold']
};

const getAvailableSectionsForGrade = (grade: string): string[] => {
  if (!grade) return [];
  return GRADE_SECTIONS[grade] || [];
};

const loadData = async () => {
  try {
    // Load students from Supabase (active only)
    const allStudents = await studentService.getAll();
    students.value = allStudents.filter(s => s.status === 'active') as any[];

    // Load teachers (sub-admins with role=teacher)
    const allSubAdmins = await authService.getAllSubAdmins();
    teachers.value = allSubAdmins.filter(sa => sa.role === 'teacher');

    // Load teacher-student connections
    const allConnections = await recommendationService.getConnections('');
    // getConnections filters by teacherEmail but '' won't work; load all via a raw approach
    // For now we rely on already-loaded data or skip this for the dashboard display
    connections.value = [];

  } catch (error) {
    console.error('Failed to load registrar data:', error);
    alert('Failed to load data from database');
  }
};

onMounted(async () => {
  await loadData();
  await loadPendingRequests();
  await loadPasswordResetRequests();
  newStudent.value.studentId = generateStudentId();

  window.addEventListener('studentsUpdated', loadData);
  window.addEventListener('connectionsUpdated', loadData);
  window.addEventListener('subAdminsUpdated', loadData);
  document.addEventListener('mousedown', handleClickOutside);

  // Allow the top-bar bell to open/toggle the requests panel and refresh
  const openPanel = () => {
    showRequestsPanel.value = !showRequestsPanel.value;
    if (showRequestsPanel.value) {
      loadPasswordResetRequests();
      loadPendingRequests();
    }
  };
  window.addEventListener('openRegistrarRequests', openPanel);
  const handleEscape = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && showRequestsPanel.value) {
      showRequestsPanel.value = false;
    }
  };
  document.addEventListener('keydown', handleEscape);
  onUnmounted(() => {
    window.removeEventListener('openRegistrarRequests', openPanel);
    document.removeEventListener('keydown', handleEscape);
  });

  // Poll for new requests every 30 seconds
  const reqInterval = setInterval(() => {
    loadPendingRequests();
    loadPasswordResetRequests();
  }, 30000);
  onUnmounted(() => clearInterval(reqInterval));
});

onUnmounted(() => {
  window.removeEventListener('studentsUpdated', loadData);
  window.removeEventListener('connectionsUpdated', loadData);
  window.removeEventListener('subAdminsUpdated', loadData);
  document.removeEventListener('mousedown', handleClickOutside);
});

const handleClickOutside = (event: MouseEvent) => {
  const target = event.target as Node;
  if (religionDropdownRef.value && !religionDropdownRef.value.contains(target)) {
    showReligionDropdown.value = false;
  }
  if (behaviorDropdownRef.value && !behaviorDropdownRef.value.contains(target)) {
    showBehaviorDropdown.value = false;
  }
};

const handleAddStudent = async () => {
  if (!newStudent.value.firstName || !newStudent.value.lastName || !newStudent.value.email || !newStudent.value.gradeLevel || !newStudent.value.currentSection || !newStudent.value.gender) {
    alert('Please fill in all required fields (Last Name, First Name, Email, Grade Level, Section, Gender)');
    return;
  }

  // Build fullName from parts before saving using studentService
  const combinedFullName = studentService.buildFullName(
    newStudent.value.lastName,
    newStudent.value.firstName,
    newStudent.value.middleName
  );

  const studentObj: Student = {
    ...newStudent.value,
    fullName: combinedFullName,
    id: `student_${Date.now()}`,
    status: 'active',
  };

  try {
    await studentService.create(studentObj as any);

    students.value = [...students.value, studentObj];
    
    // Dispatch welcome email
    emailService.sendCredentials(studentObj.email, studentObj.fullName, studentObj.studentId).catch(err => {
      alert(`Email sending failed: ${err.message || String(err)}`);
    });

    alert('Student added successfully and credentials emailed!');

    newStudent.value = {
      id: '', studentId: generateStudentId(),
      lastName: '', firstName: '', middleName: '', fullName: '',
      email: '', age: '', gender: '', gradeLevel: '', section: '', previousSection: '',
      currentSection: '', contactNumber: '', religion: '', isBaptized: false,
      lrn: '', homeAddress: '', status: 'active', isTransferee: false,
      transferDate: '', behaviorGrade: undefined, gwa: undefined
    };
    showAddForm.value = false;
    window.dispatchEvent(new Event('studentsUpdated'));
    handleSyncConnections();
  } catch (error: any) {
    console.error('Failed to add student:', error);
    alert(`Failed to add student: ${error?.message || String(error)}`);
  }
};

const handleDeleteStudent = async (student: Student) => {
  if (!await (window as any).$confirm(`Are you sure you want to permanently delete ${student.lastName}, ${student.firstName}? This cannot be undone.`)) return;
  try {
    await studentService.delete(student.id);
    students.value = students.value.filter(s => s.id !== student.id);
    alert('Student deleted successfully');
    window.dispatchEvent(new Event('studentsUpdated'));
  } catch (error) {
    console.error('Failed to delete student:', error);
    alert('Failed to delete student. Please try again.');
  }
};

const handleDeleteAll = () => {
  showDeleteAllConfirm.value = true;
};

const confirmDeleteAll = async () => {
  let toDelete = students.value;
  if (deleteGrade.value) toDelete = toDelete.filter(s => s.gradeLevel === deleteGrade.value);
  if (deleteSection.value) toDelete = toDelete.filter(s => (s.currentSection || s.section) === deleteSection.value);

  if (toDelete.length === 0) {
    alert('No records to delete');
    return;
  }

  const total = toDelete.length;
  isDeletingAll.value = true;
  deleteProgress.value = { deleted: 0, total };

  try {
    const BATCH = 50;
    for (let i = 0; i < toDelete.length; i += BATCH) {
      const batch = toDelete.slice(i, i + BATCH);
      await Promise.all(batch.map(s => studentService.delete(s.id)));
      
      // Cleanup connections
      await Promise.all(batch.map(async (s) => {
        try { await recommendationService.deleteConnectionsByStudent(s.studentId); } catch (_) {}
      }));
      
      deleteProgress.value.deleted = Math.min(i + BATCH, total);
    }
    const ids = toDelete.map(s => s.id);
    const idSet = new Set(ids);
    students.value = students.value.filter(s => !idSet.has(s.id));
    isDeletingAll.value = false;
    showDeleteAllConfirm.value = false;
    deleteGrade.value = '';
    deleteSection.value = '';
    alert(`Successfully deleted ${total} student(s)`);
    window.dispatchEvent(new Event('studentsUpdated'));
  } catch (error) {
    console.error('Failed to delete students:', error);
    isDeletingAll.value = false;
    showDeleteAllConfirm.value = false;
    alert('Failed to delete students. Please try again.');
  }
};

const handleImportCSV = (event: Event) => {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async (e) => {
    let rawRows: any[][] = [];
    try {
      const data = new Uint8Array(e.target?.result as ArrayBuffer);
      const workbook = XLSX.read(data, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        alert('The selected file contains no sheets.');
        return;
      }
      const worksheet = workbook.Sheets[firstSheetName];
      rawRows = XLSX.utils.sheet_to_json<any[]>(worksheet, { header: 1, defval: '' });
    } catch (parseError) {
      console.error('Failed to parse file:', parseError);
      alert('Failed to read the selected CSV/Excel file.');
      return;
    }

    if (rawRows.length < 2) {
      alert('No valid student rows found in the uploaded file.');
      return;
    }

    const importedStudents: Student[] = [];
    const newBehaviorRecords: any[] = [];
    // Compute the starting ID from scratch using all students (active + inactive)
    // so that batch imports never collide with previously used IDs.
    const allExistingForImport: Student[] = students.value;
    let importMaxSeq = 0;
    for (const s of allExistingForImport) {
      const id = String(s.studentId);
      const match = id.match(/^\d{4}(\d+)$/);
      if (match) {
        const seq = parseInt(match[1], 10);
        if (seq > importMaxSeq) importMaxSeq = seq;
      }
    }
    const importYear = new Date().getFullYear();
    let startingId = parseInt(`${importYear}${(importMaxSeq + 1).toString().padStart(3, '0')}`);

    const headers = (rawRows[0] || []).map(h => String(h ?? '').trim().toLowerCase());
    const hasStudentId = headers[0] === 'student id';

    for (let i = 1; i < rawRows.length; i++) {
        const row = rawRows[i];
        if (!row || row.every(cell => String(cell ?? '').trim() === '')) continue;

        const columns = row.map(cell => String(cell ?? '').trim());
        if (hasStudentId) {
            columns.shift(); // Remove the Student ID column to match expected format
        }

        while (columns.length < 7) {
          columns.push('');
        }
        
        const [
          lastName, firstName, middleName, email, gender, gradeLevel, currentSection
        ] = columns;

        const age = '';
        const previousSection = '';
        const contactNumber = '';
        const religion = '';
        const isBaptizedStr = '';
        const lrn = '';
        const homeAddress = '';
        const isTransfereeStr = '';
        const transferDate = '';
        const behaviorGrade: string = '';
        const gwaStr = '';

        if (firstName && gradeLevel) {
          const studentId = startingId.toString();
          startingId++;

          const isTransferee = isTransfereeStr?.toLowerCase() === 'yes';
          const isBaptized = isBaptizedStr?.toLowerCase() === 'yes';
          const gwa = gwaStr && !isNaN(Number(gwaStr)) ? Math.round(Number(gwaStr) * 100) / 100 : undefined;

          let validatedBehaviorGrade: 'A' | 'B' | 'C' | 'D' | undefined = undefined;
          if (behaviorGrade && ['A', 'B', 'C', 'D'].includes(behaviorGrade.toUpperCase())) {
            validatedBehaviorGrade = behaviorGrade.toUpperCase() as 'A' | 'B' | 'C' | 'D';
          } else if (behaviorGrade && behaviorGrade.toLowerCase() === 'needs improvement') {
            validatedBehaviorGrade = 'D';
          }

          // Build combined fullName from separate parts using studentService
          const combinedFullName = studentService.buildFullName(
            lastName,
            firstName,
            middleName
          );

          const student: Student = {
            id: `student_${Date.now()}_${i}`,
            studentId,
            lastName: lastName || '',
            firstName: firstName || '',
            middleName: middleName || '',
            fullName: combinedFullName,
            email,
            age: age || '',
            gender: gender || '',
            gradeLevel,
            section: currentSection || '',
            previousSection: previousSection || '',
            currentSection: currentSection || '',
            contactNumber: contactNumber || '',
            religion: religion || '',
            isBaptized,
            lrn: lrn || '',
            homeAddress: homeAddress || '',
            status: 'active',
            isTransferee,
            transferDate: transferDate || '',
            behaviorGrade: validatedBehaviorGrade,
            gwa
          };

          importedStudents.push(student);
          
          if (validatedBehaviorGrade) {
            newBehaviorRecords.push({
              studentId,
              behaviorGrade: validatedBehaviorGrade,
              updatedAt: new Date().toISOString(),
              updatedBy: props.registrarName
            });
          }
        }
    }

    if (importedStudents.length > 0) {
      isImporting.value = true;
      importProgress.value = { done: 0, total: importedStudents.length };
      try {
        const result = await studentService.bulkUpsert(
          importedStudents as any,
          (done, total) => { importProgress.value = { done, total }; }
        );
        students.value = [...students.value, ...importedStudents];
        isImporting.value = false;
        const skippedNote = result.skipped > 0 ? ` (${result.skipped} duplicate(s) skipped)` : '';
        alert(`${result.inserted} students imported successfully! Sending emails in background...${skippedNote}`);
        window.dispatchEvent(new Event('studentsUpdated'));
        setTimeout(() => handleSyncConnections(), 500);

        // Background loop for email dispatch
        (async () => {
          for (const s of importedStudents) {
            try {
              if (s.email) {
                await emailService.sendCredentials(s.email, s.fullName, s.studentId);
              }
            } catch (e) {
              console.error(`Failed to send credential email to ${s.email}`);
            }
          }
        })();
      } catch (error: any) {
        console.error('Import failed:', error);
        isImporting.value = false;
        const msg = error?.message || error?.details || error?.hint || JSON.stringify(error);
        alert(`Import failed: ${msg}`);
      }
    } else {
      alert('No valid students found in the uploaded file');
    }
  };

  reader.readAsArrayBuffer(file);
  target.value = '';
};

const handleDownloadSampleCSV = () => {
    const headers = [
      'Last Name',
      'First Name',
      'MI or Middle Initial (optional)',
      'Email',
      'Gender',
      'Grade Level',
      'Section'
    ];

    const sampleRow1 = [
      'Dela Cruz',
      'Juan',
      'S.',
      'juan@example.com',
      'Male',
      'Grade 10',
      GRADE_SECTIONS['Grade 10'][0] || 'Jacinth'
    ];

    const sampleRow2 = [
      'Reyes',
      'Maria',
      'L.',
      'maria@example.com',
      'Female',
      'Grade 11',
      GRADE_SECTIONS['Grade 11'][3] || 'Ruby'
    ];

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([headers, sampleRow1, sampleRow2]);
    ws['!cols'] = [
      { wch: 18 },
      { wch: 18 },
      { wch: 30 },
      { wch: 26 },
      { wch: 12 },
      { wch: 15 },
      { wch: 18 }
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'Students');

    // Reference sheet holding every valid Grade Level -> Section mapping for spreadsheet dropdowns
    const sectionRows: string[][] = [['Grade Level', 'Section']];
    for (const [grade, secs] of Object.entries(GRADE_SECTIONS)) {
      for (const sec of secs) {
        sectionRows.push([grade, sec]);
      }
    }
    const wsSections = XLSX.utils.aoa_to_sheet(sectionRows);
    wsSections['!cols'] = [{ wch: 15 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(wb, wsSections, 'Sections');

    const rawBuf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    let finalBytes: Uint8Array = new Uint8Array(rawBuf);

    // SheetJS CE does not emit <dataValidations>; inject OOXML dropdowns directly into sheet1.xml
    const zip = XLSX.CFB.read(finalBytes, { type: 'array' });
    const sheet1 = XLSX.CFB.find(zip, '/xl/worksheets/sheet1.xml');
    if (sheet1) {
      const xml = new TextDecoder().decode(sheet1.content);
      const lastSectionRow = sectionRows.length;
      const gradeList = Object.keys(GRADE_SECTIONS).join(',');
      const dvXml =
        '<dataValidations count="3">' +
        '<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="E2:E500"><formula1>"Male,Female"</formula1></dataValidation>' +
        `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="F2:F500"><formula1>"${gradeList}"</formula1></dataValidation>` +
        `<dataValidation type="list" errorStyle="warning" allowBlank="1" showInputMessage="1" showErrorMessage="1" promptTitle="Student Section" prompt="Select a valid section from the dropdown (see Sections sheet for grade mapping)." sqref="G2:G500"><formula1>Sections!$B$2:$B$${lastSectionRow}</formula1></dataValidation>` +
        '</dataValidations>';
      const updatedXml = xml.replace('</sheetData>', `</sheetData>${dvXml}`);
      const encoded = new TextEncoder().encode(updatedXml);
      sheet1.content = encoded;
      sheet1.size = encoded.length;
      finalBytes = new Uint8Array(XLSX.CFB.write(zip, { type: 'array', fileType: 'zip' }));
    }

    const blobBuffer = finalBytes.slice().buffer;
    const blob = new Blob([blobBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'students_import_template.xlsx';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
};

const exportSections = computed(() => {
  if (!exportGrade.value) return [];
  return [...new Set(students.value.filter(s => s.gradeLevel === exportGrade.value).map(s => s.currentSection || s.section || ''))].filter(Boolean).sort();
});

const deleteSections = computed(() => {
  if (!deleteGrade.value) return [];
  return [...new Set(students.value.filter(s => s.gradeLevel === deleteGrade.value).map(s => s.currentSection || s.section || ''))].filter(Boolean).sort();
});

const handleResetStudentPassword = (student: Student) => {
  showRequestsPanel.value = false;
  confirmResetTarget.value = {
    id: student.studentId,
    studentId: student.studentId,
    studentName: `${student.firstName} ${student.lastName}`,
    studentEmail: student.email || ''
  };
};

const handleExportAll = () => {
  showExportFilter.value = false;
  let toExport = students.value;
  if (exportGrade.value) toExport = toExport.filter(s => s.gradeLevel === exportGrade.value);
  if (exportSection.value) toExport = toExport.filter(s => (s.currentSection || s.section) === exportSection.value);
  if (toExport.length === 0) { alert('No records to export'); return; }
  const label = exportGrade.value
    ? `${exportGrade.value.replace(' ', '_')}${exportSection.value ? '_Sec' + exportSection.value : ''}`
    : 'all';
  const headers = [
    "Student ID", "Last Name", "First Name", "MI or Middle Initial", "Email", "Gender",
    "Grade Level", "Section"
  ].join(",");
  const csvContent = toExport.map(s => [
    `"${s.studentId}"`, `"${s.lastName || ''}"`, `"${s.firstName || ''}"`, `"${s.middleName || ''}"`,
    `"${s.email}"`, `"${s.gender || ''}"`,
    `"${s.gradeLevel}"`, `"${s.currentSection || s.section || ''}"`
  ].join(",")).join("\n");
  const blob = new Blob([`${headers}\n${csvContent}`], { type: 'text/csv' });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `student_records_${label}_${new Date().toISOString().split('T')[0]}.csv`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
  alert(`Exported ${toExport.length} student(s)`);
  exportGrade.value = ''; exportSection.value = '';
};

const handleSyncConnections = async () => {
  try {
    if (teachers.value.length === 0) {
      alert('No teachers found in the system');
      return;
    }
    const normalizeGrade = (g: string): string => g ? g.replace(/^Grade\s*/i, '').trim() : '';

    let newConnectionCount = 0;
    const upsertPromises: Promise<void>[] = [];

    students.value.forEach(student => {
      const studentGradeNormalized = normalizeGrade(student.gradeLevel);
      const matchingTeachers = teachers.value.filter((teacher: any) => {
        const teacherGradeNormalized = normalizeGrade(teacher.gradeLevel);
        return teacherGradeNormalized === studentGradeNormalized && teacher.section === student.section;
      });
      matchingTeachers.forEach((teacher: any) => {
        upsertPromises.push(
          recommendationService.upsertConnection({
            id: `conn_${teacher.email}_${student.studentId}`,
            teacherEmail: teacher.email,
            studentId: student.studentId,
            connectionType: 'current',
          })
        );
        newConnectionCount++;
      });
    });

    await Promise.all(upsertPromises);

    if (newConnectionCount > 0) {
      alert(`✅ Synced ${newConnectionCount} teacher-student connections!`);
      window.dispatchEvent(new Event('connectionsUpdated'));
    } else {
      alert('All students are already connected to their teachers');
    }
  } catch (error) {
    console.error('❌ Failed to sync students with teachers:', error);
    alert('Failed to sync connections');
  }
};

</script>

<template>
  <div class="rg-root">
    <!-- 30% Opacity School Seal Watermark matching LandingPage -->
    <div class="rg-watermark-sticky" aria-hidden="true">
      <div class="rg-watermark-frame">
        <img :src="mmaLogo" alt="" />
      </div>
    </div>

    <div class="rg-inner">
      <!-- ── Info Requests Full Page ── -->
      <template v-if="currentView === 'info-requests'">
        <section class="rg-card" aria-labelledby="rg-req-heading">
          <header class="rg-card-head">
            <div class="rg-head-left">
              <span class="ico ico--gold" aria-hidden="true"><ClipboardList /></span>
              <div>
                <h1 id="rg-req-heading">Student Info Requests</h1>
                <p class="rg-sub">Review and fulfill student GWA, behavior, and profile record requests</p>
              </div>
            </div>
            <div class="rg-head-badges">
              <span class="rg-pill rg-pill--amber">{{ filteredPendingRequests.length }} pending</span>
              <span class="rg-pill rg-pill--green">{{ filteredFulfilledRequests.length }} fulfilled</span>
            </div>
          </header>

          <div class="rg-card-body">
            <div class="rg-search-wrap">
              <Search class="rg-search-ico" aria-hidden="true" />
              <input
                v-model="infoRequestSearch"
                type="text"
                placeholder="Search requests by student name or ID…"
                aria-label="Search info requests"
                class="rg-search-input"
              />
            </div>
          </div>
        </section>

        <!-- Pending Requests Card -->
        <section class="rg-card" aria-labelledby="rg-pending-heading">
          <header class="rg-card-head rg-card-head--amber">
            <div class="rg-head-left">
              <span class="ico ico--amber ico--sm" aria-hidden="true"><Clock /></span>
              <div>
                <h2 id="rg-pending-heading">Pending Requests</h2>
                <p class="rg-sub">Awaiting registrar verification and entry</p>
              </div>
            </div>
            <span class="rg-pill rg-pill--amber">{{ filteredPendingRequests.length }}</span>
          </header>

          <div v-if="filteredPendingRequests.length === 0" class="rg-empty">
            <div class="rg-empty-ico rg-empty-ico--green" aria-hidden="true"><CheckCircle /></div>
            <h3>{{ infoRequestSearch ? 'No Matching Pending Requests' : 'No Pending Requests' }}</h3>
            <p>Student requests for academic and personal records will appear here.</p>
          </div>

          <template v-else>
            <div class="rg-table-wrap info-table-desktop">
              <table class="rg-table">
                <thead>
                  <tr>
                    <th scope="col">Student</th>
                    <th scope="col">Grade / Section</th>
                    <th scope="col">Date Requested</th>
                    <th scope="col">Notes</th>
                    <th scope="col" class="th-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="req in filteredPendingRequests" :key="req.id">
                    <td>
                      <p class="rg-name-cell">{{ req.studentName }}</p>
                      <p class="rg-id-sub">ID: {{ req.studentId }}</p>
                    </td>
                    <td>{{ req.gradeLevel }}{{ req.section ? ' · ' + req.section : '' }}</td>
                    <td class="rg-muted-cell">{{ new Date(req.createdAt).toLocaleDateString() }}</td>
                    <td class="rg-notes-cell">{{ req.notes || '—' }}</td>
                    <td class="td-right">
                      <button type="button" @click="openFulfillModal(req)" class="rg-btn rg-btn--brand rg-btn--sm">
                        Fill In Info
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div class="rg-mobile-list info-cards-mobile">
              <article v-for="req in filteredPendingRequests" :key="req.id" class="rg-mobile-card">
                <div class="rg-mobile-top">
                  <div class="min-w-0">
                    <p class="rg-name-cell">{{ req.studentName }}</p>
                    <p class="rg-id-sub">ID: #{{ req.studentId }} · {{ req.gradeLevel }}{{ req.section ? ' · ' + req.section : '' }}</p>
                  </div>
                  <button type="button" @click="openFulfillModal(req)" class="rg-btn rg-btn--brand rg-btn--xs">
                    Fill In Info
                  </button>
                </div>
                <p v-if="req.notes" class="rg-quote rg-quote--amber">"{{ req.notes }}"</p>
                <p class="rg-mobile-date">{{ new Date(req.createdAt).toLocaleDateString() }}</p>
              </article>
            </div>
          </template>
        </section>

        <!-- Fulfilled Requests Card -->
        <section class="rg-card" aria-labelledby="rg-fulfilled-heading">
          <header class="rg-card-head rg-card-head--green">
            <div class="rg-head-left">
              <span class="ico ico--green ico--sm" aria-hidden="true"><CheckCircle /></span>
              <div>
                <h2 id="rg-fulfilled-heading">Fulfilled Requests</h2>
                <p class="rg-sub">Completed student record submissions</p>
              </div>
            </div>
            <span class="rg-pill rg-pill--green">{{ filteredFulfilledRequests.length }}</span>
          </header>

          <div v-if="filteredFulfilledRequests.length === 0" class="rg-empty">
            <div class="rg-empty-ico" aria-hidden="true"><Clock /></div>
            <h3>{{ infoRequestSearch ? 'No Matching Fulfilled Requests' : 'No Fulfilled Requests Yet' }}</h3>
            <p>Fulfilled student info requests will be listed here for reference and editing.</p>
          </div>

          <template v-else>
            <div class="rg-table-wrap info-table-desktop">
              <table class="rg-table">
                <thead>
                  <tr>
                    <th scope="col">Student</th>
                    <th scope="col">Grade / Section</th>
                    <th scope="col">GWA</th>
                    <th scope="col">Behavior</th>
                    <th scope="col">Date</th>
                    <th scope="col" class="th-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="req in filteredFulfilledRequests" :key="req.id">
                    <td>
                      <p class="rg-name-cell">{{ req.studentName }}</p>
                      <p class="rg-id-sub">ID: {{ req.studentId }}</p>
                    </td>
                    <td>{{ req.gradeLevel }}{{ req.section ? ' · ' + req.section : '' }}</td>
                    <td class="rg-num-cell">{{ req.gwa ?? '—' }}</td>
                    <td>
                      <span v-if="req.behaviorGrade" class="rg-pill rg-pill--green">{{ req.behaviorGrade }}</span>
                      <span v-else class="rg-muted-cell">—</span>
                    </td>
                    <td class="rg-muted-cell">{{ new Date(req.createdAt).toLocaleDateString() }}</td>
                    <td class="td-right">
                      <button type="button" @click="openEditFulfilledModal(req)" class="rg-act-pill rg-act-pill--green">
                        <Edit aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div class="rg-mobile-list info-cards-mobile">
              <article v-for="req in filteredFulfilledRequests" :key="req.id" class="rg-mobile-card">
                <div class="rg-mobile-top">
                  <div class="min-w-0">
                    <p class="rg-name-cell">{{ req.studentName }}</p>
                    <p class="rg-id-sub">ID: #{{ req.studentId }} · {{ req.gradeLevel }}{{ req.section ? ' · ' + req.section : '' }}</p>
                  </div>
                  <button type="button" @click="openEditFulfilledModal(req)" class="rg-act-pill rg-act-pill--green">
                    <Edit aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                </div>
                <div class="rg-chip-row">
                  <span class="rg-pill rg-pill--green">GWA: {{ req.gwa ?? '—' }}</span>
                  <span class="rg-pill rg-pill--blue">Behavior: {{ req.behaviorGrade ?? '—' }}</span>
                  <span class="rg-mobile-date rg-ml-auto">{{ new Date(req.createdAt).toLocaleDateString() }}</span>
                </div>
              </article>
            </div>
          </template>
        </section>
      </template>

      <!-- ── Main Registrar Dashboard ── -->
      <template v-else>
        <!-- Manage Records Card -->
        <section class="rg-card" aria-labelledby="rg-manage-heading">
          <header class="rg-card-head">
            <div class="rg-head-left">
              <span class="ico ico--gold" aria-hidden="true"><UserPlus /></span>
              <div>
                <h1 id="rg-manage-heading">Manage Records</h1>
                <p class="rg-sub">Add, import, export, or manage enrolled student records</p>
              </div>
            </div>

            <div class="rg-head-actions">
              <button
                v-if="!showAddForm"
                type="button"
                @click="showAddForm = true"
                class="rg-btn rg-btn--brand"
              >
                <UserPlus aria-hidden="true" />
                <span>Add Manually</span>
              </button>

              <label class="rg-file-label">
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  @change="handleImportCSV"
                  class="rg-file-input"
                />
                <span class="rg-btn rg-btn--green">
                  <Upload aria-hidden="true" />
                  <span>Import</span>
                </span>
              </label>

              <button type="button" @click="handleDownloadSampleCSV" class="rg-btn rg-btn--ghost">
                <Download aria-hidden="true" />
                <span>Download Template</span>
              </button>

              <button type="button" @click="showExportFilter = true" class="rg-btn rg-btn--gold">
                <FileSpreadsheet aria-hidden="true" />
                <span>Export</span>
              </button>

              <button type="button" @click="handleDeleteAll" class="rg-btn rg-btn--danger">
                <Trash2 aria-hidden="true" />
                <span>Delete</span>
              </button>
            </div>
          </header>

          <!-- Add Student Inline Form -->
          <div v-if="showAddForm" class="rg-add-form">
            <div class="rg-form-grid">
              <div class="rg-field">
                <label class="rg-label">
                  Student ID * <span class="rg-label-hint">(Auto-generated)</span>
                </label>
                <input
                  type="text"
                  v-model="newStudent.studentId"
                  readonly
                  class="rg-input rg-input--disabled"
                />
              </div>

              <div class="rg-field">
                <label class="rg-label">Last Name *</label>
                <input
                  type="text"
                  v-model="newStudent.lastName"
                  placeholder="e.g., Dela Cruz"
                  class="rg-input"
                />
              </div>

              <div class="rg-field">
                <label class="rg-label">First Name *</label>
                <input
                  type="text"
                  v-model="newStudent.firstName"
                  placeholder="e.g., Juan"
                  class="rg-input"
                />
              </div>

              <div class="rg-field">
                <label class="rg-label">
                  MI or Middle Initial <span class="rg-label-hint">(optional)</span>
                </label>
                <input
                  type="text"
                  v-model="newStudent.middleName"
                  placeholder="e.g., S."
                  class="rg-input"
                />
              </div>

              <div class="rg-field">
                <label class="rg-label">Email *</label>
                <input
                  type="email"
                  v-model="newStudent.email"
                  placeholder="e.g., juan.delacruz@example.com"
                  class="rg-input"
                />
              </div>

              <div class="rg-field">
                <label class="rg-label">Gender *</label>
                <BaseSelect
                  v-model="newStudent.gender"
                  :options="['Male', 'Female']"
                  placeholder="Select Gender"
                  className="py-2 px-4"
                />
              </div>

              <div class="rg-field">
                <label class="rg-label">Grade Level *</label>
                <BaseSelect
                  v-model="newStudent.gradeLevel"
                  :options="['Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12']"
                  placeholder="Select Grade"
                  className="py-2 px-4"
                  @change="(val) => {
                    const avail = getAvailableSectionsForGrade(String(val));
                    const valid = avail.includes(newStudent.currentSection);
                    newStudent.currentSection = valid ? newStudent.currentSection : '';
                    newStudent.section = valid ? newStudent.currentSection : '';
                  }"
                />
              </div>

              <div class="rg-field">
                <label class="rg-label">Section *</label>
                <BaseSelect
                  v-model="newStudent.currentSection"
                  :options="getAvailableSectionsForGrade(newStudent.gradeLevel)"
                  :disabled="!newStudent.gradeLevel"
                  :placeholder="!newStudent.gradeLevel ? 'Select Grade Level First' : 'Select Section'"
                  className="py-2 px-4"
                  @change="(val) => newStudent.section = String(val)"
                />
                <p class="rg-field-hint">
                  {{ !newStudent.gradeLevel ? 'Please select a grade level first' : `Available sections: ${getAvailableSectionsForGrade(newStudent.gradeLevel).join(', ')}` }}
                </p>
              </div>
            </div>

            <div class="rg-form-actions">
              <button type="button" @click="handleAddStudent" class="rg-btn rg-btn--brand">
                <UserPlus aria-hidden="true" />
                <span>Save Student</span>
              </button>
              <button
                type="button"
                @click="() => {
                  showAddForm = false;
                  religionSearch = '';
                  showReligionDropdown = false;
                  newStudent = {
                    id: '', studentId: generateStudentId(),
                    lastName: '', firstName: '', middleName: '', fullName: '',
                    email: '', age: '', gender: '', gradeLevel: '', section: '', previousSection: '',
                    currentSection: '', contactNumber: '', religion: '', isBaptized: false,
                    lrn: '', homeAddress: '', status: 'active', isTransferee: false,
                    transferDate: '', behaviorGrade: undefined, gwa: undefined
                  };
                }"
                class="rg-btn rg-btn--ghost"
              >
                Cancel
              </button>
            </div>
          </div>
        </section>

        <!-- Student List Card -->
        <section class="rg-card" aria-labelledby="rg-list-heading">
          <header class="rg-card-head">
            <div class="rg-head-left">
              <span class="ico ico--blue ico--sm" aria-hidden="true"><Users /></span>
              <div>
                <h2 id="rg-list-heading">Student List ({{ students.length }})</h2>
                <p class="rg-sub">Browse enrolled students organized by grade and section</p>
              </div>
            </div>

            <div class="rg-head-search">
              <div class="rg-search-wrap">
                <Search class="rg-search-ico" aria-hidden="true" />
                <input
                  v-model="globalSearch"
                  type="text"
                  placeholder="Search all students…"
                  aria-label="Search all students"
                  class="rg-search-input rg-search-input--clear"
                />
                <button v-if="globalSearch" type="button" @click="globalSearch = ''" aria-label="Clear search" class="rg-search-clear">
                  <X aria-hidden="true" />
                </button>
              </div>
            </div>
          </header>

          <div class="rg-card-body">
            <p v-if="globalSearch" class="rg-search-meta">
              {{ students.filter(s => (s.lastName + s.firstName + s.middleName).toLowerCase().includes(globalSearch.toLowerCase()) || s.studentId.toLowerCase().includes(globalSearch.toLowerCase())).length }} result(s) for "{{ globalSearch }}"
            </p>

            <div v-if="students.length === 0" class="rg-empty">
              <div class="rg-empty-ico" aria-hidden="true"><Users /></div>
              <h3>No Students Registered Yet</h3>
              <p>Add students manually or import a roster using the controls above.</p>
            </div>

            <div v-else class="rg-grade-list">
              <article v-for="gradeGroup in groupedStudents" :key="gradeGroup.grade" class="rg-grade-card">
                <button type="button" @click="toggleRGrade(gradeGroup.grade)" class="rg-grade-head">
                  <div class="rg-head-left">
                    <span class="rg-grade-ico" aria-hidden="true"><Users /></span>
                    <div class="text-left">
                      <p class="rg-grade-title">{{ gradeGroup.grade }}</p>
                      <p class="rg-grade-sub">
                        {{ gradeGroup.sections.reduce((a, s) => a + s.students.length, 0) }} students · {{ gradeGroup.sections.length }} section(s)
                      </p>
                    </div>
                  </div>
                  <span class="rg-chevron-badge" aria-hidden="true">
                    <ChevronDown :class="['rg-chevron', { 'rg-chevron--rot': expandedRGrades.has(gradeGroup.grade) }]" />
                  </span>
                </button>

                <div
                  class="rg-collapse"
                  :style="{ gridTemplateRows: expandedRGrades.has(gradeGroup.grade) ? '1fr' : '0fr', opacity: expandedRGrades.has(gradeGroup.grade) ? 1 : 0 }"
                >
                  <div class="rg-collapse-inner">
                    <div class="rg-grade-scroll">
                      <div class="rg-grade-search">
                        <div class="rg-search-wrap">
                          <Search class="rg-search-ico" aria-hidden="true" />
                          <input
                            :value="gradeSearchTerms[gradeGroup.grade]"
                            @input="handleGradeSearch(gradeGroup.grade, ($event.target as HTMLInputElement).value)"
                            :placeholder="`Search in ${gradeGroup.grade}…`"
                            class="rg-search-input rg-search-input--sm"
                          />
                        </div>
                      </div>

                      <div class="rg-sections">
                        <div v-for="sectionGroup in gradeGroup.sections" :key="sectionGroup.name" class="rg-section-block">
                          <button
                            type="button"
                            @click="toggleRSection(`${gradeGroup.grade}|${sectionGroup.name}`)"
                            class="rg-sec-head"
                          >
                            <div class="rg-sec-left">
                              <span class="rg-sec-ico" aria-hidden="true"><Users /></span>
                              <div class="text-left">
                                <p class="rg-sec-title">Section {{ sectionGroup.name }}</p>
                                <p class="rg-sec-sub">
                                  <span v-if="getAdviser(sectionGroup.students[0])" class="rg-adv-name">Adviser: {{ getAdviser(sectionGroup.students[0])?.fullName }} · </span>
                                  <span v-else class="rg-adv-none">No Adviser · </span>
                                  {{ sectionGroup.students.length }} student(s)
                                </p>
                              </div>
                            </div>
                            <ChevronDown
                              :class="['rg-chevron', { 'rg-chevron--rot': expandedRSections.has(`${gradeGroup.grade}|${sectionGroup.name}`) }]"
                              aria-hidden="true"
                            />
                          </button>

                          <div
                            class="rg-collapse"
                            :style="{ gridTemplateRows: expandedRSections.has(`${gradeGroup.grade}|${sectionGroup.name}`) ? '1fr' : '0fr', opacity: expandedRSections.has(`${gradeGroup.grade}|${sectionGroup.name}`) ? 1 : 0 }"
                          >
                            <div class="rg-collapse-inner">
                              <!-- Desktop Table -->
                              <div v-if="expandedRSections.has(`${gradeGroup.grade}|${sectionGroup.name}`)" class="rg-table-wrap">
                                <table class="rg-table">
                                  <thead>
                                    <tr>
                                      <th scope="col">Student ID</th>
                                      <th scope="col">Last Name</th>
                                      <th scope="col">First Name</th>
                                      <th scope="col">Middle Name</th>
                                      <th scope="col">Email</th>
                                      <th scope="col" class="th-center">Gender</th>
                                      <th scope="col" class="th-center">Section</th>
                                      <th scope="col" class="th-right">Action</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    <tr v-for="student in sectionGroup.students" :key="student.studentId">
                                      <td><span class="rg-id-pill">{{ student.studentId }}</span></td>
                                      <td class="rg-name-cell">{{ student.lastName || '—' }}</td>
                                      <td>{{ student.firstName || '—' }}</td>
                                      <td class="rg-muted-cell">{{ student.middleName || '—' }}</td>
                                      <td class="rg-muted-cell">{{ student.email }}</td>
                                      <td class="td-center">
                                        <span v-if="student.gender" :class="['rg-pill', student.gender === 'Male' ? 'rg-pill--blue' : 'rg-pill--pink']">
                                          {{ student.gender }}
                                        </span>
                                        <span v-else class="rg-muted-cell">-</span>
                                      </td>
                                      <td class="td-center">
                                        <span class="rg-pill rg-pill--blue">{{ student.currentSection || student.section || '-' }}</span>
                                      </td>
                                      <td class="td-right">
                                        <div class="rg-row-actions">
                                          <button type="button" @click="viewingStudent = student" class="rg-icon-btn rg-icon-btn--view" title="View" aria-label="View student details">
                                            <Eye aria-hidden="true" />
                                          </button>
                                          <button type="button" @click="openEditModal(student)" class="rg-icon-btn rg-icon-btn--edit" title="Edit" aria-label="Edit student">
                                            <Edit aria-hidden="true" />
                                          </button>
                                          <button type="button" @click="handleDeleteStudent(student)" class="rg-icon-btn rg-icon-btn--del" title="Delete" aria-label="Delete student">
                                            <Trash2 aria-hidden="true" />
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  </tbody>
                                </table>
                              </div>

                              <!-- Mobile Cards -->
                              <div v-if="expandedRSections.has(`${gradeGroup.grade}|${sectionGroup.name}`)" class="rg-mobile-list">
                                <article v-for="student in sectionGroup.students" :key="student.studentId" class="rg-mobile-card">
                                  <div class="rg-mobile-top">
                                    <div class="min-w-0 flex-1">
                                      <div class="rg-chip-row">
                                        <span class="rg-name-cell">{{ student.lastName }}, {{ student.firstName }}</span>
                                        <span class="rg-id-pill">#{{ student.studentId }}</span>
                                      </div>
                                      <p class="rg-id-sub">{{ student.email }}</p>
                                      <div class="rg-chip-row rg-mt-xs">
                                        <span v-if="student.gender" :class="['rg-pill', student.gender === 'Male' ? 'rg-pill--blue' : 'rg-pill--pink']">
                                          {{ student.gender }}
                                        </span>
                                        <span class="rg-pill rg-pill--blue">{{ student.currentSection || student.section || '-' }}</span>
                                      </div>
                                    </div>

                                    <div class="rg-row-actions">
                                      <button type="button" @click="viewingStudent = student" class="rg-icon-btn rg-icon-btn--view" title="View" aria-label="View student details">
                                        <Eye aria-hidden="true" />
                                      </button>
                                      <button type="button" @click="openEditModal(student)" class="rg-icon-btn rg-icon-btn--edit" title="Edit" aria-label="Edit student">
                                        <Edit aria-hidden="true" />
                                      </button>
                                      <button type="button" @click="handleDeleteStudent(student)" class="rg-icon-btn rg-icon-btn--del" title="Delete" aria-label="Delete student">
                                        <Trash2 aria-hidden="true" />
                                      </button>
                                    </div>
                                  </div>
                                </article>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>
      </template>
    </div>
  </div>

  <!-- ── View Student Modal ─────────────────────────── -->
  <BaseModal :open="!!viewingStudent" @update:open="!$event && (viewingStudent = null)" maxWidth="2xl" :maxHeight="true">
    <template #header>
      <div class="rg-modal-head">
        <div class="rg-modal-head-left">
          <span class="rg-modal-ico" aria-hidden="true"><User /></span>
          <div v-if="viewingStudent">
            <h2>{{ viewingStudent.lastName }}, {{ viewingStudent.firstName }} {{ viewingStudent.middleName }}</h2>
            <p>Student ID: {{ viewingStudent.studentId }}</p>
          </div>
        </div>
        <button type="button" @click="viewingStudent = null" aria-label="Close modal" class="rg-modal-close">
          <X aria-hidden="true" />
        </button>
      </div>
    </template>

    <template #default>
      <div v-if="viewingStudent" class="rg-modal-body">
        <div class="rg-modal-adviser">
          <p class="rg-modal-kicker"><Users aria-hidden="true" /> Class Adviser / Teacher</p>
          <template v-if="getAdviser(viewingStudent)">
            <p class="rg-modal-adv-name">{{ getAdviser(viewingStudent)!.fullName }}</p>
            <p class="rg-modal-adv-email">{{ getAdviser(viewingStudent)!.email }}</p>
            <p class="rg-modal-adv-sec">{{ viewingStudent.gradeLevel }} — Section {{ viewingStudent.currentSection || viewingStudent.section }}</p>
          </template>
          <p v-else class="rg-modal-adv-none">No adviser assigned for this grade/section yet.</p>
        </div>

        <div class="rg-modal-kv-grid">
          <div
            v-for="(item, i) in [
              { label: 'Last Name', value: viewingStudent.lastName },
              { label: 'First Name', value: viewingStudent.firstName },
              { label: 'Middle Name', value: viewingStudent.middleName },
              { label: 'Grade Level', value: viewingStudent.gradeLevel },
              { label: 'Current Section', value: viewingStudent.currentSection || viewingStudent.section },
              { label: 'Email', value: viewingStudent.email },
            ]"
            :key="i"
            class="rg-modal-kv"
          >
            <span>{{ item.label }}</span>
            <b>{{ item.value || '—' }}</b>
          </div>
        </div>
      </div>
    </template>

    <template #footer>
      <div class="rg-modal-foot">
        <button type="button" @click="viewingStudent = null" class="rg-modal-btn rg-modal-btn--brand">
          Close
        </button>
      </div>
    </template>
  </BaseModal>

  <!-- ── Edit Student Modal ─────────────────────────── -->
  <BaseModal :open="!!editingStudent" @update:open="!$event && (editingStudent = null)" maxWidth="2xl" :maxHeight="true">
    <template #header>
      <div class="rg-modal-head">
        <div class="rg-modal-head-left">
          <span class="rg-modal-ico" aria-hidden="true"><Edit /></span>
          <div v-if="editingStudent">
            <h2>Edit Student</h2>
            <p>{{ editingStudent.lastName }}, {{ editingStudent.firstName }} {{ editingStudent.middleName }} · ID: {{ editingStudent.studentId }}</p>
          </div>
        </div>
        <button type="button" @click="editingStudent = null" aria-label="Close modal" class="rg-modal-close">
          <X aria-hidden="true" />
        </button>
      </div>
    </template>

    <template #default>
      <div v-if="editingStudent" class="rg-modal-body">
        <div class="rg-modal-form-grid">
          <div class="rg-modal-field">
            <label class="rg-modal-label">Last Name *</label>
            <input v-model="editForm.lastName" class="rg-modal-input" />
          </div>
          <div class="rg-modal-field">
            <label class="rg-modal-label">First Name *</label>
            <input v-model="editForm.firstName" class="rg-modal-input" />
          </div>
          <div class="rg-modal-field">
            <label class="rg-modal-label">MI or Middle Initial <span class="rg-modal-opt">(optional)</span></label>
            <input v-model="editForm.middleName" placeholder="e.g., S." class="rg-modal-input" />
          </div>
          <div class="rg-modal-field">
            <label class="rg-modal-label">Email *</label>
            <input v-model="editForm.email" type="email" class="rg-modal-input" />
          </div>
          <div class="rg-modal-field">
            <label class="rg-modal-label">Grade Level *</label>
            <BaseSelect
              v-model="editForm.gradeLevel"
              :options="['Grade 7','Grade 8','Grade 9','Grade 10','Grade 11','Grade 12']"
              className="py-1.5"
              @change="(val) => {
                const avail = getAvailableSectionsForGrade(String(val));
                if (!avail.includes(editForm.currentSection || '')) {
                  editForm.currentSection = '';
                }
              }"
            />
          </div>
          <div class="rg-modal-field">
            <label class="rg-modal-label">Section *</label>
            <BaseSelect
              v-model="editForm.currentSection"
              :options="getAvailableSectionsForGrade(editForm.gradeLevel || '')"
              placeholder="Select Section"
              className="py-1.5"
            />
          </div>
        </div>
      </div>
    </template>

    <template #footer>
      <div class="rg-modal-foot">
        <button type="button" @click="editingStudent = null" class="rg-modal-btn rg-modal-btn--ghost">
          Cancel
        </button>
        <button type="button" @click="handleUpdateStudent" class="rg-modal-btn rg-modal-btn--brand">
          <Edit aria-hidden="true" />
          <span>Save Changes</span>
        </button>
      </div>
    </template>
  </BaseModal>

  <!-- ── Delete All Confirmation Modal ─────────────── -->
  <BaseModal v-model:open="showDeleteAllConfirm" contentClass="w-full sm:w-96 mx-auto" :preventClose="isDeletingAll">
    <template #header>
      <div class="rg-modal-head rg-modal-head--red">
        <div class="rg-modal-head-left">
          <span class="rg-modal-ico rg-modal-ico--red" aria-hidden="true"><Trash2 /></span>
          <div>
            <h2>{{ deleteGrade ? 'Delete Records' : 'Delete All Records' }}</h2>
            <p>Permanent student removal</p>
          </div>
        </div>
        <button v-if="!isDeletingAll" type="button" @click="showDeleteAllConfirm = false" aria-label="Close modal" class="rg-modal-close">
          <X aria-hidden="true" />
        </button>
      </div>
    </template>

    <template #default>
      <div v-if="isDeletingAll" class="rg-modal-body rg-modal-center">
        <div class="rg-spinner-box rg-spinner-box--red">
          <Loader2 class="rg-spin" aria-hidden="true" />
        </div>
        <div>
          <p class="rg-progress-title">Deleting…</p>
          <p class="rg-progress-sub">
            {{ deleteProgress.deleted.toLocaleString() }} / {{ deleteProgress.total.toLocaleString() }} students
          </p>
        </div>
        <div class="rg-progress-track">
          <div
            class="rg-progress-fill rg-progress-fill--red"
            :style="{ width: deleteProgress.total > 0 ? (deleteProgress.deleted / deleteProgress.total * 100) + '%' : '0%' }"
          />
        </div>
        <p class="rg-modal-opt">Please do not close this window</p>
      </div>

      <div v-else class="rg-modal-body">
        <div class="rg-modal-field">
          <label class="rg-modal-label">Grade Level</label>
          <BaseSelect
            v-model="deleteGrade"
            :options="[{ value: '', label: 'All Grades' }, ...['Grade 7','Grade 8','Grade 9','Grade 10','Grade 11','Grade 12'].map(g => ({ value: g, label: g }))]"
            rounded="rounded-xl"
            @change="deleteSection = ''"
          />
        </div>
        <div class="rg-modal-field">
          <label class="rg-modal-label">Section</label>
          <BaseSelect
            v-model="deleteSection"
            :disabled="!deleteGrade"
            :options="[{ value: '', label: 'All Sections' }, ...deleteSections.map(s => ({ value: s, label: 'Section ' + s }))]"
            rounded="rounded-xl"
          />
        </div>

        <div class="rg-modal-warn rg-modal-warn--red">
          <AlertTriangle class="rg-modal-warn-ico" aria-hidden="true" />
          <p>
            This will permanently delete <strong>{{ deleteGrade ? (deleteSection ? `Section ${deleteSection}` : deleteGrade) : 'All' }} ({{ filteredDeleteStudents.length.toLocaleString() }} student(s))</strong> from the database. This action cannot be undone.
          </p>
        </div>
      </div>
    </template>

    <template #footer v-if="!isDeletingAll">
      <div class="rg-modal-foot">
        <button type="button" @click="showDeleteAllConfirm = false" class="rg-modal-btn rg-modal-btn--ghost">
          Cancel
        </button>
        <button type="button" @click="confirmDeleteAll" :disabled="filteredDeleteStudents.length === 0" class="rg-modal-btn rg-modal-btn--danger">
          <Trash2 aria-hidden="true" />
          <span>Delete</span>
        </button>
      </div>
    </template>
  </BaseModal>

  <!-- ── Import Progress Modal ──────────────────────── -->
  <BaseModal v-model:open="isImporting" contentClass="w-full sm:w-96 mx-auto" :preventClose="true">
    <template #header>
      <div class="rg-modal-head">
        <div class="rg-modal-head-left">
          <span class="rg-modal-ico" aria-hidden="true"><Upload /></span>
          <div>
            <h2>Importing Students</h2>
            <p>Uploading roster records</p>
          </div>
        </div>
      </div>
    </template>

    <template #default>
      <div class="rg-modal-body rg-modal-center">
        <div class="rg-spinner-box">
          <Loader2 class="rg-spin" aria-hidden="true" />
        </div>
        <div>
          <p class="rg-progress-title">Uploading…</p>
          <p class="rg-progress-sub">
            {{ importProgress.done.toLocaleString() }} / {{ importProgress.total.toLocaleString() }} students
          </p>
        </div>
        <div class="rg-progress-track">
          <div
            class="rg-progress-fill"
            :style="{ width: importProgress.total > 0 ? (importProgress.done / importProgress.total * 100) + '%' : '0%' }"
          />
        </div>
        <p class="rg-modal-opt">Please do not close this window</p>
      </div>
    </template>
  </BaseModal>

  <!-- ── Export Filter Modal ────────────────────────── -->
  <BaseModal v-model:open="showExportFilter" contentClass="w-full sm:w-96 mx-auto">
    <template #header>
      <div class="rg-modal-head">
        <div class="rg-modal-head-left">
          <span class="rg-modal-ico" aria-hidden="true"><FileDown /></span>
          <div>
            <h2>Export Options</h2>
            <p>Download filtered student CSV</p>
          </div>
        </div>
        <button type="button" @click="showExportFilter = false" aria-label="Close modal" class="rg-modal-close">
          <X aria-hidden="true" />
        </button>
      </div>
    </template>

    <template #default>
      <div class="rg-modal-body">
        <div class="rg-modal-field">
          <label class="rg-modal-label">Grade Level</label>
          <BaseSelect
            v-model="exportGrade"
            :options="[{ value: '', label: 'All Grades' }, ...['Grade 7','Grade 8','Grade 9','Grade 10','Grade 11','Grade 12'].map(g => ({ value: g, label: g }))]"
            rounded="rounded-xl"
            @change="exportSection = ''"
          />
        </div>
        <div class="rg-modal-field">
          <label class="rg-modal-label">Section</label>
          <BaseSelect
            v-model="exportSection"
            :disabled="!exportGrade"
            :options="[{ value: '', label: 'All Sections' }, ...exportSections.map(s => ({ value: s, label: 'Section ' + s }))]"
            rounded="rounded-xl"
          />
        </div>

        <div class="rg-modal-adviser">
          <p class="rg-modal-adv-name">{{ exportGrade ? (exportSection ? `Section ${exportSection}` : exportGrade) : 'All Records' }}</p>
          <p class="rg-modal-adv-email">{{ filteredExportStudents.length.toLocaleString() }} student(s) selected</p>
        </div>
      </div>
    </template>

    <template #footer>
      <div class="rg-modal-foot">
        <button type="button" @click="showExportFilter = false" class="rg-modal-btn rg-modal-btn--ghost">
          Cancel
        </button>
        <button type="button" @click="handleExportAll" class="rg-modal-btn rg-modal-btn--brand">
          <FileDown aria-hidden="true" />
          <span>Export CSV</span>
        </button>
      </div>
    </template>
  </BaseModal>

  <!-- ── Info Requests Notification Dropdown (LandingPage Ballot / Card Aesthetic) ─────────────────────────── -->
  <Teleport to="body">
    <div v-if="showRequestsPanel" class="fixed inset-0 z-40" @click="showRequestsPanel = false" />
    <Transition name="rg-drawer-pop">
      <div v-if="showRequestsPanel" class="notif-dropdown notif-dropdown--admin rg-drawer" role="dialog" aria-label="Notifications and Requests">
        <div class="rg-drawer-head">
          <div class="rg-drawer-title">
            <span class="rg-drawer-bell" aria-hidden="true">
              <Bell />
            </span>
            <div class="min-w-0">
              <div class="rg-drawer-title-row">
                <h3>Notifications &amp; Requests</h3>
                <span class="rg-drawer-count">
                  {{ totalNotificationsCount > 0 ? `${totalNotificationsCount} pending` : 'Up to date' }}
                </span>
              </div>
              <p class="rg-drawer-sub">Student password resets &amp; info requests</p>
            </div>
          </div>
          <button type="button" @click="showRequestsPanel = false" aria-label="Close notifications" class="rg-drawer-close">
            <X aria-hidden="true" />
          </button>
        </div>

        <div class="rg-drawer-tabs">
          <button
            type="button"
            @click="drawerActiveTab = 'passwords'"
            :class="['rg-drawer-tab', { 'rg-drawer-tab--active': drawerActiveTab === 'passwords' }]"
          >
            <Key aria-hidden="true" />
            <span>Password Resets</span>
            <span v-if="unreadPasswordResetCount > 0" class="rg-drawer-badge rg-drawer-badge--red">{{ unreadPasswordResetCount }}</span>
          </button>
          <button
            type="button"
            @click="drawerActiveTab = 'info'"
            :class="['rg-drawer-tab', { 'rg-drawer-tab--active': drawerActiveTab === 'info' }]"
          >
            <ClipboardList aria-hidden="true" />
            <span>Info Requests</span>
            <span v-if="pendingCount > 0" class="rg-drawer-badge rg-drawer-badge--amber">{{ pendingCount }}</span>
          </button>
        </div>

        <div class="rg-drawer-body">
          <!-- TAB 1: Password Reset Requests -->
          <template v-if="drawerActiveTab === 'passwords'">
            <div v-if="passwordResetRequests.length === 0" class="rg-drawer-empty">
              <CheckCircle aria-hidden="true" />
              <p class="rg-drawer-empty-t">No Password Reset Requests</p>
              <p class="rg-drawer-empty-s">Student reset requests submitted from the login page will appear here.</p>
            </div>

            <div
              v-for="req in uniquePasswordResetRequests"
              :key="req.relatedId || req.id"
              :class="['rg-drawer-item', req.isRead ? '' : 'rg-drawer-item--pending']"
            >
              <div class="rg-drawer-item-top">
                <div class="min-w-0">
                  <p class="rg-drawer-item-name">
                    {{ getStudentDisplayName(req) }}
                    <span v-if="req.requestCount > 1" class="rg-pill rg-pill--amber">{{ req.requestCount }} requests</span>
                  </p>
                  <p class="rg-drawer-item-id">Student ID: #{{ req.relatedId }}</p>
                </div>
                <div class="text-right">
                  <span :class="['rg-pill', req.isRead ? 'rg-pill--green' : 'rg-pill--amber']">
                    <Check v-if="req.isRead" aria-hidden="true" />
                    <Clock v-else aria-hidden="true" />
                    {{ req.isRead ? 'Resolved' : 'Pending' }}
                  </span>
                  <p class="rg-drawer-item-date">{{ new Date(req.createdAt).toLocaleDateString() }}</p>
                </div>
              </div>

              <p v-if="req.message" class="rg-drawer-note">{{ req.message }}</p>

              <button
                v-if="!req.isRead"
                type="button"
                @click="promptQuickReset(req)"
                :disabled="isDrawerResetting === req.relatedId"
                class="rg-drawer-action"
              >
                <Loader2 v-if="isDrawerResetting === req.relatedId" class="rg-spin" aria-hidden="true" />
                <Key v-else aria-hidden="true" />
                <span>{{ isDrawerResetting === req.relatedId ? 'Resetting & Notifying…' : 'Reset to Default ID' }}</span>
              </button>
              <div v-else class="rg-drawer-done">
                <CheckCircle aria-hidden="true" />
                <span>Password reset completed &amp; notified</span>
              </div>
            </div>
          </template>

          <!-- TAB 2: Info Requests -->
          <template v-else>
            <div v-if="pendingRequests.length === 0" class="rg-drawer-empty">
              <CheckCircle aria-hidden="true" />
              <p class="rg-drawer-empty-t">All caught up!</p>
              <p class="rg-drawer-empty-s">No pending info requests from students.</p>
            </div>

            <div
              v-for="req in pendingRequests"
              :key="req.id"
              class="rg-drawer-item rg-drawer-item--pending rg-drawer-item--click"
              @click="openFulfillModal(req)"
            >
              <div class="rg-drawer-item-top">
                <div class="min-w-0">
                  <p class="rg-drawer-item-name">{{ req.studentName }}</p>
                  <p class="rg-drawer-item-id">ID: {{ req.studentId }}{{ req.gradeLevel ? ` · ${req.gradeLevel}` : '' }}{{ req.section ? ` · ${req.section}` : '' }}</p>
                </div>
                <div class="text-right">
                  <span class="rg-pill rg-pill--amber"><Clock aria-hidden="true" /> Pending</span>
                  <p class="rg-drawer-item-date">{{ new Date(req.createdAt).toLocaleDateString() }}</p>
                </div>
              </div>
              <p v-if="req.notes" class="rg-drawer-note">"{{ req.notes }}"</p>
              <button type="button" @click.stop="openFulfillModal(req)" class="rg-drawer-action">
                Fill In Info →
              </button>
            </div>

            <div v-if="fulfilledRequests.length > 0" class="rg-drawer-subsec">
              <p class="rg-drawer-subhead">Already Fulfilled — Click to Edit</p>
              <div
                v-for="req in fulfilledRequests"
                :key="req.id"
                class="rg-drawer-item rg-drawer-item--green rg-drawer-item--click"
                @click="openEditFulfilledModal(req)"
              >
                <div class="rg-drawer-item-top">
                  <div class="min-w-0">
                    <p class="rg-drawer-item-name">{{ req.studentName }}</p>
                    <p class="rg-drawer-item-id">ID: {{ req.studentId }}</p>
                  </div>
                  <span class="rg-pill rg-pill--green"><CheckCircle aria-hidden="true" /> Fulfilled</span>
                </div>
                <button type="button" @click.stop="openEditFulfilledModal(req)" class="rg-drawer-action rg-drawer-action--green">
                  <Edit aria-hidden="true" />
                  <span>Edit Submitted Info</span>
                </button>
              </div>
            </div>
          </template>
        </div>
      </div>
    </Transition>
  </Teleport>

  <!-- ── Confirm Password Reset Modal ─────────────────── -->
  <BaseModal :open="!!confirmResetTarget" @update:open="!$event && (confirmResetTarget = null)" maxWidth="md">
    <template #header>
      <div class="rg-modal-head">
        <div class="rg-modal-head-left">
          <span class="rg-modal-ico" aria-hidden="true"><Key /></span>
          <div>
            <h2>Reset Student Password</h2>
            <p>Reset to default Student ID</p>
          </div>
        </div>
        <button type="button" @click="confirmResetTarget = null" aria-label="Close modal" class="rg-modal-close">
          <X aria-hidden="true" />
        </button>
      </div>
    </template>

    <template #default>
      <div v-if="confirmResetTarget" class="rg-modal-body">
        <div class="rg-modal-adviser">
          <p class="rg-modal-kicker">Student Account</p>
          <p class="rg-modal-adv-name">{{ confirmResetTarget.studentName }}</p>
          <p class="rg-modal-adv-email">Student ID: <strong>#{{ confirmResetTarget.studentId }}</strong></p>
          <p v-if="confirmResetTarget.studentEmail" class="rg-modal-adv-sec">{{ confirmResetTarget.studentEmail }}</p>
        </div>

        <p class="rg-modal-copy">
          The student's password will be reset to their default Student ID (<code class="rg-code">{{ confirmResetTarget.studentId }}</code>). An automated confirmation email containing their credentials will be dispatched.
        </p>
      </div>
    </template>

    <template #footer>
      <div class="rg-modal-foot" v-if="confirmResetTarget">
        <button
          type="button"
          @click="confirmResetTarget = null"
          :disabled="isDrawerResetting === confirmResetTarget.studentId"
          class="rg-modal-btn rg-modal-btn--ghost"
        >
          Cancel
        </button>
        <button
          type="button"
          @click="executeConfirmedReset"
          :disabled="isDrawerResetting === confirmResetTarget.studentId"
          class="rg-modal-btn rg-modal-btn--brand"
        >
          <Loader2 v-if="isDrawerResetting === confirmResetTarget.studentId" class="rg-spin" aria-hidden="true" />
          <Key v-else aria-hidden="true" />
          <span>{{ isDrawerResetting === confirmResetTarget.studentId ? 'Resetting…' : 'Confirm Reset' }}</span>
        </button>
      </div>
    </template>
  </BaseModal>

  <!-- ── Fulfill Request Modal ───────────────────────── -->
  <BaseModal :open="!!fulfillingRequest" @update:open="!$event && (fulfillingRequest = null)" maxWidth="md">
    <template #header>
      <div class="rg-modal-head">
        <div class="rg-modal-head-left">
          <span class="rg-modal-ico" aria-hidden="true"><ClipboardList /></span>
          <div>
            <h2>{{ isEditMode ? 'Edit Submitted Info' : 'Fill In Student Info' }}</h2>
            <p v-if="fulfillingRequest">{{ fulfillingRequest.studentName }} · ID: {{ fulfillingRequest.studentId }}</p>
          </div>
        </div>
        <button type="button" @click="fulfillingRequest = null" aria-label="Close modal" class="rg-modal-close">
          <X aria-hidden="true" />
        </button>
      </div>
    </template>

    <template #default>
      <div v-if="fulfillingRequest" class="rg-modal-body">
        <div class="rg-modal-warn rg-modal-warn--amber">
          <AlertTriangle class="rg-modal-warn-ico" aria-hidden="true" />
          <p>
            <strong>Note:</strong> GWA and Behaviour Grade must be based on the student's records from the <strong>last school year</strong>.
          </p>
        </div>

        <div class="rg-modal-form-grid">
          <div class="rg-modal-field">
            <label class="rg-modal-label">GWA <span class="rg-modal-opt">(e.g. 90)</span></label>
            <input
              v-model="fulfillForm.gwa"
              type="number"
              step="0.01"
              min="1"
              max="5"
              placeholder="e.g. 90"
              class="rg-modal-input"
            />
          </div>

          <div class="rg-modal-field">
            <label class="rg-modal-label">Behaviour Grade</label>
            <BaseSelect
              v-model="fulfillForm.behaviorGrade"
              :options="BEHAVIOR_GRADES"
              placeholder="Select"
            />
          </div>
        </div>

        <div class="rg-modal-field">
          <label class="rg-modal-label">Religion</label>
          <BaseSelect
            v-model="fulfillForm.religion"
            :options="RELIGIONS_LIST"
            :searchable="true"
            searchPlaceholder="Search religion..."
            placeholder="Select Religion"
          />
        </div>

        <div class="rg-modal-form-grid">
          <label for="fulfillBaptized" class="rg-check-box">
            <input type="checkbox" id="fulfillBaptized" v-model="fulfillForm.isBaptized" />
            <span>Baptized</span>
          </label>
          <label for="fulfillTransferee" class="rg-check-box">
            <input type="checkbox" id="fulfillTransferee" v-model="fulfillForm.isTransferee" />
            <span>Transferee</span>
          </label>
        </div>

        <transition name="slide-down">
          <div v-if="fulfillForm.isTransferee" class="rg-modal-field">
            <label for="fulfillTransferDate" class="rg-modal-label">
              Transfer Date <span class="rg-modal-opt">(date student transferred in)</span>
            </label>
            <input
              type="date"
              id="fulfillTransferDate"
              v-model="fulfillForm.transferDate"
              class="rg-modal-input"
            />
          </div>
        </transition>

        <div v-if="fulfillingRequest.notes" class="rg-modal-warn rg-modal-warn--amber">
          <p><strong>Student's Note:</strong> "{{ fulfillingRequest.notes }}"</p>
        </div>
      </div>
    </template>

    <template #footer>
      <div class="rg-modal-foot" v-if="fulfillingRequest">
        <button type="button" @click="fulfillingRequest = null" class="rg-modal-btn rg-modal-btn--ghost">
          Cancel
        </button>
        <button
          type="button"
          @click="handleFulfillRequest"
          :disabled="isFulfilling || !fulfillForm.gwa || !fulfillForm.behaviorGrade || !fulfillForm.religion || (fulfillForm.isTransferee && !fulfillForm.transferDate)"
          class="rg-modal-btn rg-modal-btn--brand"
        >
          <CheckCircle aria-hidden="true" />
          <span>{{ isFulfilling ? 'Saving…' : (isEditMode ? 'Save Changes' : 'Save & Fulfill') }}</span>
        </button>
      </div>
    </template>
  </BaseModal>
</template>

<style scoped>
.rg-root {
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

.rg-watermark-sticky {
  position: sticky;
  top: 0;
  height: 0;
  z-index: 0;
  pointer-events: none;
  overflow: visible;
}

.rg-watermark-frame {
  height: calc(100vh - 80px);
  display: grid;
  place-items: center;
  overflow: hidden;
}

.rg-watermark-frame img {
  width: min(56vw, 460px);
  height: min(56vw, 460px);
  max-width: none;
  object-fit: contain;
  opacity: 0.3;
}

.rg-inner {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: none;
  margin: 0;
  padding: 20px 16px 36px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.rg-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 22px;
  box-shadow: 0 14px 32px rgba(15, 27, 61, 0.05);
  overflow: hidden;
}

.rg-card-head {
  padding: 18px 22px;
  background: var(--soft);
  border-bottom: 1px solid var(--line);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px 20px;
}

.rg-card-head--amber {
  background: #fffbeb;
  border-bottom-color: #fde68a;
}

.rg-card-head--green {
  background: #f0fdf4;
  border-bottom-color: #bbf7d0;
}

.rg-head-left {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}

.ico {
  width: 44px;
  height: 44px;
  border-radius: 13px;
  display: grid;
  place-items: center;
  flex: none;
}

.ico--sm {
  width: 40px;
  height: 40px;
  border-radius: 12px;
}

.ico svg {
  width: 21px;
  height: 21px;
}

.ico--gold { background: var(--gold); color: #1a1300; }
.ico--blue { background: #ffffff; border: 1px solid var(--line); color: var(--brand); }
.ico--amber { background: #fef3c7; color: #b45309; }
.ico--green { background: #dcfce7; color: #15803d; }

.rg-card-head h1,
.rg-card-head h2 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.22rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--fg);
}

.rg-sub {
  margin: 2px 0 0;
  font-size: 0.84rem;
  color: var(--muted);
}

.rg-head-badges,
.rg-head-actions,
.rg-chip-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.rg-mt-xs {
  margin-top: 6px;
}

.rg-ml-auto {
  margin-left: auto;
}

.rg-head-search {
  width: 100%;
  max-width: 340px;
}

.rg-file-label {
  cursor: pointer;
}

.rg-file-input {
  display: none;
}

.rg-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 40px;
  padding: 0 16px;
  border-radius: 999px;
  font-family: var(--body);
  font-size: 0.84rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: transform 0.16s ease, background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}

.rg-btn svg {
  width: 15px;
  height: 15px;
  flex: none;
}

.rg-btn--sm {
  min-height: 34px;
  padding: 0 14px;
  font-size: 0.78rem;
}

.rg-btn--xs {
  min-height: 30px;
  padding: 0 12px;
  font-size: 0.74rem;
}

.rg-btn--brand {
  background: var(--brand);
  border: 0;
  color: #ffffff;
  box-shadow: 0 6px 16px rgba(29, 78, 216, 0.24);
}

.rg-btn--brand:hover {
  background: var(--brand-h);
  transform: translateY(-1px);
}

.rg-btn--green {
  background: #16a34a;
  border: 0;
  color: #ffffff;
}

.rg-btn--green:hover {
  background: #15803d;
}

.rg-btn--gold {
  background: var(--gold);
  border: 0;
  color: #1a1300;
}

.rg-btn--gold:hover {
  background: #e5aa00;
}

.rg-btn--ghost {
  background: #ffffff;
  border: 1.5px solid var(--line);
  color: var(--fg);
}

.rg-btn--ghost:hover {
  border-color: var(--brand);
  color: var(--brand);
}

.rg-btn--danger {
  background: #fef2f2;
  border: 1px solid #fecaca;
  color: #dc2626;
}

.rg-btn--danger:hover {
  background: #dc2626;
  border-color: #dc2626;
  color: #ffffff;
}

/* Inline Add Student Form */
.rg-add-form {
  padding: 20px 22px;
  background: #f8fafc;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.rg-form-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 14px;
}

.rg-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.rg-label {
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--fg);
}

.rg-label-hint {
  font-weight: 500;
  color: var(--muted);
  font-size: 0.76rem;
}

.rg-input {
  width: 100%;
  min-height: 42px;
  padding: 8px 14px;
  border: 1.5px solid var(--line);
  border-radius: 12px;
  background: #ffffff;
  color: var(--fg);
  font-family: var(--body);
  font-size: 0.9rem;
  outline: none;
  box-sizing: border-box;
}

.rg-input:focus {
  border-color: var(--brand);
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
}

.rg-input--disabled {
  background: #f1f5f9;
  color: var(--muted);
  cursor: not-allowed;
}

.rg-field-hint {
  margin: 0;
  font-size: 0.76rem;
  color: var(--muted);
}

.rg-form-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.rg-card-body {
  padding: 18px 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* Search */
.rg-search-wrap {
  position: relative;
}

.rg-search-ico {
  position: absolute;
  left: 14px;
  top: 50%;
  transform: translateY(-50%);
  width: 16px;
  height: 16px;
  color: var(--muted);
  pointer-events: none;
}

.rg-search-input {
  width: 100%;
  min-height: 40px;
  padding: 8px 14px 8px 40px;
  border: 1.5px solid var(--line);
  border-radius: 12px;
  background: #ffffff;
  color: var(--fg);
  font-family: var(--body);
  font-size: 0.88rem;
  outline: none;
  box-sizing: border-box;
}

.rg-search-input--clear {
  padding-right: 36px;
}

.rg-search-input--sm {
  min-height: 36px;
  font-size: 0.84rem;
}

.rg-search-input:focus {
  border-color: var(--brand);
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
}

.rg-search-clear {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  border: 0;
  background: none;
  color: var(--muted);
  cursor: pointer;
  padding: 4px;
}

.rg-search-clear svg {
  width: 15px;
  height: 15px;
}

.rg-search-meta {
  margin: -4px 0 0;
  font-size: 0.78rem;
  color: var(--muted);
}

/* Grade & Section Accordions */
.rg-grade-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.rg-grade-card {
  border: 1px solid var(--line);
  border-radius: 18px;
  background: #ffffff;
  overflow: hidden;
}

.rg-grade-head {
  width: 100%;
  padding: 13px 18px;
  background: var(--soft);
  border: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  cursor: pointer;
}

.rg-grade-head:hover {
  background: #e4eeff;
}

.rg-grade-ico {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: #ffffff;
  border: 1px solid var(--line);
  color: var(--brand);
  display: grid;
  place-items: center;
  flex: none;
}

.rg-grade-ico svg {
  width: 16px;
  height: 16px;
}

.rg-grade-title {
  margin: 0;
  font-family: var(--head);
  font-weight: 700;
  font-size: 0.98rem;
  color: var(--fg);
}

.rg-grade-sub {
  margin: 2px 0 0;
  font-size: 0.76rem;
  color: var(--muted);
}

.rg-chevron-badge {
  width: 30px;
  height: 30px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid var(--line);
  color: var(--brand);
  display: grid;
  place-items: center;
}

.rg-chevron {
  width: 16px;
  height: 16px;
  transition: transform 0.25s ease;
}

.rg-chevron--rot {
  transform: rotate(180deg);
}

.rg-collapse {
  display: grid;
  transition: grid-template-rows 0.35s ease, opacity 0.25s ease;
}

.rg-collapse-inner {
  overflow: hidden;
  min-height: 0;
  min-width: 0;
}

.rg-grade-scroll {
  max-height: 60vh;
  overflow-y: auto;
  border-top: 1px solid var(--line);
}

.rg-grade-search {
  padding: 12px 16px;
  border-bottom: 1px solid #e7edf7;
}

.rg-sections {
  display: flex;
  flex-direction: column;
}

.rg-section-block {
  border-bottom: 1px solid #e7edf7;
}

.rg-section-block:last-child {
  border-bottom: 0;
}

.rg-sec-head {
  width: 100%;
  padding: 11px 18px;
  background: #f8fafc;
  border: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  cursor: pointer;
}

.rg-sec-head:hover {
  background: #f1f5f9;
}

.rg-sec-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.rg-sec-ico {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: var(--soft);
  color: var(--brand);
  display: grid;
  place-items: center;
}

.rg-sec-ico svg {
  width: 14px;
  height: 14px;
}

.rg-sec-title {
  margin: 0;
  font-family: var(--head);
  font-weight: 700;
  font-size: 0.88rem;
  color: var(--fg);
}

.rg-sec-sub {
  margin: 1px 0 0;
  font-size: 0.74rem;
  color: var(--muted);
}

.rg-adv-name {
  color: var(--brand);
  font-weight: 600;
}

.rg-adv-none {
  font-style: italic;
}

/* Tables */
.rg-table-wrap {
  display: none;
  overflow-x: auto;
}

.rg-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

.rg-table thead tr {
  background: rgba(238, 244, 255, 0.55);
  border-bottom: 1px solid var(--line);
}

.rg-table th {
  padding: 11px 14px;
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
  white-space: nowrap;
}

.th-center, .td-center { text-align: center; }
.th-right, .td-right { text-align: right; }

.rg-table tbody tr {
  border-bottom: 1px solid #e7edf7;
  transition: background-color 0.14s ease;
}

.rg-table tbody tr:last-child {
  border-bottom: 0;
}

.rg-table tbody tr:hover {
  background: rgba(238, 244, 255, 0.5);
}

.rg-table td {
  padding: 12px 14px;
  vertical-align: middle;
  font-size: 0.84rem;
}

.rg-id-pill {
  display: inline-block;
  padding: 2px 9px;
  border-radius: 8px;
  background: var(--soft);
  border: 1px solid #c7d9f8;
  color: var(--brand);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.78rem;
  font-weight: 700;
  white-space: nowrap;
}

.rg-name-cell {
  margin: 0;
  font-family: var(--head);
  font-weight: 700;
  font-size: 0.9rem;
  color: var(--fg);
}

.rg-id-sub {
  margin: 2px 0 0;
  font-size: 0.76rem;
  color: var(--muted);
}

.rg-muted-cell {
  color: var(--muted);
}

.rg-num-cell {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.rg-notes-cell {
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-style: italic;
  color: var(--muted);
}

.rg-row-actions {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
}

.rg-icon-btn {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  display: grid;
  place-items: center;
  cursor: pointer;
  border: 1px solid;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.rg-icon-btn svg {
  width: 14px;
  height: 14px;
}

.rg-icon-btn--view { background: var(--soft); border-color: #c7d9f8; color: var(--brand); }
.rg-icon-btn--view:hover { background: var(--brand); border-color: var(--brand); color: #ffffff; }
.rg-icon-btn--edit { background: #f8fafc; border-color: var(--line); color: var(--fg); }
.rg-icon-btn--edit:hover { background: var(--brand); border-color: var(--brand); color: #ffffff; }
.rg-icon-btn--del { background: #fef2f2; border-color: #fecaca; color: #dc2626; }
.rg-icon-btn--del:hover { background: #dc2626; border-color: #dc2626; color: #ffffff; }

.rg-act-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 30px;
  padding: 0 12px;
  border-radius: 999px;
  font-size: 0.76rem;
  font-weight: 700;
  border: 1px solid;
  cursor: pointer;
}

.rg-act-pill svg {
  width: 13px;
  height: 13px;
}

.rg-act-pill--green {
  background: #f0fdf4;
  border-color: #86efac;
  color: #15803d;
}

.rg-act-pill--green:hover {
  background: #16a34a;
  border-color: #16a34a;
  color: #ffffff;
}

/* Mobile List */
.rg-mobile-list {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.rg-mobile-card {
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid var(--line);
  background: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.rg-mobile-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.rg-mobile-date {
  margin: 0;
  font-size: 0.72rem;
  color: var(--muted);
}

.rg-quote {
  margin: 0;
  padding: 8px 11px;
  border-radius: 10px;
  font-size: 0.78rem;
  font-style: italic;
}

.rg-quote--amber {
  background: #fffbeb;
  border: 1px solid #fde68a;
  color: #78350f;
}

.rg-empty {
  padding: 44px 20px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.rg-empty-ico {
  width: 52px;
  height: 52px;
  border-radius: 16px;
  background: var(--soft);
  color: var(--brand);
  display: grid;
  place-items: center;
  margin-bottom: 4px;
}

.rg-empty-ico--green {
  background: #dcfce7;
  color: #15803d;
}

.rg-empty-ico svg {
  width: 24px;
  height: 24px;
}

.rg-empty h3 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.05rem;
  font-weight: 700;
  color: var(--fg);
}

.rg-empty p {
  margin: 0;
  font-size: 0.84rem;
  color: var(--muted);
}

@media (min-width: 640px) {
  .rg-inner {
    padding: 22px 24px 40px;
  }
  .rg-form-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .rg-table-wrap {
    display: block;
  }
  .rg-mobile-list {
    display: none;
  }
}

@media (min-width: 960px) {
  .rg-inner {
    padding: 24px 28px 44px;
  }
}

.fade-enter-active, .fade-leave-active { transition: opacity 0.25s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
.slide-down-enter-active, .slide-down-leave-active { transition: all 0.25s ease; overflow: hidden; }
.slide-down-enter-from, .slide-down-leave-to { opacity: 0; transform: translateY(-6px); max-height: 0; }
.slide-down-enter-to, .slide-down-leave-from { opacity: 1; transform: translateY(0); max-height: 120px; }

@media (min-width: 640px) {
  .info-table-desktop { display: block !important; }
  .info-cards-mobile { display: none !important; }
}

@media (max-width: 639.98px) {
  .info-table-desktop { display: none !important; }
  .info-cards-mobile { display: block !important; }
}
</style>

<style>
/* Shared Pills + Modals + Notification Drawer (Teleported) */
.rg-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 10px;
  border-radius: 999px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.72rem;
  font-weight: 700;
  border: 1px solid;
  white-space: nowrap;
}

.rg-pill svg {
  width: 11px;
  height: 11px;
}

.rg-pill--blue { background: #eef4ff; border-color: #c7d9f8; color: #1d4ed8; }
.rg-pill--pink { background: #fce7f3; border-color: #fbcfe8; color: #9d174d; }
.rg-pill--green { background: #dcfce7; border-color: #86efac; color: #15803d; }
.rg-pill--amber { background: #fef3c7; border-color: #fde68a; color: #92400e; }
.rg-pill--muted { background: #f1f5f9; border-color: #d5deee; color: #475569; }

.rg-modal-head {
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

.rg-modal-head--red {
  background: #dc2626;
  border-bottom-color: #fca5a5;
}

.rg-modal-head-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.rg-modal-ico {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  background: #f5b700;
  color: #1a1300;
  display: grid;
  place-items: center;
  flex: none;
}

.rg-modal-ico--red {
  background: rgba(255, 255, 255, 0.2);
  color: #ffffff;
}

.rg-modal-ico svg {
  width: 19px;
  height: 19px;
}

.rg-modal-head h2 {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.08rem;
  font-weight: 700;
  color: #ffffff;
}

.rg-modal-head p {
  margin: 2px 0 0;
  font-size: 0.76rem;
  color: #dbeafe;
}

.rg-modal-head--red p {
  color: #fee2e2;
}

.rg-modal-close {
  width: 34px;
  height: 34px;
  border-radius: 999px;
  border: 0;
  background: transparent;
  color: #ffffff;
  display: grid;
  place-items: center;
  cursor: pointer;
}

.rg-modal-close:hover {
  background: rgba(255, 255, 255, 0.16);
}

.rg-modal-close svg {
  width: 18px;
  height: 18px;
}

.rg-modal-body {
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  color: #0f1b3d;
}

.rg-modal-center {
  text-align: center;
  align-items: center;
}

.rg-modal-adviser {
  padding: 13px 15px;
  border-radius: 14px;
  background: #eef4ff;
  border: 1px solid #c7d9f8;
}

.rg-modal-kicker {
  margin: 0 0 4px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #1d4ed8;
}

.rg-modal-kicker svg {
  width: 13px;
  height: 13px;
}

.rg-modal-adv-name {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 0.98rem;
  font-weight: 700;
  color: #0f1b3d;
}

.rg-modal-adv-email,
.rg-modal-adv-sec {
  margin: 2px 0 0;
  font-size: 0.8rem;
  color: #475569;
}

.rg-modal-adv-none {
  margin: 0;
  font-size: 0.84rem;
  font-style: italic;
  color: #64748b;
}

.rg-modal-kv-grid,
.rg-modal-form-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.rg-modal-kv {
  padding: 11px 13px;
  border-radius: 12px;
  background: #f8fafc;
  border: 1px solid #d5deee;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.rg-modal-kv span {
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #64748b;
}

.rg-modal-kv b {
  font-size: 0.86rem;
  color: #0f1b3d;
  overflow-wrap: anywhere;
}

.rg-modal-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.rg-modal-label {
  font-size: 0.78rem;
  font-weight: 600;
  color: #0f1b3d;
}

.rg-modal-opt {
  font-size: 0.74rem;
  font-weight: 400;
  color: #64748b;
}

.rg-modal-input {
  width: 100%;
  min-height: 40px;
  padding: 7px 12px;
  border: 1.5px solid #d5deee;
  border-radius: 11px;
  background: #f8fafc;
  color: #0f1b3d;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.86rem;
  outline: none;
  box-sizing: border-box;
}

.rg-modal-input:focus {
  border-color: #1d4ed8;
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
  background: #ffffff;
}

.rg-check-box {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 13px;
  border-radius: 12px;
  background: #f8fafc;
  border: 1px solid #d5deee;
  font-size: 0.86rem;
  font-weight: 600;
  color: #0f1b3d;
  cursor: pointer;
}

.rg-check-box input {
  width: 16px;
  height: 16px;
}

.rg-modal-copy {
  margin: 0;
  font-size: 0.84rem;
  color: #334155;
  line-height: 1.5;
}

.rg-code {
  display: inline-block;
  padding: 1px 6px;
  border-radius: 6px;
  background: #eef4ff;
  border: 1px solid #c7d9f8;
  color: #1d4ed8;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-weight: 700;
}

.rg-modal-warn {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 11px 14px;
  border-radius: 12px;
  border: 1px solid;
  font-size: 0.8rem;
  line-height: 1.45;
}

.rg-modal-warn p {
  margin: 0;
}

.rg-modal-warn-ico {
  width: 16px;
  height: 16px;
  flex: none;
  margin-top: 2px;
}

.rg-modal-warn--red { background: #fef2f2; border-color: #fecaca; color: #991b1b; }
.rg-modal-warn--amber { background: #fffbeb; border-color: #fde68a; color: #78350f; }

.rg-spinner-box {
  width: 54px;
  height: 54px;
  border-radius: 50%;
  background: #eef4ff;
  color: #1d4ed8;
  display: grid;
  place-items: center;
}

.rg-spinner-box--red {
  background: #fee2e2;
  color: #dc2626;
}

.rg-spinner-box svg {
  width: 26px;
  height: 26px;
}

.rg-progress-title {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.05rem;
  font-weight: 700;
}

.rg-progress-sub {
  margin: 2px 0 0;
  font-size: 0.84rem;
  color: #475569;
  font-variant-numeric: tabular-nums;
}

.rg-progress-track {
  width: 100%;
  height: 9px;
  border-radius: 999px;
  background: #eef4ff;
  overflow: hidden;
}

.rg-progress-fill {
  height: 100%;
  border-radius: 999px;
  background: #1d4ed8;
  transition: width 0.25s ease;
}

.rg-progress-fill--red {
  background: #dc2626;
}

.rg-modal-foot {
  padding: 14px 22px;
  background: #f8fafc;
  border-top: 1px solid #d5deee;
  display: flex;
  gap: 10px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
}

.rg-modal-btn {
  flex: 1;
  min-height: 40px;
  padding: 0 18px;
  border-radius: 999px;
  font-size: 0.86rem;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  cursor: pointer;
}

.rg-modal-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.rg-modal-btn svg {
  width: 15px;
  height: 15px;
}

.rg-modal-btn--brand { background: #1d4ed8; color: #ffffff; border: 0; }
.rg-modal-btn--ghost { background: #ffffff; color: #0f1b3d; border: 1.5px solid #d5deee; }
.rg-modal-btn--danger { background: #dc2626; color: #ffffff; border: 0; }

/* Notification & Requests Drawer — matches LandingPage .ballot & .card */
.rg-drawer {
  position: fixed;
  top: 72px;
  right: 16px;
  z-index: 50;
  background: #ffffff;
  border-radius: 24px;
  border: 1.5px solid #c7d9f8;
  box-shadow: 0 24px 60px rgba(29, 78, 216, 0.16);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  color: #0f1b3d;
}

.rg-drawer-pop-enter-active,
.rg-drawer-pop-leave-active {
  transition: opacity 0.18s cubic-bezier(0.2, 0.7, 0.2, 1), transform 0.18s cubic-bezier(0.2, 0.7, 0.2, 1);
  transform-origin: top right;
}

.rg-drawer-pop-enter-from,
.rg-drawer-pop-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.98);
}

.rg-drawer-head {
  padding: 14px 16px;
  background: linear-gradient(180deg, #eef4ff 0%, #f6f9ff 100%);
  border-bottom: 1px solid #d5deee;
  color: #0f1b3d;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.rg-drawer-title {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
  flex: 1;
}

.rg-drawer-bell {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  background: #f5b700;
  color: #1a1300;
  display: grid;
  place-items: center;
  flex: none;
  box-shadow: 0 4px 12px rgba(245, 183, 0, 0.26);
}

.rg-drawer-bell svg {
  width: 18px;
  height: 18px;
}

.rg-drawer-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.rg-drawer-head h3 {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 0.98rem;
  font-weight: 700;
  letter-spacing: -0.015em;
  color: #0b2a8a;
  line-height: 1.15;
}

.rg-drawer-count {
  padding: 2px 9px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid #c7d9f8;
  color: #1d4ed8;
  font-size: 0.7rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.rg-drawer-sub {
  margin: 2px 0 0;
  font-size: 0.73rem;
  color: #475569;
  line-height: 1.25;
}

.rg-drawer-close {
  width: 32px;
  height: 32px;
  border-radius: 999px;
  border: 1px solid #d5deee;
  background: #ffffff;
  color: #475569;
  display: grid;
  place-items: center;
  flex: none;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}

.rg-drawer-close:hover {
  background: #eef4ff;
  border-color: #93c5fd;
  color: #1d4ed8;
}

.rg-drawer-close svg {
  width: 15px;
  height: 15px;
}

.rg-drawer-tabs {
  padding: 8px 12px;
  background: #f8fafc;
  border-bottom: 1px solid #d5deee;
  display: flex;
  gap: 6px;
}

.rg-drawer-tab {
  flex: 1;
  padding: 7px 10px;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: #475569;
  font-size: 0.76rem;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.rg-drawer-tab svg {
  width: 13px;
  height: 13px;
}

.rg-drawer-tab--active {
  background: #ffffff;
  border-color: #c7d9f8;
  color: #1d4ed8;
  box-shadow: 0 2px 8px rgba(29, 78, 216, 0.08);
}

.rg-drawer-badge {
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 0.68rem;
  font-variant-numeric: tabular-nums;
  color: #ffffff;
}

.rg-drawer-badge--red { background: #dc2626; }
.rg-drawer-badge--amber { background: #d97706; }

.rg-drawer-body {
  padding: 14px;
  max-height: min(62vh, 500px);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: #ffffff;
  scrollbar-width: thin;
  scrollbar-color: #c7d9f8 transparent;
}

.rg-drawer-body::-webkit-scrollbar {
  width: 6px;
}

.rg-drawer-body::-webkit-scrollbar-thumb {
  background: #c7d9f8;
  border-radius: 999px;
}

.rg-drawer-empty {
  padding: 32px 14px;
  text-align: center;
  color: #64748b;
}

.rg-drawer-empty svg {
  width: 36px;
  height: 36px;
  margin: 0 auto 8px;
  color: #1d4ed8;
}

.rg-drawer-empty-t {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-weight: 700;
  font-size: 0.92rem;
  color: #0f1b3d;
}

.rg-drawer-empty-s {
  margin: 4px 0 0;
  font-size: 0.77rem;
}

.rg-drawer-item {
  padding: 13px 14px;
  border-radius: 16px;
  border: 1.5px solid #d5deee;
  background: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 8px;
  transition: border-color 0.18s ease, background-color 0.18s ease, box-shadow 0.18s ease;
}

.rg-drawer-item--pending {
  border-color: #93c5fd;
  background: #eef4ff;
}

.rg-drawer-item--green {
  border-color: #bbf7d0;
  background: #f0fdf4;
}

.rg-drawer-item--click {
  cursor: pointer;
}

.rg-drawer-item--click:hover {
  border-color: #1d4ed8;
  box-shadow: 0 10px 24px rgba(29, 78, 216, 0.1);
}

.rg-drawer-item-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.rg-drawer-item-name {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 0.9rem;
  font-weight: 700;
  color: #0f1b3d;
}

.rg-drawer-item-id,
.rg-drawer-item-date {
  margin: 2px 0 0;
  font-size: 0.72rem;
  color: #64748b;
  font-variant-numeric: tabular-nums;
}

.rg-drawer-note {
  margin: 0;
  padding: 8px 11px;
  border-radius: 12px;
  background: #ffffff;
  border: 1px solid #c7d9f8;
  font-size: 0.77rem;
  color: #334155;
  line-height: 1.45;
}

.rg-drawer-action {
  width: 100%;
  min-height: 36px;
  border-radius: 999px;
  border: 0;
  background: #1d4ed8;
  color: #ffffff;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 0.78rem;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
  box-shadow: 0 6px 16px rgba(29, 78, 216, 0.22);
  transition: background-color 0.16s ease, transform 0.16s ease;
}

.rg-drawer-action:hover:not(:disabled) {
  background: #1741b8;
  transform: translateY(-1px);
}

.rg-drawer-action--green {
  background: #16a34a;
  box-shadow: 0 6px 16px rgba(22, 163, 74, 0.2);
}

.rg-drawer-action--green:hover:not(:disabled) {
  background: #15803d;
}

.rg-drawer-action svg {
  width: 14px;
  height: 14px;
}

.rg-drawer-done {
  padding: 7px 11px;
  border-radius: 12px;
  background: #f0fdf4;
  border: 1px solid #bbf7d0;
  color: #15803d;
  font-size: 0.74rem;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.rg-drawer-done svg {
  width: 14px;
  height: 14px;
}

.rg-drawer-subsec {
  margin-top: 6px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.rg-drawer-subhead {
  margin: 0;
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #64748b;
}

@keyframes rg-spin-anim {
  to { transform: rotate(360deg); }
}

.rg-spin {
  animation: rg-spin-anim 0.9s linear infinite;
}
</style>

