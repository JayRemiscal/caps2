<template>
  <Transition name="galert">
    <div
      v-if="isVisible"
      style="position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:1rem;"
      @click.self="handleCancel"
    >
      <!-- Backdrop -->
      <div
        style="position:absolute;inset:0;background:rgba(0,0,0,0.5);backdrop-filter:blur(4px);"
        @click="isConfirm ? handleCancel() : handleOk()"
      />

      <!-- Dialog card -->
      <div style="position:relative;background:white;border-radius:1rem;box-shadow:0 25px 50px -12px rgba(0,0,0,0.25);width:100%;max-width:24rem;border:2px solid rgba(0,51,153,0.1);overflow:hidden;">
        <!-- Coloured top bar -->
        <div :class="barClass" style="height:6px;width:100%;" />

        <div style="padding:1.5rem;">
          <!-- Icon + message -->
          <div style="display:flex;align-items:flex-start;gap:1rem;margin-bottom:1.25rem;">
            <div
              :class="iconWrapClass"
              style="width:2.75rem;height:2.75rem;border-radius:0.75rem;display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 4px 6px -1px rgba(0,0,0,0.1);"
            >
              <component :is="iconComponent" style="width:1.25rem;height:1.25rem;color:white;" />
            </div>
            <p style="color:#1f2937;font-size:0.9375rem;line-height:1.6;padding-top:0.25rem;flex:1;">{{ message }}</p>
          </div>

          <!-- Actions -->
          <div style="display:flex;justify-content:flex-end;gap:0.75rem;">
            <!-- Cancel — only shown for confirm dialogs -->
            <button
              v-if="isConfirm"
              @click="handleCancel"
              style="padding:0.625rem 1.25rem;border-radius:0.75rem;font-weight:600;font-size:0.875rem;border:2px solid #e5e7eb;background:white;color:#374151;cursor:pointer;transition:all 0.15s;"
              onmouseover="this.style.background='#f9fafb'"
              onmouseout="this.style.background='white'"
            >
              Cancel
            </button>
            <button
              @click="handleOk"
              :class="btnClass"
              style="padding:0.625rem 1.5rem;border-radius:0.75rem;color:white;font-weight:700;font-size:0.875rem;border:none;cursor:pointer;box-shadow:0 4px 6px -1px rgba(0,0,0,0.1);transition:all 0.15s;"
            >
              {{ isConfirm ? 'Yes, confirm' : 'OK' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { ref, computed, markRaw } from 'vue';
import { CheckCircle2, AlertTriangle, XCircle, Info, HelpCircle } from 'lucide-vue-next';

const isVisible = ref(false);
const isConfirm = ref(false);
const message = ref('');
type AlertType = 'success' | 'error' | 'warning' | 'info' | 'confirm';
const type = ref<AlertType>('info');

let resolveAlert: (() => void) | null = null;
let resolveConfirm: ((result: boolean) => void) | null = null;

const detectType = (msg: string): AlertType => {
  if (/fail|error|invalid|cannot|unable|wrong|denied|not found/i.test(msg)) return 'error';
  if (/success|saved|created|updated|added|approved|submitted|archived|deleted|imported|exported|completed/i.test(msg)) return 'success';
  if (/warning|caution|cannot delete|already exists|required|attention/i.test(msg)) return 'warning';
  return 'info';
};

const show = (msg: string) => {
  message.value = msg;
  type.value = detectType(msg);
  isConfirm.value = false;
  isVisible.value = true;
  return new Promise<void>((res) => { resolveAlert = res; });
};

const showConfirm = (msg: string) => {
  message.value = msg;
  type.value = 'confirm';
  isConfirm.value = true;
  isVisible.value = true;
  return new Promise<boolean>((res) => { resolveConfirm = res; });
};

defineExpose({ show, showConfirm });

const handleOk = () => {
  isVisible.value = false;
  if (isConfirm.value) {
    resolveConfirm?.(true);
    resolveConfirm = null;
    isConfirm.value = false;
  } else {
    resolveAlert?.();
    resolveAlert = null;
  }
};

const handleCancel = () => {
  isVisible.value = false;
  resolveConfirm?.(false);
  resolveConfirm = null;
  isConfirm.value = false;
};

const iconComponent = computed(() => markRaw({
  success: CheckCircle2,
  error:   XCircle,
  warning: AlertTriangle,
  info:    Info,
  confirm: HelpCircle,
}[type.value]));

const iconWrapClass = computed(() => ({
  success: 'bg-gradient-to-br from-[#33AA33] to-[#66CC66]',
  error:   'bg-gradient-to-br from-red-500 to-red-600',
  warning: 'bg-gradient-to-br from-amber-400 to-amber-500',
  info:    'bg-gradient-to-br from-[#003399] to-[#0044CC]',
  confirm: 'bg-gradient-to-br from-[#003399] to-[#0044CC]',
}[type.value]));

const barClass = computed(() => ({
  success: 'bg-gradient-to-r from-[#33AA33] to-[#66CC66]',
  error:   'bg-gradient-to-r from-red-500 to-red-600',
  warning: 'bg-gradient-to-r from-amber-400 to-amber-500',
  info:    'bg-gradient-to-r from-[#003399] to-[#0044CC]',
  confirm: 'bg-gradient-to-r from-[#003399] to-[#0044CC]',
}[type.value]));

const btnClass = computed(() => ({
  success: 'bg-gradient-to-r from-[#33AA33] to-[#66CC66]',
  error:   'bg-gradient-to-r from-red-500 to-red-600',
  warning: 'bg-gradient-to-r from-amber-400 to-amber-500',
  info:    'bg-gradient-to-r from-[#003399] to-[#0044CC]',
  confirm: 'bg-gradient-to-r from-[#003399] to-[#0044CC]',
}[type.value]));
</script>

<style scoped>
.galert-enter-active { animation: galert-in 0.2s ease-out; }
.galert-leave-active { animation: galert-in 0.15s ease-in reverse; }
@keyframes galert-in {
  from { opacity: 0; transform: scale(0.9); }
  to   { opacity: 1; transform: scale(1); }
}
</style>
