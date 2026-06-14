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
  <div :class="[widthClasses[maxWidth], 'mx-auto px-4 sm:px-6 lg:px-8 pb-6 sm:pb-8 pt-8 sm:pt-10 w-full h-full', className]">
    <slot></slot>
  </div>
</template>
