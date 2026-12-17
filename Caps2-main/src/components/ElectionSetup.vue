<script setup lang="ts">
import { ref, onMounted, computed, onUnmounted } from 'vue';
import { Settings, Calendar as CalendarIcon, Info, AlertTriangle, X, Lock, Save } from 'lucide-vue-next';
import mmaLogo from '../assets/logo.png';
import BaseModal from './common/BaseModal.vue';
import { electionService } from '../services/electionService';
import { notificationService } from '../services/notificationService';
import { emailService } from '../services/emailService';
import { supabase } from '../lib/supabase';
import { activityLogService } from '../services/activityLogService';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import DateTimePicker from './ui/date-time-picker.vue';
import { Calendar } from './ui/calendar';
import TimePicker from './ui/time-picker.vue';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import Skeleton from './ui/skeleton.vue';
import { type DateValue, CalendarDate } from '@internationalized/date';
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
  title: 'Student Council Election',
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

const currentAcademicYear = computed(() =>
  getAcademicYear(new Date(), config.value.title)
);
</script>

<template>
  <div class="es-root">
    <!-- 30% Opacity School Seal Watermark matching LandingPage -->
    <div class="es-watermark-sticky" aria-hidden="true">
      <div class="es-watermark-frame">
        <img :src="mmaLogo" alt="" />
      </div>
    </div>

    <div class="es-inner">
      <template v-if="isLoading">
        <Skeleton height="4.5rem" />
        <Skeleton height="24rem" />
      </template>

      <template v-else>
        <!-- View-only banner for Principal -->
        <div v-if="isPrincipal" class="es-alert es-alert--amber" role="status">
          <span class="es-alert-ico es-alert-ico--amber" aria-hidden="true"><Info /></span>
          <div>
            <p class="es-alert-title">View-Only Access</p>
            <p class="es-alert-desc">You can view election settings but cannot make changes. Contact CeSA Admin to modify settings.</p>
          </div>
        </div>

        <!-- Locked Banner for Admin when Voting has started -->
        <div v-else-if="isSetupLocked" class="es-alert es-alert--red" role="status">
          <span class="es-alert-ico es-alert-ico--red" aria-hidden="true"><Lock /></span>
          <div>
            <p class="es-alert-title">Setup Locked</p>
            <p class="es-alert-desc">The election timeline and dates cannot be edited because the Voting phase has already started.</p>
          </div>
        </div>

        <section class="es-card">
          <!-- Header with Segmented Controls & Header Save -->
          <header class="es-card-head">
            <div class="es-head-left">
              <span class="ico ico--gold" aria-hidden="true"><Settings /></span>
              <div class="min-w-0">
                <div class="es-title-row">
                  <h1>Election Setup &amp; Timeline</h1>
                  <span class="es-mode-pill">
                    {{ currentTab === 'setup' ? 'Configuration' : 'Milestones & Controls' }}
                  </span>
                </div>
                <p class="es-head-sub">Configure candidacy timeline, voting hours, and election parameters · AY {{ currentAcademicYear }}</p>
              </div>
            </div>

            <div class="es-head-actions">
              <div class="es-tabs" role="tablist" aria-label="Election Setup sections">
                <button
                  type="button"
                  role="tab"
                  :aria-selected="currentTab === 'setup'"
                  @click="currentTab = 'setup'"
                  :class="['es-tab', { 'es-tab--active': currentTab === 'setup' }]"
                >
                  <Settings aria-hidden="true" />
                  <span>Configuration</span>
                </button>

                <button
                  v-if="!isPrincipal"
                  type="button"
                  role="tab"
                  :aria-selected="currentTab === 'settings'"
                  @click="currentTab = 'settings'"
                  :class="['es-tab', { 'es-tab--active': currentTab === 'settings' }]"
                >
                  <CalendarIcon aria-hidden="true" />
                  <span>Timeline &amp; Controls</span>
                </button>
              </div>

              <button
                v-if="!isFormDisabled && currentTab === 'setup'"
                type="button"
                @click="handleSave"
                :disabled="isSaving"
                class="es-btn es-btn-primary es-btn-sm es-desktop-save"
              >
                <Save aria-hidden="true" />
                <span>{{ isSaving ? 'Saving…' : 'Save' }}</span>
              </button>
            </div>
          </header>

          <!-- Tab 1: Configuration Form -->
          <div v-show="currentTab === 'setup'" class="es-panel">
            <!-- Section 1: Election Title -->
            <div class="es-title-field">
              <Label class="es-label">Election Title</Label>
              <Input
                v-model="config.title"
                class="es-title-input bg-white border border-slate-300 text-slate-900 h-10 focus:ring-2 focus:ring-[#003399]/15 focus:border-[#003399] rounded-xl transition-all text-sm"
                :placeholder="`Enter election title (e.g. Student Council Election ${getAcademicYear()})`"
                :disabled="isFormDisabled"
              />
              <p class="es-help">Official title displayed on student and voting portals</p>
            </div>

            <!-- Section 2: Candidacy Period -->
            <div class="es-section-block">
              <div>
                <h2 class="es-section-title">
                  <span class="es-dot es-dot--blue" aria-hidden="true"></span>
                  Candidacy Filing Period
                </h2>
                <p class="es-section-sub">Students can file candidacy applications within this time window</p>
              </div>

              <div class="es-grid-2">
                <div class="es-field">
                  <Label class="es-label">Start Date &amp; Time</Label>
                  <DateTimePicker
                    v-model="config.preElectionStart"
                    :disabled="isFormDisabled"
                    :disablePastDates="false"
                  />
                </div>

                <div class="es-field">
                  <Label class="es-label">End Date &amp; Time</Label>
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
            <div class="es-section-block">
              <div>
                <h2 class="es-section-title">
                  <span class="es-dot es-dot--green" aria-hidden="true"></span>
                  Voting Process Schedule
                </h2>
                <p class="es-section-sub">Single-day voting session and operating hours</p>
              </div>

              <div class="es-grid-3">
                <div class="es-field">
                  <Label class="es-label">Election Date</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        class="w-full justify-start text-left h-10 bg-white border border-slate-300 hover:border-slate-400 focus:ring-2 focus:ring-[#003399]/15 focus:border-[#003399] rounded-xl flex items-center transition-all text-xs sm:text-sm px-3"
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
                  <p class="es-help">Ballots open to registered students</p>
                </div>

                <div class="es-field">
                  <Label class="es-label">Start Time</Label>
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
                  <p class="es-help">Voting opens</p>
                </div>

                <div class="es-field">
                  <Label class="es-label">End Time</Label>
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
                  <p class="es-help">Voting closes</p>
                </div>
              </div>
            </div>

            <!-- Save Action -->
            <div v-if="!isFormDisabled" class="es-save-bar">
              <button
                type="button"
                @click="handleSave"
                :disabled="isSaving"
                class="es-btn es-btn-primary"
              >
                <Save aria-hidden="true" />
                <span>{{ isSaving ? 'Saving…' : 'Save Settings' }}</span>
              </button>
            </div>
          </div>

          <!-- Tab 2: Timeline & Controls -->
          <div v-show="currentTab === 'settings'" class="es-panel">
            <div>
              <h2 class="es-section-title">
                <CalendarIcon class="es-title-ico" aria-hidden="true" />
                Election Timeline Overview
              </h2>
              <p class="es-section-sub">Chronological phases governing system state, voter eligibility, and ballot availability</p>
            </div>

            <!-- 3-Column Milestone Roadmap Cards (styled like LandingPage steps) -->
            <div class="es-milestone-grid">
              <!-- Phase 1: Filing of Candidacy -->
              <article class="es-milestone-card">
                <span class="es-step-num" aria-hidden="true">1</span>
                <div class="es-milestone-top">
                  <div>
                    <h3>Candidacy Filing</h3>
                    <p class="es-milestone-sub">Student Application Window</p>
                  </div>
                  <span class="es-phase-tag es-phase-tag--blue">Pre-Election</span>
                </div>

                <div v-if="config.preElectionStart && config.preElectionEnd" class="es-time-list">
                  <div class="es-time-row">
                    <span class="es-time-k">Start</span>
                    <span class="es-time-v">
                      {{ parseLocalDateTime(config.preElectionStart)?.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }) }}
                    </span>
                  </div>
                  <div class="es-time-row">
                    <span class="es-time-k">End</span>
                    <span class="es-time-v">
                      {{ parseLocalDateTime(config.preElectionEnd)?.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }) }}
                    </span>
                  </div>
                </div>
                <p v-else class="es-empty-box">Not configured</p>
              </article>

              <!-- Phase 2: Voting Process -->
              <article class="es-milestone-card">
                <span class="es-step-num" aria-hidden="true">2</span>
                <div class="es-milestone-top">
                  <div>
                    <h3>Voting Process</h3>
                    <p class="es-milestone-sub">Ballots Cast by Registered Students</p>
                  </div>
                  <span class="es-phase-tag es-phase-tag--green">Election Day</span>
                </div>

                <div v-if="config.votingStart && config.votingEnd" class="es-time-list">
                  <div class="es-time-row">
                    <span class="es-time-k">Date</span>
                    <span class="es-time-v">
                      {{ parseLocalDateTime(config.votingStart)?.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) }}
                    </span>
                  </div>
                  <div class="es-time-row">
                    <span class="es-time-k">Time</span>
                    <span class="es-time-v">
                      {{ parseLocalDateTime(config.votingStart)?.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }) }} – {{ parseLocalDateTime(config.votingEnd)?.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }) }}
                    </span>
                  </div>
                </div>
                <p v-else class="es-empty-box">Not configured</p>
              </article>

              <!-- Phase 3: Result Display -->
              <article class="es-milestone-card">
                <span class="es-step-num" aria-hidden="true">3</span>
                <div class="es-milestone-top">
                  <div>
                    <h3>Result Display</h3>
                    <p class="es-milestone-sub">Official Outcome &amp; 30-Day Archive</p>
                  </div>
                  <span class="es-phase-tag es-phase-tag--gold">Post-Election</span>
                </div>

                <div v-if="config.postElectionStart && config.postElectionEnd" class="es-time-list">
                  <div class="es-time-row">
                    <span class="es-time-k">Start</span>
                    <span class="es-time-v">
                      {{ new Date(config.postElectionStart).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }) }}
                    </span>
                  </div>
                  <div class="es-time-row">
                    <span class="es-time-k">End</span>
                    <span class="es-time-v">
                      {{ new Date(config.postElectionEnd).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }) }}
                    </span>
                  </div>
                </div>
                <p v-else class="es-empty-box">Not configured</p>
              </article>
            </div>

            <!-- Summary Callout -->
            <div class="es-info-callout">
              <Info class="es-info-ico" aria-hidden="true" />
              <p>
                The election automatically progresses across 3 phases: <strong>Filing of Candidacy</strong> (applications), <strong>Voting Day</strong> (single day vote), and <strong>Post-Election</strong> (30-day results archiving).
              </p>
            </div>

            <!-- Danger Zone: Emergency Actions -->
            <div class="es-danger-section">
              <div class="es-danger-box">
                <div class="es-danger-left">
                  <span class="es-danger-ico" aria-hidden="true"><AlertTriangle /></span>
                  <div class="min-w-0">
                    <h4>Emergency Actions</h4>
                    <p>
                      Purges candidate applications, resets votes, and clears timeline parameters. Reserved strictly for critical campus incidents.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  @click="showCancelDialog = true"
                  :disabled="isCancelling"
                  class="es-btn es-btn-danger"
                >
                  <AlertTriangle aria-hidden="true" />
                  <span>Force Cancel Election</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </template>
    </div>

    <!-- Emergency Cancellation Confirmation Dialog -->
    <BaseModal v-model:open="showCancelDialog" maxWidth="md" :preventClose="isCancelling">
      <div class="es-modal-head">
        <div class="es-modal-head-left">
          <span class="es-modal-head-ico" aria-hidden="true"><AlertTriangle /></span>
          <div>
            <h2 class="es-modal-title">Confirm Election Cancellation</h2>
            <p class="es-modal-sub">This action is permanent and cannot be undone.</p>
          </div>
        </div>
        <button
          type="button"
          @click="showCancelDialog = false"
          aria-label="Close modal"
          class="es-modal-close"
        >
          <X aria-hidden="true" />
        </button>
      </div>

      <div class="es-modal-body">
        <div class="es-modal-warn">
          <p class="es-modal-warn-title">Warning: Proceeding will immediately:</p>
          <ul>
            <li>Delete all candidate applications</li>
            <li>Clear all cast votes</li>
            <li>Reset election configuration &amp; timeline</li>
          </ul>
        </div>
        <p class="es-modal-confirm-text">Are you absolutely sure you want to cancel the election?</p>
      </div>

      <div class="es-modal-foot">
        <button
          type="button"
          @click="showCancelDialog = false"
          class="es-modal-btn es-modal-btn-ghost"
        >
          Go Back
        </button>
        <button
          type="button"
          @click="handleForceCancel"
          :disabled="isCancelling"
          class="es-modal-btn es-modal-btn-danger"
        >
          {{ isCancelling ? 'Cancelling…' : 'Yes, Force Cancel Election' }}
        </button>
      </div>
    </BaseModal>
  </div>
