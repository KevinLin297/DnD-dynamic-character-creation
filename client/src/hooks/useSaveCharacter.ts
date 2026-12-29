import api from '../api';
import { npcSavePayload, playerSavePayload, saveResponse } from '../validation/character';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { EditableInfo, PlayEntityKind } from '../components/player_info';
import { saveNpc } from './useNpcs';
import { savePlayer } from './usePlayers';

type Section = 'inventory' | 'locations' | 'skills' | 'statuses' | 'background';
type SaveInput = { section?: Section; info: EditableInfo; imageFile?: File | null };

export async function saveCharacter(kind: PlayEntityKind, { info, imageFile, section }: SaveInput) {
  if (section) {
    const payload = 'type' in info ? npcSavePayload(info) : playerSavePayload(info);
    const { data } = await api.patch('/api/' + kind + '/' + info.id, {
      section, sheet_revision: info.sheet_revision, [section]: payload[section],
      ...(section === 'inventory' && { equipped_items: payload.equipped_items }),
    });
    return kind === 'players' ? saveResponse(data,'players') : saveResponse(data,'npcs');
  }
  if (kind === 'players') return savePlayer(info, imageFile);
  if (!('type' in info)) throw new Error('An NPC type is required.');
  return saveNpc(info, imageFile);
}

export function useSaveCharacter(kind: PlayEntityKind) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveInput) => saveCharacter(kind, input),
    onError: (_, { info }) => {
      if (info.id !== '0') void client.invalidateQueries({ queryKey: [kind, info.id] });
    },
    onSuccess: async saved => {
      await client.cancelQueries({ queryKey: [kind, saved.id] });
      client.setQueryData([kind, saved.id], saved);
      client.setQueryData<EditableInfo[]>([kind], existing => {
        if (!existing) return existing;
        const index = existing.findIndex(entry => String(entry.id) === String(saved.id));
        if (index === -1) return [...existing, saved];
        const next = [...existing];
        next[index] = saved;
        return next;
      });
    },
  });
}
