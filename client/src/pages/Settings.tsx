import { useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { Link } from 'react-router-dom'
import { FiArrowUpRight, FiCompass, FiSliders, FiUser, FiWind } from 'react-icons/fi'
import { useQuery } from '@tanstack/react-query'
import { profileQueryOptions } from '../hooks/useProfile'
import { destinations, readPreferences, savePreferences, type Preferences } from '../preferences'
import './Settings.css'

export default function Settings({ user }: { user: User }) {
  const [preferences, setPreferences] = useState(() => readPreferences(user.id))
  const [status, setStatus] = useState<'saved' | 'error' | null>(null)
  const providers = user.identities?.map(identity => identity.provider) ?? []
  const profile = useQuery(profileQueryOptions(user.id))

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
      <h2><FiUser aria-hidden />Account</h2>
      <div className="settings-row">
        <div>
          {profile.data?.username && <strong>{profile.data.username}</strong>}
          <p>{user.email || 'No email address'}</p>
        </div>
        <Link to="/profile">Edit profile picture <FiArrowUpRight aria-hidden /></Link>
      </div>
      {providers.length > 0 && <div className="settings-row"><span>Sign-in methods</span><strong>{providers.map(provider =>
        provider === 'google' ? 'Google' : provider === 'email' ? 'Email' : provider
      ).join(', ')}</strong></div>}
    </section>
    <section>
      <h2><FiSliders aria-hidden />Preferences</h2>
      <label className="settings-row"><span><FiCompass aria-hidden />Open after sign-in</span>
        <select value={preferences.startPage} onChange={event => update({ startPage: event.target.value })}>
          {destinations.map(([path, label]) => <option key={path} value={path}>{label}</option>)}
        </select>
      </label>
      <label className="settings-row">
        <span><FiWind aria-hidden />Reduce motion</span>
        <input type="checkbox" role="switch" checked={preferences.reduceMotion}
          onChange={event => update({ reduceMotion: event.target.checked })} />
      </label>
      <footer>
        {status === 'error' ? <p role="alert">Could not save preferences. Check browser storage permissions.</p> :
          <p role="status">{status === 'saved' ? 'Preferences saved for this account in this browser.' :
            'Changes save automatically for this account in this browser.'}</p>}
      </footer>
    </section>
  </section>
}
