<script setup lang="ts">
import { ref, reactive, onMounted, onUnmounted, computed, nextTick, watch } from 'vue';
import {
  Users, UserPlus, Upload, Download, FileSpreadsheet,
  Trash2, Search, GraduationCap, ChevronDown, Eye, User, Edit, X, FileDown, Bell, ClipboardList, CheckCircle, Clock, AlertTriangle, Check, Key, Loader2
} from 'lucide-vue-next';
import * as XLSX from 'xlsx';
import { studentService } from '../services/studentService';
import { authService } from '../services/authService';
import { recommendationService } from '../services/recommendationService';
import { emailService } from '../services/emailService';
import { notificationService } from '../services/notificationService';
import { infoRequestService, type InfoRequest } from '../services/infoRequestService';

import PageContainer from './ui/page-container.vue';
import PageHeader from './ui/page-header.vue';
import { Card } from './ui/card';
import ActionButton from './ui/action-button.vue';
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
  onUnmounted(() => window.removeEventListener('openRegistrarRequests', openPanel));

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
  <PageContainer>
    <div class="space-y-8">

      <!-- ── Info Requests Full Page ── -->
      <template v-if="currentView === 'info-requests'">

        <!-- Search Bar -->
        <div class="relative">
          <Search class="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
          <input
            v-model="infoRequestSearch"
            type="text"
            placeholder="Search requests by student name or ID..."
            class="w-full pl-11 pr-4 py-3 bg-white border-2 border-[#003399]/20 focus:border-[#003399] rounded-xl outline-none transition-all shadow-sm focus:shadow-md"
          />
        </div>

        <!-- Pending Requests Table -->
        <div class="bg-white border-2 border-amber-200 rounded-xl shadow overflow-hidden">
          <div class="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-3.5 sm:py-4 flex items-center gap-3">
            <Clock class="w-5 h-5 text-amber-600" />
            <h3 class="text-amber-800 font-bold text-base sm:text-lg">Pending Requests</h3>
            <span class="ml-auto bg-amber-200 text-amber-800 text-xs sm:text-sm font-bold px-3 py-0.5 rounded-full">{{ filteredPendingRequests.length }}</span>
          </div>
          <div v-if="filteredPendingRequests.length === 0" class="text-center py-12 text-gray-400">
            <CheckCircle class="w-12 h-12 mx-auto mb-3 text-green-300" />
            <p class="font-semibold">{{ infoRequestSearch ? 'No matching pending requests' : 'No pending requests' }}</p>
          </div>
          <template v-else>
            <!-- Desktop Table (sm and up) -->
            <div class="hidden sm:block overflow-x-auto info-table-desktop">
              <table class="w-full min-w-[640px]">
                <thead class="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">Student</th>
                    <th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">Grade / Section</th>
                    <th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">Date Requested</th>
                    <th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">Notes</th>
                    <th class="px-4 py-3 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-100">
                  <tr v-for="req in filteredPendingRequests" :key="req.id" class="hover:bg-amber-50/70 transition-colors">
                    <td class="px-4 py-3 whitespace-nowrap">
                      <p class="font-semibold text-gray-900 text-sm leading-tight">{{ req.studentName }}</p>
                      <p class="text-xs text-gray-500">ID: {{ req.studentId }}</p>
                    </td>
                    <td class="px-4 py-3 text-sm text-gray-700 whitespace-nowrap font-medium">
                      {{ req.gradeLevel }}{{ req.section ? ' · ' + req.section : '' }}
                    </td>
                    <td class="px-4 py-3 text-sm text-gray-500 whitespace-nowrap">{{ new Date(req.createdAt).toLocaleDateString() }}</td>
                    <td class="px-4 py-3 text-sm text-gray-500 italic max-w-xs truncate">{{ req.notes || '—' }}</td>
                    <td class="px-4 py-3 text-center whitespace-nowrap">
                      <button @click="openFulfillModal(req)" class="px-3.5 py-1.5 text-xs font-bold text-white bg-[#003399] hover:bg-[#002266] rounded-lg transition-colors shadow-xs">
                        Fill In Info
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- Mobile List (below sm) -->
            <div class="sm:hidden divide-y divide-gray-100 bg-white info-cards-mobile">
              <div
                v-for="req in filteredPendingRequests"
                :key="req.id"
                class="p-4 hover:bg-amber-50/40 transition-colors space-y-2.5"
              >
                <!-- Top Row: Avatar + Student info + Action button -->
                <div class="flex items-center justify-between gap-3">
                  <div class="flex items-center gap-3 min-w-0">
                    <div class="w-9 h-9 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 border border-amber-200">
                      <Clock class="w-4 h-4 text-amber-600" />
                    </div>
                    <div class="min-w-0">
                      <p class="font-bold text-gray-900 text-sm leading-tight truncate">
                        {{ req.studentName }}
                      </p>
                      <p class="text-xs text-gray-400 mt-0.5 font-medium">ID: #{{ req.studentId }}</p>
                    </div>
                  </div>

                  <button
                    @click="openFulfillModal(req)"
                    class="px-3 py-1.5 text-xs font-bold text-white bg-[#003399] hover:bg-[#002266] rounded-lg transition-colors shadow-xs shrink-0 flex items-center gap-1"
                  >
                    Fill In Info →
                  </button>
                </div>

                <!-- Info Badges Row -->
                <div class="flex flex-wrap items-center gap-1.5 pl-12 text-xs">
                  <span class="inline-flex items-center px-2 py-0.5 rounded-md font-semibold bg-gray-100 text-gray-700">
                    {{ req.gradeLevel }}{{ req.section ? ' · ' + req.section : '' }}
                  </span>
                  <span class="text-gray-400 ml-auto text-[11px] font-medium">
                    {{ new Date(req.createdAt).toLocaleDateString() }}
                  </span>
                </div>

                <!-- Optional Notes -->
                <div v-if="req.notes" class="ml-12 bg-amber-50/80 border border-amber-200 rounded-lg px-2.5 py-1.5 text-xs text-amber-900 italic">
                  "{{ req.notes }}"
                </div>
              </div>
            </div>
          </template>
        </div>

        <!-- Fulfilled Requests Table -->
        <div class="bg-white border-2 border-green-200 rounded-xl shadow overflow-hidden">
          <div class="bg-green-50 border-b border-green-200 px-4 sm:px-6 py-3.5 sm:py-4 flex items-center gap-3">
            <CheckCircle class="w-5 h-5 text-green-600" />
            <h3 class="text-green-800 font-bold text-base sm:text-lg">Fulfilled Requests</h3>
            <span class="ml-auto bg-green-200 text-green-800 text-xs sm:text-sm font-bold px-3 py-0.5 rounded-full">{{ filteredFulfilledRequests.length }}</span>
          </div>
          <div v-if="filteredFulfilledRequests.length === 0" class="text-center py-12 text-gray-400">
            <Clock class="w-12 h-12 mx-auto mb-3 text-gray-300" />
            <p class="font-semibold">{{ infoRequestSearch ? 'No matching fulfilled requests' : 'No fulfilled requests yet' }}</p>
          </div>
          <template v-else>
            <!-- Desktop Table (sm and up) -->
            <div class="hidden sm:block overflow-x-auto info-table-desktop">
              <table class="w-full min-w-[640px]">
                <thead class="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">Student</th>
                    <th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">Grade / Section</th>
                    <th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">GWA</th>
                    <th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">Behavior</th>
                    <th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">Date</th>
                    <th class="px-4 py-3 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-100">
                  <tr v-for="req in filteredFulfilledRequests" :key="req.id" class="hover:bg-green-50/70 transition-colors">
                    <td class="px-4 py-3 whitespace-nowrap">
                      <p class="font-semibold text-gray-900 text-sm leading-tight">{{ req.studentName }}</p>
                      <p class="text-xs text-gray-500">ID: {{ req.studentId }}</p>
                    </td>
                    <td class="px-4 py-3 text-sm text-gray-700 whitespace-nowrap font-medium">
                      {{ req.gradeLevel }}{{ req.section ? ' · ' + req.section : '' }}
                    </td>
                    <td class="px-4 py-3 text-sm font-semibold text-gray-900 whitespace-nowrap">{{ req.gwa ?? '—' }}</td>
                    <td class="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">
                      <span v-if="req.behaviorGrade" class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-green-100 text-green-800">
                        {{ req.behaviorGrade }}
                      </span>
                      <span v-else class="text-gray-400">—</span>
                    </td>
                    <td class="px-4 py-3 text-sm text-gray-500 whitespace-nowrap">{{ new Date(req.createdAt).toLocaleDateString() }}</td>
                    <td class="px-4 py-3 text-center whitespace-nowrap">
                      <button @click="openEditFulfilledModal(req)" class="btn-edit-fulfilled px-3.5 py-1.5 text-xs font-bold rounded-lg shadow-xs flex items-center gap-1 mx-auto">
                        <span>✎</span> Edit
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- Mobile List (below sm) -->
            <div class="sm:hidden divide-y divide-gray-100 bg-white info-cards-mobile">
              <div
                v-for="req in filteredFulfilledRequests"
                :key="req.id"
                class="p-4 hover:bg-green-50/40 transition-colors space-y-2.5"
              >
                <!-- Top Row: Avatar + Student info + Edit button -->
                <div class="flex items-center justify-between gap-3">
                  <div class="flex items-center gap-3 min-w-0">
                    <div class="w-9 h-9 rounded-full bg-green-100 text-green-700 flex items-center justify-center shrink-0 border border-green-200">
                      <CheckCircle class="w-4 h-4 text-green-600" />
                    </div>
                    <div class="min-w-0">
                      <p class="font-bold text-gray-900 text-sm leading-tight truncate">
                        {{ req.studentName }}
                      </p>
                      <p class="text-xs text-gray-400 mt-0.5 font-medium">ID: #{{ req.studentId }}</p>
                    </div>
                  </div>

                  <button
                    @click="openEditFulfilledModal(req)"
                    class="btn-edit-fulfilled px-3 py-1.5 text-xs font-bold rounded-lg shadow-xs flex items-center gap-1 shrink-0"
                  >
                    <span>✎</span> Edit
                  </button>
                </div>

                <!-- Info Badges Row -->
                <div class="flex flex-wrap items-center gap-1.5 pl-12 text-xs">
                  <span class="inline-flex items-center px-2 py-0.5 rounded-md font-semibold bg-gray-100 text-gray-700">
                    {{ req.gradeLevel }}{{ req.section ? ' · ' + req.section : '' }}
                  </span>
                  <span class="inline-flex items-center px-2 py-0.5 rounded-md font-bold bg-green-50 text-green-700 border border-green-200">
                    GWA: {{ req.gwa ?? '—' }}
                  </span>
                  <span class="inline-flex items-center px-2 py-0.5 rounded-md font-bold bg-blue-50 text-blue-700 border border-blue-200">
                    Behavior: {{ req.behaviorGrade ?? '—' }}
                  </span>
                  <span class="text-gray-400 ml-auto text-[11px] font-medium">
                    {{ new Date(req.createdAt).toLocaleDateString() }}
                  </span>
                </div>
              </div>
            </div>
          </template>
        </div>
      </template>

      <!-- ── Main Registrar Dashboard ── -->
      <template v-else>

      <!-- Student Records Management -->
      <Card class="bg-white border-2 border-[#003399]/20 p-4 sm:p-6 rounded-2xl shadow-lg">
        <div class="flex flex-col xl:flex-row xl:items-center justify-between gap-4 mb-4">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 sm:w-12 sm:h-12 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-xl flex items-center justify-center shadow-lg shrink-0">
              <UserPlus class="w-4 h-4 sm:w-6 sm:h-6 text-white" />
            </div>
            <div>
              <h3 class="text-[#003399] text-lg sm:text-2xl font-bold leading-tight whitespace-nowrap">Manage Records</h3>
              <p class="text-gray-500 text-xs sm:text-sm leading-snug">Add, import, export, or manage student records</p>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-3">
            <button
              v-if="!showAddForm"
              @click="showAddForm = true"
              class="flex items-center gap-2 px-4 py-2 bg-[#003399] text-white text-sm font-semibold rounded-lg hover:bg-[#002266] transition-all shadow-md hover:shadow-lg"
            >
              <UserPlus class="w-4 h-4" />
              Add Manually
            </button>

            <label class="cursor-pointer mb-0">
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                @change="handleImportCSV"
                class="hidden"
              />
              <div class="flex items-center gap-2 px-4 py-2 bg-[#33AA33] text-white text-sm font-semibold rounded-lg hover:bg-[#2A8A2A] transition-colors shadow-md h-full">
                <Upload class="w-4 h-4" />
                Import
              </div>
            </label>

            <button
              @click="handleDownloadSampleCSV"
              class="flex items-center gap-2 px-4 py-2 bg-[#66CCFF] text-white text-sm font-semibold rounded-lg hover:bg-[#4DB8FF] transition-colors shadow-md"
            >
              <Download class="w-4 h-4" />
              Download Template
            </button>

            <button
              @click="showExportFilter = true"
              class="flex items-center gap-2 px-4 py-2 bg-[#003399] text-white text-sm font-semibold rounded-lg hover:bg-[#002266] transition-colors shadow-md"
            >
              <FileSpreadsheet class="w-4 h-4" />
              Export
            </button>

            <button
              @click="handleDeleteAll"
              class="flex items-center gap-2 px-4 py-2 bg-red-600 text-white text-sm font-semibold rounded-lg hover:bg-red-700 transition-colors shadow-md"
            >
              <Trash2 class="w-4 h-4" />
              Delete
            </button>
          </div>
        </div>

        <div v-if="showAddForm" class="space-y-4 bg-[#F0F8FF] p-6 rounded-lg border-2 border-[#66CCFF]/30">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-semibold text-[#003399] mb-2">
                Student ID * <span class="text-xs text-gray-600">(Auto-generated)</span>
              </label>
              <input
                type="text"
                v-model="newStudent.studentId"
                readonly
                class="w-full px-4 py-2 border-2 border-[#66CCFF] bg-gray-50 rounded-lg text-gray-700 cursor-not-allowed"
              />
            </div>
            <div>
              <label class="block text-sm font-semibold text-[#003399] mb-2">Last Name *</label>
              <input
                type="text"
                v-model="newStudent.lastName"
                placeholder="e.g., Dela Cruz"
                class="w-full px-4 py-2 border-2 border-[#66CCFF] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003399]"
              />
            </div>
            <div>
              <label class="block text-sm font-semibold text-[#003399] mb-2">First Name *</label>
              <input
                type="text"
                v-model="newStudent.firstName"
                placeholder="e.g., Juan"
                class="w-full px-4 py-2 border-2 border-[#66CCFF] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003399]"
              />
            </div>
            <div>
              <label class="block text-sm font-semibold text-[#003399] mb-2">MI or Middle Initial <span class="text-gray-400 font-normal text-xs">(optional)</span></label>
              <input
                type="text"
                v-model="newStudent.middleName"
                placeholder="e.g., S."
                class="w-full px-4 py-2 border-2 border-[#66CCFF] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003399]"
              />
            </div>
            <div>
              <label class="block text-sm font-semibold text-[#003399] mb-2">Email *</label>
              <input
                type="email"
                v-model="newStudent.email"
                placeholder="e.g., juan.delacruz@example.com"
                class="w-full px-4 py-2 border-2 border-[#66CCFF] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003399]"
              />
            </div>
            <div>
              <label class="block text-sm font-semibold text-[#003399] mb-2">Gender *</label>
              <BaseSelect
                v-model="newStudent.gender"
                :options="['Male', 'Female']"
                placeholder="Select Gender"
                className="py-2 px-4"
              />
            </div>
            <div>
              <label class="block text-sm font-semibold text-[#003399] mb-2">Grade Level *</label>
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
            <div>
              <label class="block text-sm font-semibold text-[#003399] mb-2">Section *</label>
              <BaseSelect
                v-model="newStudent.currentSection"
                :options="getAvailableSectionsForGrade(newStudent.gradeLevel)"
                :disabled="!newStudent.gradeLevel"
                :placeholder="!newStudent.gradeLevel ? 'Select Grade Level First' : 'Select Section'"
                className="py-2 px-4"
                @change="(val) => newStudent.section = String(val)"
              />
              <p class="text-xs text-gray-500 mt-1">
                {{ !newStudent.gradeLevel ? 'Please select a grade level first' : `Available sections: ${getAvailableSectionsForGrade(newStudent.gradeLevel).join(', ')}` }}
              </p>
            </div>
          </div>
          <div class="flex gap-4 mt-4">
            <ActionButton @click="handleAddStudent" variant="primary" :icon="UserPlus">
              Save Student
            </ActionButton>
            <ActionButton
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
              variant="secondary"
            >
              Cancel
            </ActionButton>
          </div>
        </div>
      </Card>


      <!-- Student List -->
      <Card class="bg-white border-2 border-[#003399]/20 p-4 sm:p-6 rounded-2xl shadow-lg">
        <div class="flex items-center gap-3 mb-4">
          <div class="w-9 h-9 sm:w-12 sm:h-12 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-xl flex items-center justify-center shadow-lg shrink-0">
            <Users class="w-4 h-4 sm:w-6 sm:h-6 text-white" />
          </div>
          <div>
            <h3 class="text-[#003399] text-lg sm:text-2xl font-bold leading-tight">Student List ({{ students.length }})</h3>
            <p class="text-gray-500 text-xs sm:text-sm leading-snug">Browse enrolled students organized by grade and section</p>
          </div>
        </div>
        <div class="h-0.5 bg-gradient-to-r from-[#003399] via-[#66CCFF] to-[#FFCC33] rounded-full mb-4"></div>

        <!-- Global Search (Left-aligned) -->
        <div class="relative w-full sm:max-w-md mb-4">
          <Search class="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
          <input
            v-model="globalSearch"
            type="text"
            placeholder="Search all students..."
            class="w-full pl-11 pr-9 py-2.5 border-2 border-[#66CCFF] rounded-xl focus:outline-none focus:border-[#003399] text-sm transition-colors"
          />
          <button v-if="globalSearch" @click="globalSearch = ''" class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
            <X class="w-4 h-4" />
          </button>
        </div>
        <p v-if="globalSearch" class="text-xs text-gray-500 mb-3">
          {{ students.filter(s => (s.lastName + s.firstName + s.middleName).toLowerCase().includes(globalSearch.toLowerCase()) || s.studentId.toLowerCase().includes(globalSearch.toLowerCase())).length }} result(s) for "{{ globalSearch }}"
        </p>

        <div v-if="students.length === 0" class="text-center py-12 text-gray-500">
          <Users class="w-16 h-16 mx-auto mb-4 opacity-30" />
          <p>No students registered yet</p>
        </div>

        <div v-else class="space-y-3">
          <!-- Grade Level Group -->
          <div v-for="gradeGroup in groupedStudents" :key="gradeGroup.grade" class="border-2 border-[#003399]/20 rounded-xl overflow-hidden">

            <!-- Grade Header -->
            <button
              @click="toggleRGrade(gradeGroup.grade)"
              class="w-full flex items-center justify-between px-5 py-3 bg-gradient-to-r from-[#003399] to-[#0044CC] text-white hover:from-[#002266] hover:to-[#003399] transition-all"
            >
              <div class="flex items-center gap-3">
                <div class="w-7 h-7 bg-white/20 rounded-lg flex items-center justify-center">
                  <Users class="w-4 h-4" />
                </div>
                <div class="text-left">
                  <p class="font-bold text-sm sm:text-base leading-tight">{{ gradeGroup.grade }}</p>
                  <p class="text-white/80 text-xs font-medium mt-0.5 leading-snug">{{ gradeGroup.sections.reduce((a, s) => a + s.students.length, 0) }} students &middot; {{ gradeGroup.sections.length }} section(s)</p>
                </div>
              </div>
              <ChevronDown class="w-5 h-5 transition-all duration-300" :style="{ transform: expandedRGrades.has(gradeGroup.grade) ? 'rotate(180deg)' : 'none' }" />
            </button>

          <!-- Grade Expanded Content -->
          <div class="grid transition-all duration-500 ease-in-out bg-white" :style="{ gridTemplateRows: expandedRGrades.has(gradeGroup.grade) ? '1fr' : '0fr', opacity: expandedRGrades.has(gradeGroup.grade) ? 1 : 0 }">
            <div class="overflow-hidden min-h-0 min-w-0">
              <div class="max-h-[60vh] overflow-y-auto">
              <!-- Per-grade search -->
              <div class="px-5 py-3 border-b border-[#66CCFF]/30">
                <div class="relative">
                  <Search class="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                  <input
                    :value="gradeSearchTerms[gradeGroup.grade]"
                    @input="handleGradeSearch(gradeGroup.grade, ($event.target as HTMLInputElement).value)"
                    :placeholder="`Search in ${gradeGroup.grade}...`"
                    class="w-full pl-11 pr-3 py-2 text-sm border-2 border-[#66CCFF]/60 rounded-lg focus:outline-none focus:border-[#003399]"
                  />
                </div>
              </div>

              <!-- Sections -->
              <div class="divide-y divide-gray-100">
              <div v-for="sectionGroup in gradeGroup.sections" :key="sectionGroup.name">

                <!-- Section Header -->
                <button
                  @click="toggleRSection(`${gradeGroup.grade}|${sectionGroup.name}`)"
                  class="w-full flex items-center justify-between px-5 py-2.5 bg-[#F0F8FF] hover:bg-[#E0F0FF] transition-colors"
                >
                  <div class="flex items-center gap-3">
                    <div class="w-6 h-6 bg-[#003399]/10 rounded-md flex items-center justify-center">
                      <Users class="w-3 h-3 text-[#003399]" />
                    </div>
                    <div class="text-left">
                      <p class="font-semibold text-[#003399] text-sm">Section {{ sectionGroup.name }}</p>
                      <p class="text-gray-500 text-xs">
                        <span v-if="getAdviser(sectionGroup.students[0])" class="font-medium text-[#003399]">Adviser: {{ getAdviser(sectionGroup.students[0])?.fullName }} &middot; </span>
                        <span v-else class="italic">No Adviser &middot; </span>
                        {{ sectionGroup.students.length }} student(s)
                      </p>
                    </div>
                  </div>
                  <ChevronDown class="w-4 h-4 text-[#003399] transition-all duration-300" :style="{ transform: expandedRSections.has(`${gradeGroup.grade}|${sectionGroup.name}`) ? 'rotate(180deg)' : 'none' }" />
                </button>

                <!-- Student Table -->
                <div class="grid transition-all duration-500 ease-in-out" :style="{ gridTemplateRows: expandedRSections.has(`${gradeGroup.grade}|${sectionGroup.name}`) ? '1fr' : '0fr', opacity: expandedRSections.has(`${gradeGroup.grade}|${sectionGroup.name}`) ? 1 : 0 }">
                  <div class="overflow-hidden min-h-0 min-w-0">
                    <!-- Desktop Table -->
                    <div class="hidden sm:block overflow-x-auto" v-if="expandedRSections.has(`${gradeGroup.grade}|${sectionGroup.name}`)">
                      <table class="w-full">
                        <thead>
                          <tr class="bg-gray-50 border-b border-gray-200">
                            <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Student ID</th>
                            <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Last Name</th>
                            <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">First Name</th>
                            <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Middle Name</th>
                            <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Email</th>
                            <th class="text-center py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Gender</th>
                            <th class="text-center py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Current Section</th>
                            <th class="text-center py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr
                            v-for="(student, idx) in sectionGroup.students"
                            :key="student.studentId"
                            :class="['border-b border-gray-100 hover:bg-[#F0F8FF] transition-colors', idx % 2 === 0 ? 'bg-white' : 'bg-gray-50/40']"
                          >
                            <td class="py-3 px-4 text-gray-800 font-medium whitespace-nowrap">{{ student.studentId }}</td>
                            <td class="py-3 px-4 font-semibold whitespace-nowrap">{{ student.lastName || '—' }}</td>
                            <td class="py-3 px-4 whitespace-nowrap">{{ student.firstName || '—' }}</td>
                            <td class="py-3 px-4 text-gray-500 whitespace-nowrap">{{ student.middleName || '—' }}</td>
                            <td class="py-3 px-4 text-gray-600 whitespace-nowrap">{{ student.email }}</td>
                            <td class="py-3 px-4 text-center">
                              <span v-if="student.gender" :class="`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${student.gender === 'Male' ? 'bg-blue-100 text-blue-800' : 'bg-pink-100 text-pink-800'}`">
                                {{ student.gender }}
                              </span>
                              <span v-else class="text-gray-400">-</span>
                            </td>
                            <td class="py-3 px-4 text-center">
                              <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                                {{ student.currentSection || student.section || '-' }}
                              </span>
                            </td>
                            <td class="py-3 px-4 text-center">
                              <div class="flex gap-1.5 justify-center">
                                <button @click="viewingStudent = student" class="btn-action-view p-1.5 rounded-lg border transition-all shadow-xs" title="View">
                                  <Eye class="w-4 h-4" />
                                </button>
                                <button @click="openEditModal(student)" class="btn-action-edit p-1.5 rounded-lg border transition-all shadow-xs" title="Edit">
                                  <Edit class="w-4 h-4" />
                                </button>
                                <button @click="handleDeleteStudent(student)" class="btn-action-delete p-1.5 rounded-lg border transition-all shadow-xs" title="Delete">
                                  <Trash2 class="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    <!-- Mobile Cards (below sm) -->
                    <div v-if="expandedRSections.has(`${gradeGroup.grade}|${sectionGroup.name}`)" class="sm:hidden space-y-2 p-3 bg-white">
                      <div
                        v-for="student in sectionGroup.students"
                        :key="student.studentId"
                        class="border border-slate-200 rounded-xl px-3 py-2.5 bg-white hover:bg-slate-50 transition-colors shadow-2xs"
                      >
                        <div class="flex items-start justify-between gap-2">
                          <div class="min-w-0 flex-1">
                            <div class="flex items-center justify-between gap-2">
                              <span class="text-[#003399] font-bold text-sm leading-tight truncate">
                                {{ student.lastName }}, {{ student.firstName }}
                              </span>
                              <div class="flex items-center gap-1 text-[#003399] flex-shrink-0">
                                <span class="font-mono font-bold text-xs bg-blue-50 text-[#003399] px-2 py-0.5 rounded border border-blue-100">#{{ student.studentId }}</span>
                              </div>
                            </div>
                            <p class="text-gray-400 text-xs mt-0.5 leading-snug truncate">{{ student.email }}</p>
                            <div class="mt-1.5 flex items-center gap-2">
                              <span v-if="student.gender" :class="`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${student.gender === 'Male' ? 'bg-blue-100 text-blue-800' : 'bg-pink-100 text-pink-800'}`">
                                {{ student.gender }}
                              </span>
                              <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-blue-50 text-[#003399] border border-blue-200">
                                {{ student.currentSection || student.section || '-' }}
                              </span>
                            </div>
                          </div>
                          <div class="flex gap-1.5 flex-shrink-0 ml-1">
                            <button @click="viewingStudent = student" class="btn-action-view p-1.5 rounded-lg border transition-all shadow-xs" title="View">
                              <Eye class="w-3.5 h-3.5" />
                            </button>
                            <button @click="openEditModal(student)" class="btn-action-edit p-1.5 rounded-lg border transition-all shadow-xs" title="Edit">
                              <Edit class="w-3.5 h-3.5" />
                            </button>
                            <button @click="handleDeleteStudent(student)" class="btn-action-delete p-1.5 rounded-lg border transition-all shadow-xs" title="Delete">
                              <Trash2 class="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

              </div>
            </div>
            <!-- end max-h scroll container -->
              </div>
            </div>
          </div>
        </div>
        </div>
      </Card>
      </template>
    </div>
  </PageContainer>

  <!-- ── View Student Modal ─────────────────────────── -->
  <BaseModal :open="!!viewingStudent" @update:open="!$event && (viewingStudent = null)" maxWidth="2xl" :maxHeight="true">
      <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] text-white px-6 py-5 rounded-t-2xl flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center"><User class="w-5 h-5" /></div>
          <div v-if="viewingStudent">
            <h2 class="text-lg font-bold">{{ viewingStudent.lastName }}, {{ viewingStudent.firstName }} {{ viewingStudent.middleName }}</h2>
            <p class="text-blue-200 text-xs">Student ID: {{ viewingStudent.studentId }}</p>
          </div>
        </div>
        <button @click="viewingStudent = null" class="p-2 hover:bg-white/20 rounded-lg transition-colors"><X class="w-5 h-5" /></button>
      </div>
      <div v-if="viewingStudent" class="p-6 space-y-5">
        <div class="bg-blue-50/60 border border-blue-200/80 rounded-xl p-4">
          <p class="text-xs font-bold text-[#003399] uppercase tracking-wide mb-2 flex items-center gap-1.5">
            <Users class="w-3.5 h-3.5" /> Class Adviser / Teacher
          </p>
          <template v-if="getAdviser(viewingStudent)">
            <p class="font-bold text-gray-900">{{ getAdviser(viewingStudent)!.fullName }}</p>
            <p class="text-sm text-gray-500">{{ getAdviser(viewingStudent)!.email }}</p>
            <p class="text-xs text-gray-400 mt-1">{{ viewingStudent.gradeLevel }} — Section {{ viewingStudent.currentSection || viewingStudent.section }}</p>
          </template>
          <p v-else class="text-gray-500 text-sm italic">No adviser assigned for this grade/section yet.</p>
        </div>
        <div class="grid grid-cols-2 gap-4">
          <div v-for="(item, i) in [
            { label: 'Last Name', value: viewingStudent.lastName },
            { label: 'First Name', value: viewingStudent.firstName },
            { label: 'Middle Name', value: viewingStudent.middleName },
            { label: 'Grade Level', value: viewingStudent.gradeLevel },
            { label: 'Current Section', value: viewingStudent.currentSection || viewingStudent.section },
            { label: 'Email', value: viewingStudent.email },
          ]" :key="i" class="bg-gray-50 rounded-xl p-3 border border-gray-100">
            <p class="text-xs text-gray-500 uppercase tracking-wide mb-0.5">{{ item.label }}</p>
            <p class="font-semibold text-gray-900 text-sm break-words">{{ item.value || '—' }}</p>
          </div>
        </div>
        <div class="flex justify-end pt-2">
          <button @click="viewingStudent = null" class="w-full sm:w-auto flex items-center justify-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold py-2.5 px-6 rounded-xl transition-all text-sm">
            <X class="w-4 h-4" /> Close
          </button>
        </div>
      </div>
  </BaseModal>

  <!-- ── Edit Student Modal ─────────────────────────── -->
  <BaseModal :open="!!editingStudent" @update:open="!$event && (editingStudent = null)" maxWidth="2xl" :maxHeight="true">
      <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] text-white px-6 py-4 rounded-t-2xl flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="w-9 h-9 bg-white/20 rounded-xl flex items-center justify-center"><Edit class="w-4 h-4" /></div>
          <div v-if="editingStudent">
            <h2 class="font-bold">Edit Student</h2>
        <p class="text-blue-200 text-xs">{{ editingStudent.lastName }}, {{ editingStudent.firstName }} {{ editingStudent.middleName }} · ID: {{ editingStudent.studentId }}</p>
          </div>
        </div>
        <button @click="editingStudent = null" class="p-2 hover:bg-white/20 rounded-lg"><X class="w-5 h-5" /></button>
      </div>
      <div v-if="editingStudent" class="p-5 grid grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Last Name *</label>
          <input v-model="editForm.lastName" class="w-full border-2 border-[#66CCFF] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-[#003399]" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">First Name *</label>
          <input v-model="editForm.firstName" class="w-full border-2 border-[#66CCFF] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-[#003399]" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">MI or Middle Initial <span class="text-gray-400 font-normal text-xs">(optional)</span></label>
          <input v-model="editForm.middleName" class="w-full border-2 border-[#66CCFF] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-[#003399]" placeholder="e.g., S." />
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Email *</label>
          <input v-model="editForm.email" type="email" class="w-full border-2 border-[#66CCFF] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-[#003399]" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Grade Level *</label>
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
        <div class="col-span-2">
          <label class="block text-xs font-semibold text-gray-600 mb-1">Section *</label>
          <BaseSelect
            v-model="editForm.currentSection"
            :options="getAvailableSectionsForGrade(editForm.gradeLevel || '')"
            placeholder="Select Section"
            className="py-1.5"
          />
        </div>
        <div class="col-span-2 flex gap-3 pt-1">
          <button @click="handleUpdateStudent" class="flex-1 flex items-center justify-center gap-2 bg-gradient-to-r from-[#003399] to-[#0044CC] text-white font-bold py-2.5 rounded-xl hover:from-[#002266] transition-all">
            <Edit class="w-4 h-4" /> Save Changes
          </button>
          <button @click="editingStudent = null" class="px-5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl transition-all">Cancel</button>
        </div>
      </div>
  </BaseModal>

  <!-- ── Delete All Confirmation Modal ─────────────── -->
  <BaseModal v-model:open="showDeleteAllConfirm" contentClass="w-full sm:w-96 mx-auto" :preventClose="isDeletingAll">
    <template #header>
      <!-- Header -->
      <div class="bg-gradient-to-r from-red-600 to-red-700 text-white px-5 py-4 flex items-center justify-between z-10">
        <h3 class="font-bold text-base flex items-center gap-2">
          <Trash2 class="w-5 h-5" /> {{ deleteGrade ? 'Delete Records' : 'Delete All Records' }}
        </h3>
        <button v-if="!isDeletingAll" @click="showDeleteAllConfirm = false" class="p-1.5 hover:bg-white/20 rounded-lg transition-colors">
          <X class="w-5 h-5" />
        </button>
      </div>
    </template>

    <template #default>
      <!-- Loading / Progress State -->
      <div v-if="isDeletingAll" class="p-8 flex flex-col items-center gap-5">
        <!-- Spinner -->
        <div class="relative w-16 h-16">
          <svg class="w-16 h-16 animate-spin text-red-600" viewBox="0 0 64 64" fill="none">
            <circle cx="32" cy="32" r="28" stroke="currentColor" stroke-width="6" stroke-linecap="round"
              stroke-dasharray="130" stroke-dashoffset="40" opacity="0.25" />
            <circle cx="32" cy="32" r="28" stroke="currentColor" stroke-width="6" stroke-linecap="round"
              stroke-dasharray="130" stroke-dashoffset="100" />
          </svg>
          <div class="absolute inset-0 flex items-center justify-center">
            <Trash2 class="w-6 h-6 text-red-600" />
          </div>
        </div>

        <!-- Counter -->
        <div class="text-center">
          <p class="text-gray-800 font-bold text-lg">Deleting...</p>
          <p class="text-gray-500 text-sm mt-1">
            {{ deleteProgress.deleted.toLocaleString() }} / {{ deleteProgress.total.toLocaleString() }} students
          </p>
        </div>

        <!-- Progress bar -->
        <div class="w-full bg-gray-100 rounded-full h-3 overflow-hidden shadow-inner mt-2">
          <div
            class="h-full bg-gradient-to-r from-red-500 to-red-600 rounded-full transition-all duration-300"
            :style="{ width: deleteProgress.total > 0 ? (deleteProgress.deleted / deleteProgress.total * 100) + '%' : '0%' }"
          />
        </div>
        <p class="text-xs text-gray-400 font-medium">Please do not close this window</p>
      </div>

      <!-- Confirm State -->
      <div v-else class="p-5 space-y-4 bg-gray-50/30">
        <div class="space-y-3">
          <div>
            <label class="block text-xs font-semibold text-gray-700 mb-1.5 uppercase tracking-wide">Grade Level</label>
            <BaseSelect
              v-model="deleteGrade"
              :options="[{ value: '', label: 'All Grades' }, ...['Grade 7','Grade 8','Grade 9','Grade 10','Grade 11','Grade 12'].map(g => ({ value: g, label: g }))]"
              rounded="rounded-xl"
              @change="deleteSection = ''"
            />
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-700 mb-1.5 uppercase tracking-wide">Section</label>
            <BaseSelect
              v-model="deleteSection"
              :disabled="!deleteGrade"
              :options="[{ value: '', label: 'All Sections' }, ...deleteSections.map(s => ({ value: s, label: 'Section ' + s }))]"
              rounded="rounded-xl"
            />
          </div>
        </div>

        <div class="bg-red-50 border border-red-200 rounded-xl p-4 flex gap-3 items-start shadow-sm mt-4">
          <AlertTriangle class="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div>
            <p class="text-red-900 text-xs font-semibold leading-relaxed">
              This will permanently delete <strong>{{ deleteGrade ? (deleteSection ? `Section ${deleteSection}` : deleteGrade) : 'All' }} ({{ filteredDeleteStudents.length.toLocaleString() }} student(s))</strong> from the database.
            </p>
            <p class="text-red-600 text-xs mt-1.5 font-medium">This action cannot be undone.</p>
          </div>
        </div>
        
        <div class="pt-3 border-t border-gray-100 mt-2">
          <p class="text-xs text-gray-500 mb-3 font-medium text-center">Are you sure you want to continue?</p>
          <div class="flex gap-3">
            <button @click="showDeleteAllConfirm = false" class="flex-1 px-4 py-2.5 bg-white border-2 border-gray-200 hover:bg-gray-50 hover:border-gray-300 text-gray-700 font-bold rounded-xl text-sm transition-all shadow-sm">
              Cancel
            </button>
            <button @click="confirmDeleteAll" :disabled="filteredDeleteStudents.length === 0" class="flex-1 flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 text-white font-bold py-2.5 rounded-xl transition-all text-sm disabled:opacity-50 disabled:cursor-not-allowed shadow-md hover:shadow-lg">
              <Trash2 class="w-4 h-4" /> Delete
            </button>
          </div>
        </div>
      </div>
    </template>
  </BaseModal>

  <!-- ── Import Progress Modal ──────────────────────── -->
  <BaseModal v-model:open="isImporting" contentClass="w-full sm:w-96 mx-auto" :preventClose="true">
      <!-- Header -->
      <div class="bg-gradient-to-r from-[#33AA33] to-[#2A8A2A] text-white px-4 py-3 flex items-center gap-2 rounded-t-2xl">
        <Upload class="w-4 h-4" />
        <h3 class="font-bold text-sm">Importing Students</h3>
      </div>

      <!-- Progress content -->
      <div class="p-6 flex flex-col items-center gap-4">
        <!-- Spinner -->
        <div class="relative w-16 h-16">
          <svg class="w-16 h-16 animate-spin text-green-600" viewBox="0 0 64 64" fill="none">
            <circle cx="32" cy="32" r="28" stroke="currentColor" stroke-width="6" stroke-linecap="round"
              stroke-dasharray="130" stroke-dashoffset="40" opacity="0.25" />
            <circle cx="32" cy="32" r="28" stroke="currentColor" stroke-width="6" stroke-linecap="round"
              stroke-dasharray="130" stroke-dashoffset="100" />
          </svg>
          <div class="absolute inset-0 flex items-center justify-center">
            <Upload class="w-6 h-6 text-green-600" />
          </div>
        </div>

        <!-- Counter -->
        <div class="text-center">
          <p class="text-gray-800 font-bold text-base">Uploading...</p>
          <p class="text-gray-500 text-sm mt-0.5">
            {{ importProgress.done.toLocaleString() }} / {{ importProgress.total.toLocaleString() }} students
          </p>
        </div>

        <!-- Progress bar -->
        <div class="w-full bg-gray-100 rounded-full h-3 overflow-hidden">
          <div
            class="h-full bg-gradient-to-r from-green-400 to-green-600 rounded-full transition-all duration-300"
            :style="{ width: importProgress.total > 0 ? (importProgress.done / importProgress.total * 100) + '%' : '0%' }"
          />
        </div>
        <p class="text-xs text-gray-400">Please do not close this window</p>
      </div>
  </BaseModal>

  <!-- ── Export Filter Modal ────────────────────────── -->
  <BaseModal v-model:open="showExportFilter" contentClass="w-full sm:w-96 mx-auto">
    <template #header>
      <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] text-white px-5 py-4 flex items-center justify-between z-10">
        <h3 class="font-bold text-base flex items-center gap-2">
          <FileDown class="w-5 h-5" /> Export Options
        </h3>
        <button @click="showExportFilter = false" class="p-1.5 hover:bg-white/20 rounded-lg transition-colors">
          <X class="w-5 h-5" />
        </button>
      </div>
    </template>
    
    <template #default>
      <div class="p-5 space-y-4 bg-gray-50/30">
        <div class="space-y-3">
          <div>
            <label class="block text-xs font-semibold text-gray-700 mb-1.5 uppercase tracking-wide">Grade Level</label>
            <BaseSelect
              v-model="exportGrade"
              :options="[{ value: '', label: 'All Grades' }, ...['Grade 7','Grade 8','Grade 9','Grade 10','Grade 11','Grade 12'].map(g => ({ value: g, label: g }))]"
              rounded="rounded-xl"
              @change="exportSection = ''"
            />
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-700 mb-1.5 uppercase tracking-wide">Section</label>
            <BaseSelect
              v-model="exportSection"
              :disabled="!exportGrade"
              :options="[{ value: '', label: 'All Sections' }, ...exportSections.map(s => ({ value: s, label: 'Section ' + s }))]"
              rounded="rounded-xl"
            />
          </div>
        </div>
        
        <div class="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-center gap-3 shadow-sm mt-4">
          <div class="w-10 h-10 bg-blue-100 text-[#003399] rounded-xl flex items-center justify-center flex-shrink-0">
            <Users class="w-5 h-5" />
          </div>
          <div>
            <p class="text-blue-900 text-xs font-bold leading-tight">{{ exportGrade ? (exportSection ? `Section ${exportSection}` : exportGrade) : 'All Records' }}</p>
            <p class="text-blue-700 text-[11px] mt-1 font-medium">{{ filteredExportStudents.length.toLocaleString() }} student(s) selected</p>
          </div>
        </div>
        
        <div class="pt-3 border-t border-gray-100 mt-2">
          <div class="flex gap-3">
            <button @click="showExportFilter = false" class="flex-1 px-4 py-2.5 bg-white border-2 border-gray-200 hover:bg-gray-50 hover:border-gray-300 text-gray-700 font-bold rounded-xl text-sm transition-all shadow-sm">
              Cancel
            </button>
            <button @click="handleExportAll" class="flex-1 flex items-center justify-center gap-2 bg-[#003399] hover:bg-[#002266] text-white font-bold py-2.5 rounded-xl transition-all text-sm shadow-md hover:shadow-lg">
              <FileDown class="w-4 h-4" /> Export CSV
            </button>
          </div>
        </div>
      </div>
    </template>
  </BaseModal>

  <!-- ── Info Requests Notification Dropdown ─────────────────────────── -->
  <Teleport to="body">
    <!-- Transparent click-outside backdrop -->
    <div v-if="showRequestsPanel" class="fixed inset-0 z-40" @click="showRequestsPanel = false" />
    <!-- Floating Popover Card -->
    <Transition name="fade">
      <div
        v-if="showRequestsPanel"
        class="notif-dropdown notif-dropdown--admin fixed top-16 right-4 md:right-8 bg-white rounded-2xl shadow-2xl border border-gray-200 z-50 overflow-hidden flex flex-col"
      >
        <!-- Header -->
        <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] text-white px-4 py-3 flex items-center justify-between flex-shrink-0">
          <div class="flex items-center gap-2 min-w-0">
            <Bell class="w-4 h-4 text-[#FFCC33] flex-shrink-0" />
            <h3 class="font-bold text-sm truncate">Notifications & Requests</h3>
            <span
              v-if="totalNotificationsCount > 0"
              class="text-[11px] bg-white/20 px-2 py-0.5 rounded-full font-semibold flex-shrink-0 tabular-nums"
            >{{ totalNotificationsCount }} pending</span>
          </div>
          <button @click="showRequestsPanel = false" class="p-1 text-white/80 hover:text-white hover:bg-white/15 rounded-lg transition-colors flex-shrink-0">
            <X class="w-4 h-4" />
          </button>
        </div>

        <!-- Panel Navigation Tabs (Segmented Control) -->
        <div class="p-2 bg-slate-100 border-b border-slate-200 flex items-center gap-1.5 flex-shrink-0">
          <button
            @click="drawerActiveTab = 'passwords'"
            :class="[
              'flex-1 py-1.5 px-2.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5',
              drawerActiveTab === 'passwords'
                ? 'bg-white text-[#003399] shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
            ]"
          >
            <Key class="w-3.5 h-3.5" />
            <span>Password Resets</span>
            <span
              v-if="unreadPasswordResetCount > 0"
              class="ml-1 flex-shrink-0 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 bg-red-500 text-white text-[11px] font-bold rounded-full leading-none tabular-nums shadow-xs"
            >{{ unreadPasswordResetCount }}</span>
          </button>
          <button
            @click="drawerActiveTab = 'info'"
            :class="[
              'flex-1 py-1.5 px-2.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5',
              drawerActiveTab === 'info'
                ? 'bg-white text-[#003399] shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
            ]"
          >
            <ClipboardList class="w-3.5 h-3.5" />
            <span>Info Requests</span>
            <span
              v-if="pendingCount > 0"
              class="ml-1 flex-shrink-0 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 bg-amber-500 text-white text-[11px] font-bold rounded-full leading-none tabular-nums shadow-xs"
            >{{ pendingCount }}</span>
          </button>
        </div>

        <!-- Panel Body -->
        <div class="max-h-[60vh] overflow-y-auto p-3 space-y-2.5">

          <!-- ── TAB 1: Password Reset Requests ── -->
          <template v-if="drawerActiveTab === 'passwords'">
            <div v-if="passwordResetRequests.length === 0" class="flex flex-col items-center justify-center text-center py-8 px-4">
              <div class="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3">
                <CheckCircle class="w-6 h-6 text-blue-400" />
              </div>
              <p class="text-gray-700 font-semibold text-sm">No Password Reset Requests</p>
              <p class="text-gray-400 text-xs mt-1">Student reset requests submitted from the login page will appear here.</p>
            </div>

            <div
              v-for="req in uniquePasswordResetRequests"
              :key="req.relatedId || req.id"
              class="bg-white border-2 rounded-xl p-4 transition-all shadow-sm"
              :class="req.isRead ? 'border-gray-200' : 'border-amber-300 bg-amber-50/20'"
            >
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-center gap-3">
                  <div
                    class="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
                    :class="req.isRead ? 'bg-gray-100 text-gray-500' : 'bg-gradient-to-br from-amber-500 to-amber-600 text-white shadow-xs'"
                  >
                    <Key class="w-5 h-5" />
                  </div>
                  <div>
                    <div class="flex items-center gap-2">
                      <p class="font-bold text-gray-900 text-sm leading-tight">{{ getStudentDisplayName(req) }}</p>
                      <span
                        v-if="req.requestCount > 1"
                        class="bg-amber-100 text-amber-800 text-[10px] font-bold px-1.5 py-0.5 rounded-full"
                      >
                        {{ req.requestCount }} requests
                      </span>
                    </div>
                    <p class="text-gray-500 text-xs mt-0.5">Student ID: <span class="font-mono font-bold text-slate-800">#{{ req.relatedId }}</span></p>
                  </div>
                </div>
                <div class="text-right flex-shrink-0">
                  <span
                    class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold"
                    :class="req.isRead ? 'bg-gray-100 text-gray-600' : 'bg-amber-100 text-amber-700'"
                  >
                    <Check v-if="req.isRead" class="w-3 h-3" />
                    <Clock v-else class="w-3 h-3" />
                    {{ req.isRead ? 'Resolved' : 'Pending' }}
                  </span>
                  <p class="text-gray-400 text-[11px] mt-1">{{ new Date(req.createdAt).toLocaleDateString() }}</p>
                </div>
              </div>

              <!-- Message / Note -->
              <div v-if="req.message" class="mt-2.5 bg-white border border-gray-100 rounded-lg px-3 py-2 text-xs text-gray-600">
                {{ req.message }}
              </div>

              <!-- Action button -->
              <div class="mt-3 pt-2.5 border-t border-gray-100 flex items-center justify-between gap-2">
                <button
                  v-if="!req.isRead"
                  @click="promptQuickReset(req)"
                  class="w-full py-2 px-3 text-xs font-bold text-white bg-[#003399] hover:bg-[#002266] rounded-lg transition-all flex items-center justify-center gap-1.5 shadow-sm"
                  :disabled="isDrawerResetting === req.relatedId"
                >
                  <Loader2 v-if="isDrawerResetting === req.relatedId" class="w-3.5 h-3.5 animate-spin" />
                  <Key v-else class="w-3.5 h-3.5" />
                  <span>{{ isDrawerResetting === req.relatedId ? 'Resetting & Notifying…' : 'Reset to Default ID' }}</span>
                </button>
                <div v-else class="w-full py-1 text-xs text-green-700 font-semibold flex items-center justify-center gap-1.5 bg-green-50 rounded-lg">
                  <CheckCircle class="w-3.5 h-3.5 text-green-600" /> Password reset completed &amp; notified
                </div>
              </div>
            </div>
          </template>

          <!-- ── TAB 2: Info Requests ── -->
          <template v-else>
          <div v-if="pendingRequests.length === 0" class="flex flex-col items-center justify-center text-center py-8 px-4">
            <div class="w-12 h-12 bg-green-50 rounded-full flex items-center justify-center mb-3">
              <CheckCircle class="w-6 h-6 text-green-400" />
            </div>
            <p class="text-gray-700 font-semibold text-sm">All caught up!</p>
            <p class="text-gray-400 text-xs mt-1">No pending info requests from students.</p>
          </div>

          <div
            v-for="req in pendingRequests"
            :key="req.id"
            class="bg-white border-2 border-[#66CCFF]/50 hover:border-[#003399]/50 rounded-xl p-4 transition-all shadow-sm hover:shadow-md cursor-pointer"
            @click="openFulfillModal(req)"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-full flex items-center justify-center flex-shrink-0">
                  <User class="w-5 h-5 text-white" />
                </div>
                <div>
                  <p class="font-bold text-gray-900 text-sm">{{ req.studentName }}</p>
                  <p class="text-gray-500 text-xs">ID: {{ req.studentId }}</p>
                  <p v-if="req.gradeLevel || req.section" class="text-[#003399] text-xs font-medium mt-0.5">
                    {{ req.gradeLevel }}{{ req.section ? ' · ' + req.section : '' }}
                  </p>
                </div>
              </div>
              <div class="text-right flex-shrink-0">
                <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-700">
                  <Clock class="w-3 h-3" /> Pending
                </span>
                <p class="text-gray-400 text-xs mt-1">{{ new Date(req.createdAt).toLocaleDateString() }}</p>
              </div>
            </div>
            <div v-if="req.notes" class="mt-2 bg-gray-50 rounded-lg px-3 py-2 text-xs text-gray-600 italic">
              "{{ req.notes }}"
            </div>
            <div class="mt-3 pt-2 border-t border-gray-100">
              <button
                @click.stop="openFulfillModal(req)"
                class="btn-fill-info w-full py-1.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 shadow-xs"
              >
                Fill In Info →
              </button>
            </div>
          </div>

          <!-- Fulfilled Requests Section -->
          <div v-if="fulfilledRequests.length > 0" class="mt-4">
            <p class="text-xs font-bold text-gray-400 uppercase tracking-wider px-1 mb-2">Already Fulfilled — Click to Edit</p>
            <div
              v-for="req in fulfilledRequests"
              :key="req.id"
              class="bg-green-50 border-2 border-green-200 hover:border-green-400 rounded-xl p-4 transition-all shadow-sm hover:shadow-md cursor-pointer"
              @click="openEditFulfilledModal(req)"
            >
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-center gap-3">
                  <div class="w-10 h-10 bg-gradient-to-br from-green-500 to-green-600 rounded-full flex items-center justify-center flex-shrink-0">
                    <CheckCircle class="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <p class="font-bold text-gray-900 text-sm">{{ req.studentName }}</p>
                    <p class="text-gray-500 text-xs">ID: {{ req.studentId }}</p>
                    <p v-if="req.gradeLevel || req.section" class="text-green-700 text-xs font-medium mt-0.5">
                      {{ req.gradeLevel }}{{ req.section ? ' · ' + req.section : '' }}
                    </p>
                  </div>
                </div>
                <div class="text-right flex-shrink-0">
                  <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-green-100 text-green-700">
                    <CheckCircle class="w-3 h-3" /> Fulfilled
                  </span>
                  <p class="text-gray-400 text-xs mt-1">{{ new Date(req.createdAt).toLocaleDateString() }}</p>
                </div>
              </div>
              <div class="mt-3 pt-2 border-t border-green-100">
                <button
                  @click.stop="openEditFulfilledModal(req)"
                  class="btn-edit-fulfilled w-full py-1.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <span>✎</span> Edit Submitted Info
                </button>
              </div>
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
      <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] text-white px-6 py-4 rounded-t-2xl flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="w-9 h-9 bg-white/20 rounded-xl flex items-center justify-center">
            <Key class="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 class="font-bold text-base text-white">Reset Student Password</h3>
            <p class="text-blue-200 text-xs">Reset to default Student ID</p>
          </div>
        </div>
        <button @click="confirmResetTarget = null" class="p-1.5 hover:bg-white/20 rounded-lg text-white">
          <X class="w-4 h-4" />
        </button>
      </div>
    </template>

    <div v-if="confirmResetTarget" class="p-6 space-y-4">
      <div class="bg-blue-50 border border-blue-200 rounded-xl p-4">
        <p class="text-[11px] text-blue-800 font-semibold uppercase tracking-wider mb-1">Student Account</p>
        <p class="text-base font-bold text-slate-900">{{ confirmResetTarget.studentName }}</p>
        <p class="text-xs text-slate-600 mt-0.5">Student ID: <span class="font-mono font-bold text-blue-700">#{{ confirmResetTarget.studentId }}</span></p>
        <p v-if="confirmResetTarget.studentEmail" class="text-xs text-slate-500 mt-0.5">Email: {{ confirmResetTarget.studentEmail }}</p>
      </div>

      <p class="text-xs text-slate-600 leading-relaxed">
        The student's password will be reset to their default Student ID (<code class="bg-slate-100 px-1 py-0.5 rounded font-mono font-bold text-[#003399]">{{ confirmResetTarget.studentId }}</code>). An email notification containing their credentials will automatically be sent to the student.
      </p>

      <div class="flex items-center gap-2 pt-2">
        <button
          type="button"
          @click="confirmResetTarget = null"
          class="flex-1 py-2.5 px-4 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition-all"
          :disabled="isDrawerResetting === confirmResetTarget.studentId"
        >
          Cancel
        </button>
        <button
          type="button"
          @click="executeConfirmedReset"
          class="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 bg-[#003399] hover:bg-[#002266] text-white font-bold rounded-xl text-sm transition-all shadow-sm disabled:opacity-50"
          :disabled="isDrawerResetting === confirmResetTarget.studentId"
        >
          <Loader2 v-if="isDrawerResetting === confirmResetTarget.studentId" class="w-4 h-4 animate-spin" />
          <Key v-else class="w-4 h-4" />
          <span>{{ isDrawerResetting === confirmResetTarget.studentId ? 'Resetting…' : 'Confirm Reset' }}</span>
        </button>
      </div>
    </div>
  </BaseModal>

  <!-- ── Fulfill Request Modal ───────────────────────── -->
  <BaseModal :open="!!fulfillingRequest" @update:open="!$event && (fulfillingRequest = null)" maxWidth="md">
    <template #header>
    <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] text-white px-6 py-4 rounded-t-2xl flex items-center justify-between">
      <div class="flex items-center gap-3">
        <div class="w-9 h-9 bg-white/20 rounded-xl flex items-center justify-center"><ClipboardList class="w-5 h-5" /></div>
        <div>
          <h3 class="font-bold">{{ isEditMode ? 'Edit Submitted Info' : 'Fill In Student Info' }}</h3>
          <p v-if="fulfillingRequest" class="text-blue-200 text-xs">{{ fulfillingRequest.studentName }} · ID: {{ fulfillingRequest.studentId }}</p>
        </div>
      </div>
      <button @click="fulfillingRequest = null" class="p-2 hover:bg-white/20 rounded-lg"><X class="w-5 h-5" /></button>
    </div>
    </template>
    <div v-if="fulfillingRequest" class="p-5 space-y-4">
      <!-- Instruction Note -->
      <div class="bg-amber-50 border border-amber-200 rounded-lg p-3">
        <p class="text-xs text-amber-800 font-medium">
          <strong>Note:</strong> GWA and Behaviour Grade must be based on the student's records from the <strong>last school year</strong>.
        </p>
      </div>
      <!-- GWA -->
      <div class="grid grid-cols-2 gap-4">
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">GWA <span class="text-gray-400 font-normal">(e.g. 90)</span></label>
          <input
            v-model="fulfillForm.gwa"
            type="number" step="0.01" min="1" max="5"
            placeholder="e.g. 90"
            class="w-full border-2 border-[#66CCFF] focus:border-[#003399] rounded-lg px-3 py-2 text-sm outline-none transition-colors"
          />
        </div>
        <!-- Behaviour Grade -->
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Behaviour Grade</label>
          <BaseSelect
            v-model="fulfillForm.behaviorGrade"
            :options="BEHAVIOR_GRADES"
            placeholder="Select"
          />
        </div>
      </div>

      <!-- Religion -->
      <div>
        <label class="block text-xs font-semibold text-gray-600 mb-1">Religion</label>
        <BaseSelect
          v-model="fulfillForm.religion"
          :options="RELIGIONS_LIST"
          :searchable="true"
          searchPlaceholder="Search religion..."
          placeholder="Select Religion"
        />
      </div>

      <!-- Baptized & Transferee -->
      <div class="grid grid-cols-2 gap-4">
        <div class="flex items-center gap-3 bg-gray-50 border-2 border-gray-100 rounded-xl px-4 py-3">
          <input type="checkbox" id="fulfillBaptized" v-model="fulfillForm.isBaptized" class="w-4 h-4 text-[#003399] border-2 border-[#66CCFF] rounded cursor-pointer" />
          <label for="fulfillBaptized" class="text-sm font-semibold text-gray-700 cursor-pointer">Baptized</label>
        </div>
        <div class="flex items-center gap-3 bg-gray-50 border-2 border-gray-100 rounded-xl px-4 py-3">
          <input type="checkbox" id="fulfillTransferee" v-model="fulfillForm.isTransferee" class="w-4 h-4 text-[#003399] border-2 border-[#66CCFF] rounded cursor-pointer" />
          <label for="fulfillTransferee" class="text-sm font-semibold text-gray-700 cursor-pointer">Transferee</label>
        </div>
      </div>

      <!-- Transfer Date (shown only when Transferee is checked) -->
      <transition name="slide-down">
        <div v-if="fulfillForm.isTransferee" class="flex flex-col gap-1.5">
          <label for="fulfillTransferDate" class="text-xs font-semibold text-gray-600 flex items-center gap-1">
            <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5 text-[#003399]" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
            Transfer Date
            <span class="text-[#003399]">(date student transferred in)</span>
          </label>
          <input
            type="date"
            id="fulfillTransferDate"
            v-model="fulfillForm.transferDate"
            class="w-full border-2 border-[#66CCFF] rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#003399] focus:ring-2 focus:ring-[#003399]/20 transition-all bg-white"
          />
        </div>
      </transition>

      <!-- Notes (read-only) -->
      <div v-if="fulfillingRequest.notes" class="bg-amber-50 border border-amber-200 rounded-xl p-3">
        <p class="text-xs font-semibold text-amber-700 mb-1">Student's Note:</p>
        <p class="text-sm text-amber-800 italic">"{{ fulfillingRequest.notes }}"</p>
      </div>

      <!-- Actions -->
      <div class="flex gap-3 pt-2">
        <button @click="fulfillingRequest = null" class="flex-1 py-2.5 rounded-xl border-2 border-gray-200 text-gray-600 font-semibold hover:bg-gray-50 transition-colors text-sm">Cancel</button>
        <button
          @click="handleFulfillRequest"
          :disabled="isFulfilling || !fulfillForm.gwa || !fulfillForm.behaviorGrade || !fulfillForm.religion || (fulfillForm.isTransferee && !fulfillForm.transferDate)"
          class="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#003399] to-[#0044CC] hover:from-[#002266] hover:to-[#003399] text-white font-semibold transition-all text-sm disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          <CheckCircle class="w-4 h-4" />
          {{ isFulfilling ? 'Saving...' : (isEditMode ? 'Save Changes' : 'Save & Fulfill') }}
        </button>
      </div>
    </div>
  </BaseModal>

</template>

<style scoped>
.fade-enter-active, .fade-leave-active { transition: opacity 0.25s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
.slide-right-enter-active, .slide-right-leave-active { transition: transform 0.3s ease; }
.slide-right-enter-from, .slide-right-leave-to { transform: translateX(100%); }
.slide-down-enter-active, .slide-down-leave-active { transition: all 0.25s ease; overflow: hidden; }
.slide-down-enter-from, .slide-down-leave-to { opacity: 0; transform: translateY(-6px); max-height: 0; }
.slide-down-enter-to, .slide-down-leave-from { opacity: 1; transform: translateY(0); max-height: 120px; }

@media (min-width: 640px) {
  .info-table-desktop {
    display: block !important;
  }
  .info-cards-mobile {
    display: none !important;
  }
}

@media (max-width: 639.98px) {
  .info-table-desktop {
    display: none !important;
  }
  .info-cards-mobile {
    display: block !important;
  }
}

.btn-fill-info {
  background-color: #eff6ff !important;
  color: #003399 !important;
  border: 1.5px solid #bfdbfe !important;
  cursor: pointer;
  transition: all 0.2s ease-in-out;
}

.btn-fill-info:hover {
  background-color: #003399 !important;
  color: #ffffff !important;
  border-color: #003399 !important;
  box-shadow: 0 4px 10px rgba(0, 51, 153, 0.25);
}

.btn-fill-info:active {
  background-color: #002266 !important;
  transform: scale(0.98);
}

.btn-edit-fulfilled {
  background-color: #f0fdf4 !important;
  color: #15803d !important;
  border: 1.5px solid #86efac !important;
  cursor: pointer;
  transition: all 0.2s ease-in-out;
}

.btn-edit-fulfilled:hover {
  background-color: #16a34a !important;
  color: #ffffff !important;
  border-color: #16a34a !important;
  box-shadow: 0 4px 10px rgba(22, 163, 74, 0.25);
}

.btn-edit-fulfilled:active {
  background-color: #15803d !important;
  transform: scale(0.98);
}

/* Action Button Base and Hover Styles */
.btn-action-view {
  background-color: #eff6ff;
  color: #2563eb;
  border: 1px solid #bfdbfe;
  cursor: pointer;
  transition: all 0.2s ease-in-out;
}
.btn-action-view:hover {
  background-color: #2563eb !important;
  color: #ffffff !important;
  border-color: #2563eb !important;
}
.btn-action-view:hover :deep(svg),
.btn-action-view:hover svg {
  color: #ffffff !important;
  stroke: #ffffff !important;
}

.btn-action-edit {
  background-color: rgba(102, 204, 255, 0.2);
  color: #003399;
  border: 1px solid #66ccff;
  cursor: pointer;
  transition: all 0.2s ease-in-out;
}
.btn-action-edit:hover {
  background-color: #003399 !important;
  color: #ffffff !important;
  border-color: #003399 !important;
}
.btn-action-edit:hover :deep(svg),
.btn-action-edit:hover svg {
  color: #ffffff !important;
  stroke: #ffffff !important;
}

.btn-action-delete {
  background-color: #fef2f2;
  color: #dc2626;
  border: 1px solid #fecaca;
  cursor: pointer;
  transition: all 0.2s ease-in-out;
}
.btn-action-delete:hover {
  background-color: #dc2626 !important;
  color: #ffffff !important;
  border-color: #dc2626 !important;
}
.btn-action-delete:hover :deep(svg),
.btn-action-delete:hover svg {
  color: #ffffff !important;
  stroke: #ffffff !important;
}
</style>
