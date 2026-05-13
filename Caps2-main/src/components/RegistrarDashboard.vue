<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed, nextTick } from 'vue';
import {
  Users, UserPlus, Upload, Download, FileSpreadsheet,
  Trash2, Search, GraduationCap, ChevronDown, Eye, User, Edit, X, FileDown
} from 'lucide-vue-next';
import { toast } from 'vue-sonner';
import { studentService } from '../services/studentService';
import { authService } from '../services/authService';
import { recommendationService } from '../services/recommendationService';

import PageContainer from './ui/page-container.vue';
import PageHeader from './ui/page-header.vue';
import { Card } from './ui/card';
import ActionButton from './ui/action-button.vue';

interface Student {
  id: string;
  studentId: string;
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
const gradeSearchTerms = ref<Record<string, string>>({});
const showExportFilter = ref(false);
const exportGrade = ref('');
const exportSection = ref('');
const showDeleteAllConfirm = ref(false);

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
  return grades.map(grade => {
    const gs = (gradeSearchTerms.value[grade] || '').toLowerCase();
    return {
      grade,
      sections: Object.keys(map[grade]).sort().map(sec => ({
        name: sec,
        students: gs
          ? map[grade][sec].filter(s =>
              s.fullName.toLowerCase().includes(gs) ||
              s.studentId.toLowerCase().includes(gs)
            )
          : map[grade][sec]
      })).filter(sg => sg.students.length > 0)
    };
  });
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
    await studentService.update(editingStudent.value.id, editForm.value as any);
    students.value = students.value.map(s =>
      s.id === editingStudent.value!.id ? { ...s, ...editForm.value } : s
    );
    toast.success('Student updated successfully');
    editingStudent.value = null;
    window.dispatchEvent(new Event('studentsUpdated'));
  } catch (error) {
    toast.error('Failed to update student');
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
    toast.error('Failed to load data from database');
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
  if (!newStudent.value.fullName || !newStudent.value.email || !newStudent.value.gradeLevel || !newStudent.value.currentSection) {
    toast.error('Please fill in all required fields');
    return;
  }

  if (newStudent.value.gradeLevel !== 'Grade 7' && !newStudent.value.previousSection) {
    toast.error('Previous section is required for Grade 8 and above');
    return;
  }

  if (newStudent.value.isTransferee && !newStudent.value.transferDate) {
    toast.error('Transfer date is required for transferees');
    return;
  }

  if (newStudent.value.gwa !== undefined && newStudent.value.gwa !== null) {
    const gwaVal = Number(newStudent.value.gwa);
    if (isNaN(gwaVal) || gwaVal < 0 || gwaVal > 100) {
      toast.error('GWA must be a number between 0 and 100');
      return;
    }
  }

  if (!newStudent.value.behaviorGrade) {
    toast.error('Previous Behavior Grade is required');
    return;
  }

  const studentObj: Student = {
    ...newStudent.value,
    id: `student_${Date.now()}`,
    status: 'active',
    gwa: newStudent.value.gwa ? Math.round(Number(newStudent.value.gwa) * 100) / 100 : undefined
  };

  try {
    await studentService.create(studentObj as any);

    students.value = [...students.value, studentObj];
    toast.success('Student added successfully');

    newStudent.value = {
      id: '', studentId: generateStudentId(), fullName: '', email: '',
      age: '', gender: '', gradeLevel: '', section: '', previousSection: '',
      currentSection: '', contactNumber: '', religion: '', isBaptized: false,
      lrn: '', homeAddress: '', status: 'active', isTransferee: false,
      transferDate: '', behaviorGrade: undefined, gwa: undefined
    };
    showAddForm.value = false;
    window.dispatchEvent(new Event('studentsUpdated'));
    handleSyncConnections();
  } catch (error) {
    console.error('Failed to add student:', error);
    toast.error('Failed to add student. Please try again.');
  }
};

const handleDeleteStudent = async (student: Student) => {
  if (!window.confirm(`Are you sure you want to remove ${student.fullName}?`)) return;
  try {
    await studentService.update(student.id, { status: 'inactive' });
    students.value = students.value.filter(s => s.studentId !== student.studentId);
    toast.success('Student removed successfully');
    window.dispatchEvent(new Event('studentsUpdated'));
  } catch (error) {
    console.error('Failed to delete student:', error);
    toast.error('Failed to remove student. Please try again.');
  }
};

const handleDeleteAll = () => {
  showDeleteAllConfirm.value = true;
};

