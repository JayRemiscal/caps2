<script setup lang="ts">
import { ref, reactive, onMounted, onUnmounted, computed, watch } from 'vue';
import { Plus, Upload, Download, FileDown, Trash2, Edit, Eye, Search, CheckCircle, AlertTriangle, User, Users, Check, X, ChevronDown, TrendingUp } from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
import * as XLSX from 'xlsx';
import { studentService } from '../services/studentService';
import { recommendationService } from '../services/recommendationService';
import { partyService } from '../services/partyService';
import { candidateService } from '../services/candidateService';
import { incidentService } from '../services/incidentService';
import { emailService } from '../services/emailService';
import Skeleton from './ui/skeleton.vue';
import BaseModal from './common/BaseModal.vue';
import BaseSelect from './common/BaseSelect.vue';
import { authService, type SubAdmin } from '../services/authService';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';

interface Student {
  id: string;
  studentId: string;
  fullName: string;
  email: string;
  password?: string;
  age?: number;
  gender?: string;
  gradeLevel?: string;
  section?: string;
  previousSection?: string;
  currentSection?: string;
  contactNumber?: string;
  religion?: string;
  isBaptized?: boolean;
  lrn?: string;
  homeAddress?: string;
  isTransferee?: boolean;
  hasVoted?: boolean;
  votedAt?: string;
  enrolledDate?: string;
  status?: 'active' | 'inactive';
  isEnrolled?: boolean;
  addedBy?: string;
  addedByName?: string;
  addedAt?: string;
}

const props = withDefaults(defineProps<{
  userRole?: 'admin' | 'teacher' | 'principal' | 'registrar' | 'studentaffair';
  currentUserEmail?: string;
  currentUserName?: string;
}>(), {
  userRole: 'admin',
});

const isRegistrar = computed(() => props.userRole === 'registrar');
const canEdit = computed(() => isRegistrar.value);

const isLoading = ref(true);
const students = ref<Student[]>([]);
const searchTerm = ref('');
const showAddDialog = ref(false);
const editingStudent = ref<Student | null>(null);
const showDeleteAllDialog = ref(false);
const showFinalDeleteConfirm = ref(false);
const viewingStudent = ref<Student | null>(null);
const teachers = ref<SubAdmin[]>([]);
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

const formData = ref({
  studentId: '',
  name: '',
  email: '',
  age: '',
  gender: '',
  gradeLevel: '',
  section: '',
  previousSection: '',
  religion: '',
  isBaptized: 'false',
  lrn: '',
  contactNumber: '',
  homeAddress: '',
  isTransferee: 'false'
});

const GRADE_SECTIONS: Record<string, string[]> = {
  'Grade 7': ['Onyx', 'Sapphire', 'Emerald'],
  'Grade 8': ['Chrysolite', 'Garnet', 'Amethyst', 'Alexandrite'],
  'Grade 9': ['Sardonyx', 'Beryl', 'Carnelian'],
  'Grade 10': ['Jacinth', 'Aquamarine'],
  'Grade 11': ['Citrine', 'Hyacinth', 'Opal', 'Ruby', 'Quartz', 'Flourite', 'Pearl', 'Topaz'],
  'Grade 12': ['Turquoise', 'Jasper', 'Moonstone', 'Azurite', 'Diamond', 'Ivory', 'Morion', 'Obsidian', 'Cobalt', 'Gold']
};

const getPreviousGrade = (currentGrade: string) => {
  const match = currentGrade.match(/\d+/);
  if (!match) return '';
  const num = parseInt(match[0]);
  if (num <= 7) return '';
  return `Grade ${num - 1}`;
};

// Generate next Student ID
const generateNextStudentId = () => {
  if (students.value.length === 0) {
    return '100';
  }
  
  const numericIds = students.value
    .map(s => parseInt(s.studentId))
    .filter(id => !isNaN(id));
  
  if (numericIds.length === 0) {
    return '100';
  }
  
  const maxId = Math.max(...numericIds);
  return (maxId + 1).toString();
};

// Fallback for crypto.randomUUID on non-secure contexts (http://192.x)
const generateUUID = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    var r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
};

// Load students from Supabase (active only)
const loadStudents = async () => {
  try {
    const all = await studentService.getAll();
    students.value = all.filter((s: any) => s.status === 'active') as any[];
  } catch (e) {
    console.error('Failed to load students:', e);
  }
};

const loadTeachers = async () => {
  try {
    const all = await authService.getAllSubAdmins();
    teachers.value = all.filter(a => a.role === 'teacher');
  } catch { /* ignore */ }
};

const getAdviser = (student: Student): SubAdmin | null =>
  teachers.value.find(t =>
    t.role === 'teacher' &&
    (t.gradeLevel || '').replace(/^Grade\s*/i, '').trim() === (student.gradeLevel || '').replace(/^Grade\s*/i, '').trim() &&
    (t.section || '') === (student.currentSection || student.section || '')
  ) ?? null;

onMounted(async () => {
  await Promise.all([loadStudents(), loadTeachers()]).finally(() => { isLoading.value = false; });
  window.addEventListener('studentsUpdated', loadStudents);
});

onUnmounted(() => {
  window.removeEventListener('studentsUpdated', loadStudents);
});

const resetForm = () => {
  formData.value = {
    studentId: '',
    name: '',
    email: '',
    age: '',
    gender: '',
    gradeLevel: '',
    section: '',
    previousSection: '',
    religion: '',
    isBaptized: 'false',
    lrn: '',
    contactNumber: '',
    homeAddress: '',
    isTransferee: 'false'
  };
  editingStudent.value = null;
};

const handleAddStudent = async () => {
  const { studentId, name, email, gradeLevel, section, contactNumber, religion, lrn, homeAddress, age, gender } = formData.value;
  if (!studentId || !name || !email || !gradeLevel || !section || !contactNumber || !religion || !lrn || !homeAddress || !age || !gender) {
    alert('Please fill in all required fields'); return;
  }
  if (students.value.find(s => s.studentId === studentId)) {
    alert(`Student ID "${studentId}" already exists.`); return;
  }
  if (students.value.find(s => s.email.toLowerCase() === email.toLowerCase())) {
    alert(`Email "${email}" is already registered.`); return;
  }
  if (students.value.find(s => s.lrn === lrn)) {
    alert(`LRN "${lrn}" already exists.`); return;
  }
  const newStudent = {
    id: generateUUID(),
    studentId, fullName: name, email, password: studentId,
    age: parseInt(age), gender, gradeLevel, section,
    previousSection: formData.value.previousSection, contactNumber,
    religion, isBaptized: formData.value.isBaptized === 'true',
    lrn, homeAddress, isTransferee: formData.value.isTransferee === 'true',
    hasVoted: false, status: 'active' as const,
    addedBy: props.currentUserEmail, addedByName: props.currentUserName,
    addedAt: new Date().toISOString(),
  };
  try {
    await studentService.create(newStudent as any);
    students.value.push(newStudent as any);
    window.dispatchEvent(new Event('studentsUpdated'));
    
    // Fire off email dispatch in background
    emailService.sendCredentials(email, name, studentId).catch(err => {
      alert(`Email sending failed: ${err.message || String(err)}`);
    });

    alert('Student added successfully and credentials emailed!');
    showAddDialog.value = false;
    resetForm();
  } catch (e: any) {
    alert(`Failed to add student: ${e?.message || String(e)}`);
  }
};

