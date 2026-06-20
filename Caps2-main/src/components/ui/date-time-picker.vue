<script setup lang="ts">
import { ref, computed } from 'vue';
import { Calendar as CalendarIcon } from 'lucide-vue-next';
import { Popover, PopoverContent, PopoverTrigger } from './popover';
import { Button } from './button';
import { Calendar } from './calendar';
import TimePicker from './time-picker.vue';
import { type DateValue, CalendarDate, today, getLocalTimeZone } from '@internationalized/date';

interface Props {
  modelValue?: string; // ISO datetime-local string e.g. "2024-05-20T08:00"
  disabled?: boolean;
  disablePastDates?: boolean;
  minDate?: string; // Disable dates strictly before this date
  excludeMinDate?: boolean; // If true, also disable the exact minDate itself
  placeholder?: string;
}

const props = withDefaults(defineProps<Props>(), {
  disabled: false,
  disablePastDates: true,
  excludeMinDate: false,
  placeholder: 'Pick date & time',
});

const emit = defineEmits<{ (e: 'update:modelValue', v: string): void }>();

const calendarOpen = ref(false);

const parsedDate = computed((): DateValue | undefined => {
  if (!props.modelValue) return undefined;
  try {
    const datePart = props.modelValue.split('T')[0];
    if (!datePart) return undefined;
    const [y, m, d] = datePart.split('-').map(Number);
    return new CalendarDate(y, m, d);
  } catch {
    return undefined;
  }
});

const parsedTime = computed(() => {
  if (!props.modelValue) return '';
  const parts = props.modelValue.split('T');
  return parts.length > 1 ? parts[1] : '';
});

const displayValue = computed(() => {
  if (!props.modelValue) return '';
  try {
    const dt = new Date(props.modelValue.includes('T') ? props.modelValue : props.modelValue + 'T00:00');
    return dt.toLocaleString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
      hour: 'numeric', minute: '2-digit', hour12: true,
    });
  } catch {
    return props.modelValue;
  }
});

const onDateSelect = (date: DateValue | undefined) => {
  if (!date) return;
  const y = date.year;
  const m = String(date.month).padStart(2, '0');
  const d = String(date.day).padStart(2, '0');
  const time = parsedTime.value || '08:00';
  emit('update:modelValue', `${y}-${m}-${d}T${time}`);
  calendarOpen.value = false;
};

const onTimeChange = (time: string) => {
  if (!time) return;
  const datePart = props.modelValue ? props.modelValue.split('T')[0] : new Date().toISOString().split('T')[0];
  emit('update:modelValue', `${datePart}T${time}`);
};

const isDateDisabled = (date: DateValue): boolean => {
  if (props.disablePastDates) {
    const todayVal = today(getLocalTimeZone());
    if (date.compare(todayVal) < 0) return true;
  }
  if (props.minDate) {
    try {
      const datePart = props.minDate.split('T')[0];
      if (datePart) {
        const [y, m, d] = datePart.split('-').map(Number);
        const minDateVal = new CalendarDate(y, m, d);
        if (props.excludeMinDate) {
          if (date.compare(minDateVal) <= 0) return true;
        } else {
          if (date.compare(minDateVal) < 0) return true;
        }
      }
    } catch {}
  }
  return false;
};
</script>

<template>
  <div class="space-y-2">
    <!-- Date Picker -->
    <Popover v-model:open="calendarOpen">
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          :disabled="disabled"
          class="w-full justify-start text-left h-12 bg-white border-2 border-[#66CCFF] hover:border-[#003399] focus:ring-4 focus:ring-[#66CCFF]/30 rounded-lg"
        >
          <CalendarIcon class="mr-2 h-5 w-5 flex-shrink-0 text-[#003399]" />
          <span v-if="modelValue" class="text-gray-900 font-medium truncate">{{ displayValue }}</span>
          <span v-else class="text-gray-500 truncate">{{ placeholder }}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent class="w-auto p-0 border-2 border-[#66CCFF]" align="start">
        <Calendar
          mode="single"
          :selected="parsedDate"
          :is-date-disabled="isDateDisabled"
          @update:modelValue="(d: any) => onDateSelect(d)"
          initialFocus
        />
      </PopoverContent>
    </Popover>

    <!-- Time Picker (shown only when a date is selected) -->
    <TimePicker
      v-if="modelValue"
      :modelValue="parsedTime"
      @update:modelValue="onTimeChange"
      :disabled="disabled"
      placeholder="Select time"
    />
  </div>
</template>