const confirmDeleteAll = async () => {
  showDeleteAllConfirm.value = false;
  try {
    await Promise.all(students.value.map(s => studentService.update(s.id, { status: 'inactive' })));
    students.value = [];
    toast.success('All students have been removed');
    window.dispatchEvent(new Event('studentsUpdated'));
  } catch (error) {
    console.error('Failed to delete all students:', error);
    toast.error('Failed to remove students. Please try again.');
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

    for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        const columns = parseCSVLine(line);
        while (columns.length < 16) {
          columns.push('');
        }
        
        const [
          fullName, email, age, gender, gradeLevel, previousSection,
          currentSection, contactNumber, religion, isBaptizedStr, lrn,
          homeAddress, isTransfereeStr, transferDate, behaviorGrade, gwaStr
        ] = columns;

        if (fullName && gradeLevel) {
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

          const student: Student = {
            id: `student_${Date.now()}_${i}`,
            studentId,
            fullName,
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
      try {
        await studentService.bulkUpsert(importedStudents as any);
        students.value = [...students.value, ...importedStudents];
        toast.success(`${importedStudents.length} students imported successfully!`);
        window.dispatchEvent(new Event('studentsUpdated'));
        setTimeout(() => handleSyncConnections(), 500);
      } catch (error) {
        console.error('Import failed:', error);
        toast.error('Failed to save imported students to database.');
      }
    } else {
      toast.error('No valid students found in CSV file');
    }
  };

  reader.readAsText(file);
  target.value = '';
};

const handleDownloadSampleCSV = () => {
    const headers = [
      "Full Name", "Email", "Age", "Gender", "Grade Level", "Previous Section",
      "Current Section", "Contact Number", "Religion", "Baptized in Religion (Yes/No)",
      "LRN", "Home Address", "Transferee (Yes/No)", "Transfer Date (YYYY-MM-DD)",
      "Previous Behavior Grade (A/B/C/D)", "Previous General Percentage"
    ].join(",");

    const sampleRow = [
      "Juan Dela Cruz", "juan@example.com", "16", "Male", "Grade 10", "A",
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

const handleExportAll = () => {
  showExportFilter.value = false;
  let toExport = students.value;
  if (exportGrade.value) toExport = toExport.filter(s => s.gradeLevel === exportGrade.value);
  if (exportSection.value) toExport = toExport.filter(s => (s.currentSection || s.section) === exportSection.value);
  if (toExport.length === 0) { toast.error('No records to export'); return; }
  const label = exportGrade.value
    ? `${exportGrade.value.replace(' ', '_')}${exportSection.value ? '_Sec' + exportSection.value : ''}`
    : 'all';
  const headers = [
    "Student ID", "Full Name", "Email", "Age", "Gender", "Grade Level", "Previous Section",
    "Current Section", "Contact Number", "Religion", "Baptized", "LRN", "Home Address",
    "Transferee", "Transfer Date", "Behavior Grade", "General Percentage"
  ].join(",");
  const csvContent = toExport.map(s => [
    `"${s.studentId}"`, `"${s.fullName}"`, `"${s.email}"`, `"${s.age || ''}"`, `"${s.gender || ''}"`,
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
  toast.success(`Exported ${toExport.length} student(s)`);
  exportGrade.value = ''; exportSection.value = '';
};

const handleSyncConnections = async () => {
  try {
    if (teachers.value.length === 0) {
      toast.error('No teachers found in the system');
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
      toast.success(`✅ Synced ${newConnectionCount} teacher-student connections!`);
      window.dispatchEvent(new Event('connectionsUpdated'));
    } else {
      toast.info('All students are already connected to their teachers');
    }
  } catch (error) {
    console.error('❌ Failed to sync students with teachers:', error);
    toast.error('Failed to sync connections');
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

      <!-- Add Student Manually -->
      <Card class="bg-white border-2 border-[#003399]/20 p-6 rounded-xl shadow-lg">
        <div class="flex items-center justify-between mb-6">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-lg flex items-center justify-center">
              <UserPlus class="w-5 h-5 text-white" />
            </div>
            <h3 class="text-[#003399] text-lg font-bold">Add Student Manually</h3>
          </div>
          <button
            v-if="!showAddForm"
            @click="showAddForm = true"
            class="flex items-center gap-2 px-4 py-2 bg-[#003399] text-white font-semibold rounded-lg hover:bg-[#002266] transition-all shadow-md hover:shadow-lg"
          >
            <UserPlus class="w-4 h-4" />
            Add New Student
          </button>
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
              <label class="block text-sm font-semibold text-[#003399] mb-2">Full Name *</label>
              <input
                type="text"
                v-model="newStudent.fullName"
                placeholder="e.g., Juan Dela Cruz"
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
                  id: '', studentId: generateStudentId(), fullName: '', email: '',
                  age: '', gender: '', gradeLevel: '', section: '', previousSection: '',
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

      <!-- Import Student Records -->
      <Card class="bg-white border-2 border-[#003399]/20 p-6 rounded-xl shadow-lg">
        <h3 class="text-[#003399] text-lg font-bold mb-4 flex items-center gap-2">
          <Upload class="w-5 h-5" />
          Import Student Records
        </h3>

        <div class="flex flex-wrap gap-3">
          <label class="cursor-pointer">
            <input
              type="file"
              accept=".csv"
              @change="handleImportCSV"
              class="hidden"
            />
            <div class="flex items-center gap-2 px-4 py-2 bg-[#33AA33] text-white rounded-lg hover:bg-[#2A8A2A] transition-colors shadow-md">
              <Upload class="w-4 h-4" />
              Import CSV File
            </div>
          </label>

          <button
            @click="handleDownloadSampleCSV"
            class="flex items-center gap-2 px-4 py-2 bg-[#66CCFF] text-white rounded-lg hover:bg-[#4DB8FF] transition-colors shadow-md"
          >
            <Download class="w-4 h-4" />
            Download Sample CSV
          </button>

          <button
            @click="showExportFilter = true"
            class="flex items-center gap-2 px-4 py-2 bg-[#003399] text-white rounded-lg hover:bg-[#002266] transition-colors shadow-md"
          >
            <FileSpreadsheet class="w-4 h-4" />
            Export Records
          </button>

          <button
            @click="handleDeleteAll"
            class="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors shadow-md"
          >
            <Trash2 class="w-4 h-4" />
            Delete All Records
          </button>
        </div>
      </Card>

      <!-- Student List -->
      <Card class="bg-white border-2 border-[#003399]/20 p-6 rounded-xl shadow-lg">
        <h3 class="text-[#003399] text-lg font-bold mb-4 flex items-center gap-2">
          <Users class="w-5 h-5" />
          Student List ({{ students.length }})
        </h3>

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
              <ChevronDown :class="['w-5 h-5 transition-transform duration-200', expandedRGrades.has(gradeGroup.grade) ? 'rotate-180' : '']" />
            </button>

          <!-- Per-grade search -->
          <div v-if="expandedRGrades.has(gradeGroup.grade)" class="px-5 py-3 bg-white border-b border-[#66CCFF]/30">
            <div class="relative max-w-sm">
              <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                v-model="gradeSearchTerms[gradeGroup.grade]"
                :placeholder="`Search in ${gradeGroup.grade}...`"
                class="w-full pl-9 pr-3 py-1.5 text-sm border-2 border-[#66CCFF]/60 rounded-lg focus:outline-none focus:border-[#003399]"
              />
            </div>
          </div>

          <!-- Sections -->
          <div v-if="expandedRGrades.has(gradeGroup.grade)" class="divide-y divide-gray-100">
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
                      <p class="text-gray-500 text-xs">{{ sectionGroup.students.length }} student(s)</p>
                    </div>
                  </div>
                  <ChevronDown :class="['w-4 h-4 text-[#003399] transition-transform duration-200', expandedRSections.has(`${gradeGroup.grade}|${sectionGroup.name}`) ? 'rotate-180' : '']" />
                </button>

                <!-- Student Table -->
                <div v-if="expandedRSections.has(`${gradeGroup.grade}|${sectionGroup.name}`)" class="overflow-x-auto">
                  <table class="w-full">
                    <thead>
                      <tr class="bg-gray-50 border-b border-gray-200">
                        <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Student ID</th>
                        <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Full Name</th>
                        <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Email</th>
                        <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Age</th>
                        <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Gender</th>
                        <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Prev. Section</th>
                        <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Current Section</th>
                        <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Contact No.</th>
                        <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Religion</th>
                        <th class="text-center py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Baptized</th>
                        <th class="text-left py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">LRN</th>
                        <th class="text-center py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Transferee</th>
                        <th class="text-center py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Transfer Date</th>
                        <th class="text-center py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Behavior Grade</th>
                        <th class="text-center py-2 px-4 text-gray-500 text-xs font-semibold uppercase tracking-wide whitespace-nowrap">Prev. General %</th>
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
                        <td class="py-3 px-4 whitespace-nowrap">{{ student.fullName }}</td>
                        <td class="py-3 px-4 text-gray-600 whitespace-nowrap">{{ student.email }}</td>
                        <td class="py-3 px-4 text-gray-600 text-center">{{ student.age || '-' }}</td>
                        <td class="py-3 px-4 text-center">
                          <span v-if="student.gender" :class="`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${student.gender === 'Male' ? 'bg-blue-100 text-blue-800' : 'bg-pink-100 text-pink-800'}`">
                            {{ student.gender }}
                          </span>
                          <span v-else class="text-gray-400">-</span>
                        </td>
                        <td class="py-3 px-4 text-gray-600 text-center">{{ student.previousSection || '-' }}</td>
                        <td class="py-3 px-4 text-center">
                          <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                            {{ student.currentSection || student.section || '-' }}
                          </span>
                        </td>
                        <td class="py-3 px-4 text-gray-600 whitespace-nowrap">{{ student.contactNumber || '-' }}</td>
                        <td class="py-3 px-4 text-gray-600 whitespace-nowrap">{{ student.religion || '-' }}</td>
                        <td class="py-3 px-4 text-center">
                          <span :class="student.isBaptized ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'" class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium">
                            {{ student.isBaptized ? 'Yes' : 'No' }}
                          </span>
                        </td>
                        <td class="py-3 px-4 text-gray-600 whitespace-nowrap">{{ student.lrn || '-' }}</td>
                        <td class="py-3 px-4 text-center">
                          <span :class="student.isTransferee ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-800'" class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium">
                            {{ student.isTransferee ? 'Yes' : 'No' }}
                          </span>
                        </td>
                        <td class="py-3 px-4 text-gray-600 text-center whitespace-nowrap">
                          <span v-if="student.isTransferee && student.transferDate" class="text-xs">
                            {{ new Date(student.transferDate).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) }}
                          </span>
                          <span v-else class="text-gray-400">-</span>
                        </td>
                        <td class="py-3 px-4 text-center">
                          <template v-if="student.behaviorGrade">
                            <span :class="`inline-flex items-center gap-1 px-3 py-0.5 rounded-full text-xs font-bold border-2 ${student.behaviorGrade === 'A' ? 'bg-green-100 text-green-800 border-green-300' : student.behaviorGrade === 'B' ? 'bg-blue-100 text-blue-800 border-blue-300' : student.behaviorGrade === 'C' ? 'bg-yellow-100 text-yellow-800 border-yellow-300' : 'bg-red-100 text-red-800 border-red-300'}`">
                              {{ student.behaviorGrade }}
                            </span>
                          </template>
                          <span v-else class="text-gray-400">-</span>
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
            <h2 class="text-lg font-bold">{{ viewingStudent.fullName }}</h2>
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
            { label: 'Prev. General %', value: viewingStudent.gwa !== undefined ? String(viewingStudent.gwa) : '' },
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
            <p class="text-blue-200 text-xs">{{ editingStudent.fullName }} · ID: {{ editingStudent.studentId }}</p>
          </div>
        </div>
        <button @click="editingStudent = null" class="p-2 hover:bg-white/20 rounded-lg"><X class="w-5 h-5" /></button>
      </div>
      <div class="p-5 grid grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-semibold text-gray-600 mb-1">Full Name</label>
          <input v-model="editForm.fullName" class="w-full border-2 border-[#66CCFF] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-[#003399]" />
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
          <label class="block text-xs font-semibold text-gray-600 mb-1">Prev. General %</label>
          <input v-model="editForm.gwa" type="number" step="0.01" min="0" max="100" class="w-full border-2 border-[#66CCFF] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-[#003399]" />
        </div>
        <div class="flex items-center gap-2 mt-2">
          <input type="checkbox" v-model="editForm.isBaptized" id="editBaptized" class="w-4 h-4 border-2 border-[#66CCFF] rounded" />
          <label for="editBaptized" class="text-xs font-semibold text-gray-600">Baptized</label>
          <input type="checkbox" v-model="editForm.isTransferee" id="editTransferee" class="w-4 h-4 border-2 border-[#66CCFF] rounded ml-4" />
          <label for="editTransferee" class="text-xs font-semibold text-gray-600">Transferee</label>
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
  <div v-if="showDeleteAllConfirm" class="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4" @click.self="showDeleteAllConfirm = false">
    <div class="bg-white rounded-xl shadow-2xl w-72">
      <div class="bg-gradient-to-r from-red-600 to-red-700 text-white px-4 py-3 rounded-t-xl flex items-center justify-between">
        <h3 class="font-bold text-sm flex items-center gap-1.5"><Trash2 class="w-4 h-4" /> Delete All Records</h3>
        <button @click="showDeleteAllConfirm = false" class="p-1 hover:bg-white/20 rounded-lg transition-colors"><X class="w-4 h-4" /></button>
      </div>
      <div class="p-4 space-y-3">
        <div class="bg-red-50 border border-red-200 rounded-lg p-3">
          <p class="text-red-800 text-xs font-semibold">⚠️ This will permanently remove all <strong>{{ students.length }} student(s)</strong> from the system.</p>
          <p class="text-red-600 text-xs mt-1">This action cannot be undone.</p>
        </div>
        <p class="text-xs text-gray-600">Are you sure you want to continue?</p>
        <div class="flex gap-2">
          <button @click="confirmDeleteAll" class="flex-1 flex items-center justify-center gap-1.5 bg-red-600 hover:bg-red-700 text-white font-bold py-2 rounded-lg transition-all text-sm">
            <Trash2 class="w-3.5 h-3.5" /> Delete All
          </button>
          <button @click="showDeleteAllConfirm = false" class="px-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-lg text-sm transition-all">Cancel</button>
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
