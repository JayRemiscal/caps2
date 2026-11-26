<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import { ChevronDown, Check, Search, X } from 'lucide-vue-next';

export interface SelectOption {
  value: string | number;
  label: string;
  disabled?: boolean;
}

const props = withDefaults(defineProps<{
  modelValue?: string | number | null;
  options: (string | number | SelectOption)[];
  placeholder?: string;
  disabled?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  variant?: 'blue' | 'gray';
  rounded?: string;
  className?: string;
  menuMaxHeight?: string;
}>(), {
  modelValue: '',
  placeholder: 'Select...',
  disabled: false,
  searchable: false,
  searchPlaceholder: 'Search...',
  variant: 'blue',
  rounded: 'rounded-lg',
  className: '',
  menuMaxHeight: '220px',
});

const emit = defineEmits<{
  (e: 'update:modelValue', value: string | number): void;
  (e: 'change', value: string | number): void;
}>();

const isOpen = ref(false);
const searchQuery = ref('');
const dropdownRef = ref<HTMLElement | null>(null);

// Normalize options into { value, label, disabled }
const normalizedOptions = computed<SelectOption[]>(() => {
  return props.options.map(opt => {
    if (typeof opt === 'object' && opt !== null) {
      return opt as SelectOption;
    }
    return {
      value: opt,
      label: String(opt),
    };
  });
});

// Selected label
const selectedLabel = computed(() => {
  const currentVal = props.modelValue !== null && props.modelValue !== undefined
    ? String(props.modelValue)
    : '';

  // Look for a matching option in normalizedOptions (including options with value: '' like 'All Grades')
  const found = normalizedOptions.value.find(o => String(o.value) === currentVal);
  if (found) {
    // If modelValue is null/undefined and no option specifically has value null/undefined, show placeholder
    if ((props.modelValue === null || props.modelValue === undefined) && found.value !== props.modelValue) {
      return '';
    }
    return found.label;
  }

  // If no match found and modelValue is empty/null/undefined, fall back to empty string (triggering placeholder)
  if (props.modelValue === '' || props.modelValue === null || props.modelValue === undefined) {
    return '';
  }

  return String(props.modelValue);
});

// Filtered options based on search
const filteredOptions = computed(() => {
  if (!props.searchable || !searchQuery.value) {
    return normalizedOptions.value;
  }
  const q = searchQuery.value.toLowerCase().trim();
  return normalizedOptions.value.filter(o => o.label.toLowerCase().includes(q));
});

const selectOption = (opt: SelectOption) => {
  if (opt.disabled) return;
  emit('update:modelValue', opt.value);
  emit('change', opt.value);
  isOpen.value = false;
  searchQuery.value = '';
};

const toggleOpen = () => {
  if (props.disabled) return;
  isOpen.value = !isOpen.value;
  if (!isOpen.value) {
    searchQuery.value = '';
  }
};

const handleClickOutside = (e: MouseEvent) => {
  if (dropdownRef.value && !dropdownRef.value.contains(e.target as Node)) {
    isOpen.value = false;
    searchQuery.value = '';
  }
};

const handleKeyDown = (e: KeyboardEvent) => {
  if (e.key === 'Escape') {
    isOpen.value = false;
    searchQuery.value = '';
  }
};

onMounted(() => {
  document.addEventListener('mousedown', handleClickOutside);
  document.addEventListener('keydown', handleKeyDown);
});

onUnmounted(() => {
  document.removeEventListener('mousedown', handleClickOutside);
  document.removeEventListener('keydown', handleKeyDown);
});

watch(() => props.disabled, (newVal) => {
  if (newVal) {
    isOpen.value = false;
    searchQuery.value = '';
  }
});
</script>

<template>
  <div class="relative w-full" ref="dropdownRef">
    <!-- Trigger Button -->
    <button
      type="button"
      @click="toggleOpen"
      :disabled="disabled"
      class="w-full flex items-center justify-between px-3 py-2 text-sm bg-white text-left transition-all outline-none"
      :class="[
        rounded,
        variant === 'blue'
          ? 'border-2 border-[#66CCFF] focus:border-[#003399]'
          : 'border border-gray-200 focus:border-[#003399]',
        disabled ? 'opacity-60 bg-gray-100 cursor-not-allowed' : 'cursor-pointer hover:border-[#003399]/70',
        className
      ]"
    >
      <span :class="selectedLabel ? 'text-gray-900 font-medium truncate' : 'text-gray-400 truncate'">
        {{ selectedLabel || placeholder }}
      </span>
      <ChevronDown
        class="w-4 h-4 text-gray-500 transition-transform duration-200 flex-shrink-0 ml-2"
        :class="{ 'rotate-180': isOpen }"
      />
    </button>

    <!-- Dropdown Menu -->
    <transition
      enter-active-class="transition ease-out duration-150"
      enter-from-class="transform opacity-0 scale-95 -translate-y-1"
      enter-to-class="transform opacity-100 scale-100 translate-y-0"
      leave-active-class="transition ease-in duration-100"
      leave-from-class="transform opacity-100 scale-100 translate-y-0"
      leave-to-class="transform opacity-0 scale-95 -translate-y-1"
    >
      <div
        v-if="isOpen"
        class="absolute top-full mt-1.5 bg-white border-2 border-[#66CCFF] rounded-xl shadow-2xl z-50 overflow-hidden flex flex-col w-full"
        :style="{ left: 0, width: '100%', maxHeight: menuMaxHeight }"
      >
        <!-- Search bar inside dropdown if searchable -->
        <div v-if="searchable" class="p-2 border-b border-gray-100 bg-gray-50/90 sticky top-0 z-10">
          <div class="relative flex items-center">
            <Search class="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <input
              v-model="searchQuery"
              type="text"
              :placeholder="searchPlaceholder"
              class="w-full py-1.5 pr-8 text-xs bg-white border border-gray-200 focus:border-[#003399] rounded-lg outline-none transition-colors"
              style="padding-left: 2rem;"
              @click.stop
            />
            <button
              v-if="searchQuery"
              type="button"
              @click.stop="searchQuery = ''"
              class="text-gray-400 hover:text-gray-600 p-0.5 cursor-pointer z-10"
              style="position: absolute; right: 8px; top: 50%; transform: translateY(-50%);"
            >
              <X class="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <!-- Scrollable list of options -->
        <div class="overflow-y-auto flex-1 divide-y divide-gray-50 py-1">
          <button
            v-for="opt in filteredOptions"
            :key="String(opt.value)"
            type="button"
            :disabled="opt.disabled"
            @click="selectOption(opt)"
            class="w-full text-left px-3.5 py-2 text-xs transition-colors flex items-center justify-between"
            :class="[
              opt.disabled ? 'opacity-40 cursor-not-allowed text-gray-400' : 'cursor-pointer hover:bg-[#F0F8FF]',
              String(modelValue) === String(opt.value) ? 'bg-[#F0F8FF] text-[#003399] font-bold' : 'text-gray-700'
            ]"
          >
            <span class="truncate">{{ opt.label }}</span>
            <Check v-if="String(modelValue) === String(opt.value)" class="w-3.5 h-3.5 text-[#003399] flex-shrink-0 ml-2" />
          </button>

          <div v-if="filteredOptions.length === 0" class="p-4 text-center text-xs text-gray-400">
            No options found{{ searchQuery ? ` for "${searchQuery}"` : '' }}
          </div>
        </div>
      </div>
    </transition>
  </div>
</template>

