<script setup lang="ts">
import type { Component } from 'vue';

interface Props {
  title: string;
  value: string | number;
  subtitle?: string;
  description?: string;
  color?: 'blue' | 'green' | 'red' | 'yellow' | 'purple' | 'sky' | 'orange';
  icon?: Component;
}

const props = withDefaults(defineProps<Props>(), {
  color: 'blue',
});

const colorMap = {
  blue:   { bg: 'bg-blue-50',   border: 'border-blue-200',   icon: 'bg-blue-100 text-blue-600',   text: 'text-blue-700' },
  green:  { bg: 'bg-green-50',  border: 'border-green-200',  icon: 'bg-green-100 text-green-600',  text: 'text-green-700' },
  red:    { bg: 'bg-red-50',    border: 'border-red-200',    icon: 'bg-red-100 text-red-600',      text: 'text-red-700' },
  yellow: { bg: 'bg-yellow-50', border: 'border-yellow-200', icon: 'bg-yellow-100 text-yellow-600', text: 'text-yellow-700' },
  purple: { bg: 'bg-purple-50', border: 'border-purple-200', icon: 'bg-purple-100 text-purple-600', text: 'text-purple-700' },
  sky:    { bg: 'bg-sky-50',    border: 'border-sky-200',    icon: 'bg-sky-100 text-sky-600',      text: 'text-sky-700' },
  orange: { bg: 'bg-orange-50', border: 'border-orange-200', icon: 'bg-orange-100 text-orange-600', text: 'text-orange-700' },
};

const c = colorMap[props.color] ?? colorMap.blue;
</script>

<template>
  <div :class="`${c.bg} ${c.border} border-2 rounded-2xl p-6 flex items-center gap-4 shadow-sm`">
    <div v-if="icon" :class="`${c.icon} w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0`">
      <component :is="icon" class="w-6 h-6" />
    </div>
    <div>
      <p class="text-sm font-medium text-gray-500">{{ title }}</p>
      <p :class="`text-3xl font-bold ${c.text}`">{{ value }}</p>
      <p v-if="subtitle || description" class="text-xs text-gray-500 mt-0.5">{{ subtitle ?? description }}</p>
    </div>
  </div>
</template>
