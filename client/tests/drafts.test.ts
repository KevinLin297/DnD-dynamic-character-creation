import { afterEach, expect, it, vi } from 'vitest';
import { draftStorage } from '../src/drafts';
import { createEmptyPlayer } from '../src/components/player_info';
import { draftForStorage } from '../src/validation/character';

afterEach(() => { vi.unstubAllGlobals(); });

it('keeps drafts separate across account changes and ignores legacy unowned data', () => {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
  localStorage.setItem('playerDraft', 'legacy');
  const first = draftStorage('first');
  const second = draftStorage('second');
  first.setItem('playerDraft', 'private');
  expect(second.getItem('playerDraft')).toBeNull();
  expect(draftStorage(null).getItem('playerDraft')).toBeNull();
  second.setItem('playerDraft', 'other');
  first.removeItem('playerDraft');
  expect(second.getItem('playerDraft')).toBe('other');
});

it('retains the object path without storing a signed URL', () => {
  const draft = draftForStorage({ ...createEmptyPlayer(), image_path: 'owner/photo.png', image_url: 'https://example.com/?token=secret' }, 'players');
  expect(draft.image_path).toBe('owner/photo.png');
  expect(draft.image_url).toBe('');
});
