<script setup lang="ts">
import type { Component } from 'vue';
import { AlertCircle, Info, CheckCircle2, AlertTriangle } from 'lucide-vue-next';

interface Props {
  title?: string;
  variant?: 'info' | 'success' | 'warning' | 'error' | 'neutral';
  icon?: Component;
  className?: string;
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'neutral',
  className: '',
});

const getVariantStyles = () => {
  const variants = {
    info: {
      container: 'bg-blue-50 border-blue-200',
      icon: 'text-blue-600',
      title: 'text-blue-900',
      text: 'text-blue-800',
      defaultIcon: Info,
    },
    success: {
      container: 'bg-[#E8F5E8] border-[#33AA33]',
      icon: 'text-[#33AA33]',
      title: 'text-[#33AA33]',
      text: 'text-gray-700',
      defaultIcon: CheckCircle2,
    },
    warning: {
      container: 'bg-yellow-50 border-yellow-300',
      icon: 'text-yellow-600',
      title: 'text-yellow-900',
      text: 'text-yellow-800',
      defaultIcon: AlertTriangle,
    },
    error: {
      container: 'bg-red-50 border-red-200',
      icon: 'text-red-600',
      title: 'text-red-900',
      text: 'text-red-800',
      defaultIcon: AlertCircle,
    },
    neutral: {
      container: 'bg-gray-50 border-gray-200',
      icon: 'text-gray-600',
      title: 'text-gray-900',
      text: 'text-gray-700',
      defaultIcon: Info,
    },
  };
  return variants[props.variant];
};
</script>

<template>
  <div :class="['border-2 rounded-xl p-5', getVariantStyles().container, className]">
    <div class="flex gap-4">
      <div :class="['flex-shrink-0', getVariantStyles().icon]">
        <component :is="icon || getVariantStyles().defaultIcon" class="w-6 h-6" />
      </div>
      <div class="flex-1">
        <h3 v-if="title" :class="['mb-2', getVariantStyles().title]">{{ title }}</h3>
        <div :class="getVariantStyles().text">
          <slot></slot>
        </div>
      </div>
    </div>
  </div>
</template>
