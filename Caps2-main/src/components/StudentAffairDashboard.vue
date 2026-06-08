<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import {
  AlertTriangle,
  Upload,
  Download,
  FileSpreadsheet,
  Trash2,
  UserPlus,
  X,
  Calendar
} from 'lucide-vue-next';
import { studentService } from '../services/studentService';
import { incidentService } from '../services/incidentService';

import PageContainer from './ui/page-container.vue';
import PageHeader from './ui/page-header.vue';
import { Card } from './ui/card';
import ActionButton from './ui/action-button.vue';

interface Props {
  studentAffairName: string;
  studentAffairEmail: string;
}

const props = defineProps<Props>();

interface Student {
  studentId: string;
  fullName: string;
  email: string;
  gradeLevel: string;
}

interface BehaviorRecord {
  id: string;
  studentId: string;
  studentName: string;
  reason: string;
  createdAt: string;
  createdBy: string;
}

const students = ref<Student[]>([]);
const behaviorRecords = ref<BehaviorRecord[]>([]);
const showAddModal = ref(false);

const newRecord = ref({
  studentId: '',
  studentName: '',
  reason: ''
});

const studentSearch = ref('');
const showStudentDropdown = ref(false);

const filteredStudents = computed(() => {
  const q = studentSearch.value.toLowerCase().trim();
  let results = students.value;
  if (q) {
    results = students.value.filter(
      s => s.fullName.toLowerCase().includes(q) || s.studentId.toLowerCase().includes(q)
    );
  }
  return results.slice(0, 50);
});

const selectStudent = (student: Student) => {
  newRecord.value.studentId = student.studentId;
  newRecord.value.studentName = student.fullName;
  studentSearch.value = `${student.studentId} - ${student.fullName}`;
  showStudentDropdown.value = false;
};

const clearStudent = () => {
  newRecord.value.studentId = '';
  newRecord.value.studentName = '';
  studentSearch.value = '';
  showStudentDropdown.value = false;
};

const loadStudents = async () => {
  try {
    const all = await studentService.getAll();
    students.value = all.filter(s => s.status === 'active');
  } catch (error) {
    console.error('Failed to load students:', error);
  }
};

const loadBehaviorRecords = async () => {
  try {
    const all = await incidentService.getAll();
    behaviorRecords.value = all.filter(r => r.recordType === 'incident');
  } catch (error) {
    console.error('Failed to load behavior records:', error);
  }
};

onMounted(async () => {
  await loadStudents();
  await loadBehaviorRecords();
});

const studentsWithRecords = computed(() => {
  const uniqueIds = new Set(behaviorRecords.value.map(r => r.studentId));
  return uniqueIds.size;
});

const handleAddRecord = async () => {
  if (!newRecord.value.studentId || !newRecord.value.reason.trim()) {
    alert('Please select a student and enter reason/details');
    return;
  }

  const student = students.value.find(s => s.studentId === newRecord.value.studentId);
  if (!student) {
    alert('Student not found');
    return;
  }

  const record: BehaviorRecord = {
    id: `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
    studentId: newRecord.value.studentId,
    studentName: student.fullName,
    reason: newRecord.value.reason,
    createdAt: new Date().toISOString(),
    createdBy: props.studentAffairEmail
  };

  try {
    await incidentService.create({ ...record, recordType: 'incident' });
    behaviorRecords.value = [...behaviorRecords.value, record];
    alert('Behavior record added successfully!');
    showAddModal.value = false;
    newRecord.value = { studentId: '', studentName: '', reason: '' };
    studentSearch.value = '';
    showStudentDropdown.value = false;
  } catch (error) {
    console.error('Failed to add record:', error);
    alert('Failed to add record. Please try again.');
  }
};

const handleDeleteRecord = async (id: string) => {
  if (!await (window as any).$confirm('Are you sure you want to delete this behavior record?')) return;
  try {
    await incidentService.delete(id);
    behaviorRecords.value = behaviorRecords.value.filter(r => r.id !== id);
    alert('Behavior record deleted');
  } catch (error) {
    console.error('Failed to delete record:', error);
    alert('Failed to delete record. Please try again.');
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
    const importedRecords: BehaviorRecord[] = [];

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
        while (columns.length < 3) columns.push('');
        const [studentId, studentName, reason] = columns;
        
        if (studentId && studentName && reason) {
          importedRecords.push({
            id: `${Date.now()}-${i}-${Math.random().toString(36).substring(2, 9)}`,
            studentId,
            studentName,
            reason,
            createdAt: new Date().toISOString(),
            createdBy: props.studentAffairEmail
          });
        }
    }

    if (importedRecords.length > 0) {
      try {
        await incidentService.bulkInsert(importedRecords.map(r => ({ ...r, recordType: 'incident' as const })));
        behaviorRecords.value = [...behaviorRecords.value, ...importedRecords];
        alert(`${importedRecords.length} behavior records imported successfully!`);
      } catch (error) {
        console.error('Import failed:', error);
        alert('Failed to save imported records to database.');
      }
    } else {
      alert('No valid records found in CSV file');
    }
  };

  reader.readAsText(file);
  target.value = '';
};

const handleDownloadSampleCSV = () => {
    const sampleCSV = `Student ID,Student Name,Reason/Details
2024001,Juan Dela Cruz,Late to class multiple times
2024002,Maria Santos,Disruptive behavior
2024003,Pedro Garcia,Incomplete homework`;

    const blob = new Blob([sampleCSV], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'behavior_records_sample.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
};

const handleExportAllRecords = () => {
  if (behaviorRecords.value.length === 0) {
    alert('No behavior records to export');
    return;
  }

  const csvContent = `Student ID,Student Name,Reason/Details,Created At,Created By\n` +
    behaviorRecords.value.map(r => 
      `${r.studentId},${r.studentName},"${r.reason}",${new Date(r.createdAt).toLocaleString()},${r.createdBy}`
    ).join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv' });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `behavior_records_export_${new Date().toISOString().split('T')[0]}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);

  alert('Behavior records exported successfully!');
};

