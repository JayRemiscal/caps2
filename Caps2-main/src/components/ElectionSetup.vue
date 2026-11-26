<script setup lang="ts">
import { ref, onMounted, computed, onUnmounted } from 'vue';
import { Settings, Calendar as CalendarIcon, Info, AlertTriangle, Clock, X, Lock, Save } from 'lucide-vue-next';
import BaseModal from './common/BaseModal.vue';
import { electionService } from '../services/electionService';
import { notificationService } from '../services/notificationService';
import { emailService } from '../services/emailService';
import { supabase } from '../lib/supabase';
import { activityLogService } from '../services/activityLogService';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Card } from './ui/card';
import DateTimePicker from './ui/date-time-picker.vue';
import { Calendar } from './ui/calendar';
import TimePicker from './ui/time-picker.vue';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { type DateValue, CalendarDate, today, getLocalTimeZone } from '@internationalized/date';
import { getAcademicYear } from '../utils/academicYear';

type ElectionPhase = 'pre-election' | 'voting' | 'post-election';

interface ElectionConfig {
  status: ElectionPhase;
  preElectionStart: string;
  preElectionEnd: string;
  votingStart: string;
  votingEnd: string;
  postElectionStart: string;
  postElectionEnd: string;
  title: string;
  description: string;
}

interface Props {
  userRole?: 'admin' | 'teacher' | 'principal';
  adminEmail?: string;
  adminName?: string;
}

const props = withDefaults(defineProps<Props>(), {
  userRole: 'admin',
  adminEmail: 'admin@mma.edu',
  adminName: 'CeSA Admin',
});

const isPrincipal = props.userRole === 'principal';

const showCancelDialog = ref(false);
const currentTab = ref('setup');
const isLoading = ref(true);
const isSaving = ref(false);
const isCancelling = ref(false);

const config = ref<ElectionConfig>({
  status: 'pre-election',
  preElectionStart: '',
  preElectionEnd: '',
  votingStart: '',
  votingEnd: '',
  postElectionStart: '',
  postElectionEnd: '',
  title: 'Student Council Election 2024',
  description: 'Annual student council election',
});

const electionConfigId = ref<number | undefined>(undefined);
const savedVotingStart = ref<Date | undefined>(undefined);
const currentTime = ref(new Date());
let timer: ReturnType<typeof setInterval>;

onMounted(async () => {
  try {
    const saved = await electionService.getConfig();
    if (saved) {
      electionConfigId.value = saved.id;
      config.value = {
        status: 'pre-election',
        preElectionStart: normalizeToDatetimeLocal(saved.preElectionStart || ''),
        preElectionEnd: normalizeToDatetimeLocal(saved.preElectionEnd || ''),
        votingStart: normalizeToDatetimeLocal(saved.votingStart || ''),
        votingEnd: normalizeToDatetimeLocal(saved.votingEnd || ''),
        postElectionStart: normalizeToDatetimeLocal(saved.postElectionStart || ''),
        postElectionEnd: normalizeToDatetimeLocal(saved.postElectionEnd || ''),
        title: saved.electionName || 'Student Council Election 2024',
        description: saved.description || 'Annual student council election',
      };
      savedVotingStart.value = parseLocalDateTime(config.value.votingStart);
    }
  } catch (error) {
    console.error('Failed to load election config:', error);
  } finally {
    isLoading.value = false;
  }
  
  timer = setInterval(() => {
    currentTime.value = new Date();
  }, 5000);
});

onUnmounted(() => {
  if (timer) clearInterval(timer);
});

const parseLocalDateTime = (datetimeLocal: string): Date | undefined => {
  if (!datetimeLocal) return undefined;
  try {
    const [datePart, timePart] = datetimeLocal.split('T');
    if (!datePart) return undefined;
    
    const [year, month, day] = datePart.split('-').map(Number);
    const [hours, minutes] = timePart ? timePart.split(':').map(Number) : [0, 0];
    
    return new Date(year, month - 1, day, hours || 0, minutes || 0);
  } catch (error) {
    console.error('Failed to parse datetime:', error);
    return undefined;
  }
};

const isSetupLocked = computed(() => {
  if (!savedVotingStart.value) return false;
  return currentTime.value >= savedVotingStart.value;
});

const isFormDisabled = computed(() => isPrincipal || isSetupLocked.value);

const parseToDateValue = (datetimeLocal: string): DateValue | undefined => {
  if (!datetimeLocal) return undefined;
  try {
    const datePart = datetimeLocal.split('T')[0];
    if (!datePart) return undefined;
    const [year, month, day] = datePart.split('-').map(Number);
    return new CalendarDate(year, month, day);
  } catch (error) {
    return undefined;
  }
};

