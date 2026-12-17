<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { UserPlus, Shield, Trash2, Eye, EyeOff, Mail, User, X, Save, Search, Info, Upload, Download, FileSpreadsheet, Edit, Check, Lock } from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
import * as XLSX from 'xlsx';
import { authService } from '../services/authService';
import { activityLogService } from '../services/activityLogService';
import { recommendationService } from '../services/recommendationService';
import { emailService } from '../services/emailService';
import Skeleton from './ui/skeleton.vue';
import BaseModal from './common/BaseModal.vue';
import BaseSelect from './common/BaseSelect.vue';

export type SubAdminRole = 'principal' | 'teacher' | 'registrar' | 'studentaffair';

export type SubAdmin = {
  id: string;
  fullName: string;
  email: string;
  role: SubAdminRole;
  teacherType?: 'adviser' | 'subject'; // For teachers only - Adviser has grade/section, Subject does not
  gradeLevel?: string; // For adviser teachers only
  section?: string; // For adviser teachers only
  subjectField?: string; // For subject teachers only (e.g., Math, Science, English)
  createdAt: string;
  createdBy: string;
};

const props = withDefaults(defineProps<{
  adminEmail: string;
  userRole?: 'admin' | 'teacher' | 'principal' | 'registrar' | 'counselor';
}>(), {
  userRole: 'admin',
});

const isPrincipal = computed(() => props.userRole === 'principal');
const isLoading = ref(true);
const subAdmins = ref<SubAdmin[]>([]);
const showAddModal = ref(false);
const showImportModal = ref(false);
const showPassword = ref(false);
const searchQuery = ref('');
const filterRole = ref<'all' | SubAdminRole>('all');
const selectedAdmin = ref<SubAdmin | null>(null);
const showDetailsModal = ref(false);
const showEditModal = ref(false);
const editingAdmin = ref<SubAdmin | null>(null);
const expandedAdminId = ref<string | null>(null);
const editForm = ref({ fullName: '', password: '', role: 'teacher' as SubAdminRole, teacherType: 'adviser' as 'adviser' | 'subject', gradeLevel: '', section: '', subjectField: '' });

const openEditModal = (admin: SubAdmin) => {
  editingAdmin.value = admin;
  editForm.value = {
    fullName: admin.fullName,
    password: '', // Blank out password by default
    role: admin.role,
    teacherType: admin.teacherType ?? 'adviser',
    gradeLevel: admin.gradeLevel ?? '',
    section: admin.section ?? '',
    subjectField: admin.subjectField ?? '',
  };
  showEditModal.value = true;
};

const handleRowClick = (admin: SubAdmin) => {
  expandedAdminId.value = expandedAdminId.value === admin.id ? null : admin.id;
};

const handleUpdateSubAdmin = async () => {
  if (!editingAdmin.value) return;
  if (!editForm.value.fullName) { alert('Name is required'); return; }
  try {
    const updated: SubAdmin = {
      ...editingAdmin.value,
      fullName: editForm.value.fullName,
      role: editForm.value.role,
      teacherType: editForm.value.role === 'teacher' ? editForm.value.teacherType : undefined,
      gradeLevel: editForm.value.role === 'teacher' && editForm.value.teacherType === 'adviser' ? editForm.value.gradeLevel : undefined,
      section: editForm.value.role === 'teacher' && editForm.value.teacherType === 'adviser' ? editForm.value.section : undefined,
      subjectField: editForm.value.role === 'teacher' && editForm.value.teacherType === 'subject' ? editForm.value.subjectField : undefined,
    };
    await authService.updateSubAdmin(editingAdmin.value.id, updated);
    subAdmins.value = subAdmins.value.map(a => a.id === updated.id ? updated : a);
    activityLogService.log(props.adminEmail, 'admin', 'EDIT_SUBADMIN', `Updated account: ${updated.fullName} (${updated.email})`);
    alert('Sub-admin updated successfully');
    showEditModal.value = false;
    editingAdmin.value = null;
    window.dispatchEvent(new Event('subAdminsUpdated'));
  } catch (e) {
    console.error(e);
    alert('Failed to update sub-admin');
  }
};
const formData = ref({
  fullName: '',
  email: '',
  password: '',
  role: 'teacher' as SubAdminRole,
  teacherType: 'adviser' as 'adviser' | 'subject',
  gradeLevel: '',
  section: '',
  subjectField: ''
});

const GRADE_SECTIONS: Record<string, string[]> = {
  '7': ['Onyx', 'Sapphire', 'Emerald'],
  '8': ['Chrysolite', 'Garnet', 'Amethyst', 'Alexandrite'],
  '9': ['Sardonyx', 'Beryl', 'Carnelian'],
  '10': ['Jacinth', 'Aquamarine'],
  '11': ['Citrine', 'Hyacinth', 'Opal', 'Ruby', 'Quartz', 'Flourite', 'Pearl', 'Topaz'],
  '12': ['Turquoise', 'Jasper', 'Moonstone', 'Azurite', 'Diamond', 'Ivory', 'Morion', 'Obsidian', 'Cobalt', 'Gold']
};

// Load sub-admins from Supabase
onMounted(async () => {
  try {
    subAdmins.value = await authService.getAllSubAdmins();
  } catch (error) {
    console.error('Failed to load sub-admins:', error);
    alert('Failed to load sub-admin accounts');
  } finally {
    isLoading.value = false;
  }
});

const handleAddSubAdmin = async () => {
  if (!formData.value.fullName || !formData.value.email || !formData.value.password) {
    alert('Please fill in all fields');
    return;
  }

  if (subAdmins.value.some(admin => admin.email === formData.value.email)) {
    alert('Email already exists');
    return;
  }

  if (formData.value.role === 'teacher') {
    if (formData.value.teacherType === 'adviser') {
      if (!formData.value.gradeLevel || !formData.value.section) {
        alert('Grade Level and Section are required for Adviser teachers');
        return;
      }
    } else if (formData.value.teacherType === 'subject') {
      if (!formData.value.subjectField) {
        alert('Subject Field is required for Subject teachers');
        return;
      }
    }
  }

  const newSubAdminBase: SubAdmin = {
    id: Date.now().toString(),
    fullName: formData.value.fullName,
    email: formData.value.email,
    role: formData.value.role,
    teacherType: formData.value.role === 'teacher' ? formData.value.teacherType : undefined,
    gradeLevel: formData.value.role === 'teacher' && formData.value.teacherType === 'adviser' ? formData.value.gradeLevel : undefined,
    section: formData.value.role === 'teacher' && formData.value.teacherType === 'adviser' ? formData.value.section : undefined,
    subjectField: formData.value.role === 'teacher' && formData.value.teacherType === 'subject' ? formData.value.subjectField : undefined,
    createdAt: new Date().toISOString(),
    createdBy: props.adminEmail,
  };

  try {
    await authService.createSubAdmin({ ...newSubAdminBase, password: formData.value.password });
    subAdmins.value.push(newSubAdminBase);
    
    // Dispatch sub-admin credentials email
    emailService.sendSubAdminCredentials(
      newSubAdminBase.email,
      newSubAdminBase.fullName,
      getRoleLabel(newSubAdminBase.role),
      formData.value.password,
      formatSubAdminAssignment(newSubAdminBase)
    ).catch(err => alert(`Email sending failed: ${err.message || String(err)}`));

    activityLogService.log(
      props.adminEmail, 'admin', 'CREATE_SUBADMIN',
      `Created ${newSubAdminBase.role} account for ${newSubAdminBase.fullName} (${newSubAdminBase.email})`
    );
    alert(`Sub-admin account created for ${formData.value.fullName}`);
    formData.value = { fullName: '', email: '', password: '', role: 'teacher', teacherType: 'adviser', gradeLevel: '', section: '', subjectField: '' };
    showAddModal.value = false;
  } catch (error) {
    console.error('Failed to create sub-admin:', error);
    alert('Failed to create sub-admin account. Please try again.');
  }
};

