import { useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { Link } from 'react-router-dom'
import { destinations, readPreferences, savePreferences, type Preferences } from '../preferences'
import './Settings.css'

export default function Settings({ user }: { user: User }) {
  const [preferences, setPreferences] = useState(() => readPreferences(user.id))
  const [status, setStatus] = useState<'saved' | 'error' | null>(null)
  const providers = user.identities?.map(identity => identity.provider) ?? []

  function update(change: Partial<Preferences>) {
    const next = { ...preferences, ...change }
    try {
      savePreferences(user.id, next)
      setPreferences(next)
      setStatus('saved')
    } catch {
      setStatus('error')
    }
  }

  return <section className="settings-page">
    <h1>Settings</h1>
    <section>
      <h2>Account</h2>
      <p>{user.email || 'No email address'}</p>
      {providers.length > 0 && <p>Sign-in methods · {providers.map(provider =>
        provider === 'google' ? 'Google' : provider === 'email' ? 'Email' : provider
      ).join(', ')}</p>}
      <Link to="/profile">Edit profile picture</Link>
    </section>
    <section>
      <h2>Preferences</h2>
      <p>Changes save automatically for this account in this browser.</p>
      <label>Open after sign-in
        <select value={preferences.startPage} onChange={event => update({ startPage: event.target.value })}>
          {destinations.map(([path, label]) => <option key={path} value={path}>{label}</option>)}
        </select>
      </label>
      <label>
        <input type="checkbox" checked={preferences.reduceMotion}
          onChange={event => update({ reduceMotion: event.target.checked })} />
        Reduce motion
      </label>
      {status === 'saved' && <p role="status">Preferences saved.</p>}
      {status === 'error' && <p role="alert">Could not save preferences. Check browser storage permissions.</p>}
    </section>
  </section>
}
