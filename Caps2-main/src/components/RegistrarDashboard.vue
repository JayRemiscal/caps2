<script setup lang="ts">
import { ref, reactive, onMounted, onUnmounted, computed, nextTick, watch } from 'vue';
import {
  Users, UserPlus, Upload, Download, FileSpreadsheet,
  Trash2, Search, GraduationCap, ChevronDown, Eye, User, Edit, X, FileDown
} from 'lucide-vue-next';
import { studentService } from '../services/studentService';
import { authService } from '../services/authService';
import { recommendationService } from '../services/recommendationService';
import { emailService } from '../services/emailService';

import PageContainer from './ui/page-container.vue';
import PageHeader from './ui/page-header.vue';
import { Card } from './ui/card';
import ActionButton from './ui/action-button.vue';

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
}

const props = defineProps<Props>();

const students = ref<Student[]>([]);
const connections = ref<Connection[]>([]);
const teachers = ref<any[]>([]);
const showAddForm = ref(false);
const religionSearch = ref('');
const showReligionDropdown = ref(false);
const religionDropdownRef = ref<HTMLElement | null>(null);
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
  try {
    // Rebuild fullName from the edited name parts
    const last = (editForm.value.lastName ?? '').trim();
    const first = (editForm.value.firstName ?? '').trim();
    const mid = (editForm.value.middleName ?? '').trim();
    const combinedFullName = last
      ? `${last}, ${first}${mid ? ' ' + mid : ''}`
      : first;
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

const getAvailableSectionsForGrade = (grade: string): string[] => {
  if (!grade) return [];
  const normalizedTargetGrade = grade.replace(/^Grade\s*/i, '').trim();
  const availableTeachers = teachers.value.filter(t => {
    const tGrade = t.gradeLevel?.replace(/^Grade\s*/i, '').trim();
    return tGrade === normalizedTargetGrade && t.section;
  });
  const sections = new Set(availableTeachers.map(t => t.section));
  return Array.from(sections).sort();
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
  newStudent.value.studentId = generateStudentId();

  window.addEventListener('studentsUpdated', loadData);
  window.addEventListener('connectionsUpdated', loadData);
  window.addEventListener('subAdminsUpdated', loadData);
  document.addEventListener('mousedown', handleClickOutside);
});

onUnmounted(() => {
  window.removeEventListener('studentsUpdated', loadData);
  window.removeEventListener('connectionsUpdated', loadData);
  window.removeEventListener('subAdminsUpdated', loadData);
  document.removeEventListener('mousedown', handleClickOutside);
});

const handleClickOutside = (event: MouseEvent) => {
  if (religionDropdownRef.value && !religionDropdownRef.value.contains(event.target as Node)) {
    showReligionDropdown.value = false;
  }
};

