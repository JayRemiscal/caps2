import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://iopzlmhgmlszqdtpwtsl.supabase.co';
const supabaseKey = 'sb_publishable_f8hcmohlmXkJfd4k2Aswlw_xR5Tr8aT';
const supabase = createClient(supabaseUrl, supabaseKey);

async function check() {
  const { data, error } = await supabase.from('students').select('*').limit(1);
  if (data && data.length > 0) {
    const row = data[0];
    for (const [key, value] of Object.entries(row)) {
      console.log(`Column ${key}: value type = ${typeof value}, value = ${value}`);
    }
  } else {
    console.log("No data found.");
  }
}
check();