</template>

<style scoped>
.es-root {
  --bg: #ffffff;
  --soft: #eef4ff;
  --fg: #0f1b3d;
  --muted: #475569;
  --line: #d5deee;
  --brand: #1d4ed8;
  --brand-h: #1741b8;
  --gold: #f5b700;
  --head: "Outfit", "Segoe UI", system-ui, sans-serif;
  --body: "Work Sans", "Segoe UI", system-ui, sans-serif;
  position: relative;
  min-height: 100%;
  font-family: var(--body);
  color: var(--fg);
  background: radial-gradient(900px 420px at 88% 0%, rgba(214, 230, 255, 0.72) 0%, transparent 65%),
    linear-gradient(180deg, rgba(238, 244, 255, 0.78), rgba(255, 255, 255, 0.65));
}

.es-watermark-sticky {
  position: sticky;
  top: 0;
  height: 0;
  z-index: 0;
  pointer-events: none;
  overflow: visible;
}

.es-watermark-frame {
  height: calc(100vh - 80px);
  display: grid;
  place-items: center;
  overflow: hidden;
}

.es-watermark-frame img {
  width: min(56vw, 460px);
  height: min(56vw, 460px);
  max-width: none;
  object-fit: contain;
  opacity: 0.3;
}

.es-inner {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: none;
  margin: 0;
  padding: 20px 16px 32px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

/* Status Banners */
.es-alert {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 18px;
  border-radius: 18px;
  border: 1px solid;
}

.es-alert--amber {
  background: #fffbeb;
  border-color: #fde68a;
  color: #78350f;
}

.es-alert--red {
  background: #fef2f2;
  border-color: #fecaca;
  color: #7f1d1d;
}

.es-alert-ico {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  flex: none;
}

.es-alert-ico svg {
  width: 19px;
  height: 19px;
}

.es-alert-ico--amber {
  background: #fef3c7;
  color: #b45309;
}

.es-alert-ico--red {
  background: #fee2e2;
  color: #dc2626;
}

.es-alert-title {
  margin: 0;
  font-family: var(--head);
  font-weight: 700;
  font-size: 0.95rem;
}

.es-alert-desc {
  margin: 2px 0 0;
  font-size: 0.85rem;
  opacity: 0.92;
}

/* Main Card */
.es-card {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--line);
  border-radius: 22px;
  box-shadow: 0 14px 32px rgba(15, 27, 61, 0.05);
  overflow: hidden;
}

