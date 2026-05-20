<template>
  <div v-if="!count || count === 1" :class="['sk-bone', className]" :style="{ height, width }" />
  <div v-else class="sk-stack">
    <div v-for="i in count" :key="i" :class="['sk-bone', className]" :style="{ height, width }" />
  </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  height?: string;
  width?: string;
  count?: number;
  className?: string;
}>(), {
  height: '1.25rem',
  width: '100%',
  count: 1,
  className: '',
});
</script>

<style scoped>
.sk-bone {
  display: block;
  border-radius: 0.5rem;
  background: linear-gradient(
    90deg,
    #e2e8f0 0%,
    #f1f5f9 40%,
    #e2e8f0 80%
  );
  background-size: 300% 100%;
  animation: sk-shimmer 1.4s ease-in-out infinite;
}

.sk-stack {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

@keyframes sk-shimmer {
  0%   { background-position: 100% 50%; }
  100% { background-position: -100% 50%; }
}
</style>