const formatDateTimeLocal = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

// Convert a datetime-local string to UTC ISO for Supabase (timestamptz)
const toLocalISOString = (datetimeLocal: string): string => {
  if (!datetimeLocal) return datetimeLocal;
  const d = parseLocalDateTime(datetimeLocal);
  return d ? d.toISOString() : datetimeLocal;
};

// Convert a UTC ISO string from Supabase back to local datetime-local format for the form
const normalizeToDatetimeLocal = (isoString: string): string => {
  if (!isoString) return '';
  const d = new Date(isoString);
  return isNaN(d.getTime()) ? '' : formatDateTimeLocal(d);
};

const extractTime = (datetimeLocal: string): string => {
  if (!datetimeLocal) return '';
  const parts = datetimeLocal.split('T');
  return parts.length > 1 ? parts[1] : '';
};

const extractDate = (datetimeLocal: string): string => {
  if (!datetimeLocal) return '';
  return datetimeLocal.split('T')[0];
};

const handleSave = async () => {
  if (isSaving.value) return;
  if (!config.value.preElectionStart || !config.value.preElectionEnd || !config.value.votingStart || !config.value.votingEnd) {
    alert('Please set all required dates and times before saving');
    return;
  }

  const now = new Date();
  const preElectionStartDate = parseLocalDateTime(config.value.preElectionStart);
  const preElectionEndDate = parseLocalDateTime(config.value.preElectionEnd);
  const votingStartDate = parseLocalDateTime(config.value.votingStart);
  const votingEndDate = parseLocalDateTime(config.value.votingEnd);
  
  if (!preElectionStartDate || !preElectionEndDate || !votingStartDate || !votingEndDate) {
    alert('Invalid date format. Please check your dates and try again.');
    return;
  }
// dari sogud
//  if (preElectionStartDate < now && preElectionStartDate.toDateString() !== now.toDateString()) {
  //  alert('Candidacy Start Date cannot be in the past');
  //   return;
  // }
  //if (preElectionEndDate < now && preElectionEndDate.toDateString() !== now.toDateString()) {
  //  alert('Candidacy End Date cannot be in the past');
  //  return;
 // }
 // if (votingStartDate < now && votingStartDate.toDateString() !== now.toDateString()) {
 //   alert('Voting Start Date cannot be in the past');
//    return;
 // }
 // if (votingEndDate < now && votingEndDate.toDateString() !== now.toDateString()) {
 //   alert('Voting End Date cannot be in the past');
 //   return;
//  }
// dari taman
  if (preElectionEndDate <= preElectionStartDate) {
    alert('Candidacy End Date must be after Candidacy Start Date');
    return;
  }
  if (votingStartDate <= preElectionEndDate) {
    alert('Voting Start Date must be after Candidacy End Date');
    return;
  }
  if (votingEndDate <= votingStartDate) {
    alert('Voting End Date must be after Voting Start Date');
    return;
  }

  const electionConfigPayload = {
    id: electionConfigId.value,
    electionName: config.value.title,
    description: config.value.description,
    preElectionStart: toLocalISOString(config.value.preElectionStart),
    preElectionEnd: toLocalISOString(config.value.preElectionEnd),
    votingStart: toLocalISOString(config.value.votingStart),
    votingEnd: toLocalISOString(config.value.votingEnd),
    postElectionStart: toLocalISOString(config.value.postElectionStart),
    postElectionEnd: toLocalISOString(config.value.postElectionEnd),
    ballotPublished: false,
    resultsPublished: false,
  };

  try {
    isSaving.value = true;
    await electionService.saveConfig(electionConfigPayload);
    // Re-fetch to get the assigned ID if this was an insert
    const freshConfig = await electionService.getConfig();
    if (freshConfig?.id) electionConfigId.value = freshConfig.id;
    savedVotingStart.value = parseLocalDateTime(config.value.votingStart);

    Promise.resolve().then(() => window.dispatchEvent(new CustomEvent('ballotSetupChanged')));
    activityLogService.log(
      props.adminEmail!, 'admin', 'CONFIGURE_ELECTION',
      `Election settings saved: "${config.value.title}" — Candidacy: ${config.value.preElectionStart?.split('T')[0]}, Voting: ${config.value.votingStart?.split('T')[0]}`
    );

    // Format human-friendly date ranges
    const formatRangeDate = (dStr?: string) => {
      if (!dStr) return '';
      const parts = dStr.split('T')[0]?.split('-');
      if (parts && parts.length === 3) {
        const d = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      }
      return dStr.split('T')[0];
    };

    const preStart = formatRangeDate(config.value.preElectionStart);
    const preEnd = formatRangeDate(config.value.preElectionEnd);
    const voteStart = formatRangeDate(config.value.votingStart);
    const voteEnd = formatRangeDate(config.value.votingEnd);

    const candidacyDates = preStart && preEnd ? `${preStart} to ${preEnd}` : 'To be announced';
    const votingDates = voteStart && voteEnd ? `${voteStart} to ${voteEnd}` : 'To be announced';
    const notifTitle = `Election Scheduled: ${config.value.title}`;
    const notifMessage = `The CeSA election "${config.value.title}" has been configured. Filing of Candidacy runs from ${candidacyDates}. Official Voting will open from ${votingDates}.`;

    // Broadcast in-app notification to all students and faculty
    notificationService.broadcastToAll(notifTitle, notifMessage, 'election_configured').catch(err => {
      console.error('Failed broadcasting election configured notification:', err);
    });

    // Broadcast official announcement email to ALL accounts (Admin, Sub-Admins, and Students)
    emailService.broadcastElectionAnnouncement(
      notifTitle,
      notifMessage,
      config.value.title,
      'Election Configured',
      `• Filing of Candidacy: ${candidacyDates}\n• Official Voting: ${votingDates}`,
      props.adminEmail
    ).then(res => {
      console.log(`[ElectionSetup] Broadcast announcement email sent to ${res.sent}/${res.total} accounts.`);
    }).catch(e => console.error('Failed broadcasting election announcement emails:', e));

    alert('Election settings saved successfully');
  } catch (error) {
    console.error('Failed to save election config:', error);
    alert('Failed to save election settings. Please try again.');
  } finally {
    isSaving.value = false;
  }
};

