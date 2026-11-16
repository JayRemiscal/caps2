import { createClient } from '@supabase/supabase-js';

const url = 'https://iopzlmhgmlszqdtpwtsl.supabase.co';
const anonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlvcHpsbWhnbWxzenFkdHB3dHNsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzczNzQ3MTIsImV4cCI6MjA5Mjk1MDcxMn0.6ovDAsGK5b1b9BIES51U-XtS6WT6_e3qf_9l-FCV__Y';

const supabase = createClient(url, anonKey);

const tables = [
  'admin_accounts',
  'sub_admins',
  'students',
  'election_config',
  'positions',
  'parties',
  'party_members',
  'candidacy_applications',
  'candidates',
  'votes',
  'vote_receipts',
  'notifications',
  'info_requests',
  'teacher_recommendations',
  'incidents',
  'activity_logs'
];

async function inspect() {
  console.log('--- Inspecting Supabase Database Tables ---');
  for (const t of tables) {
    try {
      const { data, error, count } = await supabase.from(t).select('*', { count: 'exact', head: false }).limit(2);
      if (error) {
        console.log(`[TABLE] ${t}: ERROR ->`, error.message, error.code, error.details);
      } else {
        console.log(`[TABLE] ${t}: OK, sample length: ${data?.length}, columns:`, data && data[0] ? Object.keys(data[0]) : '(empty)');
      }
    } catch (e) {
      console.log(`[TABLE] ${t}: EXCEPTION ->`, e.message);
    }
  }
}

inspect();
