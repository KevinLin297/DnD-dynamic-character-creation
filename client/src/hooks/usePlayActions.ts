import { useMutation, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import api from '../api';
import type { EditableInfo, PlayAction, PlayEntityKind, PlayState } from '../components/player_info';
import { playActionResponse } from '../validation/character';

export async function sendPlayAction(kind: PlayEntityKind, infoId: string, action: PlayAction) {
  const response = await api.post(`/api/${kind}/${infoId}/actions`, action);
  return playActionResponse(response.data);
}

export function playActionError(error: unknown) {
  if (axios.isAxiosError(error) && typeof error.response?.data?.error === 'string') return error.response.data.error;
  if (error instanceof Error && error.message) return error.message;
  return 'The action could not be completed. Try again.';
}

function mergeState<T extends EditableInfo>(entity: T, state: PlayState): T {
  return { ...entity, death_saves: state.death_saves ?? entity.death_saves, current_hp: state.current_hp, max_hp: state.max_hp, statuses: state.statuses, spell_slots: state.spell_slots, equipped_items: state.equipped_items };
}

export function usePlayActionMutation(kind: PlayEntityKind, infoId: string) {
  const queryClient = useQueryClient();

  const updateCache = (state: PlayState) => {
    const detailKey = [state.kind, state.id] as const;
    queryClient.setQueryData<EditableInfo>(detailKey, (existing) => existing ? mergeState(existing, state) : existing);
    // A partial play response must never advance the revision of stale children.
    void queryClient.invalidateQueries({ queryKey: detailKey });
    queryClient.setQueryData<EditableInfo[]>([state.kind], existing =>
      existing?.map(entry => String(entry.id) === state.id ? mergeState(entry, state) : entry),
    );
  };

  return useMutation({
    mutationFn: (action: PlayAction) => sendPlayAction(kind, infoId, action),
    onError: () => { void queryClient.invalidateQueries({ queryKey: [kind, infoId] }); },
    onSuccess: ({ actor, target }) => {
      updateCache(actor);
      if (target) updateCache(target);
    },
  });
}
