<template>
  <!-- Simple alert — centered modal with auto-dismiss -->
  <Transition name="galert">
    <div v-if="isVisible && !isConfirm" class="ga-backdrop" @click.self="handleOk">
      <div :class="['ga-card', 'ga-card--' + type]">
        <div :class="['ga-bar', 'ga-bar--' + type]" />
        <div class="ga-body">
          <div class="ga-row">
            <div :class="['ga-icon-wrap', 'ga-icon-wrap--' + type]">
              <component :is="iconComponent" class="ga-icon" />
            </div>
            <div class="ga-text">
              <p :class="['ga-title', 'ga-title--' + type]">{{ title }}</p>
              <p class="ga-msg">{{ message }}</p>
            </div>
            <button class="ga-close" @click="handleOk" aria-label="Close">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
          <div class="ga-actions ga-actions--right">
            <button :class="['ga-btn', 'ga-btn--' + type]" @click="handleOk">Okay</button>
          </div>
        </div>
        <div class="ga-progress-track">
          <div :class="['ga-progress-bar', 'ga-progress-bar--' + type]" :style="{ animationDuration: AUTO_MS + 'ms' }" />
        </div>
      </div>
    </div>
  </Transition>

  <!-- Confirm dialog — centered modal, stays until user decides -->
  <Transition name="galert">
    <div v-if="isVisible && isConfirm" class="ga-backdrop" @click.self="handleCancel">
      <div class="ga-card ga-card--confirm">
        <div class="ga-bar ga-bar--confirm" />
        <div class="ga-body">
          <div class="ga-row">
            <div class="ga-icon-wrap ga-icon-wrap--confirm">
              <component :is="iconComponent" class="ga-icon" />
            </div>
            <div class="ga-text">
              <p class="ga-title ga-title--confirm">{{ title }}</p>
              <p class="ga-msg">{{ message }}</p>
            </div>
          </div>
          <div class="ga-actions ga-actions--split">
            <button class="ga-btn ga-btn--cancel" @click="handleCancel">Cancel</button>
            <button class="ga-btn ga-btn--confirm" @click="handleOk">Confirm</button>
          </div>
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { ref, computed, markRaw } from 'vue';
import { CheckCircle2, AlertTriangle, XCircle, Info, HelpCircle } from 'lucide-vue-next';

const AUTO_MS = 3500;
const isVisible  = ref(false);
const isConfirm  = ref(false);
const message    = ref('');
type AlertType = 'success' | 'error' | 'warning' | 'info' | 'confirm';
const type = ref<AlertType>('info');

let resolveAlert:   (() => void) | null = null;
let resolveConfirm: ((v: boolean) => void) | null = null;
let autoTimer: ReturnType<typeof setTimeout> | null = null;

const detectType = (msg: string): AlertType => {
  if (/fail|error|invalid|cannot|unable|wrong|denied|not found|incorrect/i.test(msg)) return 'error';
  if (/success|saved|created|updated|added|approved|submitted|archived|deleted|imported|exported|completed/i.test(msg)) return 'success';
  if (/warning|caution|already exists|required|attention/i.test(msg)) return 'warning';
  return 'info';
};

const show = (msg: string) => {
  if (autoTimer) clearTimeout(autoTimer);
  message.value = msg;
  type.value = detectType(msg);
  isConfirm.value = false;
  isVisible.value = true;
  autoTimer = setTimeout(handleOk, AUTO_MS);
  return new Promise<void>(res => { resolveAlert = res; });
};

const showConfirm = (msg: string) => {
  if (autoTimer) clearTimeout(autoTimer);
  message.value = msg;
  type.value = 'confirm';
  isConfirm.value = true;
  isVisible.value = true;
  return new Promise<boolean>(res => { resolveConfirm = res; });
};

defineExpose({ show, showConfirm });

const handleOk = () => {
  if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
  isVisible.value = false;
  if (isConfirm.value) { resolveConfirm?.(true); resolveConfirm = null; isConfirm.value = false; }
  else { resolveAlert?.(); resolveAlert = null; }
};

const handleCancel = () => {
  isVisible.value = false;
  resolveConfirm?.(false); resolveConfirm = null; isConfirm.value = false;
};

const title = computed(() => ({
  success: 'Success', error: 'Error', warning: 'Warning', info: 'Notice', confirm: 'Confirm Action',
}[type.value]));

const iconComponent = computed(() => markRaw({
  success: CheckCircle2, error: XCircle, warning: AlertTriangle, info: Info, confirm: HelpCircle,
}[type.value]));
</script>

<style scoped>
/* Backdrop */
.ga-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2147483647;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  background: rgba(15, 27, 61, 0.42);
  backdrop-filter: blur(2px);
}

