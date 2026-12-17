<script setup lang="ts">
import { ref, computed } from "vue";
import { Clock } from "lucide-vue-next";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { Button } from "./button";

interface Props {
  modelValue?: string; // Format: "HH:mm" (24-hour)
  disabled?: boolean;
  placeholder?: string;
}

const props = withDefaults(defineProps<Props>(), {
  placeholder: "Select time",
});

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>();

const isOpen = ref(false);

const parseTime = (timeStr?: string) => {
  if (!timeStr) return { hour: 8, minute: 0, period: 'AM' };
  const [hourStr, minuteStr] = timeStr.split(':');
  const hour24 = parseInt(hourStr);
  const minute = parseInt(minuteStr);
  
  let hour12 = hour24 % 12;
  if (hour12 === 0) hour12 = 12;
  const period = hour24 >= 12 ? 'PM' : 'AM';
  
  return { hour: hour12, minute, period };
};

const formatTime = (h: number, m: number, p: string) => {
  let hour24 = h;
  if (p === 'PM' && h !== 12) hour24 = h + 12;
  if (p === 'AM' && h === 12) hour24 = 0;
  
  return `${String(hour24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

const handleTimeChange = (newHour: number, newMinute: number, newPeriod: string) => {
  const time24 = formatTime(newHour, newMinute, newPeriod);
  emit('update:modelValue', time24);
};

const displayTime = computed(() => {
  if (!props.modelValue) return null;
  const p = parseTime(props.modelValue);
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')} ${p.period}`;
});
</script>

<template>
  <Popover v-model:open="isOpen">
    <PopoverTrigger asChild>
      <Button
        variant="outline"
        class="w-full justify-start text-left h-10 bg-white border border-[#d5deee] hover:border-[#93c5fd] focus:ring-2 focus:ring-[#1d4ed8]/15 focus:border-[#1d4ed8] rounded-xl flex items-center transition-all text-xs sm:text-sm px-3"
        :disabled="disabled"
      >
        <Clock class="mr-2 h-4 w-4 flex-shrink-0 text-[#1d4ed8]" />
        <span v-if="displayTime" class="text-slate-900 font-medium truncate">{{ displayTime }}</span>
        <span v-else class="text-slate-400 truncate">{{ placeholder }}</span>
      </Button>
    </PopoverTrigger>
    <PopoverContent class="w-auto p-0 border border-slate-200 shadow-xl rounded-xl overflow-hidden" align="start">
      <div class="p-4 bg-white rounded-xl">
        <div class="flex gap-2 items-center justify-center">
          <div class="flex flex-col items-center">
            <label class="text-xs font-semibold text-slate-600 mb-1.5">Hour</label>
            <select
              :value="parseTime(modelValue).hour"
              @change="(e) => handleTimeChange(parseInt((e.target as HTMLSelectElement).value), parseTime(modelValue).minute, parseTime(modelValue).period)"
              class="w-16 h-10 text-center border border-[#d5deee] rounded-xl text-[#0f1b3d] font-medium focus:ring-2 focus:ring-[#1d4ed8]/15 focus:border-[#1d4ed8] outline-none transition-all"
            >
              <option v-for="h in 12" :key="h" :value="h">{{ String(h).padStart(2, '0') }}</option>
            </select>
          </div>

          <div class="text-xl font-bold text-slate-400 mt-5">:</div>

          <div class="flex flex-col items-center">
            <label class="text-xs font-semibold text-slate-600 mb-1.5">Minute</label>
            <select
              :value="parseTime(modelValue).minute"
              @change="(e) => handleTimeChange(parseTime(modelValue).hour, parseInt((e.target as HTMLSelectElement).value), parseTime(modelValue).period)"
              class="w-16 h-10 text-center border border-[#d5deee] rounded-xl text-[#0f1b3d] font-medium focus:ring-2 focus:ring-[#1d4ed8]/15 focus:border-[#1d4ed8] outline-none transition-all"
            >
              <option v-for="m in 60" :key="m-1" :value="m-1">{{ String(m-1).padStart(2, '0') }}</option>
            </select>
          </div>

          <div class="flex flex-col items-center">
            <label class="text-xs font-semibold text-slate-600 mb-1.5">Period</label>
            <select
              :value="parseTime(modelValue).period"
              @change="(e) => handleTimeChange(parseTime(modelValue).hour, parseTime(modelValue).minute, (e.target as HTMLSelectElement).value)"
              class="w-16 h-10 text-center border border-[#d5deee] rounded-xl text-[#0f1b3d] font-medium focus:ring-2 focus:ring-[#1d4ed8]/15 focus:border-[#1d4ed8] outline-none transition-all"
            >
              <option value="AM">AM</option>
              <option value="PM">PM</option>
            </select>
          </div>
        </div>

        <div class="mt-4 flex gap-2">
          <Button
            variant="outline"
            size="sm"
            @click="isOpen = false"
            class="flex-1 border-[#d5deee] text-[#0f1b3d] hover:bg-[#eef4ff] rounded-full"
          >
            Cancel
          </Button>
          <Button
            size="sm"
            @click="isOpen = false"
            class="flex-1 bg-[#1d4ed8] text-white hover:bg-[#1741b8] rounded-full"
          >
            Done
          </Button>
        </div>
      </div>
    </PopoverContent>
  </Popover>
</template>
