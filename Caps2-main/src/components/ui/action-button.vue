<script setup lang="ts">
import type { Component } from 'vue';

interface Props {
  variant?: 'primary' | 'secondary' | 'success' | 'danger' | 'outline' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  icon?: Component;
  iconPosition?: 'left' | 'right';
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
  fullWidth?: boolean;
  className?: string;
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'primary',
  size: 'md',
  iconPosition: 'left',
  disabled: false,
  type: 'button',
  fullWidth: false,
  className: '',
});

const emit = defineEmits<{
  click: [event: MouseEvent]
}>();

const getVariantClasses = () => {
  const variants = {
    primary: 'bg-gradient-to-r from-[#003399] to-[#0044CC] text-white hover:from-[#002266] hover:to-[#003399] shadow-lg hover:shadow-xl',
    secondary: 'bg-gradient-to-r from-[#66CCFF] to-[#99DDFF] text-[#003399] hover:from-[#66CCFF] hover:to-[#66CCFF] shadow-md hover:shadow-lg',
    success: 'bg-gradient-to-r from-[#33AA33] to-[#66CC66] text-white hover:from-[#2a8f2a] hover:to-[#33AA33] shadow-md hover:shadow-lg',
    danger: 'bg-gradient-to-r from-red-500 to-red-600 text-white hover:from-red-600 hover:to-red-700 shadow-md hover:shadow-lg',
    outline: 'border-2 border-[#003399] text-[#003399] hover:bg-[#003399] hover:text-white',
    ghost: 'text-[#003399] hover:bg-[#003399]/10',
  };
  return variants[props.variant];
};

const getSizeClasses = () => {
  const sizes = {
    sm: 'px-3 py-1.5 text-sm',
    md: 'px-5 py-2.5',
    lg: 'px-7 py-3.5',
  };
  return sizes[props.size];
};

const baseClasses = 'rounded-lg transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed';
</script>

<template>
  <button
    :type="type"
    @click="(e) => emit('click', e)"
    :disabled="disabled"
    :class="[baseClasses, getVariantClasses(), getSizeClasses(), fullWidth ? 'w-full' : '', className]"
  >
    <component :is="icon" v-if="icon && iconPosition === 'left'" class="w-5 h-5" />
    <slot></slot>
    <component :is="icon" v-if="icon && iconPosition === 'right'" class="w-5 h-5" />
  </button>
</template>
