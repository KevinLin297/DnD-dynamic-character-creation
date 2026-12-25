import { draftStorage } from './drafts';
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    flowType: 'pkce',
    // The callback page handles the exchange and displays failures itself.
    detectSessionInUrl: typeof window === 'undefined' || window.location.pathname !== '/auth/callback',
  },
});

export async function signOutAndClearDrafts() {
  const { data: { session } } = await supabase.auth.getSession();
  const drafts = draftStorage(session?.user?.id ?? null);
  await supabase.auth.signOut();
  drafts.removeItem('playerDraft');
  drafts.removeItem('npcDraft');
  for (const key of ['user', 'characters', 'playerDraft', 'npcDraft']) {
    localStorage.removeItem(key);
  }
}