const handleDeleteSubAdmin = async (id: string) => {
  const admin = subAdmins.value.find(a => a.id === id);
  if (!await (window as any).$confirm(`Are you sure you want to delete ${admin?.fullName}'s account?`)) return;

  try {
    // Cascade-delete teacher data first
    if (admin?.role === 'teacher') {
      await recommendationService.deleteByTeacher(admin.email);
      await recommendationService.deleteConnectionsByTeacher(admin.email);
    }
    await authService.deleteSubAdmin(id);
    subAdmins.value = subAdmins.value.filter(a => a.id !== id);
    activityLogService.log(
      props.adminEmail, 'admin', 'DELETE_SUBADMIN',
      `Deleted ${admin?.role} account: ${admin?.fullName} (${admin?.email})`
    );
    alert('Sub-admin account deleted');
  } catch (error) {
    console.error('Failed to delete sub-admin:', error);
    alert('Failed to delete account. Please try again.');
  }
};

const getRoleLabel = (role: SubAdminRole) => {
  switch (role) {
    case 'teacher': return 'Teacher';
    case 'principal': return 'Principal';
    case 'registrar': return 'Registrar';
    case 'studentaffair': return 'Student Affairs';
  }
};

const formatSubAdminAssignment = (admin: Pick<SubAdmin, 'role' | 'teacherType' | 'gradeLevel' | 'section' | 'subjectField'>) => {
  if (admin.role !== 'teacher') return '';
  if (admin.teacherType === 'adviser' && admin.gradeLevel && admin.section) {
    return `Adviser — ${admin.gradeLevel} · ${admin.section}`;
  }
  if (admin.teacherType === 'subject' && admin.subjectField) {
    return `Subject Teacher — ${admin.subjectField}`;
  }
  return '';
};

const getRoleBadgeColor = (role: SubAdminRole) => {
  switch (role) {
    case 'teacher': return 'bg-blue-50 text-blue-700 border-blue-200 role-badge-teacher';
    case 'principal': return 'bg-amber-50 text-amber-700 border-amber-200 role-badge-principal';
    case 'registrar': return 'bg-emerald-50 text-emerald-700 border-emerald-200 role-badge-registrar';
    case 'studentaffair': return 'bg-pink-50 text-pink-700 border-pink-200 role-badge-studentaffair';
  }
};

const filteredSubAdmins = computed(() => {
  return subAdmins.value.filter(admin => {
    const matchesSearch = 
      admin.fullName.toLowerCase().includes(searchQuery.value.toLowerCase()) ||
      admin.email.toLowerCase().includes(searchQuery.value.toLowerCase());
    const matchesRole = filterRole.value === 'all' || admin.role === filterRole.value;
    return matchesSearch && matchesRole;
  });
});

