<script setup lang="ts">
import { ref } from 'vue';
import { Vote, Lock, User, Shield, Mail, AlertCircle } from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
import FormInput from './ui/form-input.vue';
import ActionButton from './ui/action-button.vue';
import InfoCard from './ui/info-card.vue';
import { authService } from '../services/authService';
import { studentService } from '../services/studentService';

type Role = "voter" | "admin" | "teacher" | "principal" | "registrar" | "studentaffair";

interface Props {
  onLogin: (
    role: Role,
    name: string,
    email?: string,
    studentId?: string,
    gradeLevel?: string,
    section?: string,
    userId?: string
  ) => void;
}

const props = defineProps<Props>();

const accountType = ref<"student" | "admin">("student");
const formData = ref({
  email: "",
  password: "",
  studentId: "",
});
const error = ref("");
const isLoading = ref(false);

const handleSubmit = async (e: Event) => {
  e.preventDefault();
  error.value = "";
  isLoading.value = true;

  try {
    if (accountType.value === "admin") {
      // 1. Try main admin account
      const adminName = await authService.loginAdmin(formData.value.email, formData.value.password);
      if (adminName !== null) {
        props.onLogin("admin", adminName, formData.value.email);
        return;
      }

      // 2. Try sub-admin account
      const subAdmin = await authService.loginSubAdmin(formData.value.email, formData.value.password);
      if (subAdmin) {
        props.onLogin(
          subAdmin.role as Role,
          subAdmin.fullName,
          subAdmin.email,
          undefined,
          subAdmin.gradeLevel,
          subAdmin.section,
          subAdmin.id
        );
        return;
      }

      error.value = "Invalid credentials. Please check your email and password.";

    } else {
      // Student login: look up student by ID, then verify password
      const student = await studentService.getById(formData.value.studentId.trim());

      if (!student) {
        error.value = "Student ID not found. Please contact the administrator.";
        return;
      }

      if (student.status !== 'active') {
        error.value = "Your account is inactive. Please contact the administrator.";
        return;
      }

      // Use authService so custom passwords (changed by student) are respected;
      // falls back to student ID if no custom password is set
      const passwordOk = await authService.loginStudent(
        formData.value.studentId.trim(),
        formData.value.password
      );

      if (!passwordOk) {
        error.value = "Invalid password. Default password is your Student ID.";
        return;
      }

      props.onLogin(
        "voter",
        student.fullName,
        student.email,
        student.studentId,
        student.gradeLevel,
        student.section
      );
    }
  } catch (err) {
    console.error("Login error:", err);
    error.value = "System error. Please try again or contact the administrator.";
  } finally {
    isLoading.value = false;
  }
};
</script>


