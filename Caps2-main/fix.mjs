import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  'https://iopzlmhgmlszqdtpwtsl.supabase.co',
  'sb_publishable_f8hcmohlmXkJfd4k2Aswlw_xR5Tr8aT'
);

async function run() {
  const { data, error } = await supabase
    .from('candidates')
    .update({ status: 'approved' })
    .eq('student_id', '2026020')
    .select();
  
  console.log('Fixed:', data);
  if (error) console.error(error);
}

run();