const handleForceCancel = async () => {
  if (isCancelling.value) return;
  isCancelling.value = true;
  try {
    // Clear Supabase tables related to the election
    await supabase.from('vote_choices').delete().neq('id', 0);
    await supabase.from('votes').delete().neq('id', 0);
    await supabase.from('candidates').delete().neq('id', '');
    await supabase.from('candidacy_applications').delete().neq('id', '');
    await supabase.from('party_members').delete().neq('id', 0);
    await supabase.from('parties').delete().neq('id', '');
    await supabase.from('teacher_recommendations').delete().neq('id', '');
    await supabase.from('election_config').delete().neq('id', 0);

    // Reset has_voted flag for all students
    await supabase.from('students').update({ has_voted: false, is_candidate: false }).eq('status', 'active');

    electionConfigId.value = undefined;
    savedVotingStart.value = undefined;
    config.value = {
      status: 'pre-election',
      preElectionStart: '',
      preElectionEnd: '',
      votingStart: '',
      votingEnd: '',
      postElectionStart: '',
      postElectionEnd: '',
      title: 'Student Council Election 2024',
      description: 'Annual student council election',
    };

    showCancelDialog.value = false;
    window.dispatchEvent(new Event('ballotSetupChanged'));
    window.dispatchEvent(new Event('voteSubmitted'));
    window.dispatchEvent(new Event('studentsUpdated'));
    window.dispatchEvent(new Event('candidatesUpdated'));
    activityLogService.log(
      props.adminEmail!, 'admin', 'CANCEL_ELECTION',
      `Force cancelled the active election and reset all election data`
    );
    alert('Election has been cancelled and reset successfully');
  } catch (error) {
    console.error('Failed to cancel election:', error);
    alert('Failed to cancel election. Please try again.');
  } finally {
    isCancelling.value = false;
  }
};

const getPhaseDescription = (phase: ElectionPhase) => {
  switch (phase) {
    case 'pre-election': return 'Setup phase - students can apply as candidates';
    case 'voting': return 'Active voting process - students can cast their votes';
    case 'post-election': return 'Election complete - results are published';
  }
};
</script>

