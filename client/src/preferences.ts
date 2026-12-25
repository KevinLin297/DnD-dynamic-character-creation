export const destinations = [
  ['/home', 'Home'],
  ['/session', 'Session'],
  ['/char_list', 'Player List'],
  ['/npc_list', 'NPC List'],
] as const

export type Preferences = { startPage: string; reduceMotion: boolean }

export function readPreferences(userId: string): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem('preferences:' + userId) ?? '{}')
    return {
      startPage: destinations.find(([path]) => path === saved?.startPage)?.[0] ?? '/home',
      reduceMotion: saved?.reduceMotion === true,
    }
  } catch {
    return { startPage: '/home', reduceMotion: false }
  }
}

export function savePreferences(userId: string, preferences: Preferences) {
  localStorage.setItem('preferences:' + userId, JSON.stringify(preferences))
  document.documentElement.classList.toggle('reduce-motion', preferences.reduceMotion)
}
