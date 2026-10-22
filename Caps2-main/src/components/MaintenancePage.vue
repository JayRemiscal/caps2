<script setup lang="ts">
import { ref } from 'vue';
import { Lock, RefreshCw, KeyRound } from 'lucide-vue-next';
import { BYPASS_PASSCODES } from '../config/maintenance';

const isRefreshing = ref(false);
const showBypassInput = ref(false);
const bypassPassword = ref('');
const bypassError = ref('');

const handleRefresh = () => {
  isRefreshing.value = true;
  setTimeout(() => {
    window.location.reload();
  }, 300);
};

const handleBypassSubmit = () => {
  bypassError.value = '';
  const entered = bypassPassword.value.trim();
  
  if (BYPASS_PASSCODES.includes(entered)) {
    sessionStorage.setItem('maintenance_bypass', 'true');
    window.location.reload();
  } else {
    bypassError.value = 'Invalid bypass passcode.';
  }
};
</script>

<template>
  <main class="min-h-screen w-full bg-white flex flex-col items-center justify-center px-6 py-12 antialiased">
    <div class="w-full max-w-sm text-center flex flex-col items-center">
      
      <!-- Maintenance Word -->
      <h1 class="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 mb-3">
       Ivan Pogi
      </h1>
      
      <p class="text-sm text-slate-500 mb-8">
      
      </p>

      <!-- Centered Bypass Actions -->
      <div v-if="!showBypassInput" style="display: flex; gap: 12px; width: 100%; max-width: 280px; justify-content: center; margin: 0 auto;">
        <!-- Prominent Bypass Button -->
        <button
          type="button"
          @click="showBypassInput = true; bypassPassword = ''; bypassError = ''"
          style="flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 9px 16px; border-radius: 8px; background-color: #0f172a; color: #ffffff; font-size: 13px; font-weight: 600; border: 1px solid #0f172a; cursor: pointer;"
        >
          <Lock style="width: 14px; height: 14px; color: #ffffff;" />
          <span style="color: #ffffff;">Bypass</span>
        </button>

        <!-- Refresh Button -->
        <button
          type="button"
          @click="handleRefresh"
          :disabled="isRefreshing"
          style="flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 9px 16px; border-radius: 8px; background-color: #ffffff; color: #334155; font-size: 13px; font-weight: 500; border: 1px solid #cbd5e1; cursor: pointer;"
        >
          <RefreshCw style="width: 14px; height: 14px; color: #64748b;" :class="{ 'animate-spin': isRefreshing }" />
          <span>{{ isRefreshing ? 'Checking...' : 'Refresh' }}</span>
        </button>
      </div>

      <!-- Visible Bypass Passcode Form (Appears right in the center) -->
      <form
        v-else
        @submit.prevent="handleBypassSubmit"
        class="w-full bg-slate-50 border border-slate-200 rounded-xl p-4 text-left shadow-sm animate-in fade-in zoom-in-95 duration-150"
      >
        <div class="flex items-center gap-2 text-slate-800 font-semibold text-xs mb-3">
          <KeyRound class="w-3.5 h-3.5 text-slate-700" />
          <span>Administrator Passcode</span>
        </div>

        <div class="space-y-3">
          <input
            v-model="bypassPassword"
            type="password"
            placeholder="Enter passcode..."
            class="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 text-slate-900 transition-all placeholder:text-slate-400"
            autofocus
          />

          <p v-if="bypassError" class="text-xs text-rose-600 font-medium">
            {{ bypassError }}
          </p>

          <div class="flex items-center gap-2 pt-1">
            <button
              type="button"
              @click="showBypassInput = false; bypassError = ''"
              class="flex-1 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              style="flex: 1; padding: 8px 12px; border-radius: 8px; background-color: #0f172a; color: #ffffff; font-size: 12px; font-weight: 600; border: 1px solid #0f172a; cursor: pointer;"
            >
              Unlock Access
            </button>
          </div>
        </div>
      </form>

    </div>
  </main>
</template>
