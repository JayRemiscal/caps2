import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';

const supabaseUrl = 'https://iopzlmhgmlszqdtpwtsl.supabase.co';
const supabaseKey = 'sb_publishable_f8hcmohlmXkJfd4k2Aswlw_xR5Tr8aT';
const supabase = createClient(supabaseUrl, supabaseKey);

async function check() {
  const row = {
    id: crypto.randomUUID(),
    student_id: "testage",
    full_name: "Test User",
    grade_level: "Grade 11",
    section: "A",
    status: "active",
    age: 9123456789
  };

  const { data, error } = await supabase.from('students').insert(row);
  if (error) {
    console.error("ERROR AGE:", error.message);
  } else {
    console.log("INSERTED AGE!");
    await supabase.from('students').delete().eq('student_id', "testage");
  }
}
check();
