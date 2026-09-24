<template>
  <Transition
    enter-active-class="transition-opacity duration-300"
    enter-from-class="opacity-0"
    enter-to-class="opacity-100"
    leave-active-class="transition-opacity duration-200"
    leave-from-class="opacity-100"
    leave-to-class="opacity-0"
  >
    <div
      v-if="open"
      class="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      @click.self="close"
    >
      <Transition
        enter-active-class="transition-all duration-300"
        enter-from-class="opacity-0 scale-95 translate-y-4"
        enter-to-class="opacity-100 scale-100 translate-y-0"
        leave-active-class="transition-all duration-200"
        leave-from-class="opacity-100 scale-100 translate-y-0"
        leave-to-class="opacity-0 scale-95 translate-y-4"
        appear
      >
        <div 
          class="bg-white rounded-2xl shadow-2xl w-full max-h-[90vh] overflow-hidden flex flex-col"
          :class="[maxWidthClass, contentClass]"
        >
          <slot name="header"></slot>
          <div class="modal-scroll-body overflow-y-auto flex-1 min-h-0 flex flex-col">
            <slot></slot>
          </div>
          <slot name="footer"></slot>
        </div>
      </Transition>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps({
  open: {
    type: Boolean,
    required: true
  },
  maxWidth: {
    type: String,
    default: 'md' // sm, md, lg, xl, 2xl, 3xl, 4xl, full
  },
  contentClass: {
    type: String,
    default: ''
  },
  preventClose: {
    type: Boolean,
    default: false
  },
  maxHeight: {
    type: Boolean,
    default: false
  }
});

const emit = defineEmits(['update:open', 'close']);

const close = () => {
  if (props.preventClose) return;
  emit('update:open', false);
  emit('close');
};

const maxWidthClass = computed(() => {
  switch (props.maxWidth) {
    case 'sm': return 'max-w-sm';
    case 'md': return 'max-w-md';
    case 'lg': return 'max-w-lg';
    case 'xl': return 'max-w-xl';
    case '2xl': return 'max-w-2xl';
    case '3xl': return 'max-w-3xl';
    case '4xl': return 'max-w-4xl';
    case '5xl': return 'max-w-5xl';
    case '6xl': return 'max-w-6xl';
    case '7xl': return 'max-w-7xl';
    case 'full': return 'max-w-full';
    default: return 'max-w-md';
  }
});
</script>

<style scoped>
/* Custom scrollbar — floating and inset */
.modal-scroll-body {
}

.modal-scroll-body::-webkit-scrollbar {
  width: 14px; /* Width including the transparent border gap */
}

.modal-scroll-body::-webkit-scrollbar-track {
  background: transparent;
  margin-top: 12px;
  margin-bottom: 12px;
}

.modal-scroll-body::-webkit-scrollbar-thumb {
  background-color: #cbd5e1;
  border: 4px solid transparent;
  background-clip: padding-box;
  border-radius: 999px;
}

.modal-scroll-body::-webkit-scrollbar-thumb:hover {
  background-color: #94a3b8;
}

/* Firefox */
.modal-scroll-body {
  scrollbar-width: thin;
  scrollbar-color: #cbd5e1 transparent;
}
</style>