<template>
  <div class="p-3 sm:p-6 lg:p-8">
    <div class="w-full max-w-7xl mx-auto space-y-4">

      <!-- View-only banner for Principal -->
      <div v-if="isPrincipal" class="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-3">
        <Info class="w-5 h-5 text-amber-700 flex-shrink-0" />
        <div>
          <p class="text-amber-900 font-bold text-sm">View-Only Access</p>
          <p class="text-amber-800 text-xs sm:text-sm">You can view election settings but cannot make changes. Contact CeSA Admin to modify settings.</p>
        </div>
      </div>

      <!-- Locked Banner for Admin when Voting has started -->
      <div v-else-if="isSetupLocked" class="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-center gap-3" style="background-color: #fef2f2 !important; border-color: #fecaca !important;">
        <Lock class="w-5 h-5 text-red-600 flex-shrink-0" style="color: #dc2626 !important;" />
        <div>
          <p class="text-red-900 font-bold text-sm" style="color: #7f1d1d !important;">Setup Locked</p>
          <p class="text-red-700 text-xs sm:text-sm" style="color: #b91c1c !important;">The election timeline and dates cannot be edited because the Voting phase has already started.</p>
        </div>
      </div>

      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        
        <!-- Unified Executive Header with Tab Segmented Control & Header Save -->
        <div class="px-5 sm:px-6 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/60">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-xl bg-blue-50 text-[#003399] flex items-center justify-center flex-shrink-0 border border-blue-100">
              <Settings class="w-4 h-4 text-[#003399]" />
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <h1 class="text-slate-900 text-base sm:text-lg font-bold leading-tight">Election Setup &amp; Timeline</h1>
                <span 
                  class="px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wide uppercase transition-colors"
                  :class="currentTab === 'setup' ? 'bg-blue-100 text-[#003399]' : 'bg-emerald-100 text-emerald-800'"
                >
                  {{ currentTab === 'setup' ? 'Configuration' : 'Milestones & Controls' }}
                </span>
              </div>
              <p class="text-slate-500 text-xs mt-0.5">Configure candidacy timeline, voting hours, and election parameters</p>
            </div>
          </div>

          <div class="flex items-center gap-2 self-start sm:self-auto">
            <!-- Distinct Segmented Tab Controls -->
            <div class="bg-slate-200/90 p-1 rounded-xl flex items-center gap-1 border border-slate-300/70 shadow-xs">
              <button 
                type="button"
                @click="currentTab = 'setup'"
                class="px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 cursor-pointer select-none"
                :class="currentTab === 'setup'
                  ? 'bg-[#003399] text-white shadow'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-300/40 bg-transparent'"
                :style="currentTab === 'setup' ? 'background-color: #003399 !important; color: #ffffff !important;' : ''"
              >
                <Settings class="w-3.5 h-3.5" :style="currentTab === 'setup' ? 'color: #ffffff !important;' : 'color: #64748b;'" />
                <span>Configuration</span>
              </button>

              <button 
                v-if="!isPrincipal"
                type="button"
                @click="currentTab = 'settings'"
                class="px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 cursor-pointer select-none"
                :class="currentTab === 'settings'
                  ? 'bg-[#003399] text-white shadow'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-300/40 bg-transparent'"
                :style="currentTab === 'settings' ? 'background-color: #003399 !important; color: #ffffff !important;' : ''"
              >
                <CalendarIcon class="w-3.5 h-3.5" :style="currentTab === 'settings' ? 'color: #ffffff !important;' : 'color: #64748b;'" />
                <span>Timeline &amp; Controls</span>
              </button>
            </div>

            <Button
              v-if="!isFormDisabled && currentTab === 'setup'"
              @click="handleSave"
              :disabled="isSaving"
              class="hidden sm:inline-flex items-center gap-1.5 px-4 bg-[#003399] hover:bg-[#002266] text-white h-9 rounded-xl font-bold shadow-xs hover:shadow-sm disabled:opacity-60 transition-all text-xs cursor-pointer"
            >
              <Save class="w-3.5 h-3.5" />
              <span>{{ isSaving ? 'Saving…' : 'Save' }}</span>
            </Button>
          </div>
        </div>

        <!-- Tab 1: Configuration Form -->
        <div v-show="currentTab === 'setup'" class="p-5 sm:p-6 space-y-4">
            
            <!-- Section 1: Election Title -->
            <div class="max-w-2xl space-y-1.5">
              <Label class="text-slate-700 font-semibold text-xs sm:text-sm">Election Title</Label>
              <Input
                v-model="config.title"
                class="bg-white border border-slate-300 text-slate-900 h-10 focus:ring-2 focus:ring-[#003399]/15 focus:border-[#003399] rounded-xl shadow-2xs transition-all text-sm"
                :placeholder="`Enter election title (e.g. Student Council Election ${getAcademicYear()})`"
                :disabled="isFormDisabled"
              />
              <p class="text-slate-400 text-xs">Official title displayed on student and voting portals</p>
            </div>

            <!-- Section 2: Candidacy Period -->
            <div class="border-t border-slate-100 pt-4 space-y-2.5">
              <div>
                <h3 class="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <span class="w-2 h-2 rounded-full bg-[#003399]"></span>
                  Candidacy Filing Period
                </h3>
                <p class="text-xs text-slate-500 mt-0.5">Students can file candidacy applications within this time window</p>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div class="space-y-1.5">
                  <Label class="text-slate-700 font-medium text-xs sm:text-sm">Start Date &amp; Time</Label>
                  <DateTimePicker
                    v-model="config.preElectionStart"
                    :disabled="isFormDisabled"
                    :disablePastDates="false"
                  />
                </div>

                <div class="space-y-1.5">
                  <Label class="text-slate-700 font-medium text-xs sm:text-sm">End Date &amp; Time</Label>
                  <DateTimePicker
                    v-model="config.preElectionEnd"
                    :disabled="isFormDisabled"
                    :disablePastDates="false"
                    :minDate="config.preElectionStart"
                    :excludeMinDate="false"
                  />
                </div>
              </div>
            </div>

            <!-- Section 3: Voting Process Schedule -->
            <div class="border-t border-slate-100 pt-4 space-y-2.5">
              <div>
                <h3 class="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <span class="w-2 h-2 rounded-full bg-emerald-600"></span>
                  Voting Process Schedule
                </h3>
                <p class="text-xs text-slate-500 mt-0.5">Single-day voting session and operating hours</p>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div class="space-y-1.5">
                  <Label class="text-slate-700 font-medium text-xs sm:text-sm">Election Date</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        class="w-full justify-start text-left h-10 bg-white border border-slate-300 hover:border-slate-400 focus:ring-2 focus:ring-[#003399]/15 focus:border-[#003399] rounded-xl flex items-center shadow-2xs transition-all text-xs sm:text-sm px-3"
                        :disabled="isFormDisabled"
                      >
                        <CalendarIcon class="mr-2 h-4 w-4 flex-shrink-0 text-[#003399]" />
                        <span v-if="config.votingStart" class="text-slate-900 font-medium truncate">
                          {{ new Date(config.votingStart).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) }}
                        </span>
                        <span v-else class="text-slate-400 truncate">Pick voting date</span>
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent class="w-auto p-0 border border-slate-200 shadow-xl rounded-xl overflow-hidden" align="start">
                      <Calendar
                        mode="single"
                        :selected="parseToDateValue(config.votingStart)"
                        @update:modelValue="(date: any) => {
                          if (date) {
                            const d = date as DateValue;
                            const year = d.year;
                            const month = String(d.month).padStart(2, '0');
                            const day = String(d.day).padStart(2, '0');
                            const selectedDate = `${year}-${month}-${day}`;
                            
                            const startTime = config.votingStart ? extractTime(config.votingStart) : '08:00';
                            const endTime = config.votingEnd ? extractTime(config.votingEnd) : '17:00';
                            
                            const votingStart = `${selectedDate}T${startTime}`;
                            const votingEnd = `${selectedDate}T${endTime}`;
                            
                            const endDate = parseLocalDateTime(votingEnd);
                            if (!endDate) return;
                            
                            const postElectionStartDate = new Date(endDate);
                            postElectionStartDate.setSeconds(postElectionStartDate.getSeconds() + 1);
                            
                            const postElectionEndDate = new Date(postElectionStartDate);
                            postElectionEndDate.setDate(postElectionEndDate.getDate() + 30);
                            
                            config.votingStart = votingStart;
                            config.votingEnd = votingEnd;
                            config.postElectionStart = formatDateTimeLocal(postElectionStartDate);
                            config.postElectionEnd = formatDateTimeLocal(postElectionEndDate);
                          }
                        }"
                        :is-date-disabled="(date: any) => {
                          const d = date as DateValue;
                          if (config.preElectionStart && config.preElectionEnd) {
                            const candidacyEnd = parseToDateValue(config.preElectionEnd);
                            if (candidacyEnd && d.compare(candidacyEnd) <= 0) {
                              return true;
                            }
                          }
                          return false;
                        }"
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                  <p class="text-slate-400 text-[11px]">Ballots open to registered students</p>
                </div>

                <div class="space-y-1.5">
                  <Label class="text-slate-700 font-medium text-xs sm:text-sm">Start Time</Label>
                  <TimePicker
                    :modelValue="extractTime(config.votingStart)"
                    @update:modelValue="(time) => {
                      if (time) {
                        const dateStr = config.votingStart ? extractDate(config.votingStart) : new Date().toISOString().split('T')[0];
                        config.votingStart = `${dateStr}T${time}`;
                      }
                    }"
                    :disabled="isFormDisabled || !config.votingStart"
                    placeholder="Select start time"
                  />
                  <p class="text-slate-400 text-[11px]">Voting opens</p>
                </div>

                <div class="space-y-1.5">
                  <Label class="text-slate-700 font-medium text-xs sm:text-sm">End Time</Label>
                  <TimePicker
                    :modelValue="extractTime(config.votingEnd)"
                    @update:modelValue="(time) => {
                      if (time && config.votingStart) {
                        const dateStr = extractDate(config.votingStart);
                        const votingEnd = `${dateStr}T${time}`;
                        
                        const endDate = parseLocalDateTime(votingEnd);
                        if (!endDate) return;
                        
                        const postElectionStartDate = new Date(endDate);
                        postElectionStartDate.setSeconds(postElectionStartDate.getSeconds() + 1);
                        
                        const postElectionEndDate = new Date(postElectionStartDate);
                        postElectionEndDate.setDate(postElectionEndDate.getDate() + 30);
                        
                        config.votingEnd = votingEnd;
                        config.postElectionStart = formatDateTimeLocal(postElectionStartDate);
                        config.postElectionEnd = formatDateTimeLocal(postElectionEndDate);
                      }
                    }"
                    :disabled="isFormDisabled || !config.votingStart"
                    placeholder="Select end time"
                  />
                  <p class="text-slate-400 text-[11px]">Voting closes</p>
                </div>
              </div>
            </div>

            <!-- Save Action -->
            <div v-if="!isFormDisabled" class="border-t border-slate-100 pt-4 flex justify-end">
              <Button
                @click="handleSave"
                :disabled="isSaving"
                class="w-auto px-8 bg-[#003399] hover:bg-[#002266] text-white h-10 rounded-xl font-bold shadow hover:shadow-md disabled:opacity-60 disabled:cursor-not-allowed transition-all text-sm cursor-pointer"
                style="background-color: #003399 !important; color: #ffffff !important;"
              >
                {{ isSaving ? 'Saving…' : 'Save Settings' }}
              </Button>
            </div>
          </div>

          <!-- Tab 2: Timeline & Controls -->
          <div v-show="currentTab === 'settings'" class="p-5 sm:p-6 space-y-4">
            
            <!-- Header & Description -->
            <div>
              <h3 class="text-sm font-bold text-slate-900 flex items-center gap-2">
                <CalendarIcon class="w-4 h-4 text-[#003399]" />
                Election Timeline Overview
              </h3>
              <p class="text-xs text-slate-500 mt-0.5">Chronological phases governing system state, voter eligibility, and ballot availability</p>
            </div>

            <!-- 3-Column Milestone Roadmap Grid -->
            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
              
              <!-- Phase 1: Filing of Candidacy -->
              <div class="border border-slate-200 rounded-xl bg-slate-50/50 p-4 hover:bg-slate-50 transition-colors flex flex-col justify-between space-y-3">
                <div>
                  <div class="flex items-center justify-between gap-2 mb-1">
                    <div class="flex items-center gap-2 min-w-0">
                      <span class="w-2.5 h-2.5 rounded-full bg-[#003399] flex-shrink-0"></span>
                      <span class="text-xs font-bold text-slate-900 truncate">1. Candidacy Filing</span>
                    </div>
                    <span class="text-[10px] bg-blue-50 text-[#003399] border border-blue-200 px-2 py-0.5 rounded-full font-semibold flex-shrink-0">Pre-Election</span>
                  </div>
                  <p class="text-[11px] text-slate-500">Student Application Window</p>
                </div>

                <div v-if="config.preElectionStart && config.preElectionEnd" class="space-y-1.5 text-xs">
                  <div class="bg-white rounded-lg p-2 border border-slate-200/80 flex items-center justify-between">
                    <span class="text-slate-500 font-medium text-[11px]">Start</span>
                    <span class="text-slate-900 font-mono font-medium text-xs">
                      {{ parseLocalDateTime(config.preElectionStart)?.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }) }}
                    </span>
                  </div>
                  <div class="bg-white rounded-lg p-2 border border-slate-200/80 flex items-center justify-between">
                    <span class="text-slate-500 font-medium text-[11px]">End</span>
                    <span class="text-slate-900 font-mono font-medium text-xs">
                      {{ parseLocalDateTime(config.preElectionEnd)?.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }) }}
                    </span>
                  </div>
                </div>
                <p v-else class="text-xs text-slate-400 italic py-3 text-center bg-white rounded-lg border border-slate-200/60">Not configured</p>
              </div>

              <!-- Phase 2: Voting Process -->
              <div class="border border-slate-200 rounded-xl bg-slate-50/50 p-4 hover:bg-slate-50 transition-colors flex flex-col justify-between space-y-3">
                <div>
                  <div class="flex items-center justify-between gap-2 mb-1">
                    <div class="flex items-center gap-2 min-w-0">
                      <span class="w-2.5 h-2.5 rounded-full bg-emerald-600 flex-shrink-0"></span>
                      <span class="text-xs font-bold text-slate-900 truncate">2. Voting Process</span>
                    </div>
                    <span class="text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full font-semibold flex-shrink-0">Election Day</span>
                  </div>
                  <p class="text-[11px] text-slate-500">Ballots Cast by Registered Students</p>
                </div>

                <div v-if="config.votingStart && config.votingEnd" class="space-y-1.5 text-xs">
                  <div class="bg-white rounded-lg p-2 border border-slate-200/80 flex items-center justify-between">
                    <span class="text-slate-500 font-medium text-[11px]">Date</span>
                    <span class="text-slate-900 font-medium text-xs">
                      {{ parseLocalDateTime(config.votingStart)?.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) }}
                    </span>
                  </div>
                  <div class="bg-white rounded-lg p-2 border border-slate-200/80 flex items-center justify-between">
                    <span class="text-slate-500 font-medium text-[11px]">Time</span>
                    <span class="text-slate-900 font-mono font-medium text-xs">
                      {{ parseLocalDateTime(config.votingStart)?.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }) }} – {{ parseLocalDateTime(config.votingEnd)?.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }) }}
                    </span>
                  </div>
                </div>
                <p v-else class="text-xs text-slate-400 italic py-3 text-center bg-white rounded-lg border border-slate-200/60">Not configured</p>
              </div>

              <!-- Phase 3: Result Display -->
              <div class="border border-slate-200 rounded-xl bg-slate-50/50 p-4 hover:bg-slate-50 transition-colors flex flex-col justify-between space-y-3">
                <div>
                  <div class="flex items-center justify-between gap-2 mb-1">
                    <div class="flex items-center gap-2 min-w-0">
                      <span class="w-2.5 h-2.5 rounded-full bg-purple-600 flex-shrink-0"></span>
                      <span class="text-xs font-bold text-slate-900 truncate">3. Result Display</span>
                    </div>
                    <span class="text-[10px] bg-purple-50 text-purple-700 border border-purple-200 px-2 py-0.5 rounded-full font-semibold flex-shrink-0">Post-Election</span>
                  </div>
                  <p class="text-[11px] text-slate-500">Official Outcome &amp; 30-Day Archive</p>
                </div>

                <div v-if="config.postElectionStart && config.postElectionEnd" class="space-y-1.5 text-xs">
                  <div class="bg-white rounded-lg p-2 border border-slate-200/80 flex items-center justify-between">
                    <span class="text-slate-500 font-medium text-[11px]">Start</span>
                    <span class="text-slate-900 font-mono font-medium text-xs">
                      {{ new Date(config.postElectionStart).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }) }}
                    </span>
                  </div>
                  <div class="bg-white rounded-lg p-2 border border-slate-200/80 flex items-center justify-between">
                    <span class="text-slate-500 font-medium text-[11px]">End</span>
                    <span class="text-slate-900 font-mono font-medium text-xs">
                      {{ new Date(config.postElectionEnd).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }) }}
                    </span>
                  </div>
                </div>
                <p v-else class="text-xs text-slate-400 italic py-3 text-center bg-white rounded-lg border border-slate-200/60">Not configured</p>
              </div>

            </div>

            <!-- Summary Callout -->
            <div class="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2.5" style="background-color: #fffbeb !important; border-color: #fde68a !important;">
              <Info class="w-4 h-4 text-amber-700 flex-shrink-0" style="color: #b45309 !important;" />
              <p class="text-xs text-amber-900 leading-normal" style="color: #78350f !important;">
                The election automatically progresses across 3 phases: <strong>Filing of Candidacy</strong> (applications), <strong>Voting Day</strong> (single day vote), and <strong>Post-Election</strong> (30-day results archiving).
              </p>
            </div>

            <!-- Danger Zone: Emergency Actions (Prominent high-visibility warning bar) -->
            <div class="border-t border-slate-100 pt-3.5">
              <div 
                class="p-4 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between gap-4"
                style="background-color: #fef2f2 !important; border-color: #fecaca !important;"
              >
                <div class="flex items-center gap-3 min-w-0 flex-1">
                  <div 
                    class="w-9 h-9 bg-red-100 border border-red-200 rounded-lg flex items-center justify-center flex-shrink-0 text-red-600"
                    style="background-color: #fee2e2 !important; border-color: #fecaca !important; color: #dc2626 !important;"
                  >
                    <AlertTriangle class="w-4.5 h-4.5 text-red-600" style="color: #dc2626 !important;" />
                  </div>
                  <div class="min-w-0">
                    <h4 class="text-xs sm:text-sm font-bold text-red-900" style="color: #7f1d1d !important;">Emergency Actions</h4>
                    <p class="text-[11px] sm:text-xs text-red-700 leading-snug" style="color: #b91c1c !important;">
                      Purges candidate applications, resets votes, and clears timeline parameters. Reserved strictly for critical campus incidents.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  @click="showCancelDialog = true"
                  :disabled="isCancelling"
                  class="flex-shrink-0 bg-red-600 hover:bg-red-700 active:bg-red-800 text-white font-bold text-xs sm:text-sm h-10 px-4 sm:px-5 rounded-xl shadow transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
                  style="background-color: #dc2626 !important; color: #ffffff !important;"
                >
                  <AlertTriangle class="w-4 h-4 text-white" style="color: #ffffff !important;" />
                  <span>Force Cancel Election</span>
                </button>
              </div>
            </div>
          </div>

        </div>
      </div>

    <!-- Emergency Cancellation Confirmation Dialog -->
    <BaseModal v-model:open="showCancelDialog" maxWidth="md" :preventClose="isCancelling">
      <!-- Header -->
      <div 
        class="px-6 pt-6 pb-4 bg-red-50 border-b border-red-100 rounded-t-2xl relative"
        style="background-color: #fef2f2 !important; border-color: #fee2e2 !important;"
      >
        <div class="flex items-center gap-3">
          <div 
            class="w-10 h-10 bg-red-100 rounded-xl flex items-center justify-center border border-red-200 flex-shrink-0"
            style="background-color: #fee2e2 !important; border-color: #fecaca !important;"
          >
            <AlertTriangle class="w-5 h-5 text-red-600" style="color: #dc2626 !important;" />
          </div>
          <div>
            <h2 class="text-lg font-bold text-red-900" style="color: #7f1d1d !important;">Confirm Election Cancellation</h2>
            <p class="text-red-700 text-xs mt-0.5" style="color: #b91c1c !important;">This action is permanent and cannot be undone.</p>
          </div>
        </div>
        <button @click="showCancelDialog = false" class="absolute right-4 top-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer">
          <X class="w-4 h-4" />
        </button>
      </div>

      <!-- Body -->
      <div class="px-6 py-5 space-y-4">
        <div 
          class="p-3.5 bg-red-50/50 border border-red-200 rounded-xl"
          style="background-color: #fef2f2 !important; border-color: #fecaca !important;"
        >
          <p class="text-xs font-bold text-red-800 mb-2" style="color: #991b1b !important;">Warning: Proceeding will immediately:</p>
          <ul class="text-xs text-slate-700 space-y-1.5 ml-1">
            <li class="flex items-start gap-2"><span class="text-red-500 font-bold" style="color: #ef4444 !important;">•</span> Delete all candidate applications</li>
            <li class="flex items-start gap-2"><span class="text-red-500 font-bold" style="color: #ef4444 !important;">•</span> Clear all cast votes</li>
            <li class="flex items-start gap-2"><span class="text-red-500 font-bold" style="color: #ef4444 !important;">•</span> Reset election configuration &amp; timeline</li>
          </ul>
        </div>
        <p class="text-xs text-slate-600">Are you absolutely sure you want to cancel the election?</p>
      </div>

      <!-- Footer -->
      <div class="px-6 py-4 bg-slate-50 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 rounded-b-2xl">
        <button
          type="button"
          @click="showCancelDialog = false"
          class="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
        >
          Go Back
        </button>
        <button
          type="button"
          @click="handleForceCancel"
          :disabled="isCancelling"
          class="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-bold shadow disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer"
          style="background-color: #dc2626 !important; color: #ffffff !important;"
        >
          {{ isCancelling ? 'Cancelling…' : 'Yes, Force Cancel Election' }}
        </button>
      </div>
    </BaseModal>
  </div>
</template>
