<script setup lang="ts">
import { ref, computed, useAttrs } from 'vue';

defineOptions({ inheritAttrs: false });

const props = defineProps<{ src?: string; alt?: string }>();
const didError = ref(false);
const attrs = useAttrs();

const hasPhoto = computed(() => !!props.src && props.src.trim() !== '');
const handleError = () => { didError.value = true; };

const initials = computed(() => {
  if (!props.alt) return '?';
  return props.alt.trim().split(' ').filter(w => w.length > 0).map(w => w[0]).slice(0, 2).join('').toUpperCase();
});
</script>

<template>
  <!-- Photo loaded OK -->
  <img
    v-if="hasPhoto && !didError"
    v-bind="attrs"
    :src="src"
    :alt="alt"
    @error="handleError"
  />
  <!-- No photo or error — initials with blue gradient -->
  <div
    v-else
    v-bind="attrs"
    class="inline-flex items-center justify-center bg-gradient-to-br from-[#003399] to-[#0044CC] text-white font-bold select-none"
  >
    <span style="font-size: 0.42em; letter-spacing: 0.05em;">{{ initials }}</span>
  </div>
</template>