/* Card matching LandingPage tokens */
.ga-card {
  background: #ffffff;
  border: 1px solid #d5deee;
  border-radius: 22px;
  width: 100%;
  max-width: 24rem;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  color: #0f1b3d;
  box-shadow: 0 24px 56px -8px rgba(15, 27, 61, 0.24);
  overflow: hidden;
  position: relative;
}

/* Top accent bar */
.ga-bar { height: 4px; width: 100%; }
.ga-bar--success { background: #16a34a; }
.ga-bar--error   { background: #dc2626; }
.ga-bar--warning { background: #f5b700; }
.ga-bar--info    { background: #1d4ed8; }
.ga-bar--confirm { background: #1d4ed8; }

/* Body */
.ga-body { padding: 1.25rem 1.25rem 1.1rem; }

/* Row: icon + text + close */
.ga-row { display: flex; align-items: flex-start; gap: 0.875rem; margin-bottom: 1rem; }

/* Icon */
.ga-icon-wrap {
  width: 2.5rem;
  height: 2.5rem;
  border-radius: 12px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.ga-icon-wrap--success { background: #dcfce7; color: #15803d; }
.ga-icon-wrap--error   { background: #fee2e2; color: #dc2626; }
.ga-icon-wrap--warning { background: #fef3c7; color: #b45309; }
.ga-icon-wrap--info    { background: #eef4ff; color: #1d4ed8; }
.ga-icon-wrap--confirm { background: #f5b700; color: #1a1300; }
.ga-icon { width: 1.2rem; height: 1.2rem; }

/* Text */
.ga-text { flex: 1; }
.ga-title {
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 0.98rem;
  font-weight: 700;
  margin: 0 0 0.22rem;
}
.ga-title--success { color: #15803d; }
.ga-title--error   { color: #b91c1c; }
.ga-title--warning { color: #b45309; }
.ga-title--info    { color: #1d4ed8; }
.ga-title--confirm { color: #0f1b3d; }
.ga-msg { font-size: 0.855rem; color: #475569; margin: 0; line-height: 1.55; }

/* Close button */
.ga-close {
  flex-shrink: 0;
  background: none;
  border: none;
  cursor: pointer;
  padding: 0.3rem;
  border-radius: 999px;
  color: #64748b;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.15s, color 0.15s;
}
.ga-close:hover { background: #eef4ff; color: #1d4ed8; }

/* Actions */
.ga-actions { display: flex; gap: 0.5rem; }
.ga-actions--right  { justify-content: flex-end; }
.ga-actions--split  { justify-content: flex-end; }

/* Pill Buttons */
.ga-btn {
  padding: 0.52rem 1.25rem;
  border-radius: 999px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-weight: 600;
  font-size: 0.845rem;
  cursor: pointer;
  border: none;
  transition: all 0.15s;
}
.ga-btn--success { background: #15803d; color: #fff; box-shadow: 0 4px 12px rgba(21, 128, 61, 0.22); }
.ga-btn--error   { background: #dc2626; color: #fff; box-shadow: 0 4px 12px rgba(220, 38, 38, 0.22); }
.ga-btn--warning { background: #d97706; color: #fff; box-shadow: 0 4px 12px rgba(217, 119, 6, 0.22); }
.ga-btn--info    { background: #1d4ed8; color: #fff; box-shadow: 0 4px 12px rgba(29, 78, 216, 0.22); }
.ga-btn--confirm { background: #1d4ed8; color: #fff; box-shadow: 0 4px 12px rgba(29, 78, 216, 0.22); }
.ga-btn--cancel  { background: #fff; color: #0f1b3d; border: 1.5px solid #d5deee; }
.ga-btn:hover { transform: translateY(-1px); opacity: 0.94; }
.ga-btn--cancel:hover { border-color: #1d4ed8; color: #1d4ed8; opacity: 1; }

/* Progress bar */
.ga-progress-track {
  position: absolute; bottom: 0; left: 0; right: 0; height: 3px; background: rgba(15, 27, 61, 0.06);
}
.ga-progress-bar { height: 100%; transform-origin: left; animation: shrink linear forwards; }
.ga-progress-bar--success { background: #16a34a; }
.ga-progress-bar--error   { background: #dc2626; }
.ga-progress-bar--warning { background: #f5b700; }
.ga-progress-bar--info    { background: #1d4ed8; }
@keyframes shrink { from { transform: scaleX(1); } to { transform: scaleX(0); } }

/* Transition */
.galert-enter-active { animation: pop-in  0.28s cubic-bezier(0.16, 1, 0.3, 1); }
.galert-leave-active { animation: pop-out 0.18s ease-in forwards; }
@keyframes pop-in  { from { opacity:0; transform:scale(0.86) translateY(14px); } to { opacity:1; transform:scale(1) translateY(0); } }
@keyframes pop-out { from { opacity:1; transform:scale(1); } to { opacity:0; transform:scale(0.91); } }
</style>
