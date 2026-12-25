import { isAxiosError } from 'axios'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import api from '../api'

export type Membership =
  | { sessionId: string; role: 'dm'; joinCode: string }
  | { sessionId: string; role: 'player'; characterId: string; name: string }

export function useSessionExit() {
  const client = useQueryClient()
  const navigate = useNavigate()
  const mutation = useMutation({
    mutationFn: async ({ sessionId, role }: Pick<Membership, 'sessionId' | 'role'>) => {
      const path = `/api/sessions/${sessionId}`
      try {
        await api.delete(role === 'dm' ? path : `${path}/members/me`)
      } catch (error) {
        // The DM or another tab may already have removed the seat.
        if (!isAxiosError(error) || error.response?.status !== 404) throw error
      }
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['players'] })
      void client.invalidateQueries({ queryKey: ['sessions'] })
      navigate('/session', { replace: true })
    },
  })
  function confirmExit(entry: Pick<Membership, 'sessionId' | 'role'>) {
    const question = entry.role === 'dm'
      ? 'End this session for everyone? This cannot be undone.'
      : 'Leave this session and remove your token?'
    if (window.confirm(question)) mutation.mutate(entry)
  }
  return { confirmExit, isPending: mutation.isPending, error: mutation.error }
}