.es-card-head {
  padding: 18px 22px;
  background: var(--soft);
  border-bottom: 1px solid var(--line);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px 20px;
}

.es-head-left {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}

.ico {
  width: 44px;
  height: 44px;
  border-radius: 13px;
  display: grid;
  place-items: center;
  flex: none;
}

.ico svg {
  width: 21px;
  height: 21px;
}

.ico--gold {
  background: var(--gold);
  color: #1a1300;
}

.es-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
}

.es-card-head h1 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--fg);
}

.es-mode-pill {
  padding: 3px 10px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid var(--line);
  color: var(--brand);
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.es-head-sub {
  margin: 3px 0 0;
  font-size: 0.84rem;
  color: var(--muted);
}

.es-head-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.es-tabs {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid var(--line);
}

.es-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border-radius: 999px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-family: var(--body);
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.18s ease, color 0.18s ease, box-shadow 0.18s ease;
}

.es-tab svg {
  width: 15px;
  height: 15px;
  flex: none;
}

.es-tab:hover:not(.es-tab--active) {
  background: var(--soft);
  color: var(--brand);
}

.es-tab--active {
  background: var(--brand);
  color: #ffffff;
  box-shadow: 0 4px 12px rgba(29, 78, 216, 0.24);
}

/* Pill Action Buttons matching LandingPage */
.es-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  flex: none;
  white-space: nowrap;
  min-height: 44px;
  padding: 0 22px;
  border-radius: 999px;
  border: 0;
  font-family: var(--body);
  font-weight: 600;
  font-size: 0.92rem;
  cursor: pointer;
  transition: transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1), background-color 0.18s ease, box-shadow 0.2s ease;
}

