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
  <div class="fi-field">
    <label v-if="label" :for="inputId" class="fi-label">
      {{ label }}
      <span v-if="required" class="fi-req">*</span>
    </label>
    <div class="fi-wrap">
      <div v-if="icon" class="fi-ico">
        <component :is="icon" aria-hidden="true" />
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
          'fi-input',
          icon ? 'fi-input--icon' : '',
          $slots.rightElement ? 'fi-input--right' : '',
          error ? 'fi-input--err' : '',
          className
        ]"
        v-bind="$attrs"
      />
      <div v-if="$slots.rightElement" class="fi-right">
        <slot name="rightElement"></slot>
      </div>
    </div>
    <p v-if="error" class="fi-err">{{ error }}</p>
    <p v-if="helpText && !error" class="fi-help">{{ helpText }}</p>
  </div>
</template>

<style scoped>
.fi-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
}

.fi-label {
  font-size: 0.84rem;
  font-weight: 700;
  color: #0f1b3d;
}

.fi-req {
  color: #dc2626;
  margin-left: 2px;
}

.fi-wrap {
  position: relative;
}

.fi-ico {
  position: absolute;
  left: 13px;
  top: 50%;
  transform: translateY(-50%);
  color: #64748b;
  pointer-events: none;
  display: grid;
  place-items: center;
}

.fi-ico svg {
  width: 17px;
  height: 17px;
}

.fi-input {
  width: 100%;
  min-height: 42px;
  padding: 9px 14px;
  border: 1.5px solid #d5deee;
  border-radius: 12px;
  background: #ffffff;
  color: #0f1b3d;
  font-family: inherit;
  font-size: 0.88rem;
  outline: none;
  box-sizing: border-box;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

.fi-input--icon {
  padding-left: 40px;
}

.fi-input--right {
  padding-right: 40px;
}

.fi-input:focus {
  border-color: #1d4ed8;
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
}

.fi-input:disabled {
  background: #f1f5f9;
  color: #475569;
  cursor: not-allowed;
}

.fi-input--err {
  border-color: #dc2626;
}

.fi-right {
  position: absolute;
  right: 12px;
  top: 50%;
  transform: translateY(-50%);
}

.fi-err {
  margin: 0;
  font-size: 0.78rem;
  font-weight: 600;
  color: #dc2626;
}

.fi-help {
  margin: 0;
  font-size: 0.78rem;
  color: #475569;
}
</style>
