import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://iopzlmhgmlszqdtpwtsl.supabase.co';
const supabaseKey = 'sb_publishable_f8hcmohlmXkJfd4k2Aswlw_xR5Tr8aT';
const supabase = createClient(supabaseUrl, supabaseKey);

async function check() {
  const { data, error } = await supabase.from('votes').select('*');
  if (error) {
    console.error("ERROR:", error);
  } else {
    console.log("DATA LENGTH:", data.length);
    if (data.length > 0) {
      console.log("FIRST ROW:", data[0]);
    }
  }
}
check();