.es-btn svg {
  width: 16px;
  height: 16px;
  flex: none;
}

.es-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.es-btn-sm {
  min-height: 38px;
  padding: 0 16px;
  font-size: 0.84rem;
}

.es-btn-primary {
  background: var(--brand);
  color: #ffffff;
  box-shadow: 0 6px 18px rgba(29, 78, 216, 0.24);
}

.es-btn-primary:hover:not(:disabled) {
  background: var(--brand-h);
  transform: translateY(-1px);
  box-shadow: 0 10px 24px rgba(29, 78, 216, 0.3);
}

.es-btn-danger {
  background: #dc2626;
  color: #ffffff;
  box-shadow: 0 6px 16px rgba(220, 38, 38, 0.24);
}

.es-btn-danger:hover:not(:disabled) {
  background: #b91c1c;
  transform: translateY(-1px);
}

.es-desktop-save {
  display: none;
}

/* Panel Body */
.es-panel {
  padding: 24px 22px;
  display: flex;
  flex-direction: column;
  gap: 22px;
}

.es-title-field {
  max-width: 640px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.es-label {
  font-size: 0.86rem;
  font-weight: 600;
  color: var(--fg);
}

.es-help {
  margin: 0;
  font-size: 0.78rem;
  color: var(--muted);
}

.es-section-block {
  border-top: 1px solid #e7edf7;
  padding-top: 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.es-section-title {
  margin: 0;
  font-family: var(--head);
  font-size: 1.05rem;
  font-weight: 700;
  color: var(--fg);
  display: flex;
  align-items: center;
  gap: 8px;
}

.es-title-ico {
  width: 18px;
  height: 18px;
  color: var(--brand);
  flex: none;
}

.es-section-sub {
  margin: 3px 0 0;
  font-size: 0.84rem;
  color: var(--muted);
}

.es-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  flex: none;
}

.es-dot--blue {
  background: var(--brand);
}

.es-dot--green {
  background: #15803d;
}

.es-grid-2,
.es-grid-3 {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
}

.es-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.es-save-bar {
  border-top: 1px solid #e7edf7;
  padding-top: 18px;
  display: flex;
  justify-content: flex-end;
}

/* Milestone Cards (matching LandingPage numbered step cards) */
.es-milestone-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 24px 18px;
  padding-top: 16px;
}