const handleEditStudent = async () => {
  const { studentId, name, email, gradeLevel, section, contactNumber, religion, lrn, homeAddress, age, gender } = formData.value;
  if (!editingStudent.value || !studentId || !name || !email || !gradeLevel || !section || !contactNumber || !religion || !lrn || !homeAddress || !age || !gender) {
    alert('Please fill in all required fields'); return;
  }
  if (students.value.find(s => s.studentId === studentId && s.id !== editingStudent.value!.id)) {
    alert(`Student ID "${studentId}" already exists.`); return;
  }
  if (students.value.find(s => s.email.toLowerCase() === email.toLowerCase() && s.id !== editingStudent.value!.id)) {
    alert(`Email "${email}" is already registered.`); return;
  }
  if (students.value.find(s => s.lrn === lrn && s.id !== editingStudent.value!.id)) {
    alert(`LRN "${lrn}" already exists.`); return;
  }
  const updates = {
    studentId, fullName: name, email,
    password: editingStudent.value!.studentId !== studentId ? studentId : editingStudent.value!.password,
    age: parseInt(age), gender, gradeLevel, section,
    previousSection: formData.value.previousSection, contactNumber,
    religion, isBaptized: formData.value.isBaptized === 'true',
    lrn, homeAddress, isTransferee: formData.value.isTransferee === 'true',
  };
  try {
    await studentService.update(editingStudent.value!.id, updates as any);
    students.value = students.value.map(s => s.id === editingStudent.value!.id ? { ...s, ...updates } : s);
    window.dispatchEvent(new Event('studentsUpdated'));
    alert('Student updated successfully');
    showAddDialog.value = false;
    resetForm();
  } catch (e) {
    alert('Failed to update student');
  }
};


const openEditDialog = (student: Student) => {
  editingStudent.value = student;
  formData.value = {
    studentId: student.studentId,
    name: student.fullName,
    email: student.email,
    age: student.age ? student.age.toString() : '',
    gradeLevel: student.gradeLevel || '',
    religion: student.religion || '',
    isBaptized: student.isBaptized ? 'true' : 'false',
    lrn: student.lrn || '',
    section: student.section || '',
    previousSection: student.previousSection || '',
    contactNumber: student.contactNumber || '',
    homeAddress: student.homeAddress || '',
    isTransferee: student.isTransferee ? 'true' : 'false',
    gender: student.gender || ''
  };
  showAddDialog.value = true;
};

const handleDeleteStudent = async (id: string) => {
  if (!await (window as any).$confirm('Are you sure you want to delete this student?')) return;
  const studentToDelete = students.value.find(s => s.id === id);
  if (!studentToDelete) return;
  try {
    // Hard delete from Supabase
    await studentService.delete(id);
    students.value = students.value.filter(s => s.id !== id);

    // Delete recommendations and connections
    try { await recommendationService.deleteByTeacher(''); } catch (_) {}
    const recs = await recommendationService.getByStudent(studentToDelete.studentId);
    for (const r of recs) await recommendationService.delete(r.id);
    try { await recommendationService.deleteConnectionsByStudent(studentToDelete.studentId); } catch (_) {}

    // Delete party they created
    const party = await partyService.getPartyByCreator(studentToDelete.studentId);
    if (party) await partyService.deleteParty(party.id);

    // Delete candidacy & candidate records
    const app = await candidateService.getApplicationByStudent(studentToDelete.studentId);
    if (app) {
      await candidateService.deleteCandidate(app.id);
    }

    // Delete incident records
    const incidents = await incidentService.getByStudent(studentToDelete.studentId);
    for (const inc of incidents) await incidentService.delete(inc.id);

    window.dispatchEvent(new Event('studentsUpdated'));
    window.dispatchEvent(new Event('candidatesUpdated'));
    alert('Student and associated data deleted successfully');
  } catch (e) {
    console.error('Failed to delete student:', e);
    alert('Failed to delete student');
  }
};

const handleDeleteAllStudents = async () => {
  try {
    await Promise.all(students.value.map(s => studentService.update(s.id, { status: 'inactive' } as any)));
    students.value = [];
    window.dispatchEvent(new Event('studentsUpdated'));
    showDeleteAllDialog.value = false;
    showFinalDeleteConfirm.value = false;
    alert('All students deleted successfully');
  } catch (e) {
    alert('Failed to delete all students');
  }
};

const handleImport = (e: Event) => {
  const target = e.target as HTMLInputElement;
  const file = target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async (event) => {
    try {
      const data = new Uint8Array(event.target?.result as ArrayBuffer);
      const workbook = XLSX.read(data, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        alert('File contains no sheets');
        return;
      }
      const worksheet = workbook.Sheets[firstSheetName];
      const rawRows: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
      
      if (!rawRows || rawRows.length < 2) {
        alert('File is empty or missing data rows');
        return;
      }

      const headers = (rawRows[0] || []).map((h: any) => String(h || '').trim().toLowerCase());
      
      const nameIdx = headers.findIndex(h => h.includes('name') && !h.includes('full'));
      const fullNameIdx = headers.findIndex(h => h.includes('full') && h.includes('name'));
      const emailIdx = headers.findIndex(h => h.includes('email'));
      const gradeLevelIdx = headers.findIndex(h => h.includes('grade') || h.includes('year'));
      const sectionIdx = headers.findIndex(h => h.includes('section') && !h.includes('previous') && !h.includes('prev'));
      const previousSectionIdx = headers.findIndex(h => h.includes('prev'));

      const actualNameIdx = fullNameIdx !== -1 ? fullNameIdx : nameIdx;

      if (actualNameIdx === -1 || emailIdx === -1 || gradeLevelIdx === -1 || sectionIdx === -1) {
        alert('File must have ALL required columns: Full Name, Email, Grade Level, Section');
        return;
      }

      const importedStudents: Student[] = [];
      let currentId = parseInt(generateNextStudentId());
      let skippedRows = 0;
      
      for (let i = 1; i < rawRows.length; i++) {
        const row = rawRows[i];
        if (!row || row.length === 0) continue;
        const values = row.map((v: any) => String(v ?? '').trim());
        
        if (values[actualNameIdx] && values[emailIdx] && values[gradeLevelIdx] && values[sectionIdx]) {
          const studentId = currentId.toString();
          importedStudents.push({
            id: generateUUID(),
            studentId: studentId,
            fullName: values[actualNameIdx],
            email: values[emailIdx],
            password: studentId,
            gradeLevel: values[gradeLevelIdx],
            section: values[sectionIdx],
            previousSection: previousSectionIdx !== -1 ? values[previousSectionIdx] : '',
            hasVoted: false,
            status: 'active'
          });
          currentId++;
        } else {
          skippedRows++;
        }
      }

      if (importedStudents.length === 0) {
        alert('No valid student records found in the file. All fields are required.');
        return;
      }

      try {
        for (const s of importedStudents) {
          await studentService.create(s as any);
        }
        students.value = [...students.value, ...importedStudents as any[]];
        window.dispatchEvent(new Event('studentsUpdated'));
        if (skippedRows > 0) {
          alert(`Imported ${importedStudents.length} students. Skipped ${skippedRows} incomplete rows. Sending emails in background...`);
        } else {
          alert(`Imported ${importedStudents.length} students with auto-generated IDs. Sending emails in background...`);
        }

        // Background loop for email dispatch to avoid freezing the UI with a synchronous loop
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
        
      } catch (e) {
        alert('Failed to save imported students to database.');
      }
    } catch (error) {
      alert('Failed to import file');
      console.error(error);
    }
  };
  reader.readAsArrayBuffer(file);
  target.value = '';
};

const exportSections = computed(() => {
  if (!exportGrade.value) return [];
  return [...new Set(students.value.filter(s => s.gradeLevel === exportGrade.value).map(s => s.section || ''))].filter(Boolean).sort();
});

