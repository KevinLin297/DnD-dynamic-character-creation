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

const pending = new Map<string, Promise<boolean>>();

export async function signOutAndClearDrafts(expectedToken?: string) {
  const { data: { session } } = await supabase.auth.getSession();
  if (expectedToken && expectedToken !== session?.access_token) return false;
  const key = session?.access_token ?? '';
  const current = pending.get(key);
  if (current) return current;
  const task = clearSession(session?.user?.id ?? null).finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}

async function clearSession(userId: string | null) {
  const drafts = draftStorage(userId);
  const result = await supabase.auth.signOut();
  if (result?.error) throw result.error;
  drafts.removeItem('playerDraft');
  drafts.removeItem('npcDraft');
  for (const key of ['user', 'characters', 'playerDraft', 'npcDraft']) {
    localStorage.removeItem(key);
  }
  return true;
}