.es-milestone-card {
  position: relative;
  background: rgba(255, 255, 255, 0.98);
  border: 1px solid var(--line);
  border-radius: 20px;
  padding: 28px 20px 20px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 14px;
  box-shadow: 0 8px 22px rgba(15, 27, 61, 0.04);
}

.es-step-num {
  position: absolute;
  top: -16px;
  left: 18px;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: var(--brand);
  color: #ffffff;
  font: 700 1rem var(--head);
  display: grid;
  place-items: center;
  box-shadow: 0 6px 14px rgba(29, 78, 216, 0.28);
}

.es-milestone-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.es-milestone-top h3 {
  margin: 0;
  font-family: var(--head);
  font-size: 1.08rem;
  font-weight: 700;
  color: var(--fg);
}

.es-milestone-sub {
  margin: 2px 0 0;
  font-size: 0.8rem;
  color: var(--muted);
}

.es-phase-tag {
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 600;
  white-space: nowrap;
  flex: none;
}

.es-phase-tag--blue {
  background: var(--soft);
  color: var(--brand);
}

.es-phase-tag--green {
  background: #dcfce7;
  color: #15803d;
}

.es-phase-tag--gold {
  background: #fef3c7;
  color: #92400e;
}

.es-time-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.es-time-row {
  background: var(--soft);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 8px 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.es-time-k {
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--muted);
}

.es-time-v {
  font-size: 0.8rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--fg);
  text-align: right;
}

.es-empty-box {
  margin: 0;
  padding: 14px;
  border-radius: 12px;
  border: 1px dashed var(--line);
  background: #f8fafc;
  color: var(--muted);
  font-size: 0.82rem;
  text-align: center;
}

