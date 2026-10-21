<script setup lang="ts">
import { ref } from 'vue';
import { 
  Wrench, 
  ShieldCheck, 
  Clock, 
  RefreshCw, 
  Mail, 
  Sparkles, 
  CheckCircle2,
  Lock,
  ChevronRight,
  X
} from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
import { MAINTENANCE_DETAILS, BYPASS_PASSCODES } from '../config/maintenance';

const isRefreshing = ref(false);
const showBypassModal = ref(false);
const bypassPassword = ref('');
const bypassError = ref('');

const handleRefresh = () => {
  isRefreshing.value = true;
  setTimeout(() => {
    window.location.reload();
  }, 400);
};

const handleBypassSubmit = () => {
  bypassError.value = '';
  const entered = bypassPassword.value.trim();
  
  // Check against configured bypass passcodes in src/config/maintenance.ts
  if (BYPASS_PASSCODES.includes(entered)) {
    sessionStorage.setItem('maintenance_bypass', 'true');
    window.location.reload();
  } else {
    bypassError.value = 'Invalid administrator passcode.';
  }
};
</script>

<template>
  <div class="maintenance-root">
    <!-- Ambient floating glow orbs -->
    <div class="orb orb-1"></div>
    <div class="orb orb-2"></div>
    <div class="orb orb-3"></div>

    <div class="maintenance-container">
      <!-- Main Glass Card -->
      <div class="maintenance-card">
        
        <!-- Top Status Pill -->
        <div class="status-badge">
          <span class="status-pulse-dot"></span>
          <span class="status-text">System Maintenance In Progress</span>
        </div>

        <!-- School Logo with Gold Halo -->
        <div class="logo-wrapper">
          <div class="logo-ring">
            <img :src="mmaLogo" alt="Mindanao Mission Academy Logo" class="logo-img" />
          </div>
          <div class="logo-sparkle">
            <Wrench class="w-4 h-4 text-[#003399]" />
          </div>
        </div>

        <!-- Headings -->
        <div class="text-center space-y-2 mt-2">
          <h1 class="main-title">
            {{ MAINTENANCE_DETAILS.title }}
          </h1>
          <p class="school-name">
            {{ MAINTENANCE_DETAILS.subtitle }}
          </p>
          <div class="gold-divider mx-auto"></div>
          <p class="description-text">
            {{ MAINTENANCE_DETAILS.message }}
          </p>
        </div>

        <!-- Highlights Grid -->
        <div class="highlights-grid">
          <div class="highlight-item">
            <div class="highlight-icon-wrap bg-amber-400/20 text-[#FFCC33]">
              <Clock class="w-5 h-5" />
            </div>
            <div>
              <h3 class="highlight-heading">Scheduled Upgrades</h3>
              <p class="highlight-desc">Optimizing server speed, database integrity, and system stability.</p>
            </div>
          </div>

          <div class="highlight-item">
            <div class="highlight-icon-wrap bg-green-400/20 text-green-300">
              <ShieldCheck class="w-5 h-5" />
            </div>
            <div>
              <h3 class="highlight-heading">Records Are Safe</h3>
              <p class="highlight-desc">All student accounts, voter rosters, and candidacy files remain fully protected.</p>
            </div>
          </div>

          <div class="highlight-item">
            <div class="highlight-icon-wrap bg-sky-400/20 text-[#66CCFF]">
              <Sparkles class="w-5 h-5" />
            </div>
            <div>
              <h3 class="highlight-heading">Automatic Restoration</h3>
              <p class="highlight-desc">{{ MAINTENANCE_DETAILS.estimatedTime }}</p>
            </div>
          </div>
        </div>

        <!-- Action Buttons -->
        <div class="action-buttons-wrap">
          <button @click="handleRefresh" class="btn-refresh" :disabled="isRefreshing">
            <RefreshCw class="w-4 h-4" :class="{ 'animate-spin': isRefreshing }" />
            <span>{{ isRefreshing ? 'Checking...' : 'Check Status (Reload)' }}</span>
          </button>

          <a :href="`mailto:${MAINTENANCE_DETAILS.contactEmail}?subject=CeSA%20Portal%20Inquiry`" class="btn-contact">
            <Mail class="w-4 h-4" />
            <span>Contact Support</span>
          </a>
        </div>

        <!-- Footer & Admin Access link -->
        <div class="footer-wrap">
          <p>© 2026–2027 Mindanao Mission Academy · All rights reserved.</p>
          <button @click="showBypassModal = true" class="btn-admin-bypass">
            <Lock class="w-3 h-3" /> Staff Bypass Access
          </button>
        </div>

      </div>
    </div>

    <!-- Admin Bypass Modal -->
    <div v-if="showBypassModal" class="modal-backdrop" @click="showBypassModal = false">
      <div class="modal-card" @click.stop>
        <div class="flex items-center justify-between pb-3 border-b border-gray-100">
          <div class="flex items-center gap-2 text-[#003399]">
            <Lock class="w-4 h-4" />
            <h3 class="font-bold text-sm">Staff Bypass Mode</h3>
          </div>
          <button @click="showBypassModal = false" class="text-gray-400 hover:text-gray-600">
            <X class="w-4 h-4" />
          </button>
        </div>

        <p class="text-xs text-gray-500 mt-3">
          Authorized administrators may enter their bypass passcode to access the system during maintenance.
        </p>

        <form @submit.prevent="handleBypassSubmit" class="mt-4 space-y-3">
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1">Passcode</label>
            <input
              v-model="bypassPassword"
              type="password"
              placeholder="Enter passcode"
              class="w-full px-3 py-2 border-2 border-gray-200 rounded-lg text-sm outline-none focus:border-[#003399]"
              autofocus
            />
          </div>

          <p v-if="bypassError" class="text-xs text-red-600 font-semibold">
            {{ bypassError }}
          </p>

          <div class="flex gap-2 pt-1">
            <button
              type="button"
              @click="showBypassModal = false"
              class="flex-1 py-2 rounded-lg border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              class="flex-1 py-2 rounded-lg bg-[#003399] hover:bg-[#002266] text-white text-xs font-bold transition-colors"
            >
              Unlock Access
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<style scoped>
.maintenance-root {
  min-height: 100vh;
  width: 100%;
  background: linear-gradient(135deg, #00123a 0%, #002266 35%, #003399 70%, #0055cc 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5rem 1rem;
  position: relative;
  overflow: hidden;
  font-family: inherit;
}

/* Floating animated light orbs */
.orb {
  position: absolute;
  border-radius: 50%;
  filter: blur(80px);
  pointer-events: none;
  animation: floatOrb 16s ease-in-out infinite;
}

.orb-1 {
  width: 460px;
  height: 460px;
  background: radial-gradient(circle, #66ccff, transparent 70%);
  top: -120px;
  left: -100px;
  opacity: 0.22;
  animation-delay: 0s;
}

.orb-2 {
  width: 420px;
  height: 420px;
  background: radial-gradient(circle, #ffcc33, transparent 70%);
  bottom: -100px;
  right: -80px;
  opacity: 0.18;
  animation-delay: -6s;
}

.orb-3 {
  width: 340px;
  height: 340px;
  background: radial-gradient(circle, #00bbff, transparent 70%);
  top: 50%;
  right: 25%;
  opacity: 0.15;
  animation-delay: -10s;
}

@keyframes floatOrb {
  0%, 100% {
    transform: translateY(0) scale(1);
  }
  50% {
    transform: translateY(-30px) scale(1.08);
  }
}

.maintenance-container {
  width: 100%;
  max-width: 44rem;
  position: relative;
  z-index: 10;
}

/* Glassmorphic main card */
.maintenance-card {
  background: rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 1.75rem;
  padding: 2.25rem 1.75rem;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35), 0 0 0 1px rgba(255, 204, 51, 0.15);
  display: flex;
  flex-direction: column;
  align-items: center;
  color: white;
}

@media (min-width: 640px) {
  .maintenance-card {
    padding: 3rem 2.5rem;
  }
}

/* Status Pill */
.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  background: rgba(255, 204, 51, 0.15);
  border: 1px solid rgba(255, 204, 51, 0.4);
  padding: 0.35rem 0.9rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 700;
  color: #ffde59;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  box-shadow: 0 4px 15px rgba(255, 204, 51, 0.15);
}

.status-pulse-dot {
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  background: #ffcc33;
  box-shadow: 0 0 8px #ffcc33;
  animation: pulseDot 2s infinite ease-in-out;
}

@keyframes pulseDot {
  0%, 100% {
    transform: scale(0.9);
    opacity: 0.7;
  }
  50% {
    transform: scale(1.3);
    opacity: 1;
  }
}

/* Logo */
.logo-wrapper {
  position: relative;
  margin-top: 1.5rem;
  margin-bottom: 0.75rem;
}

.logo-ring {
  width: 6.5rem;
  height: 6.5rem;
  background: rgba(255, 255, 255, 0.12);
  border: 2px solid rgba(255, 255, 255, 0.3);
  border-radius: 50%;
  padding: 0.4rem;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.25), 0 0 0 5px rgba(255, 204, 51, 0.25);
  display: flex;
  align-items: center;
  justify-content: center;
}

@media (min-width: 640px) {
  .logo-ring {
    width: 7.5rem;
    height: 7.5rem;
  }
}

.logo-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 50%;
}

.logo-sparkle {
  position: absolute;
  bottom: 0;
  right: -0.25rem;
  width: 2rem;
  height: 2rem;
  background: #ffcc33;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4px 12px rgba(255, 204, 51, 0.5);
  border: 2px solid #002266;
}

/* Typography */
.main-title {
  font-size: 1.5rem;
  font-weight: 900;
  color: white;
  letter-spacing: -0.02em;
  margin: 0;
}

@media (min-width: 640px) {
  .main-title {
    font-size: 2.1rem;
  }
}

.school-name {
  font-size: 0.85rem;
  color: #99ddff;
  font-weight: 600;
  margin: 0;
}

.gold-divider {
  width: 5rem;
  height: 3px;
  background: linear-gradient(to right, transparent, #ffcc33, transparent);
  border-radius: 9999px;
  margin-top: 0.5rem;
  margin-bottom: 0.5rem;
}

.description-text {
  font-size: 0.875rem;
  color: rgba(255, 255, 255, 0.8);
  max-width: 32rem;
  line-height: 1.5;
  margin: 0 auto;
}

/* Highlights Grid */
.highlights-grid {
  width: 100%;
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.75rem;
  margin-top: 1.75rem;
}

@media (min-width: 640px) {
  .highlights-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}

.highlight-item {
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 1rem;
  padding: 1rem;
  display: flex;
  gap: 0.75rem;
  align-items: flex-start;
  transition: all 0.25s ease;
}

.highlight-item:hover {
  background: rgba(255, 255, 255, 0.1);
  border-color: rgba(255, 255, 255, 0.2);
  transform: translateY(-2px);
}

.highlight-icon-wrap {
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 0.75rem;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.highlight-heading {
  font-size: 0.825rem;
  font-weight: 700;
  color: white;
  margin: 0 0 0.15rem 0;
}

.highlight-desc {
  font-size: 0.725rem;
  color: rgba(255, 255, 255, 0.7);
  line-height: 1.35;
  margin: 0;
}

/* Action Buttons */
.action-buttons-wrap {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  width: 100%;
  margin-top: 1.75rem;
}

@media (min-width: 480px) {
  .action-buttons-wrap {
    flex-direction: row;
    justify-content: center;
  }
}

.btn-refresh {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.75rem 1.75rem;
  border-radius: 0.875rem;
  background: linear-gradient(135deg, #ffcc33 0%, #e6b800 100%);
  color: #002266;
  font-weight: 800;
  font-size: 0.875rem;
  border: none;
  cursor: pointer;
  transition: all 0.2s ease;
  box-shadow: 0 4px 15px rgba(255, 204, 51, 0.35);
}

.btn-refresh:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 6px 20px rgba(255, 204, 51, 0.5);
  background: linear-gradient(135deg, #ffd64f 0%, #ffcc33 100%);
}

.btn-refresh:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn-contact {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem;
  border-radius: 0.875rem;
  background: rgba(255, 255, 255, 0.1);
  color: white;
  font-weight: 600;
  font-size: 0.875rem;
  border: 1px solid rgba(255, 255, 255, 0.2);
  text-decoration: none;
  transition: all 0.2s ease;
}

.btn-contact:hover {
  background: rgba(255, 255, 255, 0.18);
  border-color: rgba(255, 255, 255, 0.35);
  transform: translateY(-2px);
}

/* Footer */
.footer-wrap {
  margin-top: 2rem;
  padding-top: 1.25rem;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.725rem;
  color: rgba(255, 255, 255, 0.45);
}

.btn-admin-bypass {
  background: none;
  border: none;
  color: rgba(255, 255, 255, 0.4);
  font-size: 0.7rem;
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  cursor: pointer;
  transition: color 0.2s;
  padding: 0.25rem 0.5rem;
  border-radius: 0.375rem;
}

.btn-admin-bypass:hover {
  color: #ffcc33;
}

/* Modal */
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.6);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 50;
  padding: 1rem;
}

.modal-card {
  background: white;
  border-radius: 1.25rem;
  max-width: 22rem;
  width: 100%;
  padding: 1.25rem;
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.3);
  color: #1f2937;
}
</style>