const handleExport = () => {
  showExportFilter.value = false;
  let toExport = students.value;
  if (exportGrade.value) toExport = toExport.filter(s => s.gradeLevel === exportGrade.value);
  if (exportSection.value) toExport = toExport.filter(s => s.section === exportSection.value);
  const label = exportGrade.value
    ? `${exportGrade.value.replace(' ', '_')}${exportSection.value ? '_Sec' + exportSection.value : '_AllSections'}`
    : 'all';
  const csv = [
    'Full Name,Email,Student ID,Grade Level,Section,Previous Section,Has Voted',
    ...toExport.map(s =>
      `"${s.fullName || ''}","${s.email || ''}","${s.studentId || ''}","${s.gradeLevel || ''}","${s.section || ''}","${s.previousSection || ''}","${s.hasVoted ? 'Yes' : 'No'}"`
    )
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `students_${label}_${new Date().toISOString().split('T')[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  alert(`Exported ${toExport.length} student(s)`);
  exportGrade.value = ''; exportSection.value = '';
};

const handleDownloadTemplate = () => {
  const csv = 'Full Name,Email,Grade Level,Section,Previous Section\nJohn Doe,john@school.edu,Grade 11,Citrine,Sardonyx\nJane Smith,jane@school.edu,Grade 10,Jacinth,Beryl';
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'student_template.csv';
  a.click();
  URL.revokeObjectURL(url);
  alert('Template downloaded');
};

const filteredStudents = computed(() => {
  const term = searchTerm.value.toLowerCase();
  return students.value.filter(student =>
    student.fullName.toLowerCase().includes(term) ||
    student.studentId.toLowerCase().includes(term) ||
    student.email.toLowerCase().includes(term)
  );
});

// Grade level order
const GRADE_ORDER = ['Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'];

// Grade filter bar
const selectedGradeFilter = ref<string>('all');

const displayedStudents = computed(() => {
  if (selectedGradeFilter.value === 'all') return filteredStudents.value;
  return filteredStudents.value.filter(s => s.gradeLevel === selectedGradeFilter.value);
});

// Group: { gradeLevel -> { section -> Student[] } }
const groupedStudents = computed(() => {
  const map: Record<string, Record<string, typeof displayedStudents.value>> = {};
  for (const s of displayedStudents.value) {
    const g = s.gradeLevel || 'Unknown Grade';
    const sec = s.section || 'Unknown Section';
    if (!map[g]) map[g] = {};
    if (!map[g][sec]) map[g][sec] = [];
    map[g][sec].push(s);
  }
  const sorted: { grade: string; sections: { name: string; students: typeof displayedStudents.value }[] }[] = [];
  const grades = Object.keys(map).sort((a, b) => {
    const ia = GRADE_ORDER.indexOf(a); const ib = GRADE_ORDER.indexOf(b);
    if (ia === -1 && ib === -1) return a.localeCompare(b);
    if (ia === -1) return 1; if (ib === -1) return -1;
    return ia - ib;
  });
  for (const grade of grades) {
    const gs = (gradeSearchTerms[grade] || '').toLowerCase();
    const sections = Object.keys(map[grade]).sort().map(sec => ({
      name: sec,
      students: gs
        ? map[grade][sec].filter(s =>
            s.fullName.toLowerCase().includes(gs) ||
            s.studentId.toLowerCase().includes(gs)
          )
        : map[grade][sec]
    })).filter(sg => sg.students.length > 0);
    sorted.push({ grade, sections });
  }
  return sorted;
});

const setGradeFilter = (grade: string) => {
  if (selectedGradeFilter.value === grade) {
    selectedGradeFilter.value = 'all';
    expandedGrades.value = new Set();
    expandedSections.value = new Set();
    return;
  }
  selectedGradeFilter.value = grade;
  // Ensure all section dropdowns remain closed until user clicks a section
  expandedSections.value = new Set();
  if (grade !== 'all') {
    expandedGrades.value = new Set([grade]);
  } else {
    expandedGrades.value = new Set();
  }
};

// Track which sections are expanded: key = "grade|section"
const expandedSections = ref<Set<string>>(new Set());
const toggleSection = (key: string) => {
  if (expandedSections.value.has(key)) {
    expandedSections.value.delete(key);
  } else {
    expandedSections.value.add(key);
  }
  // Force reactivity
  expandedSections.value = new Set(expandedSections.value);
};
const isSectionExpanded = (key: string) => expandedSections.value.has(key);

// Expand/collapse all sections in a grade
const expandedGrades = ref<Set<string>>(new Set());
const toggleGrade = (grade: string) => {
  if (expandedGrades.value.has(grade)) {
    expandedGrades.value.delete(grade);
  } else {
    expandedGrades.value.add(grade);
  }
  expandedGrades.value = new Set(expandedGrades.value);
};
const isGradeExpanded = (grade: string) => expandedGrades.value.has(grade);

// Auto-expand all sections in a grade when the user searches within it
const handleGradeSearch = (grade: string, value: string) => {
  gradeSearchTerms[grade] = value;
  if (value) {
    // expand all sections of this grade
    const gradeEntry = groupedStudents.value.find(g => g.grade === grade);
    if (gradeEntry) {
      const newSections = new Set(expandedSections.value);
      gradeEntry.sections.forEach(sec => newSections.add(`${grade}|${sec.name}`));
      expandedSections.value = newSections;
    }
  }
};

// Auto-expand accordions when searching globally
watch(searchTerm, (val) => {
  if (val) {
    expandedGrades.value = new Set(GRADE_ORDER);
    const secs = new Set<string>();
    groupedStudents.value.forEach(g =>
      g.sections.forEach(s => secs.add(`${g.grade}|${s.name}`))
    );
    expandedSections.value = secs;
  }
});

const totalVoters = computed(() => students.value.length);
const votesCast = computed(() => students.value.filter(s => s.hasVoted).length);
const turnoutRate = computed(() => totalVoters.value > 0 ? Math.round((votesCast.value / totalVoters.value) * 100) : 0);
</script>

<template>
  <div class="vm-root">
    <!-- 30% Opacity School Seal Watermark matching LandingPage -->
    <div class="vm-watermark-sticky" aria-hidden="true">
      <div class="vm-watermark-frame">
        <img :src="mmaLogo" alt="" />
      </div>
    </div>

    <div class="vm-inner">
      <!-- Skeleton loading -->
      <template v-if="isLoading">
        <div class="vm-stats-grid">
          <Skeleton v-for="i in 3" :key="i" height="8.5rem" />
        </div>
        <Skeleton height="3.5rem" />
        <Skeleton height="18rem" />
      </template>

      <!-- Main content -->
      <template v-else>
        <!-- ── Stat Cards ── -->
        <section class="vm-stats-grid" aria-label="Voter registration summary">
          <article class="stat-card">
            <div class="stat-top">
              <span class="ico ico--gold" aria-hidden="true"><Users /></span>
              <span class="stat-tag">Roster</span>
            </div>
            <div class="stat-body">
              <span class="stat-label">Registered</span>
              <strong class="stat-value">{{ totalVoters }}</strong>
              <p class="stat-desc">Total enrolled voters</p>
            </div>
          </article>

          <article class="stat-card">
            <div class="stat-top">
              <span class="ico ico--blue" aria-hidden="true"><CheckCircle /></span>
              <span class="stat-tag stat-tag--green">Submitted</span>
            </div>
            <div class="stat-body">
              <span class="stat-label">Voted</span>
              <strong class="stat-value">{{ votesCast }}</strong>
              <p class="stat-desc">Ballots cast</p>
            </div>
          </article>

          <article class="stat-card">
            <div class="stat-top">
              <span class="ico ico--blue" aria-hidden="true"><TrendingUp /></span>
              <span class="stat-tag">{{ turnoutRate }}% rate</span>
            </div>
            <div class="stat-body">
              <span class="stat-label">Turnout</span>
              <strong class="stat-value">{{ turnoutRate }}%</strong>
              <div class="progress-track" role="progressbar" :aria-valuenow="turnoutRate" aria-valuemin="0" aria-valuemax="100" aria-label="Voter participation rate">
                <div class="progress-fill" :style="{ width: `${turnoutRate}%` }"></div>
              </div>
            </div>
          </article>
        </section>

        <!-- ── Student List Surface ── -->
        <section class="vm-card" aria-labelledby="vm-heading">
          <header class="vm-card-head">
            <div class="vm-head-left">
              <span class="ico ico--gold" aria-hidden="true"><Users /></span>
              <div class="min-w-0">
                <h1 id="vm-heading">Student List</h1>
                <p class="vm-sub">All registered students and their voting status</p>
              </div>
            </div>

            <div v-if="isRegistrar" class="vm-head-actions">
              <button
                type="button"
                @click="() => {
                  resetForm();
                  const nextId = generateNextStudentId();
                  formData.studentId = nextId;
                  showAddDialog = true;
                }"
                class="vm-btn vm-btn--brand"
              >
                <Plus aria-hidden="true" />
                <span>Add Student</span>
              </button>

              <label class="vm-file-label">
                <span class="vm-btn vm-btn--ghost">
                  <Upload aria-hidden="true" />
                  <span>Import</span>
                </span>
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  @change="handleImport"
                  class="vm-file-input"
                />
              </label>

              <button
                type="button"
                @click="showExportFilter = true"
                class="vm-btn vm-btn--ghost"
              >
                <FileDown aria-hidden="true" />
                <span>Export</span>
              </button>

              <button
                type="button"
                @click="handleDownloadTemplate"
                class="vm-btn vm-btn--ghost"
              >
                <Download aria-hidden="true" />
                <span>Template</span>
              </button>

              <button
                type="button"
                @click="showDeleteAllDialog = true"
                :disabled="students.length === 0"
                class="vm-btn vm-btn--danger-soft"
              >
                <Trash2 aria-hidden="true" />
                <span>Delete All</span>
              </button>
            </div>
          </header>

          <!-- Grade Filter Bar & Global Search -->
          <div class="vm-controls">
            <div class="vm-grade-pills" role="group" aria-label="Filter by grade level">
              <span class="vm-grade-label">Grade:</span>
              <button
                type="button"
                @click="setGradeFilter('all')"
                :class="['vm-grade-pill', { 'vm-grade-pill--active': selectedGradeFilter === 'all' }]"
              >
                All
              </button>
              <button
                v-for="grade in GRADE_ORDER"
                :key="grade"
                type="button"
                @click="setGradeFilter(grade)"
                :class="['vm-grade-pill', { 'vm-grade-pill--active': selectedGradeFilter === grade }]"
              >
                {{ grade }}
              </button>
            </div>

            <div class="vm-search-wrap">
              <Search class="vm-search-ico" aria-hidden="true" />
              <input
                v-model="searchTerm"
                placeholder="Search by name, student ID, or email…"
                class="vm-search-input"
                aria-label="Search students"
              />
            </div>
          </div>

          <!-- Grouped Student List -->
          <div v-if="filteredStudents.length === 0" class="vm-empty">
            <div class="vm-empty-ico" aria-hidden="true">
              <User />
            </div>
            <h3>No Students Found</h3>
            <p>Try adjusting your search query or grade filter.</p>
          </div>

          <div v-else class="vm-grade-list">
            <article v-for="gradeGroup in groupedStudents" :key="gradeGroup.grade" class="vm-grade-card">
              <!-- Grade Level Header -->
              <button
                type="button"
                @click="toggleGrade(gradeGroup.grade)"
                class="vm-grade-head"
              >
                <div class="vm-grade-head-left">
                  <span class="vm-grade-ico" aria-hidden="true"><Users /></span>
                  <div class="min-w-0">
                    <p class="vm-grade-title">{{ gradeGroup.grade }}</p>
                    <p class="vm-grade-sub">
                      {{ gradeGroup.sections.reduce((acc, s) => acc + s.students.length, 0) }} students · {{ gradeGroup.sections.length }} section(s)
                    </p>
                  </div>
                </div>
                <span class="vm-chevron-badge" aria-hidden="true">
                  <ChevronDown :class="['vm-chevron', { 'vm-chevron--rot': isGradeExpanded(gradeGroup.grade) }]" />
                </span>
              </button>

              <!-- Grade Expanded Content -->
              <div
                class="vm-collapse"
                :style="{ gridTemplateRows: isGradeExpanded(gradeGroup.grade) ? '1fr' : '0fr', opacity: isGradeExpanded(gradeGroup.grade) ? 1 : 0 }"
              >
                <div class="vm-collapse-inner">
                  <div class="vm-grade-scroll">
                    <div class="vm-grade-search-bar">
                      <div class="vm-search-wrap">
                        <Search class="vm-search-ico" aria-hidden="true" />
                        <input
                          :value="gradeSearchTerms[gradeGroup.grade]"
                          @input="handleGradeSearch(gradeGroup.grade, ($event.target as HTMLInputElement).value)"
                          :placeholder="`Search in ${gradeGroup.grade}…`"
                          class="vm-search-input vm-search-input--sm"
                        />
                      </div>
                    </div>

                    <!-- Sections under this Grade -->
                    <div class="vm-sections">
                      <div v-for="sectionGroup in gradeGroup.sections" :key="sectionGroup.name" class="vm-section-block">
                        <!-- Section Header -->
                        <button
                          type="button"
                          @click="toggleSection(`${gradeGroup.grade}|${sectionGroup.name}`)"
                          class="vm-sec-head"
                        >
                          <div class="vm-sec-left">
                            <span class="vm-sec-ico" aria-hidden="true"><Users /></span>
                            <div class="min-w-0">
                              <p class="vm-sec-title">Section {{ sectionGroup.name }}</p>
                              <p class="vm-sec-sub">
                                <span v-if="getAdviser(sectionGroup.students[0])" class="vm-adviser-name">
                                  Adviser: {{ getAdviser(sectionGroup.students[0])?.fullName }} ·
                                </span>
                                <span v-else class="vm-no-adviser">No Adviser · </span>
                                {{ sectionGroup.students.length }} student(s) · {{ sectionGroup.students.filter(s => s.hasVoted).length }} voted
                              </p>
                            </div>
                          </div>

                          <div class="vm-sec-right">
                            <span class="vm-turnout-pill">
                              {{ Math.round((sectionGroup.students.filter(s => s.hasVoted).length / sectionGroup.students.length) * 100) }}%
                              <span class="vm-turnout-word">turnout</span>
                            </span>
                            <ChevronDown
                              :class="['vm-chevron', { 'vm-chevron--rot': isSectionExpanded(`${gradeGroup.grade}|${sectionGroup.name}`) }]"
                              aria-hidden="true"
                            />
                          </div>
                        </button>

                        <!-- Student Table / Cards -->
                        <div
                          class="vm-collapse"
                          :style="{ gridTemplateRows: isSectionExpanded(`${gradeGroup.grade}|${sectionGroup.name}`) ? '1fr' : '0fr', opacity: isSectionExpanded(`${gradeGroup.grade}|${sectionGroup.name}`) ? 1 : 0 }"
                        >
                          <div class="vm-collapse-inner">
                            <div v-if="isSectionExpanded(`${gradeGroup.grade}|${sectionGroup.name}`)">
                              <!-- Desktop Table -->
                              <div class="vm-table-wrap">
                                <table class="vm-table">
                                  <thead>
                                    <tr>
                                      <th scope="col">Student ID</th>
                                      <th scope="col">Full Name</th>
                                      <th scope="col">Email</th>
                                      <th scope="col" class="th-center">Voting Status</th>
                                      <th scope="col" class="th-center">Actions</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    <tr v-for="student in sectionGroup.students" :key="student.id">
                                      <td>
                                        <span class="vm-id-pill">{{ student.studentId }}</span>
                                      </td>
                                      <td>
                                        <span class="vm-stu-name">{{ student.fullName }}</span>
                                      </td>
                                      <td>
                                        <span class="vm-stu-email">{{ student.email }}</span>
                                      </td>
                                      <td class="td-center">
                                        <span v-if="student.hasVoted" class="vm-vote-pill vm-vote-pill--yes">
                                          <Check aria-hidden="true" /> Voted
                                        </span>
                                        <span v-else class="vm-vote-pill vm-vote-pill--no">Not Voted</span>
                                      </td>
                                      <td class="td-center">
                                        <div class="vm-row-actions">
                                          <button
                                            type="button"
                                            @click="viewingStudent = student"
                                            class="vm-icon-btn vm-icon-btn--view"
                                            title="View"
                                            aria-label="View student details"
                                          >
                                            <Eye aria-hidden="true" />
                                          </button>
                                          <template v-if="canEdit">
                                            <button
                                              type="button"
                                              @click="openEditDialog(student)"
                                              class="vm-icon-btn vm-icon-btn--edit"
                                              title="Edit"
                                              aria-label="Edit student"
                                            >
                                              <Edit aria-hidden="true" />
                                            </button>
                                            <button
                                              type="button"
                                              @click="handleDeleteStudent(student.id)"
                                              class="vm-icon-btn vm-icon-btn--del"
                                              title="Delete"
                                              aria-label="Delete student"
                                            >
                                              <Trash2 aria-hidden="true" />
                                            </button>
                                          </template>
                                        </div>
                                      </td>
                                    </tr>
                                  </tbody>
                                </table>
                              </div>

                              <!-- Mobile Cards -->
                              <div class="vm-mobile-list">
                                <div v-for="student in sectionGroup.students" :key="student.id" class="vm-mobile-card">
                                  <div class="vm-mobile-main">
                                    <div class="vm-mobile-top">
                                      <span class="vm-stu-name">{{ student.fullName }}</span>
                                      <span class="vm-id-pill">{{ student.studentId }}</span>
                                    </div>
                                    <p class="vm-stu-email">{{ student.email }}</p>
                                    <div class="vm-mobile-status">
                                      <span v-if="student.hasVoted" class="vm-vote-pill vm-vote-pill--yes">
                                        <Check aria-hidden="true" /> Voted
                                      </span>
                                      <span v-else class="vm-vote-pill vm-vote-pill--no">Not Voted</span>
                                    </div>
                                  </div>
                                  <div class="vm-mobile-actions">
                                    <button
                                      type="button"
                                      @click="viewingStudent = student"
                                      class="vm-icon-btn vm-icon-btn--view"
                                      title="View"
                                      aria-label="View student details"
                                    >
                                      <Eye aria-hidden="true" />
                                    </button>
                                    <template v-if="canEdit">
                                      <button
                                        type="button"
                                        @click="openEditDialog(student)"
                                        class="vm-icon-btn vm-icon-btn--edit"
                                        title="Edit"
                                        aria-label="Edit student"
                                      >
                                        <Edit aria-hidden="true" />
                                      </button>
                                      <button
                                        type="button"
                                        @click="handleDeleteStudent(student.id)"
                                        class="vm-icon-btn vm-icon-btn--del"
                                        title="Delete"
                                        aria-label="Delete student"
                                      >
                                        <Trash2 aria-hidden="true" />
                                      </button>
                                    </template>
                                  </div>
                                </div>
                              </div>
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
        </section>
      </template>
    </div>

    <!-- ── View Student Modal ─────────────────────────── -->
    <BaseModal :open="!!viewingStudent" @update:open="!$event && (viewingStudent = null)" maxWidth="2xl">
      <template v-if="viewingStudent">
        <div class="vm-modal-head">
          <div class="vm-modal-head-left">
            <span class="vm-modal-head-ico" aria-hidden="true"><User /></span>
            <div>
              <h2>{{ viewingStudent.fullName }}</h2>
              <p>Student ID: {{ viewingStudent.studentId }}</p>
            </div>
          </div>
          <button type="button" @click="viewingStudent = null" aria-label="Close modal" class="vm-modal-close">
            <X aria-hidden="true" />
          </button>
        </div>

        <div class="vm-modal-body">
          <!-- Adviser info -->
          <div class="vm-adviser-box">
            <p class="vm-adviser-label">
              <Users aria-hidden="true" /> Class Adviser / Teacher
            </p>
            <template v-if="getAdviser(viewingStudent)">
              <p class="vm-adviser-fullname">{{ getAdviser(viewingStudent)!.fullName }}</p>
              <p class="vm-adviser-email">{{ getAdviser(viewingStudent)!.email }}</p>
              <p class="vm-adviser-section">{{ viewingStudent.gradeLevel }} — Section {{ viewingStudent.currentSection || viewingStudent.section }}</p>
            </template>
            <p v-else class="vm-adviser-none">No adviser assigned for this grade/section yet.</p>
          </div>

          <!-- Personal info -->
          <div class="vm-info-grid">
            <div
              v-for="(item, i) in [
                { label: 'Grade Level', value: viewingStudent.gradeLevel },
                { label: 'Section', value: viewingStudent.section },
                { label: 'Email', value: viewingStudent.email },
                { label: 'Voting Status', value: viewingStudent.hasVoted ? 'Voted' : 'Not Voted' },
              ]"
              :key="i"
              class="vm-info-cell"
            >
              <span class="vm-info-k">{{ item.label }}</span>
              <b class="vm-info-v">{{ item.value || '—' }}</b>
            </div>
          </div>

          <!-- Action buttons -->
          <div class="vm-modal-actions">
            <button
              v-if="canEdit"
              type="button"
              @click="() => { openEditDialog(viewingStudent!); viewingStudent = null; }"
              class="vm-modal-btn vm-modal-btn--brand"
            >
              <Edit aria-hidden="true" />
              <span>Edit Student</span>
            </button>
            <button
              type="button"
              @click="viewingStudent = null"
              class="vm-modal-btn vm-modal-btn--ghost"
            >
              <X aria-hidden="true" />
              <span>Close</span>
            </button>
          </div>
        </div>
      </template>
    </BaseModal>

    <!-- ── Export Filter Modal ────────────────────────── -->
    <BaseModal v-model:open="showExportFilter" contentClass="w-80">
      <div class="vm-modal-head vm-modal-head--compact">
        <h3>Export Options</h3>
        <button type="button" @click="showExportFilter = false" aria-label="Close modal" class="vm-modal-close">
          <X aria-hidden="true" />
        </button>
      </div>
      <div class="vm-export-body">
        <div>
          <label class="vm-field-lbl">Grade Level</label>
          <BaseSelect
            v-model="exportGrade"
            :options="[{ value: '', label: 'All Grades' }, ...['Grade 7','Grade 8','Grade 9','Grade 10','Grade 11','Grade 12'].map(g => ({ value: g, label: g }))]"
            className="py-1.5"
            @change="exportSection = ''"
          />
        </div>
        <div>
          <label class="vm-field-lbl">Section</label>
          <BaseSelect
            v-model="exportSection"
            :disabled="!exportGrade"
            :options="[{ value: '', label: 'All Sections' }, ...exportSections.map(s => ({ value: s, label: 'Section ' + s }))]"
            className="py-1.5"
          />
        </div>
        <p class="vm-export-count">
          <b>{{ exportGrade ? (exportSection ? `Section ${exportSection}` : exportGrade) : 'All' }}</b>
          · {{ (exportGrade ? students.filter(s => s.gradeLevel === exportGrade && (!exportSection || s.section === exportSection)) : students).length }} records
        </p>
        <div class="vm-modal-actions">
          <button type="button" @click="handleExport" class="vm-modal-btn vm-modal-btn--brand">
            <FileDown aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button type="button" @click="showExportFilter = false" class="vm-modal-btn vm-modal-btn--ghost">
            Cancel
          </button>
        </div>
      </div>
    </BaseModal>

    <!-- Add/Edit Student Dialog -->
    <Dialog :open="showAddDialog" @update:open="showAddDialog = $event">
      <DialogContent class="w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle class="text-[#1d4ed8]">
            {{ editingStudent ? 'Edit Student' : 'Add New Student' }}
          </DialogTitle>
          <DialogDescription>
            {{ editingStudent ? 'Update student information' : 'Enter student details to register them as a voter' }}
          </DialogDescription>
        </DialogHeader>

        <div class="space-y-4">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label for="studentId" class="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">Student ID *</label>
              <input
                id="studentId"
                v-model="formData.studentId"
                placeholder="11112"
                class="flex h-10 w-full rounded-lg border border-slate-300 focus:border-[#003399] bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
            <div>
              <label for="name" class="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">Full Name *</label>
              <input
                id="name"
                v-model="formData.name"
                placeholder="John Doe"
                class="flex h-10 w-full rounded-lg border border-slate-300 focus:border-[#003399] bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
          </div>

          <div>
            <label for="email" class="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">Email *</label>
            <input
              id="email"
              type="email"
              v-model="formData.email"
              placeholder="john@school.edu"
              class="flex h-10 w-full rounded-lg border border-slate-300 focus:border-[#003399] bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label for="gradeLevel" class="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 mb-1.5 block">Grade Level *</label>
              <BaseSelect
                v-model="formData.gradeLevel"
                :options="['Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12']"
                placeholder="Select Grade Level"
                className="py-2"
              />
            </div>
            <div>
              <label for="section" class="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 mb-1.5 block">Section *</label>
              <BaseSelect
                v-model="formData.section"
                :disabled="!formData.gradeLevel"
                :options="GRADE_SECTIONS[formData.gradeLevel] || []"
                placeholder="Select Section"
                className="py-2"
              />
            </div>
            <div>
              <label for="previousSection" class="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 mb-1.5 block">
                Previous Section <span v-if="formData.gradeLevel !== 'Grade 7'">*</span>
              </label>
              <BaseSelect
                v-model="formData.previousSection"
                :disabled="formData.gradeLevel === 'Grade 7' || !formData.gradeLevel"
                :options="GRADE_SECTIONS[getPreviousGrade(formData.gradeLevel)] || []"
                placeholder="Select Previous Section"
                className="py-2"
              />
              <p v-if="formData.gradeLevel === 'Grade 7'" class="text-gray-500 text-xs mt-1">Not required for Grade 7</p>
            </div>
          </div>
        </div>

        <div class="flex justify-end gap-2 mt-4">
          <button
            type="button"
            @click="() => {
              showAddDialog = false;
              resetForm();
            }"
            class="vm-modal-btn vm-modal-btn--ghost"
          >
            Cancel
          </button>
          <button
            type="button"
            @click="editingStudent ? handleEditStudent() : handleAddStudent()"
            class="vm-modal-btn vm-modal-btn--brand"
          >
            {{ editingStudent ? 'Update Student' : 'Add Student' }}
          </button>
        </div>
      </DialogContent>
    </Dialog>

    <!-- First Delete All Warning Dialog -->
    <Dialog :open="showDeleteAllDialog" @update:open="showDeleteAllDialog = $event">
      <DialogContent class="max-w-md">
        <DialogHeader>
          <DialogTitle class="flex items-center gap-2 text-red-600">
            <AlertTriangle class="w-6 h-6" />
            Delete All Students?
          </DialogTitle>
          <DialogDescription>
            This is a critical action that cannot be undone.
          </DialogDescription>
        </DialogHeader>

        <div class="space-y-4 py-4">
          <div class="bg-red-50 border border-red-200 rounded-xl p-4">
            <p class="text-red-800 font-semibold mb-2">Warning: Critical Action</p>
            <p class="text-red-700 text-sm">
              You are about to delete <strong>all {{ students.length }} students</strong> from the system. This action will:
            </p>
            <ul class="list-disc list-inside text-red-700 text-sm mt-2 space-y-1">
              <li>Remove all student records</li>
              <li>Delete all associated voting data</li>
              <li>Cannot be undone</li>
            </ul>
          </div>
          <p class="text-gray-700 text-sm">
            Are you absolutely sure you want to continue?
          </p>
        </div>

        <div class="flex justify-end gap-2 mt-4">
          <button
            type="button"
            @click="showDeleteAllDialog = false"
            class="vm-modal-btn vm-modal-btn--ghost"
          >
            Cancel
          </button>
          <button
            type="button"
            @click="() => {
              showDeleteAllDialog = false;
              showFinalDeleteConfirm = true;
            }"
            class="vm-modal-btn vm-modal-btn--danger"
          >
            Continue
          </button>
        </div>
      </DialogContent>
    </Dialog>

    <!-- Final Confirmation Dialog -->
    <Dialog :open="showFinalDeleteConfirm" @update:open="showFinalDeleteConfirm = $event">
      <DialogContent class="max-w-md">
        <DialogHeader>
          <DialogTitle class="flex items-center gap-2 text-red-600">
            <AlertTriangle class="w-6 h-6" />
            Final Confirmation Required
          </DialogTitle>
          <DialogDescription>
            Last chance to cancel this permanent action.
          </DialogDescription>
        </DialogHeader>

        <div class="space-y-4 py-4">
          <div class="bg-red-50 border border-red-200 rounded-xl p-4">
            <p class="text-red-900 font-bold text-center text-base mb-1">
              LAST CHANCE TO CANCEL
            </p>
            <p class="text-red-800 text-center text-sm">
              This will permanently delete <strong>all {{ students.length }} students</strong>
            </p>
          </div>

          <div class="bg-amber-50 border border-amber-200 rounded-xl p-3.5">
            <p class="text-amber-900 font-semibold text-xs">
              Tip: Consider exporting your data first before deleting.
            </p>
          </div>

          <p class="text-gray-700 font-semibold text-center text-sm">
            Click "Delete All Students" to proceed or "Cancel" to go back.
          </p>
        </div>

        <div class="flex justify-end gap-2 mt-4">
          <button
            type="button"
            @click="() => {
              showFinalDeleteConfirm = false;
              showDeleteAllDialog = false;
            }"
            class="vm-modal-btn vm-modal-btn--ghost"
          >
            Cancel
          </button>
          <button
            type="button"
            @click="handleDeleteAllStudents"
            class="vm-modal-btn vm-modal-btn--danger"
          >
            <Trash2 aria-hidden="true" />
            <span>Delete All Students</span>
          </button>
        </div>
      </DialogContent>
    </Dialog>
  </div>
</template>

<style scoped>
.vm-root {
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

.vm-watermark-sticky {
  position: sticky;
  top: 0;
  height: 0;
  z-index: 0;
  pointer-events: none;
  overflow: visible;
}

.vm-watermark-frame {
  height: calc(100vh - 80px);
  display: grid;
  place-items: center;
  overflow: hidden;
}

.vm-watermark-frame img {
  width: min(56vw, 460px);
  height: min(56vw, 460px);
  max-width: none;
  object-fit: contain;
  opacity: 0.3;
}

.vm-inner {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: none;
  margin: 0;
  padding: 20px 16px 32px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

/* Stat Cards matching LandingPage / DashboardModule */
.vm-stats-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
}

.stat-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 20px;
  padding: 18px 20px;
  box-shadow: 0 12px 28px rgba(15, 27, 61, 0.05);
  display: flex;
  flex-direction: column;
  gap: 12px;
  transition: transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1), border-color 0.2s ease, box-shadow 0.2s ease;
}

.stat-card:hover {
  transform: translateY(-2px);
  border-color: #b7c8e6;
  box-shadow: 0 16px 34px rgba(29, 78, 216, 0.09);
}

.stat-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.ico {
  width: 44px;
  height: 44px;
  border-radius: 13px;
  display: grid;
  place-items: center;
  flex: none;
}

.ico svg {
  width: 21px;
  height: 21px;
}

.ico--gold {
  background: var(--gold);
  color: #1a1300;
}

.ico--blue {
  background: var(--soft);
  color: var(--brand);
}

.stat-tag {
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--soft);
  color: var(--brand);
  font-size: 0.78rem;
  font-weight: 600;
  white-space: nowrap;
}

.stat-tag--green {
  background: #dcfce7;
  color: #15803d;
}

.stat-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.stat-label {
  font-size: 0.84rem;
  font-weight: 600;
  color: var(--muted);
}

.stat-value {
  font-family: var(--head);
  font-size: 1.95rem;
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  color: var(--fg);
}

.stat-desc {
  margin: 3px 0 0;
  font-size: 0.82rem;
  color: var(--muted);
}

.progress-track {
  margin-top: 8px;
  width: 100%;
  height: 7px;
  border-radius: 999px;
  background: var(--soft);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--brand);
  transition: width 0.35s cubic-bezier(0.2, 0.8, 0.2, 1);
}

/* Main Card */
.vm-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 22px;
  box-shadow: 0 14px 32px rgba(15, 27, 61, 0.05);
  overflow: hidden;
}

.vm-card-head {
  padding: 18px 22px;
  background: var(--soft);
  border-bottom: 1px solid var(--line);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px 20px;
}

.vm-head-left {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}

.vm-card-head h1 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--fg);
}

.vm-sub {
  margin: 3px 0 0;
  font-size: 0.84rem;
  color: var(--muted);
}

.vm-head-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.vm-file-label {
  cursor: pointer;
}

.vm-file-input {
  display: none;
}

.vm-btn {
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

.vm-btn svg {
  width: 15px;
  height: 15px;
  flex: none;
}

.vm-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.vm-btn--brand {
  background: var(--brand);
  border: 0;
  color: #ffffff;
  box-shadow: 0 6px 16px rgba(29, 78, 216, 0.24);
}

.vm-btn--brand:hover {
  background: var(--brand-h);
  transform: translateY(-1px);
}

.vm-btn--ghost {
  background: #ffffff;
  border: 1.5px solid var(--line);
  color: var(--fg);
}

.vm-btn--ghost:hover {
  border-color: var(--brand);
  color: var(--brand);
}

.vm-btn--danger-soft {
  background: #fef2f2;
  border: 1.5px solid #fecaca;
  color: #dc2626;
}

.vm-btn--danger-soft:hover:not(:disabled) {
  background: #dc2626;
  border-color: #dc2626;
  color: #ffffff;
}

/* Controls: Grade Pills + Search */
.vm-controls {
  padding: 16px 22px;
  border-bottom: 1px solid #e7edf7;
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: #ffffff;
}

.vm-grade-pills {
  display: flex;
  align-items: center;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 2px;
}

.vm-grade-label {
  font-size: 0.78rem;
  font-weight: 700;
  color: var(--muted);
  margin-right: 4px;
}

.vm-grade-pill {
  padding: 6px 14px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: #ffffff;
  color: var(--muted);
  font-family: var(--body);
  font-size: 0.8rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}

.vm-grade-pill:hover:not(.vm-grade-pill--active) {
  border-color: var(--brand);
  color: var(--brand);
}

.vm-grade-pill--active {
  background: var(--brand);
  border-color: var(--brand);
  color: #ffffff;
  box-shadow: 0 4px 12px rgba(29, 78, 216, 0.22);
}

.vm-search-wrap {
  position: relative;
}

.vm-search-ico {
  position: absolute;
  left: 14px;
  top: 50%;
  transform: translateY(-50%);
  width: 16px;
  height: 16px;
  color: var(--muted);
  pointer-events: none;
}

.vm-search-input {
  width: 100%;
  min-height: 42px;
  padding: 8px 14px 8px 40px;
  border: 1.5px solid var(--line);
  border-radius: 12px;
  background: #f8fafc;
  color: var(--fg);
  font-family: var(--body);
  font-size: 0.9rem;
  outline: none;
  transition: border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;
}

.vm-search-input--sm {
  min-height: 38px;
  font-size: 0.84rem;
}

.vm-search-input::placeholder {
  color: #64748b;
  opacity: 0.85;
}

.vm-search-input:focus {
  border-color: var(--brand);
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
  background: #ffffff;
}

/* Empty State */
.vm-empty {
  padding: 56px 24px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.vm-empty-ico {
  width: 56px;
  height: 56px;
  border-radius: 16px;
  background: var(--soft);
  color: var(--brand);
  display: grid;
  place-items: center;
  margin-bottom: 6px;
}

.vm-empty-ico svg {
  width: 26px;
  height: 26px;
}

.vm-empty h3 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--fg);
}

.vm-empty p {
  margin: 0;
  font-size: 0.86rem;
  color: var(--muted);
}

/* Grade Accordion Cards */
.vm-grade-list {
  padding: 18px 22px 22px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: rgba(238, 244, 255, 0.26);
}

.vm-grade-card {
  background: #ffffff;
  border: 1px solid var(--line);
  border-radius: 18px;
  overflow: hidden;
  transition: border-color 0.18s ease, box-shadow 0.18s ease;
}

.vm-grade-card:hover {
  border-color: #b7c8e6;
  box-shadow: 0 10px 24px rgba(29, 78, 216, 0.06);
}

.vm-grade-head {
  width: 100%;
  padding: 14px 18px;
  border: 0;
  background: #ffffff;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.16s ease;
}

.vm-grade-head:hover {
  background: rgba(238, 244, 255, 0.55);
}

.vm-grade-head-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  flex: 1;
}

.vm-grade-ico {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  background: var(--soft);
  color: var(--brand);
  display: grid;
  place-items: center;
  flex: none;
}

.vm-grade-ico svg {
  width: 18px;
  height: 18px;
}

.vm-grade-title {
  margin: 0;
  font-family: var(--head);
  font-size: 1.02rem;
  font-weight: 700;
  color: var(--fg);
  line-height: 1.25;
}

.vm-grade-sub {
  margin: 2px 0 0;
  font-size: 0.8rem;
  color: var(--muted);
}

.vm-chevron-badge {
  width: 32px;
  height: 32px;
  border-radius: 999px;
  background: var(--soft);
  color: var(--brand);
  display: grid;
  place-items: center;
  flex: none;
}

.vm-chevron {
  width: 16px;
  height: 16px;
  transition: transform 0.25s ease;
}

.vm-chevron--rot {
  transform: rotate(180deg);
}

.vm-collapse {
  display: grid;
  transition: grid-template-rows 0.36s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.28s ease;
}

.vm-collapse-inner {
  overflow: hidden;
  min-height: 0;
  min-width: 0;
}

.vm-grade-scroll {
  max-height: 60vh;
  overflow-y: auto;
  border-top: 1px solid #e7edf7;
}

.vm-grade-search-bar {
  padding: 12px 18px;
  background: #f8fafc;
  border-bottom: 1px solid #e7edf7;
}

.vm-sections {
  display: flex;
  flex-direction: column;
}

.vm-section-block {
  border-bottom: 1px solid #e7edf7;
}

.vm-section-block:last-child {
  border-bottom: 0;
}

.vm-sec-head {
  width: 100%;
  padding: 12px 18px;
  border: 0;
  background: rgba(238, 244, 255, 0.62);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.16s ease;
}

.vm-sec-head:hover {
  background: var(--soft);
}

.vm-sec-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}

.vm-sec-ico {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  background: #ffffff;
  border: 1px solid var(--line);
  color: var(--brand);
  display: grid;
  place-items: center;
  flex: none;
}

.vm-sec-ico svg {
  width: 14px;
  height: 14px;
}

.vm-sec-title {
  margin: 0;
  font-family: var(--head);
  font-size: 0.92rem;
  font-weight: 700;
  color: var(--brand);
  line-height: 1.25;
}

.vm-sec-sub {
  margin: 2px 0 0;
  font-size: 0.76rem;
  color: var(--muted);
}

.vm-adviser-name {
  font-weight: 600;
  color: var(--fg);
}

.vm-no-adviser {
  font-style: italic;
}

.vm-sec-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
}

.vm-turnout-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid var(--line);
  color: var(--brand);
  font-size: 0.74rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.vm-turnout-word {
  display: none;
}

/* Desktop Table */
.vm-table-wrap {
  display: none;
  overflow-x: auto;
  background: #ffffff;
}

.vm-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

.vm-table thead tr {
  background: #f8fafc;
  border-top: 1px solid #e7edf7;
  border-bottom: 1px solid var(--line);
}

.vm-table th {
  padding: 10px 16px;
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
  white-space: nowrap;
}

.th-center,
.td-center {
  text-align: center;
}

.vm-table tbody tr {
  border-bottom: 1px solid #e7edf7;
  transition: background-color 0.14s ease;
}

.vm-table tbody tr:last-child {
  border-bottom: 0;
}

.vm-table tbody tr:hover {
  background: rgba(238, 244, 255, 0.45);
}

.vm-table td {
  padding: 12px 16px;
  vertical-align: middle;
}

.vm-id-pill {
  display: inline-block;
  padding: 3px 9px;
  border-radius: 8px;
  background: var(--soft);
  border: 1px solid var(--line);
  color: var(--brand);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.76rem;
  font-weight: 700;
  flex: none;
}

.vm-stu-name {
  font-weight: 600;
  font-size: 0.88rem;
  color: var(--fg);
}

.vm-stu-email {
  margin: 0;
  font-size: 0.82rem;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vm-vote-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 0.74rem;
  font-weight: 700;
  white-space: nowrap;
}

.vm-vote-pill svg {
  width: 12px;
  height: 12px;
  flex: none;
}

.vm-vote-pill--yes {
  background: #dcfce7;
  border: 1px solid #bbf7d0;
  color: #15803d;
}

.vm-vote-pill--no {
  background: #f8fafc;
  border: 1px solid var(--line);
  color: var(--muted);
  font-weight: 500;
}

.vm-row-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.vm-icon-btn {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.vm-icon-btn svg {
  width: 15px;
  height: 15px;
}

.vm-icon-btn--view {
  background: var(--soft);
  border: 1px solid #c7d9f8;
  color: var(--brand);
}

.vm-icon-btn--view:hover {
  background: var(--brand);
  border-color: var(--brand);
  color: #ffffff;
}

.vm-icon-btn--edit {
  background: #f8fafc;
  border: 1px solid var(--line);
  color: var(--fg);
}

.vm-icon-btn--edit:hover {
  background: var(--brand);
  border-color: var(--brand);
  color: #ffffff;
}

.vm-icon-btn--del {
  background: #fef2f2;
  border: 1px solid #fecaca;
  color: #dc2626;
}

.vm-icon-btn--del:hover {
  background: #dc2626;
  border-color: #dc2626;
  color: #ffffff;
}

/* Mobile Card List */
.vm-mobile-list {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: #ffffff;
}

.vm-mobile-card {
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 12px 14px;
  background: #ffffff;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.vm-mobile-main {
  flex: 1;
  min-width: 0;
}

.vm-mobile-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.vm-mobile-top .vm-stu-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vm-mobile-status {
  margin-top: 8px;
}

.vm-mobile-actions {
  display: flex;
  gap: 6px;
  flex: none;
}

@media (min-width: 640px) {
  .vm-inner {
    padding: 22px 24px 36px;
  }
  .vm-stats-grid {
    grid-template-columns: repeat(3, 1fr);
    gap: 18px;
  }
  .vm-turnout-word {
    display: inline;
  }
  .vm-table-wrap {
    display: block;
  }
  .vm-mobile-list {
    display: none;
  }
}

@media (min-width: 960px) {
  .vm-inner {
    padding: 24px 28px 40px;
  }
  .vm-stats-grid {
    gap: 20px;
  }
}
</style>

<style>
/* View Student & Export Modals (rendered inside BaseModal Teleport) */
.vm-modal-head {
  background: #1d4ed8;
  color: #ffffff;
  padding: 18px 24px;
  border-bottom: 3px solid #f5b700;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
}

.vm-modal-head--compact {
  padding: 14px 20px;
}

.vm-modal-head-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.vm-modal-head-ico {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: #f5b700;
  color: #1a1300;
  display: grid;
  place-items: center;
  flex: none;
}

.vm-modal-head-ico svg {
  width: 20px;
  height: 20px;
}

.vm-modal-head h2,
.vm-modal-head h3 {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-weight: 700;
  color: #ffffff;
  line-height: 1.2;
}

.vm-modal-head h2 {
  font-size: 1.125rem;
}

.vm-modal-head h3 {
  font-size: 0.96rem;
}

.vm-modal-head p {
  margin: 2px 0 0;
  font-size: 0.78rem;
  color: #dbeafe;
}

.vm-modal-close {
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

.vm-modal-close:hover {
  background: rgba(255, 255, 255, 0.16);
}

.vm-modal-close svg {
  width: 18px;
  height: 18px;
}

.vm-modal-body {
  padding: 22px 24px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  color: #0f1b3d;
}

.vm-adviser-box {
  background: #eef4ff;
  border: 1px solid #d5deee;
  border-radius: 16px;
  padding: 16px;
}

.vm-adviser-label {
  margin: 0 0 8px;
  font-size: 0.74rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #1d4ed8;
  display: flex;
  align-items: center;
  gap: 6px;
}

.vm-adviser-label svg {
  width: 14px;
  height: 14px;
}

.vm-adviser-fullname {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1rem;
  font-weight: 700;
  color: #0f1b3d;
}

.vm-adviser-email {
  margin: 2px 0 0;
  font-size: 0.84rem;
  color: #475569;
}

.vm-adviser-section {
  margin: 6px 0 0;
  font-size: 0.76rem;
  color: #475569;
}

.vm-adviser-none {
  margin: 0;
  font-size: 0.86rem;
  color: #475569;
  font-style: italic;
}

.vm-info-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
}

@media (min-width: 480px) {
  .vm-info-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

.vm-info-cell {
  background: #f8fafc;
  border: 1px solid #d5deee;
  border-radius: 14px;
  padding: 12px 14px;
}

.vm-info-k {
  display: block;
  font-size: 0.72rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #475569;
  margin-bottom: 3px;
}

.vm-info-v {
  display: block;
  font-size: 0.88rem;
  font-weight: 600;
  color: #0f1b3d;
  word-break: break-all;
}

.vm-export-body {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  color: #0f1b3d;
}

.vm-field-lbl {
  display: block;
  font-size: 0.76rem;
  font-weight: 600;
  color: #475569;
  margin-bottom: 4px;
}

.vm-export-count {
  margin: 0;
  font-size: 0.78rem;
  color: #475569;
}

.vm-modal-actions {
  display: flex;
  gap: 10px;
  padding-top: 4px;
}

.vm-modal-btn {
  flex: 1;
  min-height: 42px;
  padding: 0 18px;
  border-radius: 999px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.86rem;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
  transition: background-color 0.16s ease;
}

.vm-modal-btn svg {
  width: 15px;
  height: 15px;
  flex: none;
}

.vm-modal-btn--brand {
  background: #1d4ed8;
  color: #ffffff;
  border: 0;
}

.vm-modal-btn--brand:hover {
  background: #1741b8;
}

.vm-modal-btn--ghost {
  background: #ffffff;
  color: #0f1b3d;
  border: 1.5px solid #d5deee;
}

.vm-modal-btn--ghost:hover {
  background: #eef4ff;
}

.vm-modal-btn--danger {
  background: #dc2626;
  color: #ffffff;
  border: 0;
}

.vm-modal-btn--danger:hover {
  background: #b91c1c;
}
</style>
