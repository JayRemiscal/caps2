<script setup lang="ts">
import type { Component } from 'vue';

interface Props {
  title: string;
  icon?: Component;
  variant?: 'default' | 'compact';
}

withDefaults(defineProps<Props>(), {
  variant: 'default',
});
</script>

<template>
  <div :class="variant === 'compact' ? 'flex items-center gap-2 mb-4' : 'flex items-center gap-3 mb-6'">
    <div v-if="icon" :class="variant === 'compact' ? 'w-7 h-7 bg-[#003399]/10 rounded-lg flex items-center justify-center' : 'w-10 h-10 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-xl flex items-center justify-center shadow'">
      <component :is="icon" :class="variant === 'compact' ? 'w-4 h-4 text-[#003399]' : 'w-5 h-5 text-white'" />
    </div>
    <h3 :class="variant === 'compact' ? 'text-[#003399] font-bold text-base' : 'text-[#003399] text-xl font-bold'">
      {{ title }}
    </h3>
  </div>
</template>
