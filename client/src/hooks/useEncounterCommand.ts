import { useMutation } from '@tanstack/react-query'
import api from '../../api'
import type { SessionSnapshot } from '../socket'
import { useSessionStore } from '../stores/sessionStore'

type Command =
  | { type: 'start' | 'next' | 'finish' }
  | { type: 'spawn'; name: string; hp: number }
  | { type: 'import'; npcId: string }
  | { type: 'damage'; targetKind: 'players' | 'npcs'; targetId: string; amount: number }

export function useEncounterCommand(game?: SessionSnapshot) {
  return useMutation({
    mutationFn: async (command: Command) => {
      if (!game) throw new Error('Session unavailable')
      await api.post(`/api/sessions/${game.sessionId}/encounter`, { ...command, token: game.encounter.token })
    },
    onSuccess: () => {
      const store = useSessionStore.getState()
      if (store.sessionId === game?.sessionId && !store.live) store.retry()
    },
  })
}