const handleExport = () => {
  if (subAdmins.value.length === 0) {
    alert('No sub-admins to export');
    return;
  }
  
  const exportData = subAdmins.value.map(admin => ({
    'Full Name': admin.fullName,
    'Email': admin.email,
    'Role': admin.role,
    'Teacher Type': admin.teacherType,
    'Grade Level': admin.gradeLevel,
    'Section': admin.section,
    'Subject Field': admin.subjectField,
    'Created At': new Date(admin.createdAt).toLocaleString(),
    'Created By': admin.createdBy
  }));

  const worksheet = XLSX.utils.json_to_sheet(exportData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Sub-Admins');
  XLSX.writeFile(workbook, `sub_admins_${new Date().toISOString().split('T')[0]}.xlsx`);
  alert('Sub-admins exported successfully');
};

const handleDownloadTemplate = () => {
  const templateData = [
    {
      'Full Name': 'John Doe',
      'Email': 'john.doe@school.edu',
      'Password': 'password123',
      'Role': 'teacher',
      'Teacher Type': 'adviser',
      'Grade Level': '10',
      'Section': 'A',
      'Subject Field': ''
    },
    {
      'Full Name': 'Mark Smith',
      'Email': 'mark.smith@school.edu',
      'Password': 'password321',
      'Role': 'teacher',
      'Teacher Type': 'subject',
      'Grade Level': '',
      'Section': '',
      'Subject Field': 'Science'
    },
    {
      'Full Name': 'Jane Smith',
      'Email': 'jane.smith@school.edu',
      'Password': 'password456',
      'Role': 'principal',
      'Teacher Type': '',
      'Grade Level': '',
      'Section': '',
      'Subject Field': ''
    },
    {
      'Full Name': 'Alice Johnson',
      'Email': 'alice.johnson@school.edu',
      'Password': 'password789',
      'Role': 'registrar',
      'Teacher Type': '',
      'Grade Level': '',
      'Section': '',
      'Subject Field': ''
    },
    {
      'Full Name': 'Bob Brown',
      'Email': 'bob.brown@school.edu',
      'Password': 'password101',
      'Role': 'studentaffair',
      'Teacher Type': '',
      'Grade Level': '',
      'Section': '',
      'Subject Field': ''
    }
  ];

  const worksheet = XLSX.utils.json_to_sheet(templateData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Template');
  XLSX.writeFile(workbook, 'sub_admin_template.xlsx');
  alert('Template downloaded successfully');
};

const handleImport = (event: Event) => {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const data = new Uint8Array(e.target?.result as ArrayBuffer);
      const workbook = XLSX.read(data, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];
      const jsonData = XLSX.utils.sheet_to_json<any>(worksheet);

      // Validate and transform data
      const validSubAdmins: SubAdmin[] = [];
      const errors: string[] = [];

      jsonData.forEach((row, index) => {
        const rowNum = index + 2; // Excel row number (accounting for header)

        const fullName = row['Full Name']?.toString().trim();
        const email = row['Email']?.toString().trim();
        const password = row['Password'] != null ? row['Password'].toString().trim() : undefined;
        const rawRole = row['Role']?.toString().trim().toLowerCase();

        // Validate required fields — report exactly which ones are missing
        const missingFields: string[] = [];
        if (!fullName) missingFields.push('Full Name');
        if (!email) missingFields.push('Email');
        if (!password) missingFields.push('Password');
        if (!rawRole) missingFields.push('Role');
        if (missingFields.length > 0) {
          errors.push(`Row ${rowNum}: Missing required fields: ${missingFields.join(', ')}`);
          return;
        }

        // Validate role
        if (rawRole !== 'teacher' && rawRole !== 'principal' && rawRole !== 'registrar' && rawRole !== 'studentaffair') {
          errors.push(`Row ${rowNum}: Invalid role "${rawRole}". Must be "teacher", "principal", "registrar", or "studentaffair"`);
          return;
        }

        // Validate email format
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
          errors.push(`Row ${rowNum}: Invalid email format`);
          return;
        }

        // Check for duplicate emails
        if (subAdmins.value.some(admin => admin.email.toLowerCase() === email.toLowerCase())) {
          errors.push(`Row ${rowNum}: Email "${email}" already exists`);
          return;
        }
        if (validSubAdmins.some((admin: any) => admin.email.toLowerCase() === email.toLowerCase())) {
          errors.push(`Row ${rowNum}: Email "${email}" is duplicated in the import file`);
          return;
        }

        let teacherType = rawRole === 'teacher' ? row['Teacher Type']?.toString().trim().toLowerCase() : undefined;
        let gradeLevel = rawRole === 'teacher' && teacherType === 'adviser' ? row['Grade Level']?.toString().trim() : undefined;
        let section = rawRole === 'teacher' && teacherType === 'adviser' ? row['Section']?.toString().trim() : undefined;
        let subjectField = rawRole === 'teacher' && teacherType === 'subject' ? (row['Subject Field'] || row['Subject'])?.toString().trim() : undefined;

        if (rawRole === 'teacher') {
            if (teacherType === 'adviser') {
                 if (!gradeLevel || !section) {
                      errors.push(`Row ${rowNum}: Adviser teacher must have Grade Level and Section`);
                      return;
                 }
            } else if (teacherType === 'subject') {
                 if (!subjectField) {
                      errors.push(`Row ${rowNum}: Subject teacher must have Subject Field`);
                      return;
                 }
            } else {
                 errors.push(`Row ${rowNum}: Teacher must have Teacher Type 'adviser' or 'subject'`);
                 return;
            }
        }

        const adminData: SubAdmin = {
          id: `imported-${Date.now()}-${index}`,
          fullName: fullName,
          email: email,
          role: rawRole as SubAdminRole,
          teacherType: teacherType as 'adviser' | 'subject' | undefined,
          gradeLevel: gradeLevel,
          section: section,
          subjectField: subjectField,
          createdAt: new Date().toISOString(),
          createdBy: props.adminEmail
        };
        // We temporarily cast to any to pass the password along to the authService bulk create
        (validSubAdmins as any[]).push({ ...adminData, password: password });
      });

      if (errors.length > 0) {
        alert(`Import failed with ${errors.length} error(s):\n${errors.join('\n')}`);
        return;
      }

      if (validSubAdmins.length === 0) {
        alert('No valid data to import');
        return;
      }

      // We actually need to save these to Supabase!
      alert('Importing data and sending background emails... please leave window open.');
      
      const savedSubAdmins: SubAdmin[] = [];
      for (const admin of validSubAdmins) {
        try {
          await authService.createSubAdmin(admin as any);
          const { password, ...safeAdmin } = admin as any;
          savedSubAdmins.push(safeAdmin);
          
          // Blast sub-admin credential emails out!
          emailService.sendSubAdminCredentials(
            admin.email,
            admin.fullName,
            getRoleLabel(admin.role),
            password,
            formatSubAdminAssignment(admin)
          ).catch(e => console.error(e));
        } catch (dbErr) {
          console.error('Row failed to insert: ', dbErr);
        }
      }

      subAdmins.value = [...subAdmins.value, ...savedSubAdmins];
      alert(`Successfully imported ${savedSubAdmins.length} sub-admin(s)`);
      showImportModal.value = false;
      window.dispatchEvent(new Event('subAdminsUpdated'));
    } catch (error) {
      console.error('Import error:', error);
      alert('Failed to import file. Please check the file format.');
    }
  };

  reader.readAsArrayBuffer(file);
  
  // Reset file input
  target.value = '';
};

const teacherCount = computed(() => subAdmins.value.filter(a => a.role === 'teacher').length);
const principalCount = computed(() => subAdmins.value.filter(a => a.role === 'principal').length);
const registrarCount = computed(() => subAdmins.value.filter(a => a.role === 'registrar').length);
const studentAffairCount = computed(() => subAdmins.value.filter(a => a.role === 'studentaffair').length);

