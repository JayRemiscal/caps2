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
  position: relative;
  overflow: hidden;
  display: block;
  border-radius: 0.5rem;
  background-color: #e2e8f0;
}

.sk-bone::after {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  transform: translateX(-100%);
  background: linear-gradient(
    90deg,
    rgba(255, 255, 255, 0) 0%,
    rgba(255, 255, 255, 0.5) 40%,
    rgba(255, 255, 255, 0) 80%
  );
  animation: sk-shimmer 1.4s ease-in-out infinite;
}

.sk-stack {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

@keyframes sk-shimmer {
  100% {
    transform: translateX(100%);
  }
}
</style>
