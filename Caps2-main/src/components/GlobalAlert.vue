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
            <button :class="['ga-btn', 'ga-btn--' + type]" @click="handleOk">Got it</button>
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
  position: fixed; inset: 0; z-index: 2147483647;
  display: flex; align-items: center; justify-content: center; padding: 1rem;
  background: rgba(0,0,0,0.25);
}

/* Card */
.ga-card {
  background: #fff; border-radius: 1.125rem; width: 100%; max-width: 22rem;
  box-shadow: 0 24px 56px -8px rgba(0,0,0,0.25), 0 0 0 1px rgba(0,0,0,0.06);
  overflow: hidden; position: relative;
}

/* Top accent bar */
.ga-bar { height: 5px; width: 100%; }
.ga-bar--success { background: linear-gradient(to right,#10b981,#34d399); }
.ga-bar--error   { background: linear-gradient(to right,#ef4444,#f87171); }
.ga-bar--warning { background: linear-gradient(to right,#f59e0b,#fbbf24); }
.ga-bar--info    { background: linear-gradient(to right,#003399,#66ccff); }
.ga-bar--confirm { background: linear-gradient(to right,#7c3aed,#a855f7); }

/* Body */
.ga-body { padding: 1.25rem 1.25rem 1rem; }

/* Row: icon + text + close */
.ga-row { display: flex; align-items: flex-start; gap: 0.875rem; margin-bottom: 1rem; }

/* Icon */
.ga-icon-wrap {
  width: 2.5rem; height: 2.5rem; border-radius: 0.625rem; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
}
.ga-icon-wrap--success { background: linear-gradient(135deg,#10b981,#059669); }
.ga-icon-wrap--error   { background: linear-gradient(135deg,#ef4444,#dc2626); }
.ga-icon-wrap--warning { background: linear-gradient(135deg,#f59e0b,#d97706); }
.ga-icon-wrap--info    { background: linear-gradient(135deg,#003399,#0044cc); }
.ga-icon-wrap--confirm { background: linear-gradient(135deg,#7c3aed,#6d28d9); }
.ga-icon { width: 1.125rem; height: 1.125rem; color: #fff; }

/* Text */
.ga-text { flex: 1; }
.ga-title { font-size: 0.9375rem; font-weight: 700; margin: 0 0 0.2rem; }
.ga-title--success { color: #059669; }
.ga-title--error   { color: #dc2626; }
.ga-title--warning { color: #d97706; }
.ga-title--info    { color: #003399; }
.ga-title--confirm { color: #6d28d9; }
.ga-msg { font-size: 0.845rem; color: #4b5563; margin: 0; line-height: 1.6; }

/* Close button (alerts only) */
.ga-close {
  flex-shrink: 0; background: none; border: none; cursor: pointer;
  padding: 0.25rem; border-radius: 50%; color: #9ca3af;
  display: flex; align-items: center; justify-content: center;
  transition: background 0.15s, color 0.15s;
}
.ga-close:hover { background: #f3f4f6; color: #374151; }

/* Actions */
.ga-actions { display: flex; gap: 0.5rem; }
.ga-actions--right  { justify-content: flex-end; }
.ga-actions--split  { justify-content: flex-end; }

/* Buttons */
.ga-btn {
  padding: 0.5rem 1.25rem; border-radius: 0.625rem; font-weight: 700;
  font-size: 0.845rem; cursor: pointer; border: none; transition: all 0.15s;
}
.ga-btn--success { background: linear-gradient(135deg,#10b981,#059669); color:#fff; box-shadow:0 2px 8px rgba(16,185,129,.3); }
.ga-btn--error   { background: linear-gradient(135deg,#ef4444,#dc2626); color:#fff; box-shadow:0 2px 8px rgba(239,68,68,.3); }
.ga-btn--warning { background: linear-gradient(135deg,#f59e0b,#d97706); color:#fff; box-shadow:0 2px 8px rgba(245,158,11,.3); }
.ga-btn--info    { background: linear-gradient(135deg,#003399,#0044cc); color:#fff; box-shadow:0 2px 8px rgba(0,51,153,.3); }
.ga-btn--confirm { background: linear-gradient(135deg,#7c3aed,#6d28d9); color:#fff; box-shadow:0 2px 8px rgba(124,58,237,.3); }
.ga-btn--cancel  { background: #fff; color: #374151; border: 1.5px solid #e5e7eb; }
.ga-btn:hover { opacity: 0.88; transform: translateY(-1px); }
.ga-btn--cancel:hover { background: #f9fafb; opacity: 1; }

/* Progress bar */
.ga-progress-track {
  position: absolute; bottom: 0; left: 0; right: 0; height: 3px; background: rgba(0,0,0,0.06);
}
.ga-progress-bar { height: 100%; transform-origin: left; animation: shrink linear forwards; }
.ga-progress-bar--success { background: #10b981; }
.ga-progress-bar--error   { background: #ef4444; }
.ga-progress-bar--warning { background: #f59e0b; }
.ga-progress-bar--info    { background: #003399; }
@keyframes shrink { from { transform: scaleX(1); } to { transform: scaleX(0); } }

/* Transition */
.galert-enter-active { animation: pop-in  0.28s cubic-bezier(0.34,1.56,0.64,1); }
.galert-leave-active { animation: pop-out 0.18s ease-in forwards; }
@keyframes pop-in  { from { opacity:0; transform:scale(0.86) translateY(14px); } to { opacity:1; transform:scale(1) translateY(0); } }
@keyframes pop-out { from { opacity:1; transform:scale(1); } to { opacity:0; transform:scale(0.91); } }
</style>
