<script setup lang="ts">
import { computed } from 'vue';
import type { Component } from 'vue';

interface Props {
  modelValue?: string | number;
  label?: string;
  error?: string;
  icon?: Component;
  helpText?: string;
  required?: boolean;
  className?: string;
  type?: string;
  placeholder?: string;
  disabled?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  className: '',
  type: 'text',
  disabled: false,
});

const emit = defineEmits<{
  'update:modelValue': [value: string | number]
}>();

// Auto-generate a stable id from the label text for accessibility
const inputId = computed(() =>
  props.label
    ? 'field-' + props.label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
    : undefined
);

const updateValue = (e: Event) => {
  emit('update:modelValue', (e.target as HTMLInputElement).value);
};
</script>

<template>
  <div class="space-y-2">
    <label v-if="label" :for="inputId" class="block text-gray-700">
      {{ label }}
      <span v-if="required" class="text-red-500 ml-1">*</span>
    </label>
    <div class="relative">
      <div v-if="icon" class="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
        <component :is="icon" class="w-5 h-5" />
      </div>
      <input
        :id="inputId"
        :name="inputId"
        :type="type"
        :value="modelValue"
        @input="updateValue"
        :disabled="disabled"
        :placeholder="placeholder"
        :class="[
          'w-full px-4 py-2.5 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003399] focus:border-transparent transition-all border-2',
          icon ? 'pl-11' : '',
          $slots.rightElement ? 'pr-11' : '',
          error ? 'border-red-500' : 'border-gray-200',
          className
        ]"
        v-bind="$attrs"
      />
      <div v-if="$slots.rightElement" class="absolute right-3 top-1/2 -translate-y-1/2">
        <slot name="rightElement"></slot>
      </div>
    </div>
    <p v-if="error" class="text-sm text-red-500 flex items-center gap-1">
      <span>⚠</span> {{ error }}
    </p>
    <p v-if="helpText && !error" class="text-sm text-gray-500">{{ helpText }}</p>
  </div>
</template>
