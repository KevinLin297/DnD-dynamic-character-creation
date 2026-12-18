import { expect, it, vi } from 'vitest';
import { createEmptyNpc, createEmptyPlayer } from '../src/components/player_info';
import { saveCharacter } from '../src/hooks/useSaveCharacter';
import api from '../src/api';

vi.mock('../src/api', () => ({ default: { post: vi.fn(), put: vi.fn() } }));

it.each(['players', 'npcs'] as const)('creates and updates %s with the correct response shape', async kind => {
  const npc = kind === 'npcs';
  const info = { ...(npc ? createEmptyNpc() : createEmptyPlayer()), name: 'Rook', id: '0' };
  const response = { data: { [npc ? 'npc' : 'player']: { ...info, id: '123' } } };
  vi.mocked(api.post).mockResolvedValueOnce(response);
  vi.mocked(api.put).mockResolvedValueOnce(response);

  const saved = await saveCharacter(kind, { info });
  expect(api.post).toHaveBeenCalledWith('/api/' + kind, expect.objectContaining({ name: 'Rook' }));
  expect(saved.id).toBe('123');
  expect('type' in saved).toBe(npc);
  await saveCharacter(kind, { info: saved });
  expect(api.put).toHaveBeenCalledWith('/api/' + kind + '/123', expect.objectContaining({ name: 'Rook' }));
});
