<script setup lang="ts">
import { ref, onMounted, computed, onUnmounted } from 'vue';
import { Settings, Calendar as CalendarIcon, Info, AlertTriangle, Clock, X, Lock } from 'lucide-vue-next';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { Card } from './ui/card';
import DateTimePicker from './ui/date-time-picker.vue';
import { Calendar } from './ui/calendar';
import TimePicker from './ui/time-picker.vue';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { type DateValue, CalendarDate, today, getLocalTimeZone } from '@internationalized/date';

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

    // Broadcast in-app notification to all students and faculty
    const candidacyDates = `${config.value.preElectionStart?.split('T')[0] || ''} to ${config.value.preElectionEnd?.split('T')[0] || ''}`;
    const votingDates = `${config.value.votingStart?.split('T')[0] || ''} to ${config.value.votingEnd?.split('T')[0] || ''}`;
    const notifTitle = `Election Scheduled: ${config.value.title}`;
    const notifMessage = `The CeSA election "${config.value.title}" has been configured. Filing of Candidacy runs from ${candidacyDates}. Voting will open on ${votingDates}.`;

    notificationService.broadcastToAll(notifTitle, notifMessage, 'election_configured').catch(err => {
      console.error('Failed broadcasting election configured notification:', err);
    });

    // Send announcement email to admin
    if (props.adminEmail) {
      emailService.sendElectionAnnouncement(
        props.adminEmail,
        notifTitle,
        notifMessage,
        config.value.title,
        'Election Configured',
        `Candidacy Filing: ${candidacyDates}\nVoting Period: ${votingDates}`
      ).catch(e => console.error('Failed sending admin announcement email:', e));
    }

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
  <div class="p-2 sm:p-8">

    <Card class="bg-white border-2 border-[#003399]/20 p-3 sm:p-8 shadow-xl rounded-2xl w-full">

      <div v-if="isPrincipal" class="mb-4 p-3 bg-orange-50 rounded-xl">
        <div class="flex items-center gap-3">
          <Info class="w-5 h-5 text-orange-600 flex-shrink-0" />
          <div>
            <p class="text-orange-900 font-semibold">View-Only Access</p>
            <p class="text-orange-700 text-sm">You can view election settings but cannot make changes. Contact CeSA Admin to modify settings.</p>
          </div>
        </div>
      </div>

      <!-- Locked Banner for Admin when Voting has started -->
      <div v-else-if="isSetupLocked" class="mb-4 p-3 bg-red-50 rounded-xl">
        <div class="flex items-center gap-3">
          <Lock class="w-5 h-5 text-red-600 flex-shrink-0" />
          <div>
            <p class="text-red-900 font-semibold">Setup Locked</p>
            <p class="text-red-700 text-sm">The election timeline and dates cannot be edited because the Voting phase has already started.</p>
          </div>
        </div>
      </div>

      <Tabs v-model="currentTab" class="w-full">
        <div class="border-b-2 border-[#66CCFF] bg-gradient-to-r from-[#003399] to-[#0044CC] rounded-t-xl">
          <div class="px-4 sm:px-6 pt-4 sm:pt-6 pb-3 sm:pb-4">
            <TabsList class="bg-transparent p-0 h-auto rounded-xl">
              <TabsTrigger 
                value="setup" 
                class="px-3 sm:px-6 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm data-[state=active]:bg-white/20 data-[state=active]:border-2 data-[state=active]:border-[#FFCC33] data-[state=active]:text-white text-white/60 font-semibold transition-all"
              >
                Election Setup
              </TabsTrigger>
              <TabsTrigger 
                v-if="!isPrincipal"
                value="settings" 
                class="px-3 sm:px-6 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm data-[state=active]:bg-white/20 data-[state=active]:border-2 data-[state=active]:border-[#FFCC33] data-[state=active]:text-white text-white/60 font-semibold transition-all"
              >
                Settings
              </TabsTrigger>
            </TabsList>
          </div>
        </div>

        <div class="p-4 sm:p-8">
          <TabsContent value="setup" class="mt-0">
            <Card class="bg-white p-3 sm:p-8 rounded-xl">
              <div class="mb-3 sm:mb-6">
                <div class="flex items-center gap-3 mb-2">
                  <div class="w-9 h-9 sm:w-12 sm:h-12 flex-shrink-0 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-xl flex items-center justify-center shadow-lg">
                    <Settings class="w-4 h-4 sm:w-6 sm:h-6 text-white" />
                  </div>
                  <div class="min-w-0">
                    <h2 class="text-[#003399] text-lg sm:text-2xl font-bold leading-tight">Election Configuration</h2>
                    <p class="text-gray-500 text-xs sm:text-base leading-snug">Configure the election status and timeline</p>
                  </div>
                </div>
                <div class="h-0.5 bg-gradient-to-r from-[#003399] via-[#66CCFF] to-[#FFCC33] rounded-full mt-3"></div>
              </div>

              <div class="space-y-4 sm:space-y-6">
                <div class="space-y-1.5 sm:space-y-3">
                  <Label class="text-[#003399] font-semibold uppercase text-xs sm:text-sm tracking-wide">Set Election Title</Label>
                  <Input
                    v-model="config.title"
                    class="bg-white border-2 border-[#66CCFF] text-gray-900 h-10 sm:h-12 focus:ring-4 focus:ring-[#66CCFF]/30 focus:border-[#003399] rounded-lg"
                    placeholder="Enter election title"
                    :disabled="isFormDisabled"
                  />
                  <p class="text-gray-500 text-xs sm:text-sm">The main title for this election</p>
                </div>

                <div class="space-y-4 sm:space-y-6 pt-2 sm:pt-4">
                  <div class="space-y-1.5 sm:space-y-3">
                    <Label class="text-[#003399] font-semibold uppercase text-sm tracking-wide">Candidacy Start Date & Time</Label>
                    <DateTimePicker
                      v-model="config.preElectionStart"
                      :disabled="isFormDisabled"
                      :disablePastDates="false"
                    />
                  </div>

                  <div class="space-y-1.5 sm:space-y-3">
                    <Label class="text-[#003399] font-semibold uppercase text-sm tracking-wide">Candidacy End Date & Time</Label>
                    <DateTimePicker
                      v-model="config.preElectionEnd"
                      :disabled="isFormDisabled"
                      :disablePastDates="false"
                      :minDate="config.preElectionStart"
                      :excludeMinDate="false"
                    />
                  </div>
                </div>

                <div class="space-y-4 sm:space-y-6 pt-2 sm:pt-4">
                  <div class="space-y-1.5 sm:space-y-3">
                    <Label class="text-[#003399] font-semibold uppercase text-xs sm:text-sm tracking-wide">Voting Date</Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          class="w-full justify-start text-left h-12 bg-white border-2 border-[#66CCFF] hover:border-[#003399] focus:ring-4 focus:ring-[#66CCFF]/30 rounded-lg flex items-center"
                          :disabled="isFormDisabled"
                        >
                          <CalendarIcon class="mr-2 h-5 w-5 flex-shrink-0 text-[#003399]" />
                          <span v-if="config.votingStart" class="text-gray-900 font-medium truncate">
                            {{ new Date(config.votingStart).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) }}
                          </span>
                          <span v-else class="text-gray-500 truncate">Pick voting date</span>
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent class="w-auto p-0 border-2 border-[#66CCFF]" align="start">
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
                    <p class="text-gray-500 text-sm">Select the date when voting will take place</p>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div class="space-y-3">
                      <Label class="text-[#003399] font-semibold uppercase text-sm tracking-wide">Start Time</Label>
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
                    </div>

                    <div class="space-y-3">
                      <Label class="text-[#003399] font-semibold uppercase text-sm tracking-wide">End Time</Label>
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
                    </div>
                  </div>


                </div>

                <div v-if="!isFormDisabled" class="pt-6">
                  <Button
                    @click="handleSave"
                    :disabled="isSaving"
                    class="w-full bg-gradient-to-r from-[#003399] to-[#0044CC] hover:from-[#002266] hover:to-[#003399] text-white h-12 rounded-lg font-bold shadow-lg disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {{ isSaving ? 'Saving…' : 'Save Settings' }}
                  </Button>
                </div>
              </div>
            </Card>
          </TabsContent>

          <TabsContent value="settings" class="mt-0">
            <Card class="bg-transparent p-4 sm:p-6 rounded-xl border-none shadow-none">
              <div class="mb-4 sm:mb-6">
                <div class="flex items-center gap-3 mb-2">
                  <div class="w-9 h-9 sm:w-12 sm:h-12 flex-shrink-0 bg-gradient-to-br from-[#003399] to-[#0044CC] rounded-xl flex items-center justify-center shadow-lg">
                    <Settings class="w-4 h-4 sm:w-6 sm:h-6 text-white" />
                  </div>
                  <div class="min-w-0">
                    <h2 class="text-[#003399] text-lg sm:text-2xl font-bold leading-tight">Election Settings &amp; Management</h2>
                    <p class="text-gray-500 text-xs sm:text-base leading-snug">View timeline overview and configure advanced settings</p>
                  </div>
                </div>
                <div class="h-0.5 bg-gradient-to-r from-[#003399] via-[#66CCFF] to-[#FFCC33] rounded-full mt-3"></div>
              </div>

              <div class="space-y-3 sm:space-y-6">
                <!-- Timeline Overview -->
                <div class="p-3 sm:p-6 bg-white rounded-xl">
                  <h3 class="text-[#003399] font-bold mb-2 sm:mb-4 flex items-center gap-2 text-sm sm:text-base">
                    <CalendarIcon class="w-5 h-5" />
                    Election Timeline Overview
                  </h3>
                  <div class="relative border-l-2 border-[#003399]/20 ml-3 sm:ml-4 pl-5 sm:pl-6 space-y-6 mt-4">
                    <!-- Pre-Election Period -->
                    <div class="relative group">
                      <div class="absolute -left-[33px] sm:-left-[37px] top-1.5 w-4 h-4 rounded-full bg-[#003399] border-4 border-white shadow-sm group-hover:scale-125 transition-transform"></div>
                      <div class="border border-[#66CCFF]/40 rounded-xl bg-[#F8FBFF] hover:bg-[#F0F8FF] shadow-sm p-4 sm:p-5 transition-colors">
                        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                          <h4 class="text-[#003399] font-bold text-sm sm:text-base tracking-wide flex items-center gap-2">
                            Filing of Candidacy
                          </h4>
                          <span class="text-xs sm:text-sm bg-blue-50 text-[#003399] px-3 py-1 rounded-full font-semibold border border-blue-100">Candidacy Applications</span>
                        </div>
                        <div v-if="config.preElectionStart && config.preElectionEnd" class="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
                          <div class="bg-white rounded-lg p-2.5 sm:p-3 flex items-center justify-between border border-[#66CCFF]/30">
                            <span class="text-gray-500 font-semibold uppercase text-xs sm:text-sm tracking-wide">Start</span>
                            <span class="text-gray-900 font-medium text-xs sm:text-sm text-right">
                              {{ parseLocalDateTime(config.preElectionStart)?.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }) }}
                            </span>
                          </div>
                          <div class="bg-white rounded-lg p-2.5 sm:p-3 flex items-center justify-between border border-[#66CCFF]/30">
                            <span class="text-gray-500 font-semibold uppercase text-xs sm:text-sm tracking-wide">End</span>
                            <span class="text-gray-900 font-medium text-xs sm:text-sm text-right">
                              {{ parseLocalDateTime(config.preElectionEnd)?.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }) }}
                            </span>
                          </div>
                        </div>
                        <p v-else class="text-gray-400 text-sm italic py-2 bg-white rounded-lg text-center border border-[#66CCFF]/30">Not configured yet</p>
                      </div>
                    </div>

                    <!-- Voting Process -->
                    <div class="relative group">
                      <div class="absolute -left-[33px] sm:-left-[37px] top-1.5 w-4 h-4 rounded-full bg-emerald-500 border-4 border-white shadow-sm group-hover:scale-125 transition-transform"></div>
                      <div class="border border-emerald-300/60 rounded-xl bg-emerald-50/30 hover:bg-emerald-50/60 shadow-sm p-4 sm:p-5 transition-colors">
                        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                          <h4 class="text-emerald-700 font-bold text-sm sm:text-base tracking-wide flex items-center gap-2">
                            Voting Process
                          </h4>
                          <span class="text-xs sm:text-sm bg-emerald-50 text-emerald-700 px-3 py-1 rounded-full font-semibold border border-emerald-100">Election Day (1 Day)</span>
                        </div>
                        <div v-if="config.votingStart && config.votingEnd" class="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
                          <div class="bg-white rounded-lg p-2.5 sm:p-3 flex items-center justify-between border border-emerald-200">
                            <span class="text-gray-500 font-semibold uppercase text-xs sm:text-sm tracking-wide">Date</span>
                            <span class="text-gray-900 font-medium text-xs sm:text-sm text-right">
                              {{ parseLocalDateTime(config.votingStart)?.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) }}
                            </span>
                          </div>
                          <div class="bg-white rounded-lg p-2.5 sm:p-3 flex items-center justify-between border border-emerald-200">
                            <span class="text-gray-500 font-semibold uppercase text-xs sm:text-sm tracking-wide">Time</span>
                            <span class="text-gray-900 font-medium text-xs sm:text-sm text-right">
                              {{ parseLocalDateTime(config.votingStart)?.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }) }} - {{ parseLocalDateTime(config.votingEnd)?.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }) }}
                            </span>
                          </div>
                        </div>
                        <p v-else class="text-gray-400 text-sm italic py-2 bg-white rounded-lg text-center border border-emerald-200">Not configured yet</p>
                      </div>
                    </div>

                    <!-- Post-Election Period -->
                    <div class="relative group">
                      <div class="absolute -left-[33px] sm:-left-[37px] top-1.5 w-4 h-4 rounded-full bg-purple-600 border-4 border-white shadow-sm group-hover:scale-125 transition-transform"></div>
                      <div class="border border-purple-300/60 rounded-xl bg-purple-50/30 hover:bg-purple-50/60 shadow-sm p-4 sm:p-5 transition-colors">
                        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                          <h4 class="text-purple-700 font-bold text-sm sm:text-base tracking-wide flex items-center gap-2">
                            Result Display
                          </h4>
                          <span class="text-xs sm:text-sm bg-purple-50 text-purple-700 px-3 py-1 rounded-full font-semibold border border-purple-100">Results (30 Days)</span>
                        </div>
                        <div v-if="config.postElectionStart && config.postElectionEnd" class="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
                          <div class="bg-white rounded-lg p-2.5 sm:p-3 flex items-center justify-between border border-purple-200">
                            <span class="text-gray-500 font-semibold uppercase text-xs sm:text-sm tracking-wide">Start</span>
                            <span class="text-gray-900 font-medium text-xs sm:text-sm text-right">
                              {{ new Date(config.postElectionStart).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }) }}
                            </span>
                          </div>
                          <div class="bg-white rounded-lg p-2.5 sm:p-3 flex items-center justify-between border border-purple-200">
                            <span class="text-gray-500 font-semibold uppercase text-xs sm:text-sm tracking-wide">End</span>
                            <span class="text-gray-900 font-medium text-xs sm:text-sm text-right">
                              {{ new Date(config.postElectionEnd).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }) }}
                            </span>
                          </div>
                        </div>
                        <div v-else-if="config.postElectionStart" class="grid grid-cols-1 gap-2 sm:gap-3">
                           <div class="bg-white rounded-lg p-2.5 sm:p-3 flex items-center justify-between border border-purple-200">
                            <span class="text-gray-500 font-semibold uppercase text-xs sm:text-sm tracking-wide">Ongoing since</span>
                            <span class="text-gray-900 font-medium text-xs sm:text-sm text-right">
                              {{ new Date(config.postElectionStart).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }) }}
                            </span>
                          </div>
                        </div>
                        <p v-else class="text-gray-400 text-sm italic py-2 bg-white rounded-lg text-center border border-purple-200">Not configured yet</p>
                      </div>
                    </div>
                  </div>

                    <!-- Summary Box -->
                    <div class="mt-3 sm:mt-4 p-3 sm:p-4 bg-gradient-to-r from-yellow-50 to-amber-50 rounded-lg">
                      <div class="flex items-start gap-3">
                        <Info class="w-5 h-5 text-yellow-700 mt-0.5 flex-shrink-0" />
                        <div class="text-sm text-yellow-800">
                          <p class="font-semibold mb-1">Timeline Summary</p>
                          <p>
                            The election follows a 3-phase workflow: <strong>Filing of Candidacy</strong> (candidacy applications), 
                            <strong> Voting Day</strong> (single day voting period), and <strong>Post-Election</strong> (30-day results display). 
                          
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                <!-- Emergency Actions Section -->
                <div class="p-4 sm:p-6 bg-red-50 rounded-xl mt-4 sm:mt-6">
                  <div class="flex items-start gap-3 sm:gap-4 mb-4 sm:mb-6">
                    <div class="w-9 h-9 sm:w-12 sm:h-12 bg-red-100 rounded-xl flex items-center justify-center flex-shrink-0">
                      <AlertTriangle class="w-5 h-5 sm:w-6 sm:h-6 text-red-600" />
                    </div>
                    <div>
                      <h3 class="text-red-700 text-base sm:text-xl font-bold mb-1 sm:mb-2">Emergency Actions</h3>
                      <p class="text-red-600 text-sm">Critical election management tools</p>
                    </div>
                  </div>

                  <div class="mt-8">
                    <h4 class="text-red-700 font-bold mb-4">Emergency Election Cancellation</h4>
                    <p class="text-gray-700 mb-4">
                      This action should only be used in emergency situations such as:
                    </p>
                    
                    <ul class="space-y-2 text-gray-700 mb-8 ml-4">
                      <li class="flex items-start gap-2">
                        <span class="text-red-600 mt-1">•</span>
                        <span>Severe weather conditions or natural disasters</span>
                      </li>
                      <li class="flex items-start gap-2">
                        <span class="text-red-600 mt-1">•</span>
                        <span>Security threats or safety concerns</span>
                      </li>
                      <li class="flex items-start gap-2">
                        <span class="text-red-600 mt-1">•</span>
                        <span>Medical emergencies affecting multiple participants</span>
                      </li>
                      <li class="flex items-start gap-2">
                        <span class="text-red-600 mt-1">•</span>
                        <span>Facility-related emergencies (power outage, structural issues)</span>
                      </li>
                      <li class="flex items-start gap-2">
                        <span class="text-red-600 mt-1">•</span>
                        <span>Other unforeseen critical circumstances</span>
                      </li>
                    </ul>

                    <Button
                      @click="showCancelDialog = true"
                      :disabled="isCancelling"
                      class="w-full bg-red-600 hover:bg-red-700 text-white h-12 border-2 border-red-700 rounded-lg font-bold shadow-lg disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <AlertTriangle class="w-5 h-5 mr-2" />
                      Force Cancel Election
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          </TabsContent>
        </div>
      </Tabs>
    </Card>

    <!-- Emergency Cancellation Confirmation Dialog -->
    <!-- Emergency Cancellation Confirmation Dialog -->
    <BaseModal v-model:open="showCancelDialog" maxWidth="md" :preventClose="isCancelling">
          <!-- Header -->
          <div class="px-6 pt-6 pb-4 bg-red-50 border-b border-red-100 rounded-t-2xl">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 bg-red-500/10 rounded-lg flex items-center justify-center border border-red-200 shadow-sm flex-shrink-0">
                <AlertTriangle class="w-5 h-5 text-red-600" />
              </div>
              <div>
                <h2 class="text-xl font-bold text-red-700">Confirm Cancellation</h2>
                <p class="text-red-600/80 text-sm mt-1">This critical action cannot be undone.</p>
              </div>
            </div>
            <button @click="showCancelDialog = false" class="absolute right-4 top-4 p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors">
              <X class="w-4 h-4" />
            </button>
          </div>

          <!-- Body -->
          <div class="px-6 py-6 space-y-4">
            <div class="p-4 bg-red-50/50 border border-red-200 rounded-xl">
              <p class="text-red-700 font-semibold mb-3 flex items-center gap-2">
                <AlertTriangle class="w-4 h-4" />
                Warning: This will permanently:
              </p>
              <ul class="text-gray-700 text-sm space-y-2 ml-1">
                <li class="flex items-start gap-2"><span class="text-red-500 mt-1">•</span> Delete all candidate applications</li>
                <li class="flex items-start gap-2"><span class="text-red-500 mt-1">•</span> Clear all cast votes</li>
                <li class="flex items-start gap-2"><span class="text-red-500 mt-1">•</span> Reset election configuration</li>
                <li class="flex items-start gap-2"><span class="text-red-500 mt-1">•</span> Remove all election timeline data</li>
              </ul>
            </div>
            <p class="text-sm text-gray-600 font-medium">Are you absolutely sure you want to proceed with the cancellation?</p>
          </div>

          <!-- Footer -->
          <div class="px-6 py-4 bg-gray-50 border-t border-gray-100 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 rounded-b-2xl">
            <button
              @click="showCancelDialog = false"
              class="px-4 py-2 rounded-lg bg-white hover:bg-gray-100 text-gray-700 border-2 border-gray-200 font-semibold transition-colors"
            >
              Go Back
            </button>
            <button
              @click="handleForceCancel"
              :disabled="isCancelling"
              class="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold shadow-md disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
            >
              {{ isCancelling ? 'Cancelling…' : 'Yes, Force Cancel Election' }}
            </button>
          </div>
    </BaseModal>
  </div>
</template>
