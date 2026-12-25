import { useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../api'
import type { SessionSnapshot, TokenSymbol, Disposition } from '../socket'
import { useSessionStore } from '../stores/sessionStore'

type Command =
  | { type: 'start' | 'next' | 'finish' | 'action' }
  | { type: 'icon'; targetId: string | null; icon: TokenSymbol }
  | { type: 'traverse' }
  | { type: 'pickup'; cell: number }
  | { type: 'move'; targetId: string; cell: number }
  | { type: 'spawn'; name: string; hp: number; disposition?: Disposition }
  | { type: 'disposition'; targetId: string; disposition: Disposition }
  | { type: 'heal_npc'; targetId: string; amount: number }
  | { type: 'import'; npcId: string }
  | { type: 'damage'; actorId: string; attack: string; slot?: string; targetKind: 'players' | 'npcs'; targetId: string }

export function useEncounterCommand(game?: SessionSnapshot) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (command: Command) => {
      if (!game) throw new Error('Session unavailable')
      const response = await api.post<{ amount: number }>(`/api/sessions/${game.sessionId}/encounter`, { ...command, token: game.encounter.token })
      return response?.data?.amount
    },
    onSuccess: (_, command) => {
      if (command.type === 'pickup' && game?.viewer.characterId) {
        void client.invalidateQueries({ queryKey: ['players', game.viewer.characterId] })
      }
      if (command.type === 'damage' && command.slot && game?.viewer.role === 'player') {
        void client.invalidateQueries({ queryKey: ['players', command.actorId] })
      }
      const store = useSessionStore.getState()
      if (store.sessionId === game?.sessionId && !store.live) store.retry()
    },
  })
}
