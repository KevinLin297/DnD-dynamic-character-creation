import { supabase } from './supabaseClient'
import { readPreferences } from './preferences'

export async function startGoogleLogin() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin + '/auth/callback' },
  })
  if (error) throw error
}

export async function finishLogin(url: URL) {
  const code = url.searchParams.get('code')
  if (!code || url.searchParams.has('error') || new URLSearchParams(url.hash.slice(1)).has('error')) {
    throw new Error('Missing authorization code')
  }
  const { data, error } = await supabase.auth.exchangeCodeForSession(code)
  if (error || !data.session) throw new Error('Sign-in failed')
  return readPreferences(data.session.user.id).startPage
}