/* Info Callout */
.es-info-callout {
  background: var(--soft);
  border: 1px solid var(--line);
  border-radius: 16px;
  padding: 14px 16px;
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.es-info-ico {
  width: 18px;
  height: 18px;
  color: var(--brand);
  flex: none;
  margin-top: 2px;
}

.es-info-callout p {
  margin: 0;
  font-size: 0.84rem;
  color: var(--fg);
  line-height: 1.5;
}

/* Danger Zone */
.es-danger-section {
  border-top: 1px solid #e7edf7;
  padding-top: 18px;
}

.es-danger-box {
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 18px;
  padding: 16px 18px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px 20px;
}

.es-danger-left {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 1 1 280px;
  min-width: 0;
}

.es-danger-ico {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: #fee2e2;
  border: 1px solid #fecaca;
  color: #dc2626;
  display: grid;
  place-items: center;
  flex: none;
}

.es-danger-ico svg {
  width: 18px;
  height: 18px;
}

.es-danger-left h4 {
  margin: 0;
  font-family: var(--head);
  font-size: 0.96rem;
  font-weight: 700;
  color: #7f1d1d;
}

.es-danger-left p {
  margin: 2px 0 0;
  font-size: 0.82rem;
  color: #b91c1c;
  line-height: 1.45;
}

@media (min-width: 640px) {
  .es-inner {
    padding: 22px 24px 36px;
  }
  .es-panel {
    padding: 26px 26px;
  }
  .es-desktop-save {
    display: inline-flex;
  }
}

@media (min-width: 768px) {
  .es-grid-2 {
    grid-template-columns: repeat(2, 1fr);
  }
  .es-grid-3 {
    grid-template-columns: repeat(3, 1fr);
  }
  .es-milestone-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}

@media (min-width: 960px) {
  .es-inner {
    padding: 24px 28px 40px;
  }
}
</style>

<style>
/* Cancellation Modal rendered inside BaseModal Teleport */
.es-modal-head {
  background: #fef2f2;
  border-bottom: 1px solid #fecaca;
  padding: 20px 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
}

.es-modal-head-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.es-modal-head-ico {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: #fee2e2;
  border: 1px solid #fecaca;
  color: #dc2626;
  display: grid;
  place-items: center;
  flex: none;
}

.es-modal-head-ico svg {
  width: 20px;
  height: 20px;
}

.es-modal-title {
  margin: 0;
  font-family: "Outfit", "Segoe UI", system-ui, sans-serif;
  font-size: 1.125rem;
  font-weight: 700;
  color: #7f1d1d;
  line-height: 1.2;
}

.es-modal-sub {
  margin: 2px 0 0;
  font-size: 0.78rem;
  color: #b91c1c;
}

.es-modal-close {
  width: 34px;
  height: 34px;
  border-radius: 999px;
  border: 0;
  background: transparent;
  color: #7f1d1d;
  display: grid;
  place-items: center;
  cursor: pointer;
  flex: none;
  transition: background-color 0.15s ease;
}

.es-modal-close:hover {
  background: #fee2e2;
}

.es-modal-close svg {
  width: 18px;
  height: 18px;
}

.es-modal-body {
  padding: 20px 24px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
}

.es-modal-warn {
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 14px;
  padding: 14px 16px;
}

.es-modal-warn-title {
  margin: 0 0 8px;
  font-size: 0.8rem;
  font-weight: 700;
  color: #991b1b;
}

.es-modal-warn ul {
  margin: 0;
  padding-left: 18px;
  font-size: 0.8rem;
  color: #334155;
  display: grid;
  gap: 4px;
}

.es-modal-confirm-text {
  margin: 0;
  font-size: 0.84rem;
  color: #475569;
}

.es-modal-foot {
  padding: 16px 24px;
  background: #f8fafc;
  border-top: 1px solid #d5deee;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
}

.es-modal-btn {
  min-height: 40px;
  padding: 0 18px;
  border-radius: 999px;
  font-family: "Work Sans", "Segoe UI", system-ui, sans-serif;
  font-size: 0.86rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.16s ease, transform 0.16s ease;
}

.es-modal-btn-ghost {
  background: #ffffff;
  color: #0f1b3d;
  border: 1.5px solid #d5deee;
}

.es-modal-btn-ghost:hover {
  background: #eef4ff;
}

.es-modal-btn-danger {
  background: #dc2626;
  color: #ffffff;
  border: 0;
  box-shadow: 0 4px 12px rgba(220, 38, 38, 0.25);
}

.es-modal-btn-danger:hover:not(:disabled) {
  background: #b91c1c;
}

.es-modal-btn-danger:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