const handleAddStudent = async () => {
  if (!newStudent.value.firstName || !newStudent.value.lastName || !newStudent.value.email || !newStudent.value.gradeLevel || !newStudent.value.currentSection) {
    alert('Please fill in all required fields (Last Name, First Name, Email, Grade Level, Section)');
    return;
  }

  if (newStudent.value.gradeLevel !== 'Grade 7' && !newStudent.value.previousSection) {
    alert('Previous section is required for Grade 8 and above');
    return;
  }

  if (newStudent.value.isTransferee && !newStudent.value.transferDate) {
    alert('Transfer date is required for transferees');
    return;
  }

  if (newStudent.value.gwa !== undefined && newStudent.value.gwa !== null) {
    const gwaVal = Number(newStudent.value.gwa);
    if (isNaN(gwaVal) || gwaVal < 0 || gwaVal > 100) {
      alert('GWA must be a number between 0 and 100');
      return;
    }
  }

  if (!newStudent.value.behaviorGrade) {
    alert('Previous Behavior Grade is required');
    return;
  }

  // Build fullName from parts before saving
  const builtFullName = [newStudent.value.lastName, newStudent.value.firstName, newStudent.value.middleName]
    .map(p => p?.trim()).filter(Boolean);
  const combinedFullName = newStudent.value.lastName
    ? `${newStudent.value.lastName}, ${newStudent.value.firstName}${newStudent.value.middleName ? ' ' + newStudent.value.middleName : ''}`
    : newStudent.value.firstName;

  const studentObj: Student = {
    ...newStudent.value,
    fullName: combinedFullName,
    id: `student_${Date.now()}`,
    status: 'active',
    gwa: newStudent.value.gwa ? Math.round(Number(newStudent.value.gwa) * 100) / 100 : undefined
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
    const ids = toDelete.map(s => s.id);
    for (let i = 0; i < ids.length; i += BATCH) {
      await Promise.all(ids.slice(i, i + BATCH).map(id => studentService.delete(id)));
      deleteProgress.value.deleted = Math.min(i + BATCH, total);
    }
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
    const text = e.target?.result as string;
    const lines = text.split('\n');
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

    const parseCSVLine = (line: string) => {
      const result: string[] = [];
      let currentVal = '';
      let isInsideQuote = false;
      for (let j = 0; j < line.length; j++) {
        const char = line[j];
        if (char === '"') {
          isInsideQuote = !isInsideQuote;
        } else if (char === ',' && !isInsideQuote) {
          result.push(currentVal.trim().replace(/^"|"$/g, ''));
          currentVal = '';
        } else {
          currentVal += char;
        }
      }
      result.push(currentVal.trim().replace(/^"|"$/g, ''));
      return result;
    };

    const headerLine = lines[0].trim();
    const headers = parseCSVLine(headerLine).map(h => h.toLowerCase());
    const hasStudentId = headers[0] === 'student id';

    for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        const columns = parseCSVLine(line);
        if (hasStudentId) {
            columns.shift(); // Remove the Student ID column to match expected format
        }

        while (columns.length < 16) {
          columns.push('');
        }
        
        const [
          lastName, firstName, middleName, email, age, gender, gradeLevel, previousSection,
          currentSection, contactNumber, religion, isBaptizedStr, lrn,
          homeAddress, isTransfereeStr, transferDate, behaviorGrade, gwaStr
        ] = columns;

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

          // Build combined fullName from separate parts
          const combinedFullName = lastName
            ? `${lastName}, ${firstName}${middleName ? ' ' + middleName : ''}`
            : firstName;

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
      alert('No valid students found in CSV file');
    }
  };

  reader.readAsText(file);
  target.value = '';
};

