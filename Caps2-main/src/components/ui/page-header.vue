<script setup lang="ts">
import type { Component } from 'vue';

interface Props {
  title: string;
  description?: string;
  subtitle?: string;
  icon?: Component;
  badge?: {
    text: string;
    variant?: 'blue' | 'green' | 'yellow' | 'red' | 'purple' | 'gray';
  };
}

const props = defineProps<Props>();

const getBadgeColor = (variant: string = 'blue') => {
  const colors: Record<string, string> = {
    blue: 'bg-[#003399] text-white',
    green: 'bg-[#33AA33] text-white',
    yellow: 'bg-[#FFCC33] text-[#003399]',
    red: 'bg-red-500 text-white',
    purple: 'bg-purple-500 text-white',
    gray: 'bg-gray-500 text-white',
  };
  return colors[variant] || colors.blue;
};
</script>

<template>
  <div class="mb-4">
    <div class="flex items-start justify-between gap-3">
      <div class="flex-1 min-w-0">
        <div class="flex items-center gap-3">
          <div v-if="icon" class="w-9 h-9 sm:w-10 sm:h-10 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-xl flex items-center justify-center shadow-xs flex-shrink-0">
            <component :is="icon" class="w-4 h-4 sm:w-5 sm:h-5 text-white" />
          </div>
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <h1 class="text-[#003399] text-lg sm:text-xl font-bold leading-tight">{{ title }}</h1>
              <span v-if="badge" :class="['px-2 py-0.5 rounded-full text-xs font-semibold', getBadgeColor(badge.variant)]">
                {{ badge.text }}
              </span>
            </div>
            <p v-if="description || subtitle" class="text-gray-500 font-medium mt-0.5 text-xs sm:text-sm leading-snug">{{ description || subtitle }}</p>
          </div>
        </div>
      </div>
      <div v-if="$slots.actions" class="flex items-center gap-2 sm:gap-3 flex-shrink-0">
        <slot name="actions"></slot>
      </div>
    </div>
    <div class="h-1 bg-gradient-to-r from-[#003399] via-[#66CCFF] to-[#FFCC33] rounded-full mt-3"></div>
  </div>
</template>
