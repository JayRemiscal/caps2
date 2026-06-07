async function check() {
  const url = 'https://iopzlmhgmlszqdtpwtsl.supabase.co/rest/v1/?apikey=sb_publishable_f8hcmohlmXkJfd4k2Aswlw_xR5Tr8aT';
  const res = await fetch(url);
  const json = await res.json();
  const studentsSchema = json.definitions.students.properties;
  
  for (const [col, info] of Object.entries(studentsSchema)) {
    console.log(`${col}: ${info.type}  (format: ${info.format})`);
  }
}
check();