const roleFilterOptions = computed(() => [
  { value: 'all', label: `All Roles (${subAdmins.value.length})` },
  { value: 'teacher', label: `Teacher (${teacherCount.value})` },
  { value: 'principal', label: `Principal (${principalCount.value})` },
  { value: 'registrar', label: `Registrar (${registrarCount.value})` },
  { value: 'studentaffair', label: `Student Affairs (${studentAffairCount.value})` }
]);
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
      <!-- Skeleton -->
      <template v-if="isLoading">
        <Skeleton height="7rem" />
        <Skeleton height="3.5rem" />
        <Skeleton height="18rem" />
      </template>

      <!-- Main content -->
      <template v-else>
        <!-- View-Only Banner for Principal -->
        <div v-if="isPrincipal" class="sa-alert sa-alert--amber" role="status">
          <span class="sa-alert-ico sa-alert-ico--amber" aria-hidden="true"><Info /></span>
          <div>
            <p class="sa-alert-title">View-Only Access</p>
            <p class="sa-alert-desc">You can view sub-admin accounts but cannot add or delete them.</p>
          </div>
        </div>

        <!-- Import / Export & Actions Card -->
        <section v-if="!isPrincipal" class="sa-card" aria-labelledby="sa-actions-heading">
          <header class="sa-card-head">
            <div class="sa-head-left">
              <span class="ico ico--gold" aria-hidden="true"><FileSpreadsheet /></span>
              <div class="min-w-0">
                <h1 id="sa-actions-heading">Sub-Admin Accounts</h1>
                <p class="sa-sub">Bulk import sub-admin accounts via Excel, export backups, or add individual roles</p>
              </div>
            </div>

            <div class="sa-head-actions">
              <button type="button" @click="showAddModal = true" class="sa-btn sa-btn--brand">
                <UserPlus aria-hidden="true" />
                <span>Add Sub-Admin</span>
              </button>

              <button type="button" @click="handleDownloadTemplate" class="sa-btn sa-btn--ghost">
                <FileSpreadsheet aria-hidden="true" />
                <span>Download Template</span>
              </button>

              <label for="import-file" class="sa-file-label">
                <span class="sa-btn sa-btn--ghost">
                  <Upload aria-hidden="true" />
                  <span>Import Excel</span>
                </span>
                <input
                  type="file"
                  id="import-file"
                  accept=".xlsx, .xls"
                  @change="handleImport"
                  class="sa-file-input"
                />
              </label>

              <button type="button" @click="handleExport" class="sa-btn sa-btn--gold">
                <Download aria-hidden="true" />
                <span>Export to Excel</span>
              </button>
            </div>
          </header>

          <div class="sa-format-bar">
            <Info class="sa-format-ico" aria-hidden="true" />
            <p>
              <strong>Template Format:</strong> Excel columns should include Full Name, Email, Password, Role (teacher / principal / registrar / studentaffair), Teacher Type (adviser / subject), Grade Level, Section, Subject Field.
            </p>
          </div>
        </section>

        <!-- Directory Card: Search, Filter & List -->
        <section class="sa-card" aria-labelledby="sa-directory-heading">
          <header class="sa-dir-head">
            <div class="sa-head-left">
              <span class="ico ico--blue" aria-hidden="true"><Shield /></span>
              <div class="min-w-0">
                <h2 id="sa-directory-heading">Sub-Admin Directory</h2>
                <p class="sa-sub">{{ filteredSubAdmins.length }} of {{ subAdmins.length }} accounts shown</p>
              </div>
            </div>

            <div class="sa-dir-controls">
              <div class="sa-search-wrap">
                <Search class="sa-search-ico" aria-hidden="true" />
                <input
                  type="search"
                  name="search_subadmins_field"
                  autocomplete="off"
                  autocorrect="off"
                  autocapitalize="off"
                  spellcheck="false"
                  :readonly="showEditModal || showAddModal || showDetailsModal"
                  placeholder="Search by name or email…"
                  v-model="searchQuery"
                  class="sa-search-input"
                  aria-label="Search sub-admins"
                />
              </div>

              <div class="sa-role-select">
                <BaseSelect
                  v-model="filterRole"
                  :options="roleFilterOptions"
                  variant="gray"
                  rounded="rounded-xl"
                  className="py-2 font-medium bg-white text-[#0f1b3d]"
                />
              </div>
            </div>
          </header>

          <!-- Empty State -->
          <div v-if="filteredSubAdmins.length === 0" class="sa-empty">
            <div class="sa-empty-ico" aria-hidden="true">
              <Shield />
            </div>
            <h3>No Sub-Admins Yet</h3>
            <p>Create sub-admin accounts to delegate approval workflow.</p>
          </div>

          <div v-else>
            <!-- Desktop Table -->
            <div class="sa-table-wrap">
              <table class="sa-table">
                <thead>
                  <tr>
                    <th scope="col">Sub-Admin</th>
                    <th scope="col">Role</th>
                    <th scope="col">Date Created</th>
                    <th scope="col" class="th-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="admin in filteredSubAdmins" :key="admin.id">
                    <td>
                      <div class="sa-user-cell">
                        <span class="sa-avatar" aria-hidden="true"><User /></span>
                        <div class="min-w-0">
                          <p class="sa-user-name">{{ admin.fullName }}</p>
                          <p class="sa-user-email">{{ admin.email }}</p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span :class="['sa-role-pill', `sa-role-pill--${admin.role}`]">
                        {{ getRoleLabel(admin.role) }}
                      </span>
                    </td>
                    <td class="sa-date-cell">
                      {{ new Date(admin.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) }}
                    </td>
                    <td class="td-right">
                      <div class="sa-row-actions">
                        <button
                          type="button"
                          @click="selectedAdmin = admin; showDetailsModal = true"
                          class="sa-icon-btn sa-icon-btn--view"
                          title="View Details"
                          aria-label="View sub-admin details"
                        >
                          <Eye aria-hidden="true" />
                        </button>
                        <button
                          v-if="!isPrincipal"
                          type="button"
                          @click="openEditModal(admin)"
                          class="sa-icon-btn sa-icon-btn--edit"
                          title="Edit"
                          aria-label="Edit sub-admin"
                        >
                          <Edit aria-hidden="true" />
                        </button>
                        <button
                          v-if="!isPrincipal"
                          type="button"
                          @click="handleDeleteSubAdmin(admin.id)"
                          class="sa-icon-btn sa-icon-btn--del"
                          title="Delete"
                          aria-label="Delete sub-admin"
                        >
                          <Trash2 aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- Mobile Cards -->
            <div class="sa-mobile-list">
              <div
                v-for="admin in filteredSubAdmins"
                :key="admin.id"
                @click="selectedAdmin = admin; showDetailsModal = true"
                class="sa-mobile-card"
              >
                <div class="sa-mobile-main">
                  <div class="sa-mobile-top">
                    <span class="sa-user-name">{{ admin.fullName }}</span>
                    <span :class="['sa-role-pill', `sa-role-pill--${admin.role}`]">
                      {{ getRoleLabel(admin.role) }}
                    </span>
                  </div>
                  <p class="sa-user-email">{{ admin.email }}</p>
                  <p class="sa-mobile-date">
                    {{ new Date(admin.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) }}
                  </p>
                </div>

                <div class="sa-row-actions" @click.stop>
                  <button
                    type="button"
                    @click.stop="selectedAdmin = admin; showDetailsModal = true"
                    class="sa-icon-btn sa-icon-btn--view"
                    title="View"
                    aria-label="View sub-admin details"
                  >
                    <Eye aria-hidden="true" />
                  </button>
                  <button
                    v-if="!isPrincipal"
                    type="button"
                    @click.stop="openEditModal(admin)"
                    class="sa-icon-btn sa-icon-btn--edit"
                    title="Edit"
                    aria-label="Edit sub-admin"
                  >
                    <Edit aria-hidden="true" />
                  </button>
                  <button
                    v-if="!isPrincipal"
                    type="button"
                    @click.stop="handleDeleteSubAdmin(admin.id)"
                    class="sa-icon-btn sa-icon-btn--del"
                    title="Delete"
                    aria-label="Delete sub-admin"
                  >
                    <Trash2 aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </template>
    </div>

    <!-- Add Sub-Admin Modal -->
    <BaseModal v-model:open="showAddModal" maxWidth="md">
      <template #header>
        <div class="sa-modal-head">
          <div class="sa-modal-head-left">
            <span class="sa-modal-head-ico" aria-hidden="true"><UserPlus /></span>
            <div>
              <h2>Add New Sub-Admin</h2>
              <p>Create a role-based staff or faculty account</p>
            </div>
          </div>
          <button type="button" @click="showAddModal = false" aria-label="Close modal" class="sa-modal-close">
            <X aria-hidden="true" />
          </button>
        </div>
      </template>

      <div class="sa-modal-body">
        <div class="sa-field">
          <label for="sa-add-name" class="sa-label">Full Name</label>
          <input
            id="sa-add-name"
            type="text"
            v-model="formData.fullName"
            class="sa-input"
            placeholder="Enter full name"
          />
        </div>

        <div class="sa-field">
          <label for="sa-add-email" class="sa-label">Email</label>
          <input
            id="sa-add-email"
            type="email"
            v-model="formData.email"
            class="sa-input"
            placeholder="name@school.edu"
          />
        </div>

        <div class="sa-field">
          <label for="sa-add-password" class="sa-label">Password</label>
          <div class="sa-pw-wrap">
            <input
              id="sa-add-password"
              :type="showPassword ? 'text' : 'password'"
              v-model="formData.password"
              class="sa-input sa-input--pw"
              placeholder="Enter password"
            />
            <button
              type="button"
              @click="showPassword = !showPassword"
              :aria-label="showPassword ? 'Hide password' : 'Show password'"
              class="sa-pw-toggle"
            >
              <EyeOff v-if="showPassword" aria-hidden="true" />
              <Eye v-else aria-hidden="true" />
            </button>
          </div>
        </div>

        <div class="sa-field">
          <label class="sa-label">Role</label>
          <BaseSelect
            v-model="formData.role"
            :options="[
              { value: 'teacher', label: 'Teacher' },
              { value: 'principal', label: 'Principal' },
              { value: 'registrar', label: 'Registrar' },
              { value: 'studentaffair', label: 'Student Affairs' }
            ]"
            className="py-2"
          />
        </div>

        <template v-if="formData.role === 'teacher'">
          <div class="sa-field">
            <label class="sa-label">Teacher Type</label>
            <BaseSelect
              v-model="formData.teacherType"
              :options="[
                { value: 'adviser', label: 'Adviser' },
                { value: 'subject', label: 'Subject' }
              ]"
              className="py-2"
            />
          </div>

          <template v-if="formData.teacherType === 'adviser'">
            <div class="sa-field">
              <label class="sa-label">Grade Level</label>
              <BaseSelect
                v-model="formData.gradeLevel"
                :options="[
                  { value: '', label: 'Select grade level' },
                  { value: '7', label: 'Grade 7' },
                  { value: '8', label: 'Grade 8' },
                  { value: '9', label: 'Grade 9' },
                  { value: '10', label: 'Grade 10' },
                  { value: '11', label: 'Grade 11' },
                  { value: '12', label: 'Grade 12' }
                ]"
                placeholder="Select grade level"
                className="py-2"
              />
            </div>

            <div class="sa-field">
              <label class="sa-label">Section</label>
              <BaseSelect
                v-model="formData.section"
                :disabled="!formData.gradeLevel"
                :options="[
                  { value: '', label: 'Select section' },
                  ...(GRADE_SECTIONS[formData.gradeLevel.replace('Grade ', '')] || []).map(s => ({ value: s, label: s }))
                ]"
                placeholder="Select section"
                className="py-2"
              />
            </div>
          </template>

          <div v-if="formData.teacherType === 'subject'" class="sa-field">
            <label for="sa-add-subject" class="sa-label">Subject Field</label>
            <input
              id="sa-add-subject"
              type="text"
              v-model="formData.subjectField"
              class="sa-input"
              placeholder="Enter subject field (e.g., Math, Science, English)"
            />
          </div>
        </template>

        <div class="sa-modal-note">
          <p>
            <strong>Note:</strong> Sub-admins have scoped permissions based on their assigned role and cannot access main administrator settings.
          </p>
        </div>
      </div>

      <template #footer>
        <div class="sa-modal-foot">
          <button type="button" @click="showAddModal = false" class="sa-modal-btn sa-modal-btn--ghost">
            Cancel
          </button>
          <button type="button" @click="handleAddSubAdmin" class="sa-modal-btn sa-modal-btn--brand">
            <UserPlus aria-hidden="true" />
            <span>Create Account</span>
          </button>
        </div>
      </template>
    </BaseModal>

    <!-- Details Modal -->
    <BaseModal :open="showDetailsModal && !!selectedAdmin" @update:open="!$event && (showDetailsModal = false, selectedAdmin = null)" maxWidth="md">
      <template #header v-if="selectedAdmin">
        <div class="sa-modal-head">
          <div class="sa-modal-head-left">
            <span class="sa-modal-head-ico" aria-hidden="true"><User /></span>
            <div>
              <h2>Account Details</h2>
              <p>{{ selectedAdmin.fullName }}</p>
            </div>
          </div>
          <button
            type="button"
            @click="showDetailsModal = false; selectedAdmin = null;"
            aria-label="Close modal"
            class="sa-modal-close"
          >
            <X aria-hidden="true" />
          </button>
        </div>
      </template>

      <template #default v-if="selectedAdmin">
        <div class="sa-modal-body">
          <!-- Profile Summary -->
          <div class="sa-detail-hero">
            <span class="sa-detail-avatar" aria-hidden="true"><User /></span>
            <div class="min-w-0 flex-1">
              <h3>{{ selectedAdmin.fullName }}</h3>
              <span :class="['sa-role-pill', `sa-role-pill--${selectedAdmin.role}`]">
                {{ getRoleLabel(selectedAdmin.role) }}
              </span>
            </div>
          </div>

          <!-- Account Information -->
          <div class="sa-detail-sec">
            <h4>Account Information</h4>
            <div class="sa-kv-grid">
              <div class="sa-kv-box">
                <span class="sa-kv-k"><Mail aria-hidden="true" /> Email Address</span>
                <b class="sa-kv-v">{{ selectedAdmin.email }}</b>
              </div>
              <div class="sa-kv-box">
                <span class="sa-kv-k"><Shield aria-hidden="true" /> Role</span>
                <div>
                  <span :class="['sa-role-pill', `sa-role-pill--${selectedAdmin.role}`]">
                    {{ getRoleLabel(selectedAdmin.role) }}
                  </span>
                </div>
              </div>
            </div>

            <div
              v-if="selectedAdmin.role === 'teacher' && (selectedAdmin.gradeLevel || selectedAdmin.section || (selectedAdmin.teacherType !== 'adviser' && selectedAdmin.subjectField))"
              class="sa-kv-grid"
            >
              <div v-if="selectedAdmin.gradeLevel" class="sa-kv-box sa-kv-box--blue">
                <span class="sa-kv-k">Grade Level</span>
                <b class="sa-kv-v">{{ selectedAdmin.gradeLevel }}</b>
              </div>
              <div v-if="selectedAdmin.section" class="sa-kv-box sa-kv-box--blue">
                <span class="sa-kv-k">Section</span>
                <b class="sa-kv-v">{{ selectedAdmin.section }}</b>
              </div>
              <div v-if="selectedAdmin.teacherType !== 'adviser' && !selectedAdmin.gradeLevel && selectedAdmin.subjectField" class="sa-kv-box sa-kv-box--blue">
                <span class="sa-kv-k">Subject Field</span>
                <b class="sa-kv-v">{{ selectedAdmin.subjectField }}</b>
              </div>
            </div>
          </div>

          <!-- System Information -->
          <div class="sa-detail-sec">
            <h4>System Information</h4>
            <div class="sa-kv-grid">
              <div class="sa-kv-box">
                <span class="sa-kv-k">Created At</span>
                <b class="sa-kv-v">
                  {{ new Date(selectedAdmin.createdAt).toLocaleString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                    hour12: true
                  }) }}
                </b>
              </div>
              <div class="sa-kv-box">
                <span class="sa-kv-k">Created By</span>
                <b class="sa-kv-v">{{ selectedAdmin.createdBy }}</b>
              </div>
            </div>
          </div>

          <!-- Role Permissions -->
          <div class="sa-detail-sec">
            <h4>Role Permissions</h4>
            <div class="sa-perm-box">
              <ul v-if="selectedAdmin.role === 'teacher'" class="sa-perm-list">
                <li><Check class="sa-perm-ok" aria-hidden="true" /><span>View student Previous General Percentage (set by Registrar only)</span></li>
                <li><Check class="sa-perm-ok" aria-hidden="true" /><span>Make recommendations for students in Grade {{ selectedAdmin.gradeLevel }} - Section {{ selectedAdmin.section }}</span></li>
                <li><Check class="sa-perm-ok" aria-hidden="true" /><span>View candidacy applications</span></li>
                <li><X class="sa-perm-no" aria-hidden="true" /><span>Cannot approve/reject applications</span></li>
                <li><X class="sa-perm-no" aria-hidden="true" /><span>Cannot manage student accounts</span></li>
              </ul>
              <ul v-else-if="selectedAdmin.role === 'principal'" class="sa-perm-list">
                <li><Check class="sa-perm-ok" aria-hidden="true" /><span>View all candidacy applications</span></li>
                <li><Check class="sa-perm-ok" aria-hidden="true" /><span>View monitoring dashboard</span></li>
                <li><Check class="sa-perm-ok" aria-hidden="true" /><span>View election results and archives</span></li>
                <li><X class="sa-perm-no" aria-hidden="true" /><span>Cannot approve/reject applications</span></li>
                <li><X class="sa-perm-no" aria-hidden="true" /><span>Cannot modify election settings</span></li>
              </ul>
              <ul v-else-if="selectedAdmin.role === 'registrar'" class="sa-perm-list">
                <li><Check class="sa-perm-ok" aria-hidden="true" /><span>Add and manage student records</span></li>
                <li><Check class="sa-perm-ok" aria-hidden="true" /><span>Import/export student data via Excel</span></li>
                <li><Check class="sa-perm-ok" aria-hidden="true" /><span>Send notifications to teachers</span></li>
                <li><X class="sa-perm-no" aria-hidden="true" /><span>Cannot approve candidacy applications</span></li>
                <li><X class="sa-perm-no" aria-hidden="true" /><span>Cannot modify election settings</span></li>
              </ul>
              <ul v-else-if="selectedAdmin.role === 'studentaffair'" class="sa-perm-list">
                <li><Check class="sa-perm-ok" aria-hidden="true" /><span>Record student behavior</span></li>
                <li><Check class="sa-perm-ok" aria-hidden="true" /><span>View student behavior reports</span></li>
                <li><Check class="sa-perm-ok" aria-hidden="true" /><span>Monitor disciplinary records</span></li>
                <li><X class="sa-perm-no" aria-hidden="true" /><span>Cannot manage student accounts</span></li>
                <li><X class="sa-perm-no" aria-hidden="true" /><span>Cannot modify system settings</span></li>
              </ul>
            </div>
          </div>
        </div>
      </template>

      <template #footer v-if="selectedAdmin">
        <div class="sa-modal-foot">
          <button
            type="button"
            @click="showDetailsModal = false; selectedAdmin = null;"
            class="sa-modal-btn sa-modal-btn--brand"
          >
            Close
          </button>
        </div>
      </template>
    </BaseModal>

    <!-- Edit Sub-Admin Modal -->
    <BaseModal :open="showEditModal && !!editingAdmin" @update:open="!$event && (showEditModal = false)" maxWidth="md">
      <template #header v-if="editingAdmin">
        <div class="sa-modal-head">
          <div class="sa-modal-head-left">
            <span class="sa-modal-head-ico" aria-hidden="true"><Edit /></span>
            <div>
              <h2>Edit Sub-Admin</h2>
              <p>{{ editingAdmin.email }}</p>
            </div>
          </div>
          <button type="button" @click="showEditModal = false" aria-label="Close modal" class="sa-modal-close">
            <X aria-hidden="true" />
          </button>
        </div>
      </template>

      <template #default v-if="editingAdmin">
        <div class="sa-modal-body">
          <div class="sa-field">
            <label for="sa-edit-name" class="sa-label">Full Name</label>
            <input
              id="sa-edit-name"
              v-model="editForm.fullName"
              type="text"
              placeholder="Full name"
              class="sa-input"
            />
          </div>

          <div class="sa-field">
            <label class="sa-label">Role</label>
            <BaseSelect
              v-model="editForm.role"
              :options="[
                { value: 'teacher', label: 'Teacher' },
                { value: 'principal', label: 'Principal' },
                { value: 'registrar', label: 'Registrar' },
                { value: 'studentaffair', label: 'Student Affairs' }
              ]"
              className="py-2"
            />
          </div>

          <template v-if="editForm.role === 'teacher'">
            <div class="sa-field">
              <label class="sa-label">Teacher Type</label>
              <BaseSelect
                v-model="editForm.teacherType"
                :options="[
                  { value: 'adviser', label: 'Adviser' },
                  { value: 'subject', label: 'Subject' }
                ]"
                className="py-2"
              />
            </div>

            <template v-if="editForm.teacherType === 'adviser'">
              <div class="sa-field">
                <label class="sa-label">Grade Level</label>
                <BaseSelect
                  v-model="editForm.gradeLevel"
                  :options="[
                    { value: '', label: 'Select grade' },
                    { value: '7', label: 'Grade 7' },
                    { value: '8', label: 'Grade 8' },
                    { value: '9', label: 'Grade 9' },
                    { value: '10', label: 'Grade 10' },
                    { value: '11', label: 'Grade 11' },
                    { value: '12', label: 'Grade 12' }
                  ]"
                  placeholder="Select grade"
                  className="py-2"
                />
              </div>

              <div class="sa-field">
                <label class="sa-label">Section</label>
                <BaseSelect
                  v-model="editForm.section"
                  :disabled="!editForm.gradeLevel"
                  :options="[
                    { value: '', label: 'Select section' },
                    ...(GRADE_SECTIONS[(editForm.gradeLevel || '').replace('Grade ', '')] || []).map(sec => ({ value: sec, label: sec }))
                  ]"
                  placeholder="Select section"
                  className="py-2"
                />
              </div>
            </template>

            <div v-if="editForm.teacherType === 'subject'" class="sa-field">
              <label for="sa-edit-subject" class="sa-label">Subject Field</label>
              <input
                id="sa-edit-subject"
                v-model="editForm.subjectField"
                type="text"
                placeholder="e.g. Math, Science"
                class="sa-input"
              />
            </div>
          </template>
        </div>
      </template>

      <template #footer v-if="editingAdmin">
        <div class="sa-modal-foot">
          <button type="button" @click="showEditModal = false" class="sa-modal-btn sa-modal-btn--ghost">
            Cancel
          </button>
          <button type="button" @click="handleUpdateSubAdmin" class="sa-modal-btn sa-modal-btn--brand">
            <Save aria-hidden="true" />
            <span>Save Changes</span>
          </button>
        </div>
      </template>
    </BaseModal>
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
  padding: 20px 16px 32px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.sa-alert {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 18px;
  border-radius: 18px;
  border: 1px solid;
}

