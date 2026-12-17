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
  <div class="bs-root" ref="dropdownRef">
    <!-- Trigger Button -->
    <button
      type="button"
      @click="toggleOpen"
      :disabled="disabled"
      :class="[
        'bs-trigger',
        variant === 'gray' ? 'bs-trigger--gray' : 'bs-trigger--blue',
        rounded,
        { 'bs-trigger--open': isOpen, 'bs-trigger--disabled': disabled },
        className
      ]"
    >
      <span :class="selectedLabel ? 'bs-val' : 'bs-placeholder'">
        {{ selectedLabel || placeholder }}
      </span>
      <ChevronDown
        class="bs-chevron"
        :class="{ 'bs-chevron--open': isOpen }"
        aria-hidden="true"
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
        class="bs-menu"
        :style="{ maxHeight: menuMaxHeight }"
      >
        <!-- Search bar inside dropdown if searchable -->
        <div v-if="searchable" class="bs-search-wrap">
          <div class="bs-search-inner">
            <Search class="bs-search-ico" aria-hidden="true" />
            <input
              v-model="searchQuery"
              type="text"
              :placeholder="searchPlaceholder"
              class="bs-search-input"
              @click.stop
            />
            <button
              v-if="searchQuery"
              type="button"
              @click.stop="searchQuery = ''"
              aria-label="Clear search"
              class="bs-search-clear"
            >
              <X aria-hidden="true" />
            </button>
          </div>
        </div>

        <!-- Scrollable list of options -->
        <div class="bs-list">
          <button
            v-for="opt in filteredOptions"
            :key="String(opt.value)"
            type="button"
            :disabled="opt.disabled"
            @click="selectOption(opt)"
            :class="[
              'bs-option',
              {
                'bs-option--disabled': opt.disabled,
                'bs-option--selected': String(modelValue) === String(opt.value)
              }
            ]"
          >
            <span class="bs-option-label">{{ opt.label }}</span>
            <Check v-if="String(modelValue) === String(opt.value)" class="bs-option-check" aria-hidden="true" />
          </button>

          <div v-if="filteredOptions.length === 0" class="bs-empty">
            No options found{{ searchQuery ? ` for "${searchQuery}"` : '' }}
          </div>
        </div>
      </div>
    </transition>
  </div>
</template>

<style scoped>
.bs-root {
  position: relative;
  width: 100%;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
}

.bs-trigger {
  width: 100%;
  min-height: 42px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 9px 14px;
  border-radius: 12px;
  background: #ffffff;
  font-family: inherit;
  font-size: 0.88rem;
  text-align: left;
  outline: none;
  cursor: pointer;
  transition: border-color 0.16s ease, box-shadow 0.16s ease, background-color 0.16s ease;
}

.bs-trigger--blue,
.bs-trigger--gray {
  border: 1.5px solid #d5deee;
}

.bs-trigger:hover:not(:disabled) {
  border-color: #93c5fd;
}

.bs-trigger:focus,
.bs-trigger--open {
  border-color: #1d4ed8;
  box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
}

.bs-trigger--disabled {
  opacity: 0.65;
  background: #f1f5f9;
  cursor: not-allowed;
}

.bs-val {
  color: #0f1b3d;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bs-placeholder {
  color: #64748b;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bs-chevron {
  width: 16px;
  height: 16px;
  color: #475569;
  flex: none;
  margin-left: 8px;
  transition: transform 0.2s ease;
}

.bs-chevron--open {
  transform: rotate(180deg);
  color: #1d4ed8;
}

.bs-menu {
  position: absolute;
  top: 100%;
  left: 0;
  width: 100%;
  margin-top: 6px;
  background: #ffffff;
  border: 1.5px solid #c7d9f8;
  border-radius: 14px;
  box-shadow: 0 18px 36px rgba(15, 27, 61, 0.14);
  z-index: 50;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.bs-search-wrap {
  padding: 8px;
  border-bottom: 1px solid #e2e8f0;
  background: #f8fafc;
}

.bs-search-inner {
  position: relative;
  display: flex;
  align-items: center;
}

.bs-search-ico {
  position: absolute;
  left: 10px;
  top: 50%;
  transform: translateY(-50%);
  width: 14px;
  height: 14px;
  color: #64748b;
  pointer-events: none;
}

.bs-search-input {
  width: 100%;
  padding: 6px 28px 6px 32px;
  font-size: 0.8rem;
  color: #0f1b3d;
  background: #ffffff;
  border: 1px solid #d5deee;
  border-radius: 9px;
  outline: none;
}

.bs-search-input:focus {
  border-color: #1d4ed8;
}

.bs-search-clear {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  border: 0;
  background: none;
  padding: 2px;
  color: #64748b;
  cursor: pointer;
  display: grid;
  place-items: center;
}

.bs-search-clear svg {
  width: 14px;
  height: 14px;
}

.bs-list {
  overflow-y: auto;
  flex: 1;
  padding: 5px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.bs-option {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  text-align: left;
  font-family: inherit;
  font-size: 0.82rem;
  color: #0f1b3d;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.bs-option:hover:not(:disabled) {
  background: #eef4ff;
  color: #1d4ed8;
}

.bs-option--selected {
  background: #eef4ff;
  color: #1d4ed8;
  font-weight: 700;
}

.bs-option--disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.bs-option-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bs-option-check {
  width: 15px;
  height: 15px;
  color: #1d4ed8;
  flex: none;
  margin-left: 8px;
}

.bs-empty {
  padding: 14px 12px;
  text-align: center;
  font-size: 0.8rem;
  color: #64748b;
}
</style>

