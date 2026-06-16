<script setup lang="ts">
import { ref, reactive, onMounted, onUnmounted, computed, watch } from 'vue';
import { Plus, Upload, Download, FileDown, Trash2, Edit, Eye, Search, FileSpreadsheet, CheckCircle, AlertTriangle, User, Users, Info, Check, X, ChevronDown } from 'lucide-vue-next';
import { studentService } from '../services/studentService';
import { recommendationService } from '../services/recommendationService';
import { partyService } from '../services/partyService';
import { candidateService } from '../services/candidateService';
import { incidentService } from '../services/incidentService';
import { emailService } from '../services/emailService';
import Skeleton from './ui/skeleton.vue';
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

const isPrincipal = computed(() => props.userRole === 'principal');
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

    // Delete recommendations
    try { await recommendationService.deleteByTeacher(''); } catch (_) {}
    const recs = await recommendationService.getByStudent(studentToDelete.studentId);
    for (const r of recs) await recommendationService.delete(r.id);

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
      const text = event.target?.result as string;
      const lines = text.split('\n').filter(line => line.trim());
      
      if (lines.length < 2) {
        alert('Invalid file format');
        return;
      }

      const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
      
      const nameIdx = headers.findIndex(h => h.includes('name') && !h.includes('full'));
      const fullNameIdx = headers.findIndex(h => h.includes('full') && h.includes('name'));
      const emailIdx = headers.findIndex(h => h.includes('email'));
      const ageIdx = headers.findIndex(h => h.includes('age'));
      const gradeLevelIdx = headers.findIndex(h => h.includes('grade') || h.includes('year'));
      const sectionIdx = headers.findIndex(h => h.includes('section'));
      const contactIdx = headers.findIndex(h => h.includes('contact'));
      const religionIdx = headers.findIndex(h => h.includes('religion'));
      const lrnIdx = headers.findIndex(h => h.includes('lrn'));
      const homeAddressIdx = headers.findIndex(h => h.includes('home') && h.includes('address'));
      const transfereeIdx = headers.findIndex(h => h.includes('transferee'));

      const actualNameIdx = fullNameIdx !== -1 ? fullNameIdx : nameIdx;

      if (actualNameIdx === -1 || emailIdx === -1 || ageIdx === -1 || gradeLevelIdx === -1 || 
          sectionIdx === -1 || contactIdx === -1 || religionIdx === -1 || 
          lrnIdx === -1 || homeAddressIdx === -1 || transfereeIdx === -1) {
        alert('CSV must have ALL required columns: Full Name, Email, Age, Grade Level, Section, Contact No., Religion, LRN, Home Address, Transferee');
        return;
      }

      const importedStudents: Student[] = [];
      let currentId = parseInt(generateNextStudentId());
      let skippedRows = 0;
      
      for (let i = 1; i < lines.length; i++) {
        // Simple CSV parsing that respects quotes could be used here, but split is used in original
        const values = lines[i].split(',').map(v => v.trim());
        
        if (values[actualNameIdx] && values[emailIdx] && values[ageIdx] && values[gradeLevelIdx] && 
            values[sectionIdx] && values[contactIdx] && values[religionIdx] && 
            values[lrnIdx] && values[homeAddressIdx] && values[transfereeIdx]) {
          const studentId = currentId.toString();
          importedStudents.push({
            id: generateUUID(),
            studentId: studentId,
            fullName: values[actualNameIdx],
            email: values[emailIdx],
            password: studentId,
            age: parseInt(values[ageIdx]),
            gradeLevel: values[gradeLevelIdx],
            section: values[sectionIdx],
            contactNumber: values[contactIdx],
            religion: values[religionIdx],
            isBaptized: false,
            lrn: values[lrnIdx],
            homeAddress: values[homeAddressIdx],
            isTransferee: values[transfereeIdx].toLowerCase() === 'yes',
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
  reader.readAsText(file);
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
    'Full Name,Email,Student ID,Age,Grade Level,Section,Contact No.,Religion,LRN,Home Address,Transferee,Has Voted',
    ...toExport.map(s =>
      `"${s.fullName || ''}","${s.email || ''}","${s.studentId || ''}","${s.age || ''}","${s.gradeLevel || ''}","${s.section || ''}","${s.contactNumber || ''}","${s.religion || ''}","${s.lrn || ''}","${s.homeAddress || ''}","${s.isTransferee ? 'Yes' : 'No'}","${s.hasVoted ? 'Yes' : 'No'}"`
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
  const csv = 'Full Name,Email,Age,Grade Level,Section,Contact No.,Religion,LRN,Home Address,Transferee\nJohn Doe,john@school.edu,17,Grade 11,A,+63 912 345 6789,Catholic,123456789012,123 Main St City,No\nJane Smith,jane@school.edu,16,Grade 10,B,+63 923 456 7890,Protestant,987654321098,456 Home St Town,Yes';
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

// Group: { gradeLevel -> { section -> Student[] } }
const groupedStudents = computed(() => {
  const map: Record<string, Record<string, typeof filteredStudents.value>> = {};
  for (const s of filteredStudents.value) {
    const g = s.gradeLevel || 'Unknown Grade';
    const sec = s.section || 'Unknown Section';
    if (!map[g]) map[g] = {};
    if (!map[g][sec]) map[g][sec] = [];
    map[g][sec].push(s);
  }
  const sorted: { grade: string; sections: { name: string; students: typeof filteredStudents.value }[] }[] = [];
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
  <div class="p-8">
    <!-- Skeleton loading -->
    <div v-if="isLoading" class="space-y-6">
      <div class="space-y-2"><Skeleton height="2rem" width="40%" /><Skeleton height="1rem" width="55%" /></div>
      <div class="grid grid-cols-3 gap-4"><Skeleton v-for="i in 3" :key="i" height="6rem" /></div>
      <Skeleton height="3rem" />
      <Skeleton height="4rem" :count="6" />
    </div>
    <!-- Main content -->
    <template v-else>
    <!-- Header -->
    <div class="mb-8">
      <h1 class="text-[#003399] text-3xl font-bold mb-2">Voter Management</h1>
      <p class="text-gray-600">Manage student voter registry and monitor voting status</p>
    </div>

    <!-- Voter Statistics -->
    <div class="mb-8">
      <h3 class="text-[#003399] text-xl font-bold mb-4">Overview</h3>
      
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div class="bg-white border-2 border-[#003399]/20 rounded-xl p-6 shadow-lg">
          <p class="text-gray-600 text-sm mb-2 font-semibold uppercase tracking-wide">Total Registered Voters</p>
          <p class="text-[#003399] text-3xl font-bold">{{ totalVoters }}</p>
        </div>
        <div class="bg-white border-2 border-[#33AA33]/30 rounded-xl p-6 shadow-lg">
          <p class="text-gray-600 text-sm mb-2 font-semibold uppercase tracking-wide">Votes Cast</p>
          <p class="text-[#33AA33] text-3xl font-bold">{{ votesCast }}</p>
        </div>
        <div class="bg-white border-2 border-[#66CCFF]/50 rounded-xl p-6 shadow-lg">
          <p class="text-gray-600 text-sm mb-2 font-semibold uppercase tracking-wide">Turnout Rate</p>
          <p class="text-[#66CCFF] text-3xl font-bold">{{ turnoutRate }}%</p>
        </div>
      </div>
    </div>

    <!-- Voter List -->
    <div class="bg-white border-2 border-[#003399]/20 p-6 shadow-lg rounded-2xl">
      <div class="flex flex-col lg:flex-row lg:items-center justify-between mb-6 gap-4">
        <div>
          <h3 class="text-[#003399] text-xl font-bold mb-1">Voter List</h3>
          <p class="text-gray-600 text-sm">All registered students and their voting status</p>
        </div>
        
        <div v-if="isRegistrar" class="flex flex-wrap gap-2 w-full lg:w-auto">
          <button
            @click="() => {
              resetForm();
              const nextId = generateNextStudentId();
              formData.studentId = nextId;
              showAddDialog = true;
            }"
            class="inline-flex items-center justify-center rounded-md text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none ring-offset-background h-10 py-2 px-4 bg-gradient-to-r from-[#003399] to-[#0044CC] hover:from-[#002266] hover:to-[#003399] text-white font-bold shadow-lg"
          >
            <Plus class="w-4 h-4 mr-2" />
            Add Student
          </button>
          
          <label class="cursor-pointer">
            <span class="inline-flex items-center justify-center rounded-md text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none ring-offset-background h-10 py-2 px-4 bg-gradient-to-r from-[#33AA33] to-[#66CC66] hover:from-[#2a8c2a] hover:to-[#33AA33] text-white font-bold shadow-lg">
              <Upload class="w-4 h-4 mr-2" />
              Import
            </span>
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              @change="handleImport"
              class="hidden"
            />
          </label>
          
          <button
            @click="showExportFilter = true"
            class="inline-flex items-center justify-center rounded-md text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none ring-offset-background h-10 py-2 px-4 bg-white hover:bg-[#F0F8FF] text-[#003399] border-2 border-[#66CCFF] font-bold"
          >
            <FileDown class="w-4 h-4 mr-2" />
            Export
          </button>
          
          <button
            @click="handleDownloadTemplate"
            class="inline-flex items-center justify-center rounded-md text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none ring-offset-background h-10 py-2 px-4 bg-white hover:bg-[#F0F8FF] text-[#003399] border-2 border-[#66CCFF] font-bold"
          >
            <Download class="w-4 h-4 mr-2" />
            Download template
          </button>
          
          <button
            @click="showDeleteAllDialog = true"
            :disabled="students.length === 0"
            class="inline-flex items-center justify-center rounded-md text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none ring-offset-background h-10 py-2 px-4 bg-gradient-to-r from-red-600 to-red-700 hover:from-red-700 hover:to-red-800 text-white font-bold shadow-lg"
          >
            <Trash2 class="w-4 h-4 mr-2" />
            Delete All
          </button>
        </div>
      </div>

      <!-- Search -->
      <div class="mb-6 relative">
        <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
        <input
          v-model="searchTerm"
          placeholder="Search by name, student ID, or email..."
          class="flex h-10 w-full rounded-md bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 pl-10 border-2 border-[#66CCFF] focus:border-[#003399]"
        />
      </div>

      <!-- Grouped Student List -->
      <div v-if="filteredStudents.length === 0" class="text-center py-16 text-gray-400">
        <User class="w-12 h-12 mx-auto mb-3 text-gray-300" />
        <p class="font-medium">No students found</p>
      </div>

      <div v-else class="space-y-4">
        <!-- Grade Level Group -->
        <div v-for="gradeGroup in groupedStudents" :key="gradeGroup.grade" class="border-2 border-[#003399]/20 rounded-2xl overflow-hidden">
          
          <!-- Grade Level Header -->
          <button
            @click="toggleGrade(gradeGroup.grade)"
            class="w-full flex items-center justify-between px-6 py-4 bg-gradient-to-r from-[#003399] to-[#0044CC] text-white hover:from-[#002266] hover:to-[#003399] transition-all"
          >
            <div class="flex items-center gap-3">
              <div class="w-8 h-8 bg-white/20 rounded-lg flex items-center justify-center">
                <Users class="w-4 h-4" />
              </div>
              <div class="text-left">
                <p class="font-bold text-lg">{{ gradeGroup.grade }}</p>
                <p class="text-white/70 text-xs">{{ gradeGroup.sections.reduce((acc, s) => acc + s.students.length, 0) }} students · {{ gradeGroup.sections.length }} section(s)</p>
              </div>
            </div>
            <ChevronDown class="w-5 h-5 transition-transform duration-300" :style="{ transform: isGradeExpanded(gradeGroup.grade) ? 'rotate(180deg)' : 'none' }" />
          </button>

          <!-- Grade Expanded Content -->
          <div class="grid transition-all duration-500 ease-in-out bg-white" :style="{ gridTemplateRows: isGradeExpanded(gradeGroup.grade) ? '1fr' : '0fr', opacity: isGradeExpanded(gradeGroup.grade) ? 1 : 0 }">
            <div class="overflow-hidden min-h-0 min-w-0">
              <div class="max-h-[60vh] overflow-y-auto">
            <div class="px-6 py-3 border-b border-[#66CCFF]/30">
              <div class="relative">
                <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                <input
                  :value="gradeSearchTerms[gradeGroup.grade]"
                  @input="handleGradeSearch(gradeGroup.grade, ($event.target as HTMLInputElement).value)"
                  :placeholder="`Search in ${gradeGroup.grade}...`"
                  class="w-full pl-10 pr-3 py-2 text-sm border-2 border-[#66CCFF]/60 rounded-lg focus:outline-none focus:border-[#003399]"
                />
              </div>
            </div>

            <!-- Sections under this Grade -->
            <div class="divide-y divide-gray-100">
              <div v-for="sectionGroup in gradeGroup.sections" :key="sectionGroup.name">
                
                <!-- Section Header -->
                <button
                  @click="toggleSection(`${gradeGroup.grade}|${sectionGroup.name}`)"
                  class="w-full flex items-center justify-between px-6 py-3 bg-[#F0F8FF] hover:bg-[#E0F0FF] transition-colors"
                >
                  <div class="flex items-center gap-3">
                    <div class="w-7 h-7 bg-[#003399]/10 rounded-lg flex items-center justify-center">
                      <Users class="w-3.5 h-3.5 text-[#003399]" />
                    </div>
                    <div class="text-left">
                      <p class="font-semibold text-[#003399]">Section {{ sectionGroup.name }}</p>
                      <p class="text-gray-500 text-xs">
                        <span v-if="getAdviser(sectionGroup.students[0])" class="font-medium text-[#003399]">Adviser: {{ getAdviser(sectionGroup.students[0])?.fullName }} &middot; </span>
                        <span v-else class="italic">No Adviser &middot; </span>
                        {{ sectionGroup.students.length }} student(s) · {{ sectionGroup.students.filter(s => s.hasVoted).length }} voted
                      </p>
                    </div>
                  </div>
                  <div class="flex items-center gap-3">
                    <span class="text-xs bg-[#003399]/10 text-[#003399] px-2 py-1 rounded-full font-medium">
                      {{ Math.round((sectionGroup.students.filter(s => s.hasVoted).length / sectionGroup.students.length) * 100) }}% turnout
                    </span>
                    <ChevronDown class="w-4 h-4 text-[#003399] transition-transform duration-300" :style="{ transform: isSectionExpanded(`${gradeGroup.grade}|${sectionGroup.name}`) ? 'rotate(180deg)' : 'none' }" />
                  </div>
                </button>

                <!-- Student Table -->
                <div class="grid transition-all duration-500 ease-in-out" :style="{ gridTemplateRows: isSectionExpanded(`${gradeGroup.grade}|${sectionGroup.name}`) ? '1fr' : '0fr', opacity: isSectionExpanded(`${gradeGroup.grade}|${sectionGroup.name}`) ? 1 : 0 }">
                  <div class="overflow-hidden min-h-0 min-w-0">
                    <div class="overflow-x-auto" v-if="isSectionExpanded(`${gradeGroup.grade}|${sectionGroup.name}`)">
                    <table class="w-full">
                    <thead>
                      <tr class="bg-gray-50 border-b border-gray-200">
                        <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Student ID</th>
                        <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Full Name</th>
                        <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Email</th>
                        <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Age</th>
                        <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Gender</th>
                        <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Contact No.</th>
                        <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Religion</th>
                        <th class="text-center py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Baptized</th>
                        <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">LRN</th>
                        <th class="text-center py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Transferee</th>
                        <th class="text-center py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Voting Status</th>
                        <th class="text-center py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr
                        v-for="(student, idx) in sectionGroup.students"
                        :key="student.id"
                        :class="['border-b border-gray-100 hover:bg-[#66CCFF]/10 transition-colors', idx % 2 === 0 ? 'bg-white' : 'bg-gray-50/40']"
                      >
                        <td class="py-3 px-4">
                          <span class="font-semibold text-[#003399] text-sm">{{ student.studentId }}</span>
                        </td>
                        <td class="py-3 px-4">
                          <span class="text-gray-900 text-sm font-medium">{{ student.fullName }}</span>
                        </td>
                        <td class="py-3 px-4">
                          <span class="text-gray-700 text-sm">{{ student.email }}</span>
                        </td>
                        <td class="py-3 px-4">
                          <span class="text-gray-700 text-sm">{{ student.age || '-' }}</span>
                        </td>
                        <td class="py-3 px-4">
                          <span class="text-gray-700 text-sm">{{ student.gender || '-' }}</span>
                        </td>
                        <td class="py-3 px-4">
                          <span class="text-gray-700 text-sm whitespace-nowrap">{{ student.contactNumber || '-' }}</span>
                        </td>
                        <td class="py-3 px-4">
                          <span class="text-gray-700 text-sm">{{ student.religion || '-' }}</span>
                        </td>
                        <td class="py-3 px-4 text-center">
                          <span :class="student.isBaptized ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'" class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium">
                            {{ student.isBaptized ? 'Yes' : 'No' }}
                          </span>
                        </td>
                        <td class="py-3 px-4">
                          <span class="text-gray-700 text-sm font-mono">{{ student.lrn || '-' }}</span>
                        </td>
                        <td class="py-3 px-4 text-center">
                          <span :class="student.isTransferee ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-600'" class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium">
                            {{ student.isTransferee ? 'Transferee' : 'Regular' }}
                          </span>
                        </td>
                        <td class="py-3 px-4 text-center">
                          <div v-if="student.hasVoted" class="inline-flex items-center gap-1.5 bg-green-50 border border-green-300 text-green-700 px-3 py-1 rounded-lg text-xs font-bold">
                            <Check class="w-3 h-3" /> Voted
                          </div>
                          <span v-else class="text-gray-400 text-xs">Not Voted</span>
                        </td>
                        <td class="py-3 px-4">
                          <div class="flex gap-1.5 justify-center">
                            <button @click="viewingStudent = student" class="p-1.5 bg-blue-50 hover:bg-blue-600 text-blue-600 hover:text-white rounded-lg border border-blue-200 hover:border-blue-600 transition-all" title="View">
                              <Eye class="w-4 h-4" />
                            </button>
                            <template v-if="canEdit">
                              <button @click="openEditDialog(student)" class="p-1.5 bg-[#66CCFF]/20 hover:bg-[#66CCFF] text-[#003399] hover:text-white rounded-lg border border-[#66CCFF] transition-all" title="Edit">
                                <Edit class="w-4 h-4" />
                              </button>
                              <button @click="handleDeleteStudent(student.id)" class="p-1.5 bg-red-50 hover:bg-red-600 text-red-600 hover:text-white rounded-lg border border-red-200 hover:border-red-600 transition-all" title="Delete">
                                <Trash2 class="w-4 h-4" />
                              </button>
                            </template>
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                    </div>
                  </div>
                </div>
                <!-- end Student Table -->

              </div>
            </div>
            <!-- end Sections -->

            </div>
            <!-- end max-h scroll container -->
            </div>
          </div>
          <!-- end Grade Expanded Content -->

        </div>
        <!-- end Grade v-for -->

      </div>
    </div>
    </template>

    <!-- Add/Edit Student Dialog -->
    <Dialog :open="showAddDialog" @update:open="showAddDialog = $event">

    <!-- ── View Student Modal ─────────────────────────── -->
    <div v-if="viewingStudent" class="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4" @click.self="viewingStudent = null">
      <div class="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <!-- Header -->
        <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] text-white px-6 py-5 rounded-t-2xl border-b-4 border-[#FFCC33] flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
              <User class="w-5 h-5" />
            </div>
            <div>
              <h2 class="text-lg font-bold">{{ viewingStudent.fullName }}</h2>
              <p class="text-blue-200 text-xs">Student ID: {{ viewingStudent.studentId }}</p>
            </div>
          </div>
          <button @click="viewingStudent = null" class="p-2 hover:bg-white/20 rounded-lg transition-colors">
            <X class="w-5 h-5" />
          </button>
        </div>

        <div class="p-6 space-y-5">
          <!-- Adviser info -->
          <div class="bg-gradient-to-r from-[#003399]/5 to-[#66CCFF]/10 border-2 border-[#66CCFF]/40 rounded-xl p-4">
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

          <!-- Personal info -->
          <div class="grid grid-cols-2 gap-4">
            <div v-for="(item, i) in [
              { label: 'Grade Level', value: viewingStudent.gradeLevel },
              { label: 'Section', value: viewingStudent.section },
              { label: 'Age', value: viewingStudent.age },
              { label: 'Gender', value: viewingStudent.gender },
              { label: 'Email', value: viewingStudent.email },
              { label: 'Contact No.', value: viewingStudent.contactNumber },
              { label: 'Religion', value: viewingStudent.religion },
              { label: 'Baptized', value: viewingStudent.isBaptized ? 'Yes' : 'No' },
              { label: 'LRN', value: viewingStudent.lrn },
              { label: 'Home Address', value: viewingStudent.homeAddress },
              { label: 'Transferee', value: viewingStudent.isTransferee ? 'Yes' : 'No' },
              { label: 'Voting Status', value: viewingStudent.hasVoted ? '✓ Voted' : 'Not Voted' },
            ]" :key="i" class="bg-gray-50 rounded-xl p-3 border border-gray-100">
              <p class="text-xs text-gray-500 uppercase tracking-wide mb-0.5">{{ item.label }}</p>
              <p class="font-semibold text-gray-900 text-sm break-words">{{ item.value || '—' }}</p>
            </div>
          </div>

          <!-- Action buttons -->
          <div class="flex gap-3 pt-2">
            <button v-if="canEdit" @click="() => { openEditDialog(viewingStudent!); viewingStudent = null; }"
              class="flex-1 flex items-center justify-center gap-2 bg-gradient-to-r from-[#003399] to-[#0044CC] hover:from-[#002266] hover:to-[#003399] text-white font-bold py-2.5 rounded-xl transition-all">
              <Edit class="w-4 h-4" /> Edit Student
            </button>
            <button @click="viewingStudent = null"
              class="flex-1 flex items-center justify-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold py-2.5 rounded-xl transition-all">
              <X class="w-4 h-4" /> Close
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- ── Export Filter Modal ────────────────────────── -->
    <div v-if="showExportFilter" class="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4" @click.self="showExportFilter = false">
      <div class="bg-white rounded-xl shadow-2xl w-72">
        <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] text-white px-4 py-3 rounded-t-xl flex items-center justify-between">
          <h3 class="font-bold text-sm">Export Options</h3>
          <button @click="showExportFilter = false" class="p-1 hover:bg-white/20 rounded-lg transition-colors"><X class="w-4 h-4" /></button>
        </div>
        <div class="p-4 space-y-3">
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1">Grade Level</label>
            <select v-model="exportGrade" @change="exportSection = ''" class="w-full border-2 border-[#66CCFF] rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:border-[#003399]">
              <option value="">All Grades</option>
              <option v-for="g in ['Grade 7','Grade 8','Grade 9','Grade 10','Grade 11','Grade 12']" :key="g" :value="g">{{ g }}</option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1">Section</label>
            <select v-model="exportSection" :disabled="!exportGrade" class="w-full border-2 border-[#66CCFF] rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:border-[#003399] disabled:opacity-50">
              <option value="">All Sections</option>
              <option v-for="s in exportSections" :key="s" :value="s">Section {{ s }}</option>
            </select>
          </div>
          <p class="text-xs text-gray-500">
            <strong>{{ exportGrade ? (exportSection ? `Section ${exportSection}` : exportGrade) : 'All' }}</strong>
            · {{ (exportGrade ? students.filter(s => s.gradeLevel === exportGrade && (!exportSection || s.section === exportSection)) : students).length }} records
          </p>
          <div class="flex gap-2">
            <button @click="handleExport" class="flex-1 flex items-center justify-center gap-1.5 bg-[#003399] text-white font-bold py-2 rounded-lg hover:bg-[#002266] transition-all text-sm">
              <FileDown class="w-3.5 h-3.5" /> Export CSV
            </button>
            <button @click="showExportFilter = false" class="px-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-lg text-sm transition-all">Cancel</button>
          </div>
        </div>
      </div>
    </div>

      <DialogContent class="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle class="text-[#003399]">
            {{ editingStudent ? 'Edit Student' : 'Add New Student' }}
          </DialogTitle>
          <DialogDescription>
            {{ editingStudent ? 'Update student information' : 'Enter student details to register them as a voter' }}
          </DialogDescription>
        </DialogHeader>

        <div class="space-y-4">
          <div class="grid grid-cols-2 gap-4">
            <div>
              <label for="studentId" class="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">Student ID *</label>
              <input
                id="studentId"
                v-model="formData.studentId"
                placeholder="11112"
                class="flex h-10 w-full rounded-md border-2 border-[#66CCFF] focus:border-[#003399] bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
            <div>
              <label for="name" class="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">Full Name *</label>
              <input
                id="name"
                v-model="formData.name"
                placeholder="John Doe"
                class="flex h-10 w-full rounded-md border-2 border-[#66CCFF] focus:border-[#003399] bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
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
              class="flex h-10 w-full rounded-md border-2 border-[#66CCFF] focus:border-[#003399] bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <div>
            <label for="age" class="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">Age *</label>
            <input
              id="age"
              type="number"
              min="10"
              max="30"
              v-model="formData.age"
              placeholder="16"
              class="flex h-10 w-full rounded-md border-2 border-[#66CCFF] focus:border-[#003399] bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <div>
            <label for="gender" class="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">Gender *</label>
            <select
              id="gender"
              v-model="formData.gender"
              class="w-full border-2 border-[#66CCFF] rounded-md px-3 py-2 focus:outline-none focus:border-[#003399]"
            >
              <option value="">Select Gender</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
            </select>
            <p class="text-gray-500 text-xs mt-1">Select the student's gender</p>
          </div>

          <div class="grid grid-cols-3 gap-4">
            <div>
              <label for="gradeLevel" class="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">Grade Level *</label>
              <select
                id="gradeLevel"
                v-model="formData.gradeLevel"
                class="w-full border-2 border-[#66CCFF] rounded-md px-3 py-2 focus:outline-none focus:border-[#003399]"
              >
                <option value="">Select Grade Level</option>
                <option value="Grade 7">Grade 7</option>
                <option value="Grade 8">Grade 8</option>
                <option value="Grade 9">Grade 9</option>
                <option value="Grade 10">Grade 10</option>
                <option value="Grade 11">Grade 11</option>
                <option value="Grade 12">Grade 12</option>
              </select>
            </div>
            <div>
              <label for="section" class="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">Section *</label>
              <input
                id="section"
                v-model="formData.section"
                placeholder="A"
                class="flex h-10 w-full rounded-md border-2 border-[#66CCFF] focus:border-[#003399] bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
            <div>
              <label for="previousSection" class="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                Previous Section <span v-if="formData.gradeLevel !== 'Grade 7'">*</span>
              </label>
              <input
                id="previousSection"
                v-model="formData.previousSection"
                placeholder="Previous section"
                :disabled="formData.gradeLevel === 'Grade 7'"
                :class="`flex h-10 w-full rounded-md border-2 border-[#66CCFF] focus:border-[#003399] bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${formData.gradeLevel === 'Grade 7' ? 'bg-gray-100 cursor-not-allowed opacity-50' : ''}`"
              />
              <p v-if="formData.gradeLevel === 'Grade 7'" class="text-gray-500 text-xs mt-1">Not required for Grade 7</p>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div>
              <label for="contactNumber" class="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">Contact Number *</label>
              <input
                id="contactNumber"
                v-model="formData.contactNumber"
                placeholder="+63 912 345 6789"
                class="flex h-10 w-full rounded-md border-2 border-[#66CCFF] focus:border-[#003399] bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
            <div>
              <label for="religion" class="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">Religion *</label>
              <input
                id="religion"
                v-model="formData.religion"
                placeholder="Catholic"
                class="flex h-10 w-full rounded-md border-2 border-[#66CCFF] focus:border-[#003399] bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              />
              <!-- Baptized Checkbox -->
              <div class="flex items-center gap-2 mt-2">
                <input
                  type="checkbox"
                  id="isBaptized"
                  :checked="formData.isBaptized === 'true'"
                  @change="(e) => formData.isBaptized = (e.target as HTMLInputElement).checked ? 'true' : 'false'"
                  class="w-4 h-4 text-[#003399] border-2 border-[#66CCFF] rounded focus:ring-2 focus:ring-[#003399] cursor-pointer"
                />
                <label for="isBaptized" class="cursor-pointer text-sm text-gray-700">
                  Baptized in this religion
                </label>
              </div>
            </div>
          </div>

          <div>
            <label for="lrn" class="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">LRN *</label>
            <input
              id="lrn"
              v-model="formData.lrn"
              placeholder="Learner Reference Number"
              class="flex h-10 w-full rounded-md border-2 border-[#66CCFF] focus:border-[#003399] bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <div>
            <label for="homeAddress" class="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">Home Address *</label>
            <input
              id="homeAddress"
              v-model="formData.homeAddress"
              placeholder="456 Home St, City"
              class="flex h-10 w-full rounded-md border-2 border-[#66CCFF] focus:border-[#003399] bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <div>
            <label for="isTransferee" class="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">Transferee Status *</label>
            <select
              id="isTransferee"
              v-model="formData.isTransferee"
              class="w-full border-2 border-[#66CCFF] rounded-md px-3 py-2 focus:outline-none focus:border-[#003399]"
            >
              <option value="true">Transferee</option>
              <option value="false">Not Transferee</option>
            </select>
          </div>
        </div>

        <div class="flex justify-end gap-2 mt-4">
          <button
            @click="() => {
              showAddDialog = false;
              resetForm();
            }"
            class="inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none ring-offset-background bg-secondary text-secondary-foreground hover:bg-secondary/80 h-10 py-2 px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 border-0"
          >
            Cancel
          </button>
          <button
            @click="editingStudent ? handleEditStudent() : handleAddStudent()"
            class="inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none ring-offset-background h-10 py-2 px-4 bg-gradient-to-r from-[#003399] to-[#0044CC] hover:from-[#002266] hover:to-[#003399] text-white border-0"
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
          <div class="bg-red-50 border-2 border-red-200 rounded-lg p-4">
            <p class="text-red-800 font-semibold mb-2">âš ï¸ Warning: Critical Action</p>
            <p class="text-red-700 text-sm">
              You are about to delete <strong>all {{ students.length }} students</strong> from the system. This action will:
            </p>
            <ul class="list-disc list-inside text-red-700 text-sm mt-2 space-y-1">
              <li>Remove all student records</li>
              <li>Delete all associated voting data</li>
              <li>Cannot be undone</li>
            </ul>
          </div>
          <p class="text-gray-700">
            Are you absolutely sure you want to continue?
          </p>
        </div>

        <div class="flex justify-end gap-2 mt-4 space-x-2">
          <button
            @click="showDeleteAllDialog = false"
            class="inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none ring-offset-background h-10 py-2 px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 border-0"
          >
            Cancel
          </button>
          <button
            @click="() => {
              showDeleteAllDialog = false;
              showFinalDeleteConfirm = true;
            }"
            class="inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none ring-offset-background h-10 py-2 px-4 bg-red-600 hover:bg-red-700 text-white border-0"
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
          <div class="bg-gradient-to-r from-red-100 to-red-200 border-2 border-red-400 rounded-lg p-4">
            <p class="text-red-900 font-bold text-center text-lg mb-2">
              LAST CHANCE TO CANCEL
            </p>
            <p class="text-red-800 text-center">
              This will permanently delete <strong>all {{ students.length }} students</strong>
            </p>
          </div>
          
          <div class="bg-yellow-50 border-2 border-yellow-300 rounded-lg p-4">
            <p class="text-yellow-900 font-semibold text-sm">
              ðŸ’¡ Consider exporting your data first before deleting
            </p>
          </div>

          <p class="text-gray-700 font-semibold text-center">
            Click "Delete All Students" to proceed or "Cancel" to go back
          </p>
        </div>

        <div class="flex justify-end gap-2 mt-4 space-x-2">
          <button
            @click="() => {
              showFinalDeleteConfirm = false;
              showDeleteAllDialog = false;
            }"
            class="inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none ring-offset-background h-10 py-2 px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 border-0 flex-1"
          >
            Cancel
          </button>
          <button
            @click="handleDeleteAllStudents"
            class="inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none ring-offset-background h-10 py-2 px-4 bg-gradient-to-r from-red-600 to-red-700 hover:from-red-700 hover:to-red-800 text-white border-0 flex-1"
          >
            <Trash2 class="w-4 h-4 mr-2" />
            Delete All Students
          </button>
        </div>
      </DialogContent>
    </Dialog>
  </div>
</template>