<template>
  <div class="min-h-screen bg-gradient-to-br from-[#003399] via-[#0044CC] to-[#66CCFF] flex items-center justify-center p-4">
    <div class="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
      <!-- Left Side - Branding -->
      <div class="text-white space-y-6 hidden lg:block">
        <div class="flex items-center gap-4 mb-8">
          <div class="w-24 h-24 bg-gradient-to-br from-[#003399] to-[#66CCFF] rounded-full p-3 shadow-2xl">
            <img
              :src="mmaLogo"
              alt="MMA Logo"
              class="w-full h-full object-cover rounded-full"
            />
          </div>
          <div>
            <h1 class="text-white text-4xl font-bold">
              CeSA Election System
            </h1>
            <p class="text-[#99DDFF] text-lg mt-1">
              Central Student Assembly
            </p>
          </div>
        </div>

        <div class="bg-white/10 backdrop-blur-md rounded-2xl p-8 border-2 border-white/20">
          <h2 class="text-white text-2xl font-bold mb-6">
            Mindanao Mission Academy
          </h2>
          <div class="space-y-4">
            <div class="flex items-start gap-3">
              <div class="w-8 h-8 bg-[#FFCC33] rounded-lg flex items-center justify-center flex-shrink-0">
                <Vote class="w-5 h-5 text-[#003399]" />
              </div>
              <div>
                <h3 class="text-white font-semibold mb-1">
                  Secure Voting
                </h3>
                <p class="text-[#99DDFF] text-sm">
                  Your vote is anonymous and securely recorded
                  in our system
                </p>
              </div>
            </div>

            <div class="flex items-start gap-3">
              <div class="w-8 h-8 bg-[#FFCC33] rounded-lg flex items-center justify-center flex-shrink-0">
                <Shield class="w-5 h-5 text-[#003399]" />
              </div>
              <div>
                <h3 class="text-white font-semibold mb-1">
                  Fair & Transparent
                </h3>
                <p class="text-[#99DDFF] text-sm">
                  Every vote counts equally in our democratic
                  process
                </p>
              </div>
            </div>

            <div class="flex items-start gap-3">
              <div class="w-8 h-8 bg-[#FFCC33] rounded-lg flex items-center justify-center flex-shrink-0">
                <User class="w-5 h-5 text-[#003399]" />
              </div>
              <div>
                <h3 class="text-white font-semibold mb-1">
                  Student Empowerment
                </h3>
                <p class="text-[#99DDFF] text-sm">
                  Your voice shapes the future of our student
                  community
                </p>
              </div>
            </div>
          </div>
        </div>

        <div class="text-center">
          <p class="text-white/80 text-sm">
            Academic Year 2024-2025
          </p>
        </div>
      </div>

      <!-- Right Side - Login Form -->
      <div class="w-full">
        <div class="bg-white rounded-2xl shadow-2xl p-8 border-4 border-white">
          <!-- Mobile Logo -->
          <div class="lg:hidden flex flex-col items-center mb-6">
            <div class="w-20 h-20 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-full p-2 shadow-lg mb-3">
              <img
                :src="mmaLogo"
                alt="MMA Logo"
                class="w-full h-full object-cover rounded-full"
              />
            </div>
            <h1 class="text-[#003399] text-2xl font-bold text-center">
              CeSA Election
            </h1>
            <p class="text-gray-600 text-sm">
              Mindanao Mission Academy
            </p>
          </div>

          <div class="mb-8">
            <h2 class="text-[#003399] text-2xl font-bold mb-2">
              Welcome Back
            </h2>
            <p class="text-gray-600">
              Sign in to access the election system
            </p>
          </div>

          <!-- Login Type Toggle -->
          <div class="flex gap-2 mb-6 bg-[#F0F8FF] rounded-xl p-1">
            <button
              @click="accountType = 'student'; error = ''; formData = { email: '', password: '', studentId: '' }"
              :class="['flex-1 py-3 rounded-lg font-semibold transition-all',
                accountType === 'student'
                  ? 'bg-gradient-to-r from-[#003399] to-[#0044CC] text-white shadow-lg'
                  : 'text-gray-600 hover:text-[#003399]'
              ]"
            >
              <User class="w-4 h-4 inline mr-2" />
              Student Login
            </button>
            <button
              @click="accountType = 'admin'; error = ''; formData = { email: '', password: '', studentId: '' }"
              :class="['flex-1 py-3 rounded-lg font-semibold transition-all',
                accountType === 'admin'
                  ? 'bg-gradient-to-r from-[#003399] to-[#0044CC] text-white shadow-lg'
                  : 'text-gray-600 hover:text-[#003399]'
              ]"
            >
              <Shield class="w-4 h-4 inline mr-2" />
              Admin Login
            </button>
          </div>

          <!-- Error Message -->
          <InfoCard v-if="error" variant="error" class="mb-6">
            {{ error }}
          </InfoCard>

          <!-- Login Form -->
          <form @submit="handleSubmit" class="space-y-5">
            <template v-if="accountType === 'student'">
              <FormInput
                label="Student ID"
                type="text"
                :icon="User"
                v-model="formData.studentId"
                placeholder="Enter your Student ID"
                required
              />

              <FormInput
                label="Password"
                type="password"
                :icon="Lock"
                v-model="formData.password"
                placeholder="Enter your password"
                required
              />
              <p class="text-xs text-gray-500 -mt-3 ml-1">
                💡 Default password is your Student ID
              </p>
            </template>
            <template v-else>
              <FormInput
                label="Admin Email"
                type="email"
                :icon="Mail"
                v-model="formData.email"
                placeholder="Enter your email"
                required
              />

              <FormInput
                label="Password"
                type="password"
                :icon="Lock"
                v-model="formData.password"
                placeholder="Enter your password"
                required
              />
            </template>

            <ActionButton
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              :disabled="isLoading"
            >
              {{ isLoading ? 'Signing in...' : 'Sign In' }}
            </ActionButton>
          </form>

          <!-- Information Box -->
          <div class="mt-6">
            <InfoCard variant="warning">
              <template v-if="accountType === 'student'">
                <strong class="text-[#003399]">Students:</strong> Use your Student ID and Password to login.
              </template>
              <template v-else>
                <strong class="text-[#003399]">Administrators:</strong> Use your admin credentials.
              </template>
            </InfoCard>
          </div>
        </div>

        <!-- Footer -->
        <div class="text-center mt-6">
          <p class="text-white text-sm">
            © 2025-2026 Mindanao Mission Academy
          </p>
        </div>
      </div>
    </div>
  </div>
</template>