const handleDeleteAllRecords = async () => {
  if (!await (window as any).$confirm('Are you sure you want to delete ALL behavior records? This action cannot be undone.')) return;
  try {
    await incidentService.deleteAllByType('incident');
    behaviorRecords.value = [];
    alert('All behavior records deleted');
  } catch (e) {
    alert('Failed to delete all records');
  }
};
</script>

<template>
  <PageContainer>
    <div class="space-y-8">
      <PageHeader
        title="Student Affair Dashboard"
        description="Manage list of students with behavior records"
        :icon="AlertTriangle"
      />

      <Card class="bg-gradient-to-r from-[#003399] to-[#0044CC] border-2 border-[#003399] p-8 rounded-xl shadow-lg text-center">
        <p class="text-[#99DDFF] text-sm font-semibold uppercase tracking-wide mb-2">
          STUDENTS WITH BEHAVIOR RECORDS
        </p>
        <p class="text-6xl font-bold text-white">{{ studentsWithRecords }}</p>
      </Card>

      <Card class="bg-blue-50 border-2 border-blue-200 p-4 rounded-xl">
        <p class="text-sm text-blue-900">
          <strong>Note:</strong> Student Affairs only documents behavior incidents. Previous Behavior Grades are assigned by the Registrar only.
        </p>
      </Card>

      <Card class="bg-white border-2 border-[#003399]/20 p-6 rounded-xl shadow-lg">
        <div class="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-lg flex items-center justify-center shrink-0">
              <UserPlus class="w-5 h-5 text-white" />
            </div>
            <h3 class="text-[#003399] text-lg font-bold whitespace-nowrap">Manage Behavior Records</h3>
          </div>
          <div class="flex flex-wrap items-center gap-3">
            <button
              @click="showAddModal = true"
              class="flex items-center gap-2 px-4 py-2 bg-[#003399] text-white text-sm font-semibold rounded-lg hover:bg-[#002266] transition-colors shadow-md"
            >
              <UserPlus class="w-4 h-4" />
              Add Record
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
              @click="handleExportAllRecords"
              class="flex items-center gap-2 px-4 py-2 bg-[#003399] text-white text-sm font-semibold rounded-lg hover:bg-[#002266] transition-colors shadow-md"
            >
              <FileSpreadsheet class="w-4 h-4" />
              Export
            </button>

            <button
              @click="handleDeleteAllRecords"
              class="flex items-center gap-2 px-4 py-2 bg-red-600 text-white text-sm font-semibold rounded-lg hover:bg-red-700 transition-colors shadow-md"
            >
              <Trash2 class="w-4 h-4" />
              Delete All
            </button>
          </div>
        </div>
      </Card>

      <Card class="bg-white border-2 border-[#003399]/20 p-6 rounded-xl shadow-lg mb-12">
        <h3 class="text-[#003399] text-lg font-bold mb-4 flex items-center gap-2">
          <AlertTriangle class="w-5 h-5" />
          Behavior Records ({{ behaviorRecords.length }})
        </h3>

        <div v-if="behaviorRecords.length === 0" class="text-center py-12 text-gray-500">
          <AlertTriangle class="w-16 h-16 mx-auto mb-4 opacity-30" />
          <p>No records found. Add or import behavior records first.</p>
        </div>
        <div v-else class="overflow-x-auto">
          <table class="w-full">
            <thead>
              <tr class="border-b-2 border-[#66CCFF]">
                <th class="text-left py-3 px-4 text-[#003399] font-semibold">Student ID</th>
                <th class="text-left py-3 px-4 text-[#003399] font-semibold">Student Name</th>
                <th class="text-left py-3 px-4 text-[#003399] font-semibold">Reason/Details</th>
                <th class="text-left py-3 px-4 text-[#003399] font-semibold">Date Added</th>
                <th class="text-center py-3 px-4 text-[#003399] font-semibold">Action</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="record in behaviorRecords" :key="record.id" class="border-b border-gray-200 hover:bg-[#F0F8FF] transition-colors">
                <td class="py-3 px-4 text-gray-600">{{ record.studentId }}</td>
                <td class="py-3 px-4 font-semibold">{{ record.studentName }}</td>
                <td class="py-3 px-4 text-gray-600">{{ record.reason }}</td>
                <td class="py-3 px-4 text-gray-600 text-sm">
                  {{ new Date(record.createdAt).toLocaleDateString() }}
                </td>
                <td class="py-3 px-4 text-center">
                  <button
                    @click="handleDeleteRecord(record.id)"
                    class="text-red-600 hover:text-red-800 transition-colors"
                  >
                    <Trash2 class="w-4 h-4 mx-auto" />
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>

      <!-- Add Behavior Record Modal -->
      <div v-if="showAddModal" class="fixed inset-0 bg-white/60 backdrop-blur-sm flex items-center justify-center z-50">
        <div class="bg-white rounded-2xl shadow-xl max-w-md w-full border-2 border-[#66CCFF]/30">
          <div class="flex items-center justify-between p-6 border-b-2 border-[#66CCFF]">
            <h3 class="text-[#003399] text-xl font-bold">Add Behavior Record</h3>
            <button
              @click="showAddModal = false; newRecord = { studentId: '', studentName: '', reason: '' }; studentSearch = ''; showStudentDropdown = false"
              class="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <X class="w-5 h-5 text-gray-600" />
            </button>
          </div>

          <div class="p-6 space-y-4">
            <div class="relative">
              <label class="block text-sm font-semibold text-[#003399] mb-2">
                Select Student *
              </label>
              <div class="relative">
                <input
                  v-model="studentSearch"
                  type="text"
                  placeholder="Search by name or ID..."
                  class="w-full px-4 py-2 pr-10 border-2 border-[#66CCFF] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003399]"
                  @focus="showStudentDropdown = true"
                  @input="newRecord.studentId = ''; newRecord.studentName = ''; showStudentDropdown = true"
                  autocomplete="off"
                />
                <button
                  v-if="studentSearch"
                  @click="clearStudent"
                  type="button"
                  class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  <X class="w-4 h-4" />
                </button>
              </div>
              <div
                v-if="showStudentDropdown && filteredStudents.length > 0"
                class="absolute z-10 mt-1 w-full bg-white border-2 border-[#66CCFF] rounded-lg shadow-lg max-h-48 overflow-y-auto"
              >
                <button
                  v-for="student in filteredStudents"
                  :key="student.studentId"
                  type="button"
                  class="w-full text-left px-4 py-2 hover:bg-[#F0F8FF] transition-colors text-sm"
                  @mousedown.prevent="selectStudent(student)"
                >
                  <span class="font-semibold text-[#003399]">{{ student.studentId }}</span>
                  <span class="text-gray-600"> — {{ student.fullName }}</span>
                </button>
              </div>
              <div
                v-if="showStudentDropdown && studentSearch && filteredStudents.length === 0"
                class="absolute z-10 mt-1 w-full bg-white border-2 border-[#66CCFF] rounded-lg shadow-lg px-4 py-3 text-sm text-gray-500"
              >
                No students found.
              </div>
              <!-- Close dropdown on outside click -->
              <div
                v-if="showStudentDropdown"
                class="fixed inset-0 z-0"
                @mousedown="showStudentDropdown = false"
              />
            </div>

            <div>
              <label class="block text-sm font-semibold text-[#003399] mb-2">
                Reason / Details *
              </label>
              <textarea
                v-model="newRecord.reason"
                placeholder="e.g., Did not observe the disciplinary records"
                rows="4"
                class="w-full px-4 py-2 border-2 border-[#66CCFF] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003399] resize-none"
              ></textarea>
            </div>
          </div>

          <div class="flex gap-3 p-6 border-t-2 border-[#66CCFF]">
            <button
              @click="showAddModal = false; newRecord = { studentId: '', studentName: '', reason: '' }; studentSearch = ''; showStudentDropdown = false"
              class="flex-1 px-4 py-2 border-2 border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-semibold"
            >
              Cancel
            </button>
            <button
              @click="handleAddRecord"
              class="flex-1 px-4 py-2 bg-[#33AA33] text-white rounded-lg hover:bg-[#2A8A2A] transition-colors font-semibold shadow-md"
            >
              Add Record
            </button>
          </div>
        </div>
      </div>
    </div>
  </PageContainer>
</template>
