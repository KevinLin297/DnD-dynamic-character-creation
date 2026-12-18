import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { EditableInfo, PlayEntityKind } from '../components/player_info';
import { saveNpc } from './useNpcs';
import { savePlayer } from './usePlayers';

type SaveInput = { info: EditableInfo; imageFile?: File | null };

export function saveCharacter(kind: PlayEntityKind, { info, imageFile }: SaveInput) {
  if (kind === 'players') return savePlayer(info, imageFile);
  if (!('type' in info)) throw new Error('An NPC type is required.');
  return saveNpc(info, imageFile);
}

export function useSaveCharacter(kind: PlayEntityKind) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveInput) => saveCharacter(kind, input),
    onSuccess: saved => {
      client.setQueryData([kind, saved.id], saved);
      client.setQueryData<EditableInfo[]>([kind], existing => {
        if (!existing) return [saved];
        const index = existing.findIndex(entry => String(entry.id) === String(saved.id));
        if (index === -1) return [...existing, saved];
        const next = [...existing];
        next[index] = saved;
        return next;
      });
    },
  });
}