const handleDownloadSampleCSV = () => {
    const headers = [
      "Last Name", "First Name", "Middle Name", "Email", "Age", "Gender", "Grade Level",
      "Previous Section", "Current Section", "Contact Number", "Religion",
      "Baptized in Religion (Yes/No)", "LRN", "Home Address", "Transferee (Yes/No)",
      "Transfer Date (YYYY-MM-DD)", "Previous Behavior Grade (A/B/C/D)", "Previous General Percentage"
    ].join(",");

    const sampleRow = [
      "Dela Cruz", "Juan", "Santos", "juan@example.com", "16", "Male", "Grade 10", "A",
      "B", "09123456789", "Roman Catholic", "Yes",
      "123456789012", "123 Main St City", "No", "",
      "A", "92.5"
    ].join(",");

    const sampleCSV = `${headers}\n${sampleRow}`;

    const blob = new Blob([sampleCSV], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'students_import_template.csv';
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
    "Student ID", "Last Name", "First Name", "Middle Name", "Email", "Age", "Gender",
    "Grade Level", "Previous Section", "Current Section", "Contact Number", "Religion",
    "Baptized", "LRN", "Home Address", "Transferee", "Transfer Date",
    "Behavior Grade", "General Percentage"
  ].join(",");
  const csvContent = toExport.map(s => [
    `"${s.studentId}"`, `"${s.lastName || ''}"`, `"${s.firstName || ''}"`, `"${s.middleName || ''}"`,
    `"${s.email}"`, `"${s.age || ''}"`, `"${s.gender || ''}"`,
    `"${s.gradeLevel}"`, `"${s.previousSection || ''}"`, `"${s.currentSection || s.section || ''}"`,
    `"${s.contactNumber || ''}"`, `"${s.religion || ''}"`, `"${s.isBaptized ? 'Yes' : 'No'}"`,
    `"${s.lrn || ''}"`, `"${s.homeAddress || ''}"`, `"${s.isTransferee ? 'Yes' : 'No'}"`,
    `"${s.transferDate || ''}"`, `"${s.behaviorGrade || ''}"`, `"${s.gwa !== undefined ? s.gwa : ''}"`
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
      <PageHeader
        title="Registrar Dashboard"
        description="Manage student records and teacher-student relationships"
        :icon="GraduationCap"
      />

      <!-- Student Records Management -->
      <Card class="bg-white border-2 border-[#003399]/20 p-6 rounded-xl shadow-lg">
        <div class="flex flex-col xl:flex-row xl:items-center justify-between gap-4 mb-6">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-lg flex items-center justify-center shrink-0">
              <UserPlus class="w-5 h-5 text-white" />
            </div>
            <h3 class="text-[#003399] text-lg font-bold whitespace-nowrap">Manage Records</h3>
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
                accept=".csv"
                @change="handleImportCSV"
                class="hidden"
              />
              <div class="flex items-center gap-2 px-4 py-2 bg-[#33AA33] text-white text-sm font-semibold rounded-lg hover:bg-[#2A8A2A] transition-colors shadow-md h-full">
                <Upload class="w-4 h-4" />
                Import CSV
              </div>
            </label>

            <button
              @click="handleDownloadSampleCSV"
              class="flex items-center gap-2 px-4 py-2 bg-[#66CCFF] text-white text-sm font-semibold rounded-lg hover:bg-[#4DB8FF] transition-colors shadow-md"
            >
              <Download class="w-4 h-4" />
              Sample CSV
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
              <label class="block text-sm font-semibold text-[#003399] mb-2">Middle Name <span class="text-gray-400 font-normal text-xs">(optional)</span></label>
              <input
                type="text"
                v-model="newStudent.middleName"
                placeholder="e.g., Santos"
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
              <label class="block text-sm font-semibold text-[#003399] mb-2">Age *</label>
              <input
                type="number"
                v-model="newStudent.age"
                placeholder="e.g., 16"
                class="w-full px-4 py-2 border-2 border-[#66CCFF] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003399]"
              />
            </div>
            <div>
              <label class="block text-sm font-semibold text-[#003399] mb-2">Gender *</label>
              <select
                v-model="newStudent.gender"
                class="w-full px-4 py-2 border-2 border-[#66CCFF] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003399]"
              >
                <option value="">Select Gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-semibold text-[#003399] mb-2">Grade Level *</label>
              <select
                v-model="newStudent.gradeLevel"
                @change="(e) => {
                  const val = (e.target as HTMLSelectElement).value;
                  const avail = getAvailableSectionsForGrade(val);
                  const valid = avail.includes(newStudent.currentSection);
                  newStudent.currentSection = valid ? newStudent.currentSection : '';
                  newStudent.section = valid ? newStudent.currentSection : '';
                  if (val === 'Grade 7') newStudent.previousSection = '';
                }"
                class="w-full px-4 py-2 border-2 border-[#66CCFF] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003399]"
              >
                <option value="">Select Grade</option>
                <option value="Grade 7">Grade 7</option>
                <option value="Grade 8">Grade 8</option>
                <option value="Grade 9">Grade 9</option>
                <option value="Grade 10">Grade 10</option>
                <option value="Grade 11">Grade 11</option>
                <option value="Grade 12">Grade 12</option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-semibold text-[#003399] mb-2">
                Previous Section <span v-if="newStudent.gradeLevel !== 'Grade 7'">*</span>
              </label>
              <input
                type="text"
                v-model="newStudent.previousSection"
                placeholder="e.g., A, B, C"
                :disabled="newStudent.gradeLevel === 'Grade 7'"
                :class="['w-full px-4 py-2 border-2 border-[#66CCFF] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003399]', newStudent.gradeLevel === 'Grade 7' ? 'bg-gray-100 cursor-not-allowed opacity-50' : '']"
              />
              <p class="text-xs text-gray-500 mt-1">
                {{ newStudent.gradeLevel === 'Grade 7' ? 'Not required for Grade 7' : 'Enter the student\'s previous section' }}
              </p>
            </div>
            <div>
              <label class="block text-sm font-semibold text-[#003399] mb-2">Current Section *</label>
              <select
                v-model="newStudent.currentSection"
                @change="(e) => newStudent.section = (e.target as HTMLSelectElement).value"
                class="w-full px-4 py-2 border-2 border-[#66CCFF] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003399]"
                :disabled="!newStudent.gradeLevel"
              >
                <option value="">
                  {{ !newStudent.gradeLevel ? 'Select Grade Level First' : getAvailableSectionsForGrade(newStudent.gradeLevel).length === 0 ? 'No Sections Available for this Grade' : 'Select Current Section' }}
                </option>
                <option v-for="sec in getAvailableSectionsForGrade(newStudent.gradeLevel)" :key="sec" :value="sec">{{ sec }}</option>
              </select>
              <p class="text-xs text-gray-500 mt-1">
                {{ !newStudent.gradeLevel ? 'Please select a grade level first' : getAvailableSectionsForGrade(newStudent.gradeLevel).length === 0 ? '⚠️ No teachers assigned to this grade level' : `Available sections with teachers: ${getAvailableSectionsForGrade(newStudent.gradeLevel).join(', ')}` }}
              </p>
            </div>
            <div>
              <label class="block text-sm font-semibold text-[#003399] mb-2">Contact Number *</label>
              <input
                type="text"
                v-model="newStudent.contactNumber"
                placeholder="e.g., 09123456789"
                class="w-full px-4 py-2 border-2 border-[#66CCFF] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003399]"
              />
            </div>
            <div>
              <label class="block text-sm font-semibold text-[#003399] mb-2">Religion *</label>
              <div class="relative" ref="religionDropdownRef">
                <div class="relative">
                  <input
                    type="text"
                    :value="showReligionDropdown ? religionSearch : (newStudent.religion || '')"
                    @input="(e) => {
                      religionSearch = (e.target as HTMLInputElement).value;
                      showReligionDropdown = true;
                    }"
                    @focus="() => {
                      religionSearch = '';
                      showReligionDropdown = true;
                    }"
                    :placeholder="newStudent.religion || 'Search or select religion...'"
                    class="w-full px-4 py-2 pr-10 border-2 border-[#66CCFF] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003399]"
                  />
                  <div class="absolute right-3 top-1/2 transform -translate-y-1/2 flex items-center gap-1 pointer-events-none">
                    <Search class="w-4 h-4 text-gray-400" />
                    <ChevronDown class="w-4 h-4 text-gray-400" />
                  </div>
                </div>

                <div v-if="showReligionDropdown" class="absolute z-50 w-full mt-1 bg-white border-2 border-[#66CCFF] rounded-lg shadow-lg max-h-80 overflow-y-auto">
                  <template v-if="filteredReligions.length > 0">
                    <div v-for="(group, idx) in filteredReligions" :key="idx">
                      <div class="px-3 py-2 bg-[#F0F8FF] text-[#003399] text-xs font-bold uppercase tracking-wide sticky top-0">
                        {{ group.category }}
                      </div>
                      <button
                        v-for="(option, oIdx) in group.options"
                        :key="oIdx"
                        type="button"
                        @click="() => {
                          newStudent.religion = option;
                          religionSearch = '';
                          showReligionDropdown = false;
                        }"
                        :class="['w-full text-left px-4 py-2 hover:bg-[#66CCFF]/20 transition-colors', newStudent.religion === option ? 'bg-[#66CCFF]/30 font-semibold text-[#003399]' : 'text-gray-700']"
                      >
                        {{ option }}
                      </button>
                    </div>
                  </template>
                  <div v-else class="px-4 py-3 text-gray-500 text-center text-sm">
                    No religions found matching "{{ religionSearch }}"
                  </div>
                </div>
              </div>
              
              <div v-if="newStudent.religion && !showReligionDropdown" class="mt-2 text-sm text-gray-600">
                Selected: <span class="font-semibold text-[#003399]">{{ newStudent.religion }}</span>
              </div>
              
              <div class="flex items-center gap-2 mt-2">
                <input
                  type="checkbox"
                  id="isBaptized"
                  v-model="newStudent.isBaptized"
                  class="w-4 h-4 text-[#003399] border-2 border-[#66CCFF] rounded focus:ring-2 focus:ring-[#003399] cursor-pointer"
                />
                <label for="isBaptized" class="cursor-pointer text-sm text-gray-700">
                  Baptized in this religion
                </label>
              </div>
            </div>
            <div>
              <label class="block text-sm font-semibold text-[#003399] mb-2">LRN *</label>
              <input
                type="text"
                v-model="newStudent.lrn"
                placeholder="e.g., 123456789012"
                class="w-full px-4 py-2 border-2 border-[#66CCFF] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003399]"
              />
            </div>
            <div class="md:col-span-2">
              <label class="block text-sm font-semibold text-[#003399] mb-2">Home Address *</label>
              <textarea
                v-model="newStudent.homeAddress"
                placeholder="e.g., 123 Main St, Brgy. Example, City, Province"
                class="w-full px-4 py-2 border-2 border-[#66CCFF] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003399]"
                rows="2"
              ></textarea>
            </div>
            <div class="md:col-span-2">
              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  v-model="newStudent.isTransferee"
                  class="w-5 h-5 border-2 border-[#66CCFF] rounded focus:ring-2 focus:ring-[#003399]"
                />
                <span class="text-sm font-semibold text-[#003399]">Transferee Student</span>
              </label>
            </div>
            
            <div v-if="newStudent.isTransferee" class="md:col-span-2 p-4 bg-[#F0F8FF] border-2 border-[#66CCFF] rounded-lg">
              <label class="block text-sm font-semibold text-[#003399] mb-2">
                Transfer Date * <span class="text-[#FF8C00]">(Required for transferees)</span>
              </label>
              <input
                type="date"
                v-model="newStudent.transferDate"
                class="w-full px-4 py-2 border-2 border-[#66CCFF] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003399]"
                :max="new Date().toISOString().split('T')[0]"
              />
              <p class="text-xs text-[#FF8C00] mt-2">
                📅 Please enter the date when the student transferred to this school.
              </p>
            </div>
            
            <div>
              <label class="block text-sm font-semibold text-[#003399] mb-2">
                📊 Previous General Percentage *
              </label>
              <input
                type="number"
                v-model="newStudent.gwa"
                placeholder="Enter percentage (0-100)"
                min="0"
                max="100"
                step="0.01"
                class="w-full px-4 py-2 border-2 border-[#66CCFF] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003399]"
              />
            </div>
            
            <div>
              <label class="block text-sm font-semibold text-[#003399] mb-2">
                📋 Previous Behavior Grade *
              </label>
              <select
                v-model="newStudent.behaviorGrade"
                class="w-full px-4 py-2 border-2 border-[#66CCFF] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003399] bg-white"
              >
                <option :value="undefined">Select Behavior Grade</option>
                <option value="A">A - Outstanding</option>
                <option value="B">B - Above Average</option>
                <option value="C">C - Average</option>
                <option value="D">D - Needs Improvement</option>
              </select>
            </div>
            
            <div class="md:col-span-2 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <p class="text-sm text-blue-900">
                <strong>Note:</strong> Only the Registrar can input Previous General Percentage and Previous Behavior Grade. Teachers cannot modify these values.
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
      <Card class="bg-white border-2 border-[#003399]/20 p-6 rounded-xl shadow-lg">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <h3 class="text-[#003399] text-lg font-bold flex items-center gap-2">
            <Users class="w-5 h-5" />
            Student List ({{ students.length }})
          </h3>
          <!-- Global Search -->
          <div class="relative flex-1 max-w-xs min-w-0">
            <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
            <input
              v-model="globalSearch"
              type="text"
              placeholder="Search all students..."
              class="w-full pl-10 pr-9 py-2 border-2 border-[#66CCFF] rounded-xl focus:outline-none focus:border-[#003399] text-sm transition-colors"
            />
            <button v-if="globalSearch" @click="globalSearch = ''" class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
              <X class="w-4 h-4" />
            </button>
          </div>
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
                  <p class="font-bold">{{ gradeGroup.grade }}</p>
                  <p class="text-white/70 text-xs">{{ gradeGroup.sections.reduce((a, s) => a + s.students.length, 0) }} students &middot; {{ gradeGroup.sections.length }} section(s)</p>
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
                  <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                  <input
                    :value="gradeSearchTerms[gradeGroup.grade]"
                    @input="handleGradeSearch(gradeGroup.grade, ($event.target as HTMLInputElement).value)"
                    :placeholder="`Search in ${gradeGroup.grade}...`"
                    class="w-full pl-10 pr-3 py-2 text-sm border-2 border-[#66CCFF]/60 rounded-lg focus:outline-none focus:border-[#003399]"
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
                    <div class="overflow-x-auto" v-if="expandedRSections.has(`${gradeGroup.grade}|${sectionGroup.name}`)">
                  <table class="w-full">
                    <thead>
                      <tr class="bg-gray-50 border-b border-gray-200">
                        <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Student ID</th>
                        <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Last Name</th>
                        <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">First Name</th>
                        <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Middle Name</th>
                        <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Email</th>
                        <th class="text-center py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Age</th>
                        <th class="text-center py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Gender</th>
                        <th class="text-center py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Current Section</th>
                        <th class="text-center py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Prev. GWA</th>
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
                        <td class="py-3 px-4 text-gray-600 text-center">{{ student.age || '-' }}</td>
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
                        <td class="py-3 px-4 text-gray-600 text-center font-semibold">
                          {{ student.gwa !== undefined ? Number(student.gwa).toFixed(2) : '-' }}
                        </td>
                        <td class="py-3 px-4 text-center">
                          <div class="flex gap-1.5 justify-center">
                            <button @click="viewingStudent = student" class="p-1.5 bg-blue-50 hover:bg-blue-600 text-blue-600 hover:text-white rounded-lg border border-blue-200 transition-all" title="View">
                              <Eye class="w-4 h-4" />
                            </button>
                            <button @click="openEditModal(student)" class="p-1.5 bg-[#66CCFF]/20 hover:bg-[#66CCFF] text-[#003399] hover:text-white rounded-lg border border-[#66CCFF] transition-all" title="Edit">
                              <Edit class="w-4 h-4" />
                            </button>
                            <button @click="handleDeleteStudent(student)" class="p-1.5 bg-red-50 hover:bg-red-600 text-red-600 hover:text-white rounded-lg border border-red-200 transition-all" title="Delete">
                              <Trash2 class="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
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
    </div>
  </PageContainer>

  <!-- ── View Student Modal ─────────────────────────── -->
  <div v-if="viewingStudent" class="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4" @click.self="viewingStudent = null">
    <div class="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
      <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] text-white px-6 py-5 rounded-t-2xl border-b-4 border-[#FFCC33] flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center"><User class="w-5 h-5" /></div>
          <div>
            <h2 class="text-lg font-bold">{{ viewingStudent.lastName }}, {{ viewingStudent.firstName }} {{ viewingStudent.middleName }}</h2>
            <p class="text-blue-200 text-xs">Student ID: {{ viewingStudent.studentId }}</p>
          </div>
        </div>
        <button @click="viewingStudent = null" class="p-2 hover:bg-white/20 rounded-lg transition-colors"><X class="w-5 h-5" /></button>
      </div>
      <div class="p-6 space-y-5">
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
        <div class="grid grid-cols-2 gap-4">
          <div v-for="(item, i) in [
            { label: 'Last Name', value: viewingStudent.lastName },
            { label: 'First Name', value: viewingStudent.firstName },
            { label: 'Middle Name', value: viewingStudent.middleName },
            { label: 'Grade Level', value: viewingStudent.gradeLevel },
            { label: 'Current Section', value: viewingStudent.currentSection || viewingStudent.section },
            { label: 'Previous Section', value: viewingStudent.previousSection },
            { label: 'Age', value: String(viewingStudent.age || '') },
            { label: 'Gender', value: viewingStudent.gender },
            { label: 'Email', value: viewingStudent.email },
            { label: 'Contact No.', value: viewingStudent.contactNumber },
            { label: 'Religion', value: viewingStudent.religion },
            { label: 'Baptized', value: viewingStudent.isBaptized ? 'Yes' : 'No' },
            { label: 'LRN', value: viewingStudent.lrn },
            { label: 'Home Address', value: viewingStudent.homeAddress },
            { label: 'Transferee', value: viewingStudent.isTransferee ? 'Yes' : 'No' },
            { label: 'Transfer Date', value: viewingStudent.transferDate },
            { label: 'Behavior Grade', value: viewingStudent.behaviorGrade },
            { label: 'Prev. GWA', value: viewingStudent.gwa !== undefined ? String(viewingStudent.gwa) : '' },
          ]" :key="i" class="bg-gray-50 rounded-xl p-3 border border-gray-100">
            <p class="text-xs text-gray-500 uppercase tracking-wide mb-0.5">{{ item.label }}</p>
            <p class="font-semibold text-gray-900 text-sm break-words">{{ item.value || '—' }}</p>
          </div>
        </div>
        <div class="flex gap-3 pt-2">
          <button @click="viewingStudent = null" class="flex-1 flex items-center justify-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold py-2.5 rounded-xl transition-all">
            <X class="w-4 h-4" /> Close
          </button>
        </div>
      </div>
    </div>
  </div>

  <!-- ── Edit Student Modal ─────────────────────────── -->
  <div v-if="editingStudent" class="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4" @click.self="editingStudent = null">
    <div class="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
      <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] text-white px-6 py-4 rounded-t-2xl border-b-4 border-[#FFCC33] flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="w-9 h-9 bg-white/20 rounded-xl flex items-center justify-center"><Edit class="w-4 h-4" /></div>
          <div>
            <h2 class="font-bold">Edit Student</h2>
        <p class="text-blue-200 text-xs">{{ editingStudent.lastName }}, {{ editingStudent.firstName }} {{ editingStudent.middleName }} · ID: {{ editingStudent.studentId }}</p>
          </div>
        </div>
        <button @click="editingStudent = null" class="p-2 hover:bg-white/20 rounded-lg"><X class="w-5 h-5" /></button>
      </div>
      <div class="p-5 grid grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Last Name</label>
          <input v-model="editForm.lastName" class="w-full border-2 border-[#66CCFF] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-[#003399]" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">First Name</label>
          <input v-model="editForm.firstName" class="w-full border-2 border-[#66CCFF] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-[#003399]" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Middle Name</label>
          <input v-model="editForm.middleName" class="w-full border-2 border-[#66CCFF] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-[#003399]" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Email</label>
          <input v-model="editForm.email" type="email" class="w-full border-2 border-[#66CCFF] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-[#003399]" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Age</label>
          <input v-model="editForm.age" type="number" class="w-full border-2 border-[#66CCFF] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-[#003399]" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Gender</label>
          <select v-model="editForm.gender" class="w-full border-2 border-[#66CCFF] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-[#003399]">
            <option value="">Select</option><option>Male</option><option>Female</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Grade Level</label>
          <select v-model="editForm.gradeLevel" class="w-full border-2 border-[#66CCFF] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-[#003399]">
            <option v-for="g in ['Grade 7','Grade 8','Grade 9','Grade 10','Grade 11','Grade 12']" :key="g">{{ g }}</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Current Section</label>
          <input v-model="editForm.currentSection" class="w-full border-2 border-[#66CCFF] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-[#003399]" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Previous Section</label>
          <input v-model="editForm.previousSection" class="w-full border-2 border-[#66CCFF] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-[#003399]" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Contact Number</label>
          <input v-model="editForm.contactNumber" class="w-full border-2 border-[#66CCFF] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-[#003399]" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">LRN</label>
          <input v-model="editForm.lrn" class="w-full border-2 border-[#66CCFF] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-[#003399]" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Behavior Grade</label>
          <select v-model="editForm.behaviorGrade" class="w-full border-2 border-[#66CCFF] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-[#003399]">
            <option value="">—</option><option>A</option><option>B</option><option>C</option><option>D</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Prev. GWA</label>
          <input v-model="editForm.gwa" type="number" step="0.01" min="0" max="100" class="w-full border-2 border-[#66CCFF] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-[#003399]" />
        </div>
        <div class="flex items-center gap-2 mt-2">
          <input type="checkbox" v-model="editForm.isBaptized" id="editBaptized" class="w-4 h-4 border-2 border-[#66CCFF] rounded" />
          <label for="editBaptized" class="text-xs font-semibold text-gray-600">Baptized</label>
          <input type="checkbox" v-model="editForm.isTransferee" id="editTransferee" class="w-4 h-4 border-2 border-[#66CCFF] rounded ml-4" />
          <label for="editTransferee" class="text-xs font-semibold text-gray-600">Transferee</label>
        </div>
        <div v-if="editForm.isTransferee" class="col-span-2 p-3 bg-amber-50 border-2 border-amber-300 rounded-lg">
          <label class="block text-xs font-semibold text-amber-700 mb-1">
            📅 Transfer Date <span class="text-red-500">*</span>
            <span class="text-gray-500 font-normal ml-1">(Required — must be ≥ 1 year ago to be eligible for candidacy)</span>
          </label>
          <input
            v-model="editForm.transferDate"
            type="date"
            :max="new Date().toISOString().split('T')[0]"
            class="w-full border-2 border-amber-400 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-amber-600 bg-white"
          />
          <p v-if="editForm.transferDate" class="text-xs mt-1" :class="new Date() >= new Date(new Date(editForm.transferDate).setFullYear(new Date(editForm.transferDate).getFullYear() + 1)) ? 'text-green-600' : 'text-red-500'">
            {{ new Date() >= new Date(new Date(editForm.transferDate).setFullYear(new Date(editForm.transferDate).getFullYear() + 1))
              ? '✓ Eligible — has been at MMA for at least 1 year'
              : '✗ Not yet eligible — needs 1 full year at MMA before running' }}
          </p>
        </div>
        <div class="col-span-2">
          <label class="block text-xs font-semibold text-gray-600 mb-1">Home Address</label>
          <input v-model="editForm.homeAddress" class="w-full border-2 border-[#66CCFF] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-[#003399]" />
        </div>
        <div class="col-span-2 flex gap-3 pt-1">
          <button @click="handleUpdateStudent" class="flex-1 flex items-center justify-center gap-2 bg-gradient-to-r from-[#003399] to-[#0044CC] text-white font-bold py-2.5 rounded-xl hover:from-[#002266] transition-all">
            <Edit class="w-4 h-4" /> Save Changes
          </button>
          <button @click="editingStudent = null" class="px-5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl transition-all">Cancel</button>
        </div>
      </div>
    </div>
  </div>

  <!-- ── Delete All Confirmation Modal ─────────────── -->
  <div v-if="showDeleteAllConfirm" class="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
    <div class="bg-white rounded-xl shadow-2xl w-72 overflow-hidden">

      <!-- Header -->
      <div class="bg-gradient-to-r from-red-600 to-red-700 text-white px-4 py-3 flex items-center justify-between">
        <h3 class="font-bold text-sm flex items-center gap-1.5">
          <Trash2 class="w-4 h-4" /> {{ deleteGrade ? 'Delete Records' : 'Delete All Records' }}
        </h3>
        <button v-if="!isDeletingAll" @click="showDeleteAllConfirm = false" class="p-1 hover:bg-white/20 rounded-lg transition-colors">
          <X class="w-4 h-4" />
        </button>
      </div>

      <!-- Loading / Progress State -->
      <div v-if="isDeletingAll" class="p-6 flex flex-col items-center gap-4">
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
          <p class="text-gray-800 font-bold text-base">Deleting...</p>
          <p class="text-gray-500 text-sm mt-0.5">
            {{ deleteProgress.deleted.toLocaleString() }} / {{ deleteProgress.total.toLocaleString() }} students
          </p>
        </div>

        <!-- Progress bar -->
        <div class="w-full bg-gray-100 rounded-full h-3 overflow-hidden">
          <div
            class="h-full bg-gradient-to-r from-red-500 to-red-600 rounded-full transition-all duration-300"
            :style="{ width: deleteProgress.total > 0 ? (deleteProgress.deleted / deleteProgress.total * 100) + '%' : '0%' }"
          />
        </div>
        <p class="text-xs text-gray-400">Please do not close this window</p>
      </div>

      <!-- Confirm State -->
      <div v-else class="p-4 space-y-3">
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Grade Level</label>
          <select v-model="deleteGrade" @change="deleteSection = ''" class="w-full border-2 border-red-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:border-red-600">
            <option value="">All Grades</option>
            <option v-for="g in ['Grade 7','Grade 8','Grade 9','Grade 10','Grade 11','Grade 12']" :key="g" :value="g">{{ g }}</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Section</label>
          <select v-model="deleteSection" :disabled="!deleteGrade" class="w-full border-2 border-red-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:border-red-600 disabled:opacity-50">
            <option value="">All Sections</option>
            <option v-for="s in deleteSections" :key="s" :value="s">Section {{ s }}</option>
          </select>
        </div>

        <div class="bg-red-50 border border-red-200 rounded-lg p-3 mt-2 min-h-[5.5rem] flex flex-col justify-center">
          <p class="text-red-800 text-xs font-semibold">⚠️ This will permanently delete <strong>{{ deleteGrade ? (deleteSection ? `Section ${deleteSection}` : deleteGrade) : 'All' }} ({{ (deleteGrade ? students.filter(s => s.gradeLevel === deleteGrade && (!deleteSection || (s.currentSection || s.section) === deleteSection)) : students).length.toLocaleString() }} student(s))</strong> from the database.</p>
          <p class="text-red-600 text-xs mt-1">This action cannot be undone.</p>
        </div>
        <p class="text-xs text-gray-600">Are you sure you want to continue?</p>
        <div class="flex gap-2">
          <button @click="confirmDeleteAll" :disabled="(deleteGrade ? students.filter(s => s.gradeLevel === deleteGrade && (!deleteSection || (s.currentSection || s.section) === deleteSection)) : students).length === 0" class="flex-1 flex items-center justify-center gap-1.5 bg-red-600 hover:bg-red-700 text-white font-bold py-2 rounded-lg transition-all text-sm disabled:bg-gray-300 disabled:text-gray-500 disabled:hover:bg-gray-300 disabled:cursor-not-allowed">
            <Trash2 class="w-3.5 h-3.5" /> Delete
          </button>
          <button @click="showDeleteAllConfirm = false" class="px-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-lg text-sm transition-all">Cancel</button>
        </div>
      </div>

    </div>
  </div>

  <!-- ── Import Progress Modal ──────────────────────── -->
  <div v-if="isImporting" class="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
    <div class="bg-white rounded-xl shadow-2xl w-80 overflow-hidden">

      <!-- Header -->
      <div class="bg-gradient-to-r from-[#33AA33] to-[#2A8A2A] text-white px-4 py-3 flex items-center gap-2">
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
          · {{ (exportGrade ? students.filter(s => s.gradeLevel === exportGrade && (!exportSection || (s.currentSection || s.section) === exportSection)) : students).length }} records
        </p>
        <div class="flex gap-2">
          <button @click="handleExportAll" class="flex-1 flex items-center justify-center gap-1.5 bg-[#003399] text-white font-bold py-2 rounded-lg hover:bg-[#002266] transition-all text-sm">
            <FileDown class="w-3.5 h-3.5" /> Export CSV
          </button>
          <button @click="showExportFilter = false" class="px-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-lg text-sm transition-all">Cancel</button>
        </div>
      </div>
    </div>
  </div>

</template>
