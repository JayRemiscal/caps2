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
  blue:   { bg: 'bg-white', border: 'border-slate-200 hover:border-blue-300', icon: 'bg-blue-50 text-[#003399]', dot: 'bg-blue-500', text: 'text-slate-900' },
  green:  { bg: 'bg-white', border: 'border-slate-200 hover:border-emerald-300', icon: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500', text: 'text-slate-900' },
  red:    { bg: 'bg-white', border: 'border-slate-200 hover:border-rose-300', icon: 'bg-rose-50 text-rose-700', dot: 'bg-rose-500', text: 'text-slate-900' },
  yellow: { bg: 'bg-white', border: 'border-slate-200 hover:border-amber-300', icon: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500', text: 'text-slate-900' },
  purple: { bg: 'bg-white', border: 'border-slate-200 hover:border-purple-300', icon: 'bg-purple-50 text-purple-700', dot: 'bg-purple-500', text: 'text-slate-900' },
  sky:    { bg: 'bg-white', border: 'border-slate-200 hover:border-sky-300', icon: 'bg-sky-50 text-sky-700', dot: 'bg-sky-500', text: 'text-slate-900' },
  orange: { bg: 'bg-white', border: 'border-slate-200 hover:border-amber-300', icon: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500', text: 'text-slate-900' },
};

const c = colorMap[props.color] ?? colorMap.blue;
</script>

<template>
  <div :class="`${c.bg} ${c.border} border rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-xs transition-all duration-200 group`">
    <div class="flex items-center justify-between mb-2">
      <span class="text-xs sm:text-sm font-medium text-slate-500 leading-tight truncate">{{ title }}</span>
      <div v-if="icon" :class="`${c.icon} w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 transition-transform duration-200 group-hover:scale-105`">
        <component :is="icon" class="w-4 h-4" />
      </div>
      <span v-else :class="`${c.dot} w-2 h-2 rounded-full flex-shrink-0`"></span>
    </div>
    <div>
      <p class="text-2xl sm:text-3xl font-extrabold font-mono tracking-tight text-slate-900 leading-none">{{ value }}</p>
      <p v-if="subtitle || description" class="text-xs text-slate-500 mt-2 leading-tight truncate">
        {{ subtitle ?? description }}
      </p>
    </div>
  </div>
</template>
