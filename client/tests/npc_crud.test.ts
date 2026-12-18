import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyNpc, type NpcInfo } from '../src/components/player_info';

const { apiDeleteMock, apiGetMock } = vi.hoisted(() => ({
  apiDeleteMock: vi.fn(),
  apiGetMock: vi.fn(),
}));
vi.mock('../src/api', () => ({ default: { delete: apiDeleteMock, get: apiGetMock } }));

import {
  clearMatchingNpcDraft,
  deleteNpc,
  fetchNpcLocations,
  removeNpcFromList,
} from '../src/hooks/useNpcs';

describe('NPC CRUD isolation', () => {
  beforeEach(() => {
    apiDeleteMock.mockReset();
    apiGetMock.mockReset();
  });

  it('uses NPC-specific location and delete endpoints', async () => {
    apiGetMock.mockResolvedValue({ data: { locations: [] } });
    apiDeleteMock.mockResolvedValue({});

    await fetchNpcLocations('npc-1');
    await deleteNpc('npc-1');

    expect(apiGetMock).toHaveBeenCalledWith('/api/npcs/npc-1/locations');
    expect(apiDeleteMock).toHaveBeenCalledWith('/api/npcs/npc-1');
  });

  it('removes only the matching NPC from the NPC cache', () => {
    const first = { ...createEmptyNpc(), id: 'npc-1' };
    const second = { ...createEmptyNpc(), id: 'npc-2' };
    expect(removeNpcFromList([first, second], 'npc-1')).toEqual([second]);
  });

  it('clears only a matching NPC draft and never accesses the player draft', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: vi.fn((key: string) => values.get(key) ?? null),
      setItem: vi.fn((key: string, value: string) => values.set(key, value)),
    };
    const npc = { ...createEmptyNpc(), id: 'npc-1' } satisfies NpcInfo;
    values.set('npcDraft', JSON.stringify(npc));

    clearMatchingNpcDraft(storage, 'npc-2');
    expect(storage.setItem).not.toHaveBeenCalled();

    clearMatchingNpcDraft(storage, 'npc-1');
    expect(storage.setItem).toHaveBeenCalledWith('npcDraft', JSON.stringify(createEmptyNpc()));
    expect(storage.getItem).not.toHaveBeenCalledWith('playerDraft');
  });
});
