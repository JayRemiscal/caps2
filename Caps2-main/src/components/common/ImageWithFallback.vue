<script setup lang="ts">
import { ref, computed, useAttrs } from 'vue';

const props = defineProps<{ src?: string; alt?: string }>();
const didError = ref(false);
const attrs = useAttrs();

// If src is empty/null/undefined, skip loading entirely
const hasPhoto = computed(() => !!props.src && props.src.trim() !== '');

const handleError = () => { didError.value = true; };

// Generate initials from alt text for nice fallback
const initials = computed(() => {
  if (!props.alt) return '?';
  return props.alt.trim().split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
});
</script>

<template>
  <!-- Has photo and loaded OK -->
  <img
    v-if="hasPhoto && !didError"
    v-bind="attrs"
    :src="src"
    :alt="alt"
    @error="handleError"
  />
  <!-- No photo or error — show initials avatar -->
  <div
    v-else
    v-bind="attrs"
    :class="['inline-flex items-center justify-center bg-gradient-to-br from-[#003399] to-[#0044CC] text-white font-bold select-none', attrs.class]"
    :style="attrs.style as any"
  >
    <span class="text-[0.45em] tracking-wide">{{ initials }}</span>
  </div>
</template>