.sa-alert--amber {
  background: #fffbeb;
  border-color: #fde68a;
  color: #78350f;
}

.sa-alert-ico {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  flex: none;
}

.sa-alert-ico--amber {
  background: #fef3c7;
  color: #b45309;
}

.sa-alert-ico svg {
  width: 18px;
  height: 18px;
}

.sa-alert-title {
  margin: 0;
  font-family: var(--head);
  font-weight: 700;
  font-size: 0.94rem;
}

.sa-alert-desc {
  margin: 2px 0 0;
  font-size: 0.84rem;
}

.sa-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 22px;
  box-shadow: 0 14px 32px rgba(15, 27, 61, 0.05);
  overflow: hidden;
}

.sa-card-head,
.sa-dir-head {
  padding: 18px 22px;
  background: var(--soft);
  border-bottom: 1px solid var(--line);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px 20px;
}

.sa-head-left {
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

.ico svg {
  width: 21px;
  height: 21px;
}

.ico--gold {
  background: var(--gold);
  color: #1a1300;
}

.ico--blue {
  background: #ffffff;
  border: 1px solid var(--line);
  color: var(--brand);
}

.sa-card-head h1,
.sa-dir-head h2 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--fg);
}

.sa-sub {
  margin: 3px 0 0;
  font-size: 0.84rem;
  color: var(--muted);
}

