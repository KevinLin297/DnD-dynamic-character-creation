import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const supabase = createClient(supabaseUrl, supabaseKey);
export async function signOutAndClearDrafts() {
  await supabase.auth.signOut();
  for (const key of ['user', 'characters', 'playerDraft', 'npcDraft']) {
    localStorage.removeItem(key);
  }
}
