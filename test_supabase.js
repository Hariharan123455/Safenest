const { createClient } = require('@supabase/supabase-js');
const supabaseUrl = 'https://pznlctelpstfuionkyjm.supabase.co';
const supabaseAnonKey = 'sb_publishable_ZGh_Umadh4t90J6u_Yr-Hg_6p-osztI';
const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function test() {
  const { data, error } = await supabase.auth.signInWithPassword({ email: 'test@example.com', password: 'password123' });
  console.log('Error:', error?.message);
}
test();
