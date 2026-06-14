<script setup lang="ts">
import type { Component } from 'vue';

interface Props {
  title: string;
  description?: string;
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
  <div class="mb-8 mt-6 sm:mt-8">
    <div class="flex items-start justify-between gap-4">
      <div class="flex-1">
        <div class="flex items-center gap-4 sm:gap-5 md:gap-6 mb-2">
          <div v-if="icon" class="w-12 h-12 sm:w-16 sm:h-16 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-2xl flex items-center justify-center shadow-lg transform -rotate-3 transition-transform hover:rotate-0 flex-shrink-0">
            <component :is="icon" class="w-6 h-6 sm:w-8 sm:h-8 text-white" />
          </div>
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-3 flex-wrap">
              <h1 class="text-[#003399] text-2xl sm:text-3xl font-extrabold tracking-tight">{{ title }}</h1>
              <span v-if="badge" :class="['px-3 py-1 rounded-full text-sm font-semibold', getBadgeColor(badge.variant)]">
                {{ badge.text }}
              </span>
            </div>
            <p v-if="description" class="text-gray-500 font-medium mt-1 text-sm sm:text-base">{{ description }}</p>
          </div>
        </div>
      </div>
      <div v-if="$slots.actions" class="flex items-center gap-3">
        <slot name="actions"></slot>
      </div>
    </div>
    <div class="h-1 bg-gradient-to-r from-[#003399] via-[#66CCFF] to-[#FFCC33] rounded-full mt-4"></div>
  </div>
</template>
