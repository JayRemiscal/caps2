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
  Search,
  ShieldAlert,
  Users,
  Calendar
} from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
import { studentService } from '../services/studentService';
import { incidentService } from '../services/incidentService';
import BaseModal from './common/BaseModal.vue';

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
const recordSearch = ref('');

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

const filteredBehaviorRecords = computed(() => {
  const q = recordSearch.value.toLowerCase().trim();
  if (!q) return behaviorRecords.value;
  return behaviorRecords.value.filter(
    r =>
      r.studentName.toLowerCase().includes(q) ||
      r.studentId.toLowerCase().includes(q) ||
      r.reason.toLowerCase().includes(q)
  );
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

const closeAddModal = () => {
  showAddModal.value = false;
  newRecord.value = { studentId: '', studentName: '', reason: '' };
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
    closeAddModal();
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
  <div class="sa-root">
    <!-- 30% Opacity School Seal Watermark matching LandingPage -->
    <div class="sa-watermark-sticky" aria-hidden="true">
      <div class="sa-watermark-frame">
        <img :src="mmaLogo" alt="" />
      </div>
    </div>

    <div class="sa-inner">
      <!-- Management Header & Quick Actions Card -->
      <section class="sa-card" aria-labelledby="sa-manage-heading">
        <header class="sa-card-head">
          <div class="sa-head-left">
            <span class="sa-ico sa-ico--gold" aria-hidden="true"><ShieldAlert /></span>
            <div>
              <h1 id="sa-manage-heading">Manage Behavior Records</h1>
              <p class="sa-sub">Record student disciplinary incidents for candidate eligibility screening</p>
            </div>
          </div>

          <div class="sa-head-badges">
            <span class="sa-pill sa-pill--amber">
              <AlertTriangle aria-hidden="true" />
              <span class="sa-num">{{ behaviorRecords.length }}</span>
              {{ behaviorRecords.length === 1 ? 'record' : 'records' }}
            </span>
            <span class="sa-pill sa-pill--blue">
              <Users aria-hidden="true" />
              <span class="sa-num">{{ studentsWithRecords }}</span>
              flagged {{ studentsWithRecords === 1 ? 'student' : 'students' }}
            </span>
          </div>
        </header>

        <div class="sa-card-body">
          <div class="sa-actions-bar">
            <button
              type="button"
              @click="showAddModal = true"
              class="sa-btn sa-btn--brand"
            >
              <UserPlus aria-hidden="true" />
              Add Record
            </button>

            <label class="sa-file-label">
              <input
                type="file"
                accept=".csv"
                @change="handleImportCSV"
                class="sa-file-input"
              />
              <span class="sa-btn sa-btn--green">
                <Upload aria-hidden="true" />
                Import CSV
              </span>
            </label>

            <button
              type="button"
              @click="handleDownloadSampleCSV"
              class="sa-btn sa-btn--ghost"
            >
              <Download aria-hidden="true" />
              Sample CSV
            </button>

            <button
              type="button"
              @click="handleExportAllRecords"
              class="sa-btn sa-btn--soft"
            >
              <FileSpreadsheet aria-hidden="true" />
              Export
            </button>

            <button
              type="button"
              @click="handleDeleteAllRecords"
              class="sa-btn sa-btn--danger sa-actions-end"
            >
              <Trash2 aria-hidden="true" />
              Delete All
            </button>
          </div>
        </div>
      </section>

      <!-- Behavior Records Table / List Card -->
      <section class="sa-card" aria-labelledby="sa-records-heading">
        <header class="sa-card-head sa-card-head--amber">
          <div class="sa-head-left">
            <span class="sa-ico sa-ico--amber sa-ico--sm" aria-hidden="true"><AlertTriangle /></span>
            <div>
              <h2 id="sa-records-heading">Behavior Records</h2>
              <p class="sa-sub">All recorded student incidents and review dates</p>
            </div>
          </div>

          <span class="sa-pill sa-pill--amber sa-num">{{ behaviorRecords.length }}</span>
        </header>

        <div v-if="behaviorRecords.length === 0" class="sa-empty">
          <div class="sa-empty-ico" aria-hidden="true"><AlertTriangle /></div>
          <h3>No behavior records</h3>
          <p>No records found. Add or import behavior records first.</p>
        </div>

        <template v-else>
          <div class="sa-search-bar">
            <div class="sa-search-wrap">
              <Search class="sa-search-ico" aria-hidden="true" />
              <input
                v-model="recordSearch"
                type="text"
                placeholder="Search by student ID, name, or reason…"
                aria-label="Search behavior records"
                class="sa-search-input sa-search-input--clear"
              />
              <button
                v-if="recordSearch"
                type="button"
                @click="recordSearch = ''"
                aria-label="Clear search"
                class="sa-search-clear"
              >
                <X aria-hidden="true" />
              </button>
            </div>
            <p v-if="recordSearch" class="sa-search-meta">
              Showing <span class="sa-num">{{ filteredBehaviorRecords.length }}</span> of <span class="sa-num">{{ behaviorRecords.length }}</span> records
            </p>
          </div>

          <div v-if="filteredBehaviorRecords.length === 0" class="sa-empty">
            <div class="sa-empty-ico" aria-hidden="true"><Search /></div>
            <h3>No matching records</h3>
            <p>Try a different student name, ID, or keyword.</p>
            <button type="button" @click="recordSearch = ''" class="sa-btn sa-btn--ghost sa-btn--sm sa-empty-btn">
              Clear search
            </button>
          </div>

          <template v-else>
            <!-- Desktop Table -->
            <div class="sa-table-wrap sa-desktop-only">
              <table class="sa-table">
                <thead>
                  <tr>
                    <th scope="col">Student ID</th>
                    <th scope="col">Student Name</th>
                    <th scope="col">Reason / Details</th>
                    <th scope="col">Date Added</th>
                    <th scope="col" class="th-center">Action</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="record in filteredBehaviorRecords" :key="record.id">
                    <td>
                      <span class="sa-id-pill sa-num">{{ record.studentId }}</span>
                    </td>
                    <td>
                      <span class="sa-name-cell">{{ record.studentName }}</span>
                    </td>
                    <td class="sa-reason-cell">{{ record.reason }}</td>
                    <td class="sa-muted-cell sa-num">
                      <span class="sa-date-inline">
                        <Calendar aria-hidden="true" />
                        {{ new Date(record.createdAt).toLocaleDateString() }}
                      </span>
                    </td>
                    <td class="td-center">
                      <button
                        type="button"
                        @click="handleDeleteRecord(record.id)"
                        aria-label="Delete behavior record"
                        title="Delete record"
                        class="sa-icon-btn sa-icon-btn--del"
                      >
                        <Trash2 aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- Mobile Card List -->
            <div class="sa-mobile-list sa-mobile-only">
              <article v-for="record in filteredBehaviorRecords" :key="record.id" class="sa-mobile-card">
                <div class="sa-mobile-top">
                  <div>
                    <p class="sa-name-cell">{{ record.studentName }}</p>
                    <div class="sa-mobile-meta">
                      <span class="sa-id-pill sa-num">{{ record.studentId }}</span>
                      <span class="sa-date-inline sa-muted-cell sa-num">
                        <Calendar aria-hidden="true" />
                        {{ new Date(record.createdAt).toLocaleDateString() }}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    @click="handleDeleteRecord(record.id)"
                    aria-label="Delete behavior record"
                    class="sa-icon-btn sa-icon-btn--del"
                  >
                    <Trash2 aria-hidden="true" />
                  </button>
                </div>
                <p class="sa-mobile-reason">{{ record.reason }}</p>
              </article>
            </div>
          </template>
        </template>
      </section>

      <!-- Add Behavior Record Modal -->
      <BaseModal v-model:open="showAddModal" maxWidth="md">
        <header class="sa-modal-head">
          <div class="sa-modal-head-left">
            <span class="sa-modal-ico" aria-hidden="true"><UserPlus /></span>
            <div>
              <h2>Add Behavior Record</h2>
              <p>Assign an incident note to an active student</p>
            </div>
          </div>
          <button
            type="button"
            @click="closeAddModal"
            aria-label="Close modal"
            class="sa-modal-close"
          >
            <X aria-hidden="true" />
          </button>
        </header>

        <div class="sa-modal-body">
          <div class="sa-modal-field sa-dropdown-anchor">
            <label for="sa-student-search" class="sa-modal-label">Select Student *</label>
            <div class="sa-modal-input-wrap">
              <Search class="sa-modal-input-ico" aria-hidden="true" />
              <input
                id="sa-student-search"
                v-model="studentSearch"
                type="text"
                placeholder="Search by name or ID…"
                class="sa-modal-input sa-modal-input--with-icons"
                @focus="showStudentDropdown = true"
                @input="newRecord.studentId = ''; newRecord.studentName = ''; showStudentDropdown = true"
                autocomplete="off"
              />
              <button
                v-if="studentSearch"
                @click="clearStudent"
                type="button"
                aria-label="Clear selected student"
                class="sa-modal-clear"
              >
                <X aria-hidden="true" />
              </button>
            </div>

            <div
              v-if="showStudentDropdown && filteredStudents.length > 0"
              class="sa-modal-dropdown"
              role="listbox"
              aria-label="Matching students"
            >
              <button
                v-for="student in filteredStudents"
                :key="student.studentId"
                type="button"
                role="option"
                class="sa-modal-option"
                @mousedown.prevent="selectStudent(student)"
              >
                <span class="sa-id-pill sa-num">{{ student.studentId }}</span>
                <span class="sa-modal-option-name">{{ student.fullName }}</span>
              </button>
            </div>

            <div
              v-if="showStudentDropdown && studentSearch && filteredStudents.length === 0"
              class="sa-modal-dropdown sa-modal-dropdown--empty"
            >
              No students found.
            </div>

            <div
              v-if="showStudentDropdown"
              class="sa-modal-dropdown-backdrop"
              @mousedown="showStudentDropdown = false"
            />
          </div>

          <div class="sa-modal-field">
            <label for="sa-reason-input" class="sa-modal-label">Reason / Details *</label>
            <textarea
              id="sa-reason-input"
              v-model="newRecord.reason"
              placeholder="e.g., Did not observe the disciplinary records"
              rows="4"
              class="sa-modal-textarea"
            ></textarea>
          </div>
        </div>

        <footer class="sa-modal-footer">
          <button
            type="button"
            @click="closeAddModal"
            class="sa-btn sa-btn--ghost sa-btn--flex"
          >
            Cancel
          </button>
          <button
            type="button"
            @click="handleAddRecord"
            class="sa-btn sa-btn--brand sa-btn--flex"
          >
            Add Record
          </button>
        </footer>
      </BaseModal>
    </div>
  </div>
</template>

<style scoped>
.sa-root {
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

.sa-watermark-sticky {
  position: sticky;
  top: 0;
  height: 0;
  z-index: 0;
  pointer-events: none;
  overflow: visible;
}

.sa-watermark-frame {
  height: calc(100vh - 80px);
  display: grid;
  place-items: center;
  overflow: hidden;
}

.sa-watermark-frame img {
  width: min(56vw, 460px);
  height: min(56vw, 460px);
  max-width: none;
  object-fit: contain;
  opacity: 0.3;
}

.sa-inner {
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

.sa-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 22px;
  box-shadow: 0 14px 32px rgba(15, 27, 61, 0.05);
  overflow: hidden;
}

.sa-card-head {
  padding: 18px 22px;
  background: var(--soft);
  border-bottom: 1px solid var(--line);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px 20px;
}

.sa-card-head--amber {
  background: #fffbeb;
  border-bottom-color: #fde68a;
}

.sa-head-left {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}

.sa-ico {
  width: 44px;
  height: 44px;
  border-radius: 13px;
  display: grid;
  place-items: center;
  flex: none;
}

.sa-ico--sm {
  width: 40px;
  height: 40px;
  border-radius: 12px;
}

.sa-ico svg {
  width: 21px;
  height: 21px;
}

.sa-ico--gold { background: var(--gold); color: #1a1300; }
.sa-ico--amber { background: #fef3c7; color: #b45309; }

.sa-card-head h1,
.sa-card-head h2 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.22rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--fg);
}

.sa-sub {
  margin: 2px 0 0;
  font-size: 0.84rem;
  color: var(--muted);
}

.sa-head-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.sa-card-body {
  padding: 18px 22px;
}

.sa-actions-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.sa-actions-end {
  margin-left: auto;
}

.sa-file-label {
  display: inline-flex;
  cursor: pointer;
  margin: 0;
}

.sa-file-input {
  display: none;
}

/* Search Bar */
.sa-search-bar {
  padding: 16px 22px 12px;
  border-bottom: 1px solid #e7edf7;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sa-search-wrap {
  position: relative;
}

.sa-search-ico {
  position: absolute;
  left: 14px;
  top: 50%;
  transform: translateY(-50%);
  width: 16px;
  height: 16px;
  color: var(--muted);
  pointer-events: none;
}

.sa-search-input {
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

.sa-search-input--clear {
  padding-right: 36px;
}

.sa-search-input:focus {
  border-color: var(--brand);
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
}

.sa-search-clear {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  border: 0;
  background: none;
  color: var(--muted);
  cursor: pointer;
  padding: 4px;
  display: grid;
  place-items: center;
}

.sa-search-clear svg {
  width: 15px;
  height: 15px;
}

.sa-search-meta {
  margin: 0;
  font-size: 0.78rem;
  color: var(--muted);
}

/* Desktop Table */
.sa-table-wrap {
  overflow-x: auto;
}

.sa-table {
  width: 100%;
  border-collapse: collapse;
}

.sa-table thead tr {
  background: #f8fafc;
  border-bottom: 1.5px solid var(--line);
}

.sa-table th {
  padding: 12px 18px;
  text-align: left;
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
  white-space: nowrap;
}

.th-center,
.td-center {
  text-align: center;
}

.sa-table tbody tr {
  border-bottom: 1px solid #e7edf7;
  transition: background-color 0.14s ease;
}

.sa-table tbody tr:last-child {
  border-bottom: 0;
}

.sa-table tbody tr:hover {
  background: rgba(238, 244, 255, 0.5);
}

.sa-table td {
  padding: 13px 18px;
  vertical-align: middle;
  font-size: 0.85rem;
}

.sa-name-cell {
  margin: 0;
  font-family: var(--head);
  font-weight: 700;
  font-size: 0.9rem;
  color: var(--fg);
}

.sa-reason-cell {
  color: #334155;
  line-height: 1.45;
  max-width: 420px;
}

.sa-muted-cell {
  color: var(--muted);
  font-size: 0.8rem;
}

.sa-date-inline {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}

.sa-date-inline svg {
  width: 13px;
  height: 13px;
  flex: none;
}

.sa-icon-btn {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  display: inline-grid;
  place-items: center;
  cursor: pointer;
  border: 1px solid;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.sa-icon-btn svg {
  width: 14px;
  height: 14px;
}

.sa-icon-btn--del {
  background: #fef2f2;
  border-color: #fecaca;
  color: #dc2626;
}

.sa-icon-btn--del:hover {
  background: #dc2626;
  border-color: #dc2626;
  color: #ffffff;
}

/* Mobile List */
.sa-mobile-list {
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sa-mobile-card {
  padding: 14px;
  border-radius: 16px;
  border: 1px solid var(--line);
  background: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sa-mobile-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.sa-mobile-meta {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.sa-mobile-reason {
  margin: 0;
  padding-top: 8px;
  border-top: 1px solid #eef2f7;
  font-size: 0.84rem;
  line-height: 1.45;
  color: #334155;
}

/* Empty State */
.sa-empty {
  padding: 44px 20px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.sa-empty-ico {
  width: 52px;
  height: 52px;
  border-radius: 16px;
  background: #fef3c7;
  color: #b45309;
  display: grid;
  place-items: center;
  margin-bottom: 4px;
}

.sa-empty-ico svg {
  width: 24px;
  height: 24px;
}

.sa-empty h3 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.05rem;
  font-weight: 700;
  color: var(--fg);
}

.sa-empty p {
  margin: 0;
  font-size: 0.84rem;
  color: var(--muted);
}

.sa-empty-btn {
  margin-top: 8px;
}

@media (min-width: 640px) {
  .sa-inner {
    padding: 22px 24px 40px;
  }
  .sa-desktop-only {
    display: block;
  }
  .sa-mobile-only {
    display: none;
  }
}

@media (max-width: 639.98px) {
  .sa-actions-end {
    margin-left: 0;
  }
  .sa-desktop-only {
    display: none;
  }
  .sa-mobile-only {
    display: flex;
  }
}

@media (min-width: 960px) {
  .sa-inner {
    padding: 24px 28px 44px;
  }
}
</style>

<style>
/* Shared Pills, Buttons & Teleport Modal Styles */
.sa-num {
  font-variant-numeric: tabular-nums;
}

.sa-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 11px;
  border-radius: 999px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.74rem;
  font-weight: 700;
  border: 1px solid;
  white-space: nowrap;
}

.sa-pill svg {
  width: 12px;
  height: 12px;
}

.sa-pill--blue { background: #eef4ff; border-color: #c7d9f8; color: #1d4ed8; }
.sa-pill--amber { background: #fef3c7; border-color: #fde68a; color: #92400e; }

.sa-id-pill {
  display: inline-block;
  padding: 2px 9px;
  border-radius: 8px;
  background: #eef4ff;
  border: 1px solid #c7d9f8;
  color: #1d4ed8;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.78rem;
  font-weight: 700;
  white-space: nowrap;
}

.sa-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 40px;
  padding: 0 16px;
  border-radius: 999px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.84rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: transform 0.16s ease, background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}

.sa-btn svg {
  width: 15px;
  height: 15px;
  flex: none;
}

.sa-btn--sm {
  min-height: 34px;
  padding: 0 14px;
  font-size: 0.78rem;
}

.sa-btn--flex {
  flex: 1;
}

.sa-btn--brand {
  background: #1d4ed8;
  border: 0;
  color: #ffffff;
  box-shadow: 0 6px 16px rgba(29, 78, 216, 0.24);
}

.sa-btn--brand:hover {
  background: #1741b8;
  transform: translateY(-1px);
}

.sa-btn--green {
  background: #15803d;
  border: 0;
  color: #ffffff;
  box-shadow: 0 6px 16px rgba(21, 128, 61, 0.2);
}

.sa-btn--green:hover {
  background: #166534;
  transform: translateY(-1px);
}

.sa-btn--soft {
  background: #eef4ff;
  border: 1.5px solid #c7d9f8;
  color: #1d4ed8;
}

.sa-btn--soft:hover {
  background: #dce8ff;
  border-color: #93c5fd;
}

.sa-btn--ghost {
  background: #ffffff;
  border: 1.5px solid #d5deee;
  color: #0f1b3d;
}

.sa-btn--ghost:hover {
  border-color: #1d4ed8;
  color: #1d4ed8;
}

.sa-btn--danger {
  background: #fef2f2;
  border: 1.5px solid #fecaca;
  color: #b91c1c;
}

.sa-btn--danger:hover {
  background: #dc2626;
  border-color: #dc2626;
  color: #ffffff;
}

/* Modal (Teleported via BaseModal) */
.sa-modal-head {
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

.sa-modal-head-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.sa-modal-ico {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  background: #f5b700;
  color: #1a1300;
  display: grid;
  place-items: center;
  flex: none;
}

.sa-modal-ico svg {
  width: 19px;
  height: 19px;
}

.sa-modal-head h2 {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.08rem;
  font-weight: 700;
  color: #ffffff;
}

.sa-modal-head p {
  margin: 2px 0 0;
  font-size: 0.76rem;
  color: #dbeafe;
}

.sa-modal-close {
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

.sa-modal-close:hover {
  background: rgba(255, 255, 255, 0.16);
}

.sa-modal-close svg {
  width: 18px;
  height: 18px;
}

.sa-modal-body {
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  color: #0f1b3d;
}

.sa-modal-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sa-dropdown-anchor {
  position: relative;
}

.sa-modal-label {
  font-size: 0.82rem;
  font-weight: 700;
  color: #0f1b3d;
}

.sa-modal-input-wrap {
  position: relative;
  z-index: 2;
}

.sa-modal-input-ico {
  position: absolute;
  left: 13px;
  top: 50%;
  transform: translateY(-50%);
  width: 15px;
  height: 15px;
  color: #64748b;
  pointer-events: none;
}

.sa-modal-input {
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

.sa-modal-input--with-icons {
  padding-left: 38px;
  padding-right: 36px;
}

.sa-modal-input:focus,
.sa-modal-textarea:focus {
  border-color: #1d4ed8;
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
}

.sa-modal-clear {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  border: 0;
  background: none;
  color: #64748b;
  cursor: pointer;
  padding: 4px;
  display: grid;
  place-items: center;
}

.sa-modal-clear:hover {
  color: #0f1b3d;
}

.sa-modal-clear svg {
  width: 15px;
  height: 15px;
}

.sa-modal-dropdown {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  margin-top: 6px;
  background: #ffffff;
  border: 1.5px solid #c7d9f8;
  border-radius: 14px;
  box-shadow: 0 16px 32px rgba(15, 27, 61, 0.12);
  max-height: 200px;
  overflow-y: auto;
  z-index: 20;
  padding: 6px;
}

.sa-modal-dropdown--empty {
  padding: 12px 14px;
  font-size: 0.84rem;
  color: #475569;
  text-align: center;
}

.sa-modal-option {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  padding: 8px 10px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  cursor: pointer;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.84rem;
  color: #0f1b3d;
  transition: background-color 0.14s ease;
}

.sa-modal-option:hover {
  background: #eef4ff;
}

.sa-modal-option-name {
  font-weight: 600;
  color: #0f1b3d;
}

.sa-modal-dropdown-backdrop {
  position: fixed;
  inset: 0;
  z-index: 10;
}

.sa-modal-textarea {
  width: 100%;
  padding: 10px 14px;
  border: 1.5px solid #d5deee;
  border-radius: 12px;
  background: #ffffff;
  color: #0f1b3d;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.88rem;
  line-height: 1.5;
  resize: vertical;
  outline: none;
  box-sizing: border-box;
}

.sa-modal-footer {
  display: flex;
  gap: 10px;
  padding: 14px 22px 18px;
  background: #f8fafc;
  border-top: 1px solid #d5deee;
}
</style>
