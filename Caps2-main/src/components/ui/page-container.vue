<script setup lang="ts">
interface Props {
  maxWidth?: 'default' | 'wide' | 'full';
  className?: string;
}

const props = withDefaults(defineProps<Props>(), {
  maxWidth: 'default',
  className: '',
});

const widthClasses = {
  default: 'max-w-7xl',
  wide: 'max-w-[1400px]',
  full: 'max-w-full',
};
</script>

<template>
  <div :class="[widthClasses[maxWidth], 'mx-auto', className]">
    <slot></slot>
  </div>
</template>
