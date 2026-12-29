import { beforeEach, expect, it, vi } from 'vitest';
import { createEmptyNpc, createEmptyPlayer } from '../src/components/player_info';
import { saveCharacter } from '../src/hooks/useSaveCharacter';
import api from '../src/api';

vi.mock('../src/api', () => ({ default: { post: vi.fn(), put: vi.fn() } }));

beforeEach(() => vi.resetAllMocks());

it.each(['players', 'npcs'] as const)('creates and updates %s with the correct response shape', async kind => {
  const npc = kind === 'npcs';
  const info = { ...(npc ? createEmptyNpc() : createEmptyPlayer()), name: 'Rook', id: '0' };
  const response = { data: { [npc ? 'npc' : 'player']: { ...info, sheet_revision: crypto.randomUUID(), id: '00000000-0000-4000-8000-000000000001' } } };
  vi.mocked(api.post).mockResolvedValueOnce(response);
  vi.mocked(api.put).mockResolvedValueOnce(response);

  const saved = await saveCharacter(kind, { info });
  expect(api.post).toHaveBeenCalledWith('/api/' + kind, expect.objectContaining({ name: 'Rook' }));
  expect(saved.id).toBe('00000000-0000-4000-8000-000000000001');
  expect('type' in saved).toBe(npc);
  await saveCharacter(kind, { info: saved });
  expect(api.put).toHaveBeenCalledWith('/api/' + kind + '/00000000-0000-4000-8000-000000000001', expect.objectContaining({ name: 'Rook' }));
});

it.each(['players', 'npcs'] as const)('uploads a portrait before updating %s without changing the original draft', async kind => {
  const npc = kind === 'npcs';
  const info = { ...(npc ? createEmptyNpc() : createEmptyPlayer()), sheet_revision: crypto.randomUUID(), id: '00000000-0000-4000-8000-000000000002' };
  const imageFile = new File(['portrait'], 'portrait.png', { type: 'image/png' });
  const uploaded = { imageUrl: 'https://example.com/portrait.png', imagePath: 'owner/portrait.png' };
  vi.mocked(api.post).mockResolvedValueOnce({ data: uploaded });
  vi.mocked(api.put).mockResolvedValueOnce({ data: { [npc ? 'npc' : 'player']: info } });
  await saveCharacter(kind, { info, imageFile });
  expect(api.post).toHaveBeenCalledExactlyOnceWith('/api/' + kind + '/images', expect.any(FormData));
  const form = vi.mocked(api.post).mock.calls[0][1] as FormData;
  expect(form.get('image')).toBe(imageFile);
  expect(api.put).toHaveBeenCalledExactlyOnceWith('/api/' + kind + '/00000000-0000-4000-8000-000000000002', expect.objectContaining({
    image_url: uploaded.imageUrl, image_path: uploaded.imagePath,
  }));
  expect(info.image_path).toBe('');
});

it('stops before saving when the upload response lacks a storage path', async () => {
  const imageFile = new File(['portrait'], 'portrait.png', { type: 'image/png' });
  vi.mocked(api.post).mockResolvedValueOnce({ data: { imageUrl: 'https://example.com/file' } });
  await expect(saveCharacter('players', { info: createEmptyPlayer(), imageFile }))
    .rejects.toThrow('invalid image upload response');
  expect(api.post).toHaveBeenCalledOnce();
  expect(api.put).not.toHaveBeenCalled();
});