.sa-head-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.sa-file-label {
  cursor: pointer;
}

.sa-file-input {
  display: none;
}

.sa-btn {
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

.sa-btn svg {
  width: 15px;
  height: 15px;
  flex: none;
}

.sa-btn--brand {
  background: var(--brand);
  border: 0;
  color: #ffffff;
  box-shadow: 0 6px 16px rgba(29, 78, 216, 0.24);
}

.sa-btn--brand:hover {
  background: var(--brand-h);
  transform: translateY(-1px);
}

.sa-btn--ghost {
  background: #ffffff;
  border: 1.5px solid var(--line);
  color: var(--fg);
}

.sa-btn--ghost:hover {
  border-color: var(--brand);
  color: var(--brand);
}

.sa-btn--gold {
  background: var(--gold);
  border: 0;
  color: #1a1300;
}

.sa-btn--gold:hover {
  background: #e5aa00;
  transform: translateY(-1px);
}

.sa-format-bar {
  padding: 12px 22px;
  background: #ffffff;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  font-size: 0.8rem;
  color: var(--muted);
  line-height: 1.5;
}

.sa-format-bar p {
  margin: 0;
}

.sa-format-bar strong {
  color: var(--fg);
}

.sa-format-ico {
  width: 16px;
  height: 16px;
  color: var(--brand);
  flex: none;
  margin-top: 2px;
}

/* Directory Filters */
.sa-dir-controls {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.sa-search-wrap {
  position: relative;
  flex: 1;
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
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.sa-search-input::placeholder {
  color: #64748b;
  opacity: 0.85;
}

.sa-search-input:focus {
  border-color: var(--brand);
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
}

.sa-role-select {
  width: 100%;
}

/* Empty State */
.sa-empty {
  padding: 56px 24px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.sa-empty-ico {
  width: 56px;
  height: 56px;
  border-radius: 16px;
  background: var(--soft);
  color: var(--brand);
  display: grid;
  place-items: center;
  margin-bottom: 6px;
}

.sa-empty-ico svg {
  width: 26px;
  height: 26px;
}

.sa-empty h3 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--fg);
}

.sa-empty p {
  margin: 0;
  font-size: 0.86rem;
  color: var(--muted);
}

/* Desktop Table */
.sa-table-wrap {
  display: none;
  overflow-x: auto;
}

.sa-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

.sa-table thead tr {
  background: rgba(238, 244, 255, 0.52);
  border-bottom: 1px solid var(--line);
}

.sa-table th {
  padding: 12px 16px;
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
  white-space: nowrap;
}

.sa-table th:first-child,
.sa-table td:first-child {
  padding-left: 22px;
}

.sa-table th:last-child,
.sa-table td:last-child {
  padding-right: 22px;
}

.th-right,
.td-right {
  text-align: right;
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
  padding: 14px 16px;
  vertical-align: middle;
}

.sa-user-cell {
  display: flex;
  align-items: center;
  gap: 12px;
}

.sa-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: var(--soft);
  border: 1px solid var(--line);
  color: var(--brand);
  display: grid;
  place-items: center;
  flex: none;
}

.sa-avatar svg {
  width: 16px;
  height: 16px;
}

.sa-user-name {
  margin: 0;
  font-family: var(--head);
  font-weight: 700;
  font-size: 0.94rem;
  color: var(--fg);
  line-height: 1.25;
}

.sa-user-email {
  margin: 2px 0 0;
  font-size: 0.8rem;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sa-role-pill {
  display: inline-flex;
  align-items: center;
  padding: 3px 11px;
  border-radius: 999px;
  font-size: 0.74rem;
  font-weight: 700;
  border: 1px solid;
  white-space: nowrap;
}

.sa-role-pill--teacher {
  background: var(--soft);
  color: var(--brand);
  border-color: #c7d9f8;
}

.sa-role-pill--principal {
  background: #fef3c7;
  color: #92400e;
  border-color: #fde68a;
}

.sa-role-pill--registrar {
  background: #dcfce7;
  color: #15803d;
  border-color: #bbf7d0;
}

.sa-role-pill--studentaffair {
  background: #fce7f3;
  color: #9d174d;
  border-color: #fbcfe8;
}

.sa-date-cell {
  font-size: 0.82rem;
  color: var(--muted);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.sa-row-actions {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
}

.sa-icon-btn {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.sa-icon-btn svg {
  width: 15px;
  height: 15px;
}

.sa-icon-btn--view {
  background: var(--soft);
  border: 1px solid #c7d9f8;
  color: var(--brand);
}

.sa-icon-btn--view:hover {
  background: var(--brand);
  border-color: var(--brand);
  color: #ffffff;
}

.sa-icon-btn--edit {
  background: #f8fafc;
  border: 1px solid var(--line);
  color: var(--fg);
}

.sa-icon-btn--edit:hover {
  background: var(--brand);
  border-color: var(--brand);
  color: #ffffff;
}

.sa-icon-btn--del {
  background: #fef2f2;
  border: 1px solid #fecaca;
  color: #dc2626;
}

.sa-icon-btn--del:hover {
  background: #dc2626;
  border-color: #dc2626;
  color: #ffffff;
}

/* Mobile List */
.sa-mobile-list {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sa-mobile-card {
  border: 1px solid var(--line);
  border-radius: 16px;
  padding: 12px 14px;
  background: #ffffff;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

.sa-mobile-card:hover {
  border-color: #b7c8e6;
  background: rgba(238, 244, 255, 0.35);
}

.sa-mobile-main {
  flex: 1;
  min-width: 0;
}

.sa-mobile-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.sa-mobile-date {
  margin: 4px 0 0;
  font-size: 0.72rem;
  color: var(--muted);
}

@media (min-width: 640px) {
  .sa-inner {
    padding: 22px 24px 36px;
  }
  .sa-dir-controls {
    flex-direction: row;
    align-items: center;
    width: auto;
    min-width: 380px;
  }
  .sa-role-select {
    width: 190px;
    flex: none;
  }
  .sa-table-wrap {
    display: block;
  }
  .sa-mobile-list {
    display: none;
  }
}

@media (min-width: 960px) {
  .sa-inner {
    padding: 24px 28px 40px;
  }
}
</style>

<style>
/* Sub-Admin Modals (rendered inside BaseModal Teleport) */
.sa-modal-head {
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

.sa-modal-head-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.sa-modal-head-ico {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: #f5b700;
  color: #1a1300;
  display: grid;
  place-items: center;
  flex: none;
}

.sa-modal-head-ico svg {
  width: 20px;
  height: 20px;
}

.sa-modal-head h2 {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.125rem;
  font-weight: 700;
  color: #ffffff;
  line-height: 1.2;
}

.sa-modal-head p {
  margin: 2px 0 0;
  font-size: 0.78rem;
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
  flex: none;
}

.sa-modal-close:hover {
  background: rgba(255, 255, 255, 0.16);
}

.sa-modal-close svg {
  width: 18px;
  height: 18px;
}

.sa-modal-body {
  padding: 22px 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  color: #0f1b3d;
}

.sa-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sa-label {
  font-size: 0.82rem;
  font-weight: 600;
  color: #0f1b3d;
}

.sa-input {
  width: 100%;
  min-height: 42px;
  padding: 8px 14px;
  border: 1.5px solid #d5deee;
  border-radius: 12px;
  background: #f8fafc;
  color: #0f1b3d;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.9rem;
  outline: none;
  box-sizing: border-box;
  transition: border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;
}

.sa-input:focus {
  border-color: #1d4ed8;
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
  background: #ffffff;
}

.sa-pw-wrap {
  position: relative;
}

.sa-input--pw {
  padding-right: 44px;
}

.sa-pw-toggle {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  width: 32px;
  height: 32px;
  border: 0;
  background: none;
  color: #475569;
  display: grid;
  place-items: center;
  cursor: pointer;
  border-radius: 8px;
}

.sa-pw-toggle:hover {
  color: #1d4ed8;
  background: #eef4ff;
}

.sa-pw-toggle svg {
  width: 18px;
  height: 18px;
}

.sa-modal-note {
  background: #eef4ff;
  border: 1px solid #d5deee;
  border-radius: 14px;
  padding: 12px 14px;
}

.sa-modal-note p {
  margin: 0;
  font-size: 0.8rem;
  color: #475569;
  line-height: 1.45;
}

.sa-modal-note strong {
  color: #0f1b3d;
}

.sa-modal-foot {
  padding: 14px 24px;
  background: #f8fafc;
  border-top: 1px solid #d5deee;
  display: flex;
  gap: 10px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
}

.sa-modal-btn {
  flex: 1;
  min-height: 42px;
  padding: 0 18px;
  border-radius: 999px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.88rem;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
  transition: background-color 0.16s ease;
}

.sa-modal-btn svg {
  width: 15px;
  height: 15px;
  flex: none;
}

.sa-modal-btn--brand {
  background: #1d4ed8;
  color: #ffffff;
  border: 0;
}

.sa-modal-btn--brand:hover {
  background: #1741b8;
}

.sa-modal-btn--ghost {
  background: #ffffff;
  color: #0f1b3d;
  border: 1.5px solid #d5deee;
}

.sa-modal-btn--ghost:hover {
  background: #eef4ff;
}

/* Account Details Modal */
.sa-detail-hero {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 16px;
  background: #eef4ff;
  border: 1px solid #d5deee;
  border-radius: 16px;
}

.sa-detail-avatar {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  background: #1d4ed8;
  color: #ffffff;
  display: grid;
  place-items: center;
  flex: none;
}

.sa-detail-avatar svg {
  width: 22px;
  height: 22px;
}

.sa-detail-hero h3 {
  margin: 0 0 4px;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.05rem;
  font-weight: 700;
  color: #0f1b3d;
  line-height: 1.2;
}

.sa-detail-sec {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sa-detail-sec h4 {
  margin: 0;
  padding-bottom: 6px;
  border-bottom: 1px solid #e7edf7;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 0.88rem;
  font-weight: 700;
  color: #1d4ed8;
}

.sa-kv-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 10px;
}

@media (min-width: 520px) {
  .sa-kv-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

.sa-kv-box {
  padding: 12px 14px;
  border-radius: 14px;
  background: #f8fafc;
  border: 1px solid #d5deee;
}

.sa-kv-box--blue {
  background: #eef4ff;
}

.sa-kv-k {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.72rem;
  font-weight: 600;
  color: #475569;
  margin-bottom: 4px;
}

.sa-kv-k svg {
  width: 13px;
  height: 13px;
  color: #1d4ed8;
}

.sa-kv-v {
  display: block;
  font-size: 0.86rem;
  font-weight: 600;
  color: #0f1b3d;
  word-break: break-all;
}

.sa-perm-box {
  background: #eef4ff;
  border: 1px solid #d5deee;
  border-radius: 14px;
  padding: 12px 14px;
}

.sa-perm-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 7px;
  font-size: 0.8rem;
  color: #0f1b3d;
}

.sa-perm-list li {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.sa-perm-ok,
.sa-perm-no {
  width: 15px;
  height: 15px;
  flex: none;
  margin-top: 2px;
}

.sa-perm-ok {
  color: #15803d;
}

.sa-perm-no {
  color: #dc2626;
}
</style>
