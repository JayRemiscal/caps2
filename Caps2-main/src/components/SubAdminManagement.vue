<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { UserPlus, Shield, Trash2, Eye, EyeOff, Mail, Lock, User, X, Save, Search, Info, Upload, Download, FileSpreadsheet, Edit, ChevronDown } from 'lucide-vue-next';
import * as XLSX from 'xlsx';
import { authService } from '../services/authService';
import { activityLogService } from '../services/activityLogService';
import { recommendationService } from '../services/recommendationService';
import { secondaryEmailService } from '../services/secondaryEmailService';
import Skeleton from './ui/skeleton.vue';
import BaseModal from './common/BaseModal.vue';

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
    await authService.updateSubAdmin(editingAdmin.value.id, { ...updated, password: editForm.value.password || undefined });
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
    
    // Dispatch credentials email
    secondaryEmailService.sendCredentials(
      newSubAdminBase.email,
      newSubAdminBase.fullName,
      newSubAdminBase.email, // Use email as login identifier
      formData.value.password // Actually typed password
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
          
          // Blast credential emails out!
          secondaryEmailService.sendCredentials(
             admin.email,
             admin.fullName, 
             admin.email, 
             password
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
</script>

<template>
  <div class="max-w-7xl mx-auto p-3 sm:p-6 w-full min-h-full space-y-4 sm:space-y-6">
    <!-- Skeleton -->
    <template v-if="isLoading">
      <Skeleton height="6rem" />
      <div class="grid grid-cols-5 gap-4"><Skeleton v-for="i in 5" :key="i" height="6rem" /></div>
      <Skeleton height="3rem" />
      <Skeleton height="4rem" :count="5" />
    </template>
    <!-- Main content -->
    <template v-else>
    <!-- ── Page Header (site-wide style) ── -->
    <div>
      <div class="flex items-start justify-between gap-3">
        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-3 sm:gap-4 md:gap-6 mb-2">
            <!-- rotated icon box -->
            <div class="w-9 h-9 sm:w-12 sm:h-12 lg:w-16 lg:h-16 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-xl sm:rounded-2xl flex items-center justify-center shadow-lg transform -rotate-3 transition-transform hover:rotate-0 flex-shrink-0">
              <Shield class="w-4 h-4 sm:w-6 sm:h-6 lg:w-8 lg:h-8 text-white" />
            </div>
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <h2 class="text-[#003399] text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight leading-tight">Sub-Admin Management</h2>
                <span v-if="isPrincipal" class="px-2 py-0.5 sm:px-3 sm:py-1 rounded-full text-xs sm:text-sm font-semibold bg-amber-100 text-amber-700">View-Only</span>
              </div>
              <p class="text-gray-500 font-medium mt-0.5 text-xs sm:text-sm leading-snug">
                {{ subAdmins.length }} accounts · {{ teacherCount }} teachers · {{ principalCount }} principal(s)
              </p>
            </div>
          </div>
        </div>
      </div>
      <!-- gradient rule -->
      <div class="h-1 bg-gradient-to-r from-[#003399] via-[#66CCFF] to-[#FFCC33] rounded-full mt-3"></div>
    </div>

    <!-- View-Only Banner for Principal -->
    <div v-if="isPrincipal" class="p-4 bg-gradient-to-r from-amber-50 to-yellow-50 border border-amber-200 rounded-2xl">
      <div class="flex items-center gap-3">
        <Info class="w-5 h-5 text-amber-600 flex-shrink-0" />
        <div>
          <p class="text-amber-900 font-bold text-sm">View-Only Access</p>
          <p class="text-amber-700 text-xs mt-0.5">You can view sub-admin accounts but cannot add or delete them.</p>
        </div>
      </div>
    </div>

    <!-- Import/Export Section -->
    <div v-if="!isPrincipal" class="bg-gradient-to-br from-white to-[#F0F8FF] rounded-xl shadow-lg border-2 border-[#66CCFF]/30 p-6">
      <div class="flex items-center gap-3 mb-4">
        <FileSpreadsheet class="w-6 h-6 text-[#003399]" />
        <h3 class="text-[#003399] font-bold">Import / Export Sub-Admins</h3>
      </div>
      <p class="text-sm text-gray-600 mb-4">
        Bulk import sub-admin accounts using Excel spreadsheet or export current data for backup.
      </p>
      <div class="flex flex-wrap items-center gap-3">
        <button
          @click="showAddModal = true"
          class="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-[#003399] to-[#0044CC] text-white rounded-xl hover:shadow-lg transition-all font-bold"
        >
          <UserPlus class="w-5 h-5" />
          Add Sub-Admin
        </button>
        <button
          @click="handleDownloadTemplate"
          class="flex items-center gap-2 px-4 py-2.5 bg-white border-2 border-[#003399] text-[#003399] rounded-xl hover:bg-[#F0F8FF] transition-all font-semibold"
        >
          <FileSpreadsheet class="w-5 h-5" />
          Download Template
        </button>
        <label
          html="import-file"
          class="flex items-center gap-2 px-4 py-2.5 bg-[#33AA33] text-white rounded-xl hover:bg-[#2a8f2a] transition-all cursor-pointer font-semibold shadow-md hover:shadow-lg"
        >
          <Upload class="w-5 h-5" />
          Import Excel
          <input
            type="file"
            id="import-file"
            accept=".xlsx, .xls"
            @change="handleImport"
            class="hidden"
          />
        </label>
        <button
          @click="handleExport"
          class="flex items-center gap-2 px-4 py-2.5 bg-[#FFCC33] text-[#003399] rounded-xl hover:bg-[#FFD966] transition-all font-semibold shadow-md hover:shadow-lg"
        >
          <Download class="w-5 h-5" />
          Export to Excel
        </button>
      </div>
      <div class="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
        <p class="text-xs text-blue-900">
          <strong>Template Format:</strong> The Excel file should have columns: Full Name, Email, Password, Role (teacher/principal/registrar/studentaffair), Teacher Type (adviser/subject), Grade Level, Section, Subject Field
        </p>
      </div>
    </div>

    <!-- ── Stats ── -->
    <div class="grid grid-cols-2 sm:grid-cols-5 gap-3 sm:gap-4">
      <div class="relative bg-white rounded-2xl shadow-sm border border-gray-100 p-3 sm:p-5 overflow-hidden group hover:shadow-md transition-shadow">
        <div class="absolute top-0 left-0 w-1 h-full bg-[#003399] rounded-l-2xl"></div>
        <p class="text-gray-500 text-[10px] sm:text-xs font-bold uppercase tracking-widest mb-1">Total</p>
        <p class="text-[#003399] text-2xl sm:text-3xl font-extrabold">{{ subAdmins.length }}</p>
        <p class="text-gray-400 text-[10px] mt-0.5">Sub-Admins</p>
      </div>
      <div class="relative bg-white rounded-2xl shadow-sm border border-gray-100 p-3 sm:p-5 overflow-hidden group hover:shadow-md transition-shadow">
        <div class="absolute top-0 left-0 w-1 h-full bg-blue-400 rounded-l-2xl"></div>
        <p class="text-gray-500 text-[10px] sm:text-xs font-bold uppercase tracking-widest mb-1">Teachers</p>
        <p class="text-blue-600 text-2xl sm:text-3xl font-extrabold">{{ teacherCount }}</p>
        <p class="text-gray-400 text-[10px] mt-0.5">Accounts</p>
      </div>
      <div class="relative bg-white rounded-2xl shadow-sm border border-gray-100 p-3 sm:p-5 overflow-hidden group hover:shadow-md transition-shadow">
        <div class="absolute top-0 left-0 w-1 h-full bg-amber-400 rounded-l-2xl"></div>
        <p class="text-gray-500 text-[10px] sm:text-xs font-bold uppercase tracking-widest mb-1">Principals</p>
        <p class="text-amber-600 text-2xl sm:text-3xl font-extrabold">{{ principalCount }}</p>
        <p class="text-gray-400 text-[10px] mt-0.5">Accounts</p>
      </div>
      <div class="relative bg-white rounded-2xl shadow-sm border border-gray-100 p-3 sm:p-5 overflow-hidden group hover:shadow-md transition-shadow">
        <div class="absolute top-0 left-0 w-1 h-full bg-emerald-500 rounded-l-2xl"></div>
        <p class="text-gray-500 text-[10px] sm:text-xs font-bold uppercase tracking-widest mb-1">Registrars</p>
        <p class="text-emerald-600 text-2xl sm:text-3xl font-extrabold">{{ registrarCount }}</p>
        <p class="text-gray-400 text-[10px] mt-0.5">Accounts</p>
      </div>
      <div class="relative bg-white rounded-2xl shadow-sm border border-gray-100 p-3 sm:p-5 overflow-hidden group hover:shadow-md transition-shadow col-span-2 sm:col-span-1">
        <div class="absolute top-0 left-0 w-1 h-full bg-pink-400 rounded-l-2xl"></div>
        <p class="text-gray-500 text-[10px] sm:text-xs font-bold uppercase tracking-widest mb-1">Student Affairs</p>
        <p class="text-pink-600 text-2xl sm:text-3xl font-extrabold">{{ studentAffairCount }}</p>
        <p class="text-gray-400 text-[10px] mt-0.5">Accounts</p>
      </div>
    </div>

    <!-- ── Filters ── -->
    <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-3">
      <div class="flex flex-col sm:flex-row gap-2">
        <div class="relative flex-1">
          <Search class="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Search by name or email..."
            v-model="searchQuery"
            class="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm bg-gray-50 focus:bg-white focus:border-[#003399] focus:ring-2 focus:ring-[#003399]/15 transition-all outline-none"
          />
        </div>
        <select
          v-model="filterRole"
          class="sm:w-44 px-3 py-2.5 border border-gray-200 rounded-xl text-sm bg-gray-50 focus:bg-white focus:border-[#003399] transition-all outline-none appearance-none"
        >
          <option value="all">All Roles</option>
          <option value="teacher">Teacher</option>
          <option value="principal">Principal</option>
          <option value="registrar">Registrar</option>
          <option value="studentaffair">Student Affairs</option>
        </select>
      </div>
    </div>

    <!-- ── Sub-Admin List ── -->
    <div class="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden pb-4">
      <div v-if="filteredSubAdmins.length === 0" class="flex flex-col items-center justify-center py-20 px-8 text-center">
        <div class="w-16 h-16 rounded-full bg-blue-50 flex items-center justify-center mb-4">
          <Shield class="w-8 h-8 text-[#003399]/30" />
        </div>
        <h3 class="text-lg font-bold text-gray-800 mb-1">No Sub-Admins Yet</h3>
        <p class="text-gray-400 text-sm">Create sub-admin accounts to delegate approval workflow.</p>
      </div>
      <div v-else class="w-full">
        <!-- Desktop Table (sm and up) -->
        <div class="hidden sm:block overflow-x-auto p-4 sm:p-6">
          <table class="w-full">
            <thead>
              <tr class="border-b-2 border-[#FFCC33]">
                <th class="text-left text-[#003399] pb-3 pr-4 font-semibold uppercase text-xs tracking-wide">Sub-Admin</th>
                <th class="text-left text-[#003399] pb-3 pr-4 font-semibold uppercase text-xs tracking-wide">Role</th>
                <th class="text-left text-[#003399] pb-3 pr-4 font-semibold uppercase text-xs tracking-wide">Assignment</th>
                <th class="text-left text-[#003399] pb-3 pr-4 font-semibold uppercase text-xs tracking-wide">Date Created</th>
                <th class="text-right text-[#003399] pb-3 pl-4 font-semibold uppercase text-xs tracking-wide">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#66CCFF]/20">
              <tr 
                v-for="admin in filteredSubAdmins" 
                :key="admin.id" 
                class="hover:bg-[#F0F8FF] transition-colors"
              >
                <td class="py-3 pr-4">
                  <div class="flex items-center gap-3">
                    <div class="w-8 h-8 rounded-full bg-gradient-to-br from-[#003399] to-[#66CCFF] flex items-center justify-center flex-shrink-0 text-white shadow-xs">
                      <User class="w-4 h-4" />
                    </div>
                    <div class="min-w-0">
                      <p class="text-[#003399] font-bold text-sm leading-tight truncate">{{ admin.fullName }}</p>
                      <p class="text-gray-400 text-xs mt-0.5 truncate">{{ admin.email }}</p>
                    </div>
                  </div>
                </td>
                <td class="py-3 pr-4">
                  <span :class="`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold border shadow-xs ${getRoleBadgeColor(admin.role)}`">
                    {{ getRoleLabel(admin.role) }}
                  </span>
                </td>
                <td class="py-3 pr-4 text-xs text-gray-600">
                  <span v-if="admin.role === 'teacher' && admin.teacherType === 'adviser' && admin.gradeLevel" class="font-medium text-[#003399] bg-blue-50 border border-blue-100 px-2 py-0.5 rounded">
                    Gr. {{ admin.gradeLevel }} - {{ admin.section }}
                  </span>
                  <span v-else-if="admin.role === 'teacher' && admin.subjectField" class="font-medium text-[#003399] bg-blue-50 border border-blue-100 px-2 py-0.5 rounded">
                    {{ admin.subjectField }}
                  </span>
                  <span v-else class="text-gray-400">—</span>
                </td>
                <td class="py-3 pr-4 text-xs text-gray-500 whitespace-nowrap">
                  {{ new Date(admin.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) }}
                </td>
                <td class="py-3 pl-4 text-right">
                  <div class="flex items-center justify-end gap-1.5">
                    <button
                      @click="selectedAdmin = admin; showDetailsModal = true"
                      class="p-1.5 bg-blue-50 hover:bg-blue-600 text-blue-600 hover:text-white rounded-lg border border-blue-200 transition-all shadow-xs"
                      title="View Details"
                    >
                      <Eye class="w-4 h-4" />
                    </button>
                    <button
                      v-if="!isPrincipal"
                      @click="openEditModal(admin)"
                      class="p-1.5 bg-[#66CCFF]/20 hover:bg-[#66CCFF] text-[#003399] hover:text-white rounded-lg border border-[#66CCFF] transition-all shadow-xs"
                      title="Edit"
                    >
                      <Edit class="w-4 h-4" />
                    </button>
                    <button
                      v-if="!isPrincipal"
                      @click="handleDeleteSubAdmin(admin.id)"
                      class="p-1.5 bg-red-50 hover:bg-red-600 text-red-600 hover:text-white rounded-lg border border-red-200 transition-all shadow-xs"
                      title="Delete"
                    >
                      <Trash2 class="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Mobile Cards (below sm) -->
        <div class="sm:hidden space-y-2 p-2.5">
          <div
            v-for="admin in filteredSubAdmins"
            :key="admin.id"
            @click="selectedAdmin = admin; showDetailsModal = true"
            class="border border-[#66CCFF]/40 rounded-lg px-3 py-2.5 bg-[#F8FBFF] hover:bg-[#F0F8FF] transition-colors cursor-pointer"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0 flex-1">
                <!-- Name & Role Badge -->
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="text-[#003399] font-bold text-sm leading-tight truncate">{{ admin.fullName }}</span>
                  <span :class="`inline-flex px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-bold border shadow-xs ${getRoleBadgeColor(admin.role)}`">
                    {{ getRoleLabel(admin.role) }}
                  </span>
                </div>
                <!-- Email -->
                <p class="text-gray-400 text-xs mt-0.5 leading-snug truncate">{{ admin.email }}</p>
                <!-- Assignment / Date -->
                <div class="mt-1 flex items-center gap-2 text-xs">
                  <span v-if="admin.role === 'teacher' && admin.teacherType === 'adviser' && admin.gradeLevel" class="text-[10px] font-semibold text-[#003399] bg-blue-100/60 px-1.5 py-0.2 rounded">
                    Gr. {{ admin.gradeLevel }} - {{ admin.section }}
                  </span>
                  <span v-else-if="admin.role === 'teacher' && admin.subjectField" class="text-[10px] font-semibold text-[#003399] bg-blue-100/60 px-1.5 py-0.2 rounded">
                    {{ admin.subjectField }}
                  </span>
                  <span class="text-[10px] text-gray-400">
                    {{ new Date(admin.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) }}
                  </span>
                </div>
              </div>
              <!-- Action buttons -->
              <div class="flex gap-1.5 flex-shrink-0 ml-1 items-center" @click.stop>
                <button
                  @click.stop="selectedAdmin = admin; showDetailsModal = true"
                  class="p-1.5 bg-blue-50 hover:bg-blue-600 text-blue-600 hover:text-white rounded-lg border border-blue-200 transition-all shadow-xs"
                  title="View"
                >
                  <Eye class="w-3.5 h-3.5" />
                </button>
                <button
                  v-if="!isPrincipal"
                  @click.stop="openEditModal(admin)"
                  class="p-1.5 bg-[#66CCFF]/20 hover:bg-[#66CCFF] text-[#003399] hover:text-white rounded-lg border border-[#66CCFF] transition-all shadow-xs"
                  title="Edit"
                >
                  <Edit class="w-3.5 h-3.5" />
                </button>
                <button
                  v-if="!isPrincipal"
                  @click.stop="handleDeleteSubAdmin(admin.id)"
                  class="p-1.5 bg-red-50 hover:bg-red-600 text-red-600 hover:text-white rounded-lg border border-red-200 transition-all shadow-xs"
                  title="Delete"
                >
                  <Trash2 class="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    </template>

    <!-- Add Sub-Admin Modal -->
    <BaseModal v-model:open="showAddModal" maxWidth="md">
        <div class="sticky top-0 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between rounded-t-2xl">
          <h2 class="text-slate-900">Add New Sub-Admin</h2>
          <button
            @click="showAddModal = false"
            class="p-2 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X class="w-5 h-5 text-slate-600" />
          </button>
        </div>

        <div class="p-6 space-y-4">
          <div>
            <label class="block text-sm text-slate-700 mb-2">
              Full Name
            </label>
            <input
              type="text"
              v-model="formData.fullName"
              class="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              placeholder="Enter full name"
            />
          </div>

          <div>
            <label class="block text-sm text-slate-700 mb-2">
              Email
            </label>
            <input
              type="email"
              v-model="formData.email"
              class="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              placeholder="name@school.edu"
            />
          </div>

          <div>
            <label class="block text-sm text-slate-700 mb-2">
              Password
            </label>
            <div class="relative">
              <input
                :type="showPassword ? 'text' : 'password'"
                v-model="formData.password"
                class="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent pr-12"
                placeholder="Enter password"
              />
              <button
                type="button"
                @click="showPassword = !showPassword"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <EyeOff v-if="showPassword" class="w-5 h-5" />
                <Eye v-else class="w-5 h-5" />
              </button>
            </div>
          </div>

          <div>
            <label class="block text-sm text-slate-700 mb-2">
              Role
            </label>
            <select
              v-model="formData.role"
              class="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
            >
              <option value="teacher">Teacher</option>
              <option value="principal">Principal</option>
              <option value="registrar">Registrar</option>
              <option value="studentaffair">Student Affairs</option>
            </select>
          </div>

          <template v-if="formData.role === 'teacher'">
            <div>
              <label class="block text-sm text-slate-700 mb-2">
                Teacher Type
              </label>
              <select
                v-model="formData.teacherType"
                class="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              >
                <option value="adviser">Adviser</option>
                <option value="subject">Subject</option>
              </select>
            </div>

            <template v-if="formData.teacherType === 'adviser'">
              <div>
                <label class="block text-sm text-slate-700 mb-2">
                  Grade Level
                </label>
                <select
                  v-model="formData.gradeLevel"
                  class="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent bg-white"
                >
                  <option value="">Select grade level</option>
                  <option value="7">Grade 7</option>
                  <option value="8">Grade 8</option>
                  <option value="9">Grade 9</option>
                  <option value="10">Grade 10</option>
                  <option value="11">Grade 11</option>
                  <option value="12">Grade 12</option>
                </select>
              </div>

              <div>
                <label class="block text-sm text-slate-700 mb-2">
                  Section
                </label>
                <select
                  v-model="formData.section"
                  :disabled="!formData.gradeLevel"
                  class="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent bg-white"
                >
                  <option value="">Select section</option>
                  <option v-for="sec in GRADE_SECTIONS[formData.gradeLevel.replace('Grade ', '')] || []" :key="sec" :value="sec">
                    {{ sec }}
                  </option>
                </select>
              </div>
            </template>

            <div v-if="formData.teacherType === 'subject'">
              <label class="block text-sm text-slate-700 mb-2">
                Subject Field
              </label>
              <input
                type="text"
                v-model="formData.subjectField"
                class="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                placeholder="Enter subject field (e.g., Math, Science, English)"
              />
            </div>
          </template>

          <div class="bg-amber-50 border border-amber-200 rounded-lg p-4">
            <p class="text-sm text-slate-700">
              <strong class="text-slate-900">Note:</strong> Sub-admins can only view and recommend students. 
              They cannot edit election settings or manage student accounts.
            </p>
          </div>
        </div>

        <div class="sticky bottom-0 bg-white border-t border-slate-200 px-6 py-4 flex gap-3">
          <button
            @click="showAddModal = false"
            class="flex-1 px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
          <button
            @click="handleAddSubAdmin"
            class="flex-1 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
          >
            Create Account
          </button>
        </div>
    </BaseModal>


    <!-- Details Modal -->
    <BaseModal :open="showDetailsModal && !!selectedAdmin" @update:open="!$event && (showDetailsModal = false, selectedAdmin = null)" maxWidth="2xl">
      <template #header v-if="selectedAdmin">
        <!-- Header -->
        <div class="bg-gradient-to-r from-[#003399] to-[#0044CC] px-6 py-4 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-12 h-12 bg-white/20 backdrop-blur rounded-full flex items-center justify-center">
              <User class="w-6 h-6 text-white" />
            </div>
            <div>
              <h2 class="text-white text-xl font-bold">Account Details</h2>
              <p class="text-[#99DDFF] text-sm">{{ selectedAdmin.fullName }}</p>
            </div>
          </div>
          <button
            @click="showDetailsModal = false; selectedAdmin = null;"
            class="p-2 hover:bg-white/10 rounded-lg transition-colors"
          >
            <X class="w-5 h-5 text-white" />
          </button>
        </div>
      </template>

      <template #default v-if="selectedAdmin">
        <!-- Body -->
        <div class="p-6 space-y-6">
          <!-- Profile Section -->
          <div class="flex items-center gap-4 p-4 bg-gradient-to-br from-[#F0F8FF] to-white rounded-xl border-2 border-[#66CCFF]">
            <div class="w-20 h-20 bg-gradient-to-br from-[#003399] to-[#66CCFF] rounded-full flex items-center justify-center shadow-lg">
              <User class="w-10 h-10 text-white" />
            </div>
            <div class="flex-1">
              <h3 class="text-[#003399] text-2xl font-bold mb-1">{{ selectedAdmin.fullName }}</h3>
              <span :class="`inline-flex px-3 py-1 rounded-full text-sm font-bold border shadow-xs ${getRoleBadgeColor(selectedAdmin.role)}`">
                {{ getRoleLabel(selectedAdmin.role) }}
              </span>
            </div>
          </div>

          <!-- Account Information -->
          <div class="space-y-4">
            <h3 class="text-[#003399] font-bold text-lg border-b-2 border-[#66CCFF] pb-2">Account Information</h3>
            
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div class="p-4 bg-gray-50 rounded-lg border border-gray-200">
                <div class="flex items-center gap-2 mb-2">
                  <Mail class="w-4 h-4 text-[#003399]"/>
                  <label class="text-sm text-gray-600 font-semibold">Email Address</label>
                </div>
                <p class="text-gray-900 font-medium">{{ selectedAdmin.email }}</p>
              </div>

              <div class="p-4 bg-gray-50 rounded-lg border border-gray-200">
                <div class="flex items-center gap-2 mb-2">
                  <Shield class="w-4 h-4 text-[#003399]"/>
                  <label class="text-sm text-gray-600 font-semibold">Role</label>
                </div>
                <div>
                  <span :class="`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold border shadow-xs ${getRoleBadgeColor(selectedAdmin.role)}`">
                    {{ getRoleLabel(selectedAdmin.role) }}
                  </span>
                </div>
              </div>

              <div class="p-4 bg-gray-50 rounded-lg border border-gray-200">
                <div class="flex items-center gap-2 mb-2">
                  <User class="w-4 h-4 text-[#003399]"/>
                  <label class="text-sm text-gray-600 font-semibold">Account ID</label>
                </div>
                <p class="text-gray-900 font-mono text-sm">{{ selectedAdmin.id }}</p>
              </div>
            </div>

            <!-- Teacher-specific fields -->
            <div v-if="selectedAdmin.role === 'teacher' && (selectedAdmin.gradeLevel || selectedAdmin.section || selectedAdmin.subjectField)" 
                 :class="['grid grid-cols-1 gap-4 mt-4', (selectedAdmin.gradeLevel && selectedAdmin.section) ? 'md:grid-cols-2' : 'md:grid-cols-1']">
              <div v-if="selectedAdmin.gradeLevel" class="p-4 bg-blue-50 rounded-lg border border-blue-200">
                <label class="text-sm text-blue-700 font-semibold">Grade Level</label>
                <p class="text-blue-900 font-bold text-lg">{{ selectedAdmin.gradeLevel }}</p>
              </div>
              <div v-if="selectedAdmin.section" class="p-4 bg-blue-50 rounded-lg border border-blue-200">
                <label class="text-sm text-blue-700 font-semibold">Section</label>
                <p class="text-blue-900 font-bold text-lg">{{ selectedAdmin.section }}</p>
              </div>
              <div v-if="selectedAdmin.subjectField" class="p-4 bg-blue-50 rounded-lg border border-blue-200">
                <label class="text-sm text-blue-700 font-semibold">Subject Field</label>
                <p class="text-blue-900 font-bold text-lg">{{ selectedAdmin.subjectField }}</p>
              </div>
            </div>
          </div>

          <!-- System Information -->
          <div class="space-y-4">
            <h3 class="text-[#003399] font-bold text-lg border-b-2 border-[#66CCFF] pb-2">System Information</h3>
            
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div class="p-4 bg-gray-50 rounded-lg border border-gray-200">
                <label class="text-sm text-gray-600 font-semibold">Created At</label>
                <p class="text-gray-900 font-medium">
                  {{ new Date(selectedAdmin.createdAt).toLocaleString('en-US', {
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                    hour12: true
                  }) }}
                </p>
              </div>

              <div class="p-4 bg-gray-50 rounded-lg border border-gray-200">
                <label class="text-sm text-gray-600 font-semibold">Created By</label>
                <p class="text-gray-900 font-medium">{{ selectedAdmin.createdBy }}</p>
              </div>
            </div>
          </div>

          <!-- Role Permissions -->
          <div class="space-y-4">
            <h3 class="text-[#003399] font-bold text-lg border-b-2 border-[#66CCFF] pb-2">Role Permissions</h3>
            
            <div class="p-4 bg-gradient-to-br from-purple-50 to-blue-50 rounded-lg border border-purple-200">
              <ul v-if="selectedAdmin.role === 'teacher'" class="space-y-2 text-sm text-gray-700">
                <li class="flex items-start gap-2">
                  <span class="text-green-600 mt-0.5">✓</span>
                  <span>View student Previous General Percentage (set by Registrar only)</span>
                </li>
                <li class="flex items-start gap-2">
                  <span class="text-green-600 mt-0.5">✓</span>
                  <span>Make recommendations for students in Grade {{ selectedAdmin.gradeLevel }} - Section {{ selectedAdmin.section }}</span>
                </li>
                <li class="flex items-start gap-2">
                  <span class="text-green-600 mt-0.5">✓</span>
                  <span>View candidacy applications</span>
                </li>
                <li class="flex items-start gap-2">
                  <span class="text-red-600 mt-0.5">✗</span>
                  <span>Cannot approve/reject applications</span>
                </li>
                <li class="flex items-start gap-2">
                  <span class="text-red-600 mt-0.5">✗</span>
                  <span>Cannot manage student accounts</span>
                </li>
              </ul>
              <ul v-else-if="selectedAdmin.role === 'principal'" class="space-y-2 text-sm text-gray-700">
                <li class="flex items-start gap-2">
                  <span class="text-green-600 mt-0.5">✓</span>
                  <span>View all candidacy applications</span>
                </li>
                <li class="flex items-start gap-2">
                  <span class="text-green-600 mt-0.5">✓</span>
                  <span>View monitoring dashboard</span>
                </li>
                <li class="flex items-start gap-2">
                  <span class="text-green-600 mt-0.5">✓</span>
                  <span>View election results and archives</span>
                </li>
                <li class="flex items-start gap-2">
                  <span class="text-red-600 mt-0.5">✗</span>
                  <span>Cannot approve/reject applications</span>
                </li>
                <li class="flex items-start gap-2">
                  <span class="text-red-600 mt-0.5">✗</span>
                  <span>Cannot modify election settings</span>
                </li>
              </ul>
              <ul v-else-if="selectedAdmin.role === 'registrar'" class="space-y-2 text-sm text-gray-700">
                <li class="flex items-start gap-2">
                  <span class="text-green-600 mt-0.5">✓</span>
                  <span>Add and manage student records</span>
                </li>
                <li class="flex items-start gap-2">
                  <span class="text-green-600 mt-0.5">✓</span>
                  <span>Import/export student data via Excel</span>
                </li>
                <li class="flex items-start gap-2">
                  <span class="text-green-600 mt-0.5">✓</span>
                  <span>Send notifications to teachers</span>
                </li>
                <li class="flex items-start gap-2">
                  <span class="text-red-600 mt-0.5">✗</span>
                  <span>Cannot approve candidacy applications</span>
                </li>
                <li class="flex items-start gap-2">
                  <span class="text-red-600 mt-0.5">✗</span>
                  <span>Cannot modify election settings</span>
                </li>
              </ul>
              <ul v-else-if="selectedAdmin.role === 'studentaffair'" class="space-y-2 text-sm text-gray-700">
                <li class="flex items-start gap-2">
                  <span class="text-green-600 mt-0.5">✓</span>
                  <span>Record student behavior</span>
                </li>
                <li class="flex items-start gap-2">
                  <span class="text-green-600 mt-0.5">✓</span>
                  <span>View student behavior reports</span>
                </li>
                <li class="flex items-start gap-2">
                  <span class="text-green-600 mt-0.5">✓</span>
                  <span>Monitor disciplinary records</span>
                </li>
                <li class="flex items-start gap-2">
                  <span class="text-red-600 mt-0.5">✗</span>
                  <span>Cannot manage student accounts</span>
                </li>
                <li class="flex items-start gap-2">
                  <span class="text-red-600 mt-0.5">✗</span>
                  <span>Cannot modify system settings</span>
                </li>
              </ul>
            </div>
          </div>
        </div>

      </template>

      <template #footer v-if="selectedAdmin">
        <!-- Footer -->
        <div class="bg-white border-t border-slate-200 px-6 py-4 flex justify-end gap-3">
          <button
            @click="showDetailsModal = false; selectedAdmin = null;"
            class="px-6 py-2 bg-[#003399] text-white rounded-lg hover:bg-[#002266] transition-colors font-semibold"
          >
            Close
          </button>
        </div>
      </template>
    </BaseModal>

    <!-- Edit Sub-Admin Modal -->
    <BaseModal :open="showEditModal && !!editingAdmin" @update:open="!$event && (showEditModal = false)" maxWidth="md">
      <template v-if="editingAdmin">
        <div class="sticky top-0 bg-gradient-to-r from-[#003399] to-[#0044CC] px-6 py-4 flex items-center justify-between rounded-t-2xl">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
              <Edit class="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 class="text-white font-bold text-lg">Edit Sub-Admin</h2>
              <p class="text-blue-200 text-xs">{{ editingAdmin.email }}</p>
            </div>
          </div>
          <button @click="showEditModal = false" class="p-2 hover:bg-white/20 rounded-lg transition-colors">
            <X class="w-5 h-5 text-white" />
          </button>
        </div>
        <div class="p-6 space-y-4">
          <div>
            <label class="block text-sm font-semibold text-gray-700 mb-1">Full Name</label>
            <input v-model="editForm.fullName" type="text" placeholder="Full name"
              class="w-full px-4 py-2 border-2 border-[#66CCFF]/60 rounded-xl focus:outline-none focus:border-[#003399] text-sm" />
          </div>
          <div>
            <label class="block text-sm font-semibold text-gray-700 mb-1">Password</label>
            <input v-model="editForm.password" type="text" placeholder="Password"
              class="w-full px-4 py-2 border-2 border-[#66CCFF]/60 rounded-xl focus:outline-none focus:border-[#003399] text-sm" />
          </div>
          <div>
            <label class="block text-sm font-semibold text-gray-700 mb-1">Role</label>
            <select v-model="editForm.role" class="w-full px-4 py-2 border-2 border-[#66CCFF]/60 rounded-xl focus:outline-none focus:border-[#003399] text-sm bg-white">
              <option value="teacher">Teacher</option>
              <option value="principal">Principal</option>
              <option value="registrar">Registrar</option>
              <option value="studentaffair">Student Affairs</option>
            </select>
          </div>
          <template v-if="editForm.role === 'teacher'">
            <div>
              <label class="block text-sm font-semibold text-gray-700 mb-1">Teacher Type</label>
              <select v-model="editForm.teacherType" class="w-full px-4 py-2 border-2 border-[#66CCFF]/60 rounded-xl focus:outline-none focus:border-[#003399] text-sm bg-white">
                <option value="adviser">Adviser</option>
                <option value="subject">Subject</option>
              </select>
            </div>
            <template v-if="editForm.teacherType === 'adviser'">
              <div>
                <label class="block text-sm font-semibold text-gray-700 mb-1">Grade Level</label>
                <select v-model="editForm.gradeLevel" class="w-full px-4 py-2 border-2 border-[#66CCFF]/60 rounded-xl focus:outline-none focus:border-[#003399] text-sm bg-white">
                  <option value="">Select grade</option>
                  <option v-for="g in ['7','8','9','10','11','12']" :key="g" :value="g">Grade {{ g }}</option>
                </select>
              </div>
              <div>
                <label class="block text-sm font-semibold text-gray-700 mb-1">Section</label>
                <select v-model="editForm.section" :disabled="!editForm.gradeLevel" class="w-full px-4 py-2 border-2 border-[#66CCFF]/60 rounded-xl focus:outline-none focus:border-[#003399] text-sm bg-white">
                  <option value="">Select section</option>
                  <option v-for="sec in GRADE_SECTIONS[(editForm.gradeLevel || '').replace('Grade ', '')] || []" :key="sec" :value="sec">
                    {{ sec }}
                  </option>
                </select>
              </div>
            </template>
            <div v-if="editForm.teacherType === 'subject'">
              <label class="block text-sm font-semibold text-gray-700 mb-1">Subject Field</label>
              <input v-model="editForm.subjectField" type="text" placeholder="e.g. Math, Science"
                class="w-full px-4 py-2 border-2 border-[#66CCFF]/60 rounded-xl focus:outline-none focus:border-[#003399] text-sm" />
            </div>
          </template>
        </div>
        <div class="sticky bottom-0 bg-white border-t border-gray-200 px-6 py-4 flex gap-3 rounded-b-2xl">
          <button @click="showEditModal = false"
            class="flex-1 px-4 py-2 border-2 border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 transition-colors font-semibold text-sm">
            Cancel
          </button>
          <button @click="handleUpdateSubAdmin"
            class="flex-1 px-4 py-2 bg-[#003399] text-white rounded-xl hover:bg-[#002266] transition-colors font-semibold text-sm flex items-center justify-center gap-2">
            <Save class="w-4 h-4" /> Save Changes
          </button>
        </div>
      </template>
    </BaseModal>
  </div>
</template>
