import { describe, expect, it } from 'vitest';
import { createEmptyNpc, createEmptyPlayer } from '../src/components/player_info';
import {
  imageFileError,
  entityListResponse,
  backgroundResponse,
  locationError,
  locationsResponse,
  normalizePlayerDraft,
  npcSavePayload,
  playerSavePayload,
  saveResponse,
  statsResponse,
} from '../src/validation/character';

describe('client character validation', () => {
  it('keeps old partial drafts usable while bounding numeric values', () => {
    const player = normalizePlayerDraft({ name: 42 as never, str: 99, locations: [{ name: 'Home' } as never] });
    expect(player).toMatchObject({ id: '0', name: '', str: 20 });
    expect(player.locations[0]).toMatchObject({ name: 'Home', relation: '', background: '', clientId: expect.any(String) });
  });

  it('strips UI and server-owned IDs from create/update save payloads', () => {
    const player = { ...createEmptyPlayer(), id: 'player-1', hp: 120, locations: [{ id: 'location-1', clientId: 'ui-id', name: 'Home', relation: 'Home', background: 'Village' }] };
    const payload = playerSavePayload(player);
    expect(payload).not.toHaveProperty('id');
    expect(payload.locations[0]).toEqual({ id: 'location-1', name: 'Home', relation: 'Home', background: 'Village' });
    expect(payload.hp).toBe(120);
    expect(npcSavePayload({ ...createEmptyNpc(), id: 'npc-1' })).not.toHaveProperty('id');
  });

  it('uses matching image and location constraints', () => {
    expect(imageFileError({ type: 'image/svg+xml', size: 1 } as File)).toContain('JPEG');
    expect(imageFileError({ type: 'image/png', size: 5 * 1024 * 1024 + 1 } as File)).toContain('5 MiB');
    expect(locationError({ name: '', relation: 'Home', background: 'Village' })).toBe('All location fields are required.');
  });

  it('normalizes valid entity, save, location, and generated API responses', () => {
    const player = { ...createEmptyPlayer(), id: 'player-1', name: 'Mara', hp: 120, user_id: 'server-only' };
    expect(entityListResponse({ players: [player] }, 'players')[0]).toMatchObject({ id: 'player-1', name: 'Mara', hp: 120 });
    expect(saveResponse({ player }, 'players')).not.toHaveProperty('user_id');
    expect(locationsResponse({ locations: [{ id: 'loc-1', name: 'Home', relation: 'Home', background: 'Village' }] })[0].clientId).toEqual(expect.any(String));
    expect(backgroundResponse({ name: 'Generated', classes: ['Wizard'] }, 'players')).toMatchObject({ name: 'Generated' });
    expect(statsResponse({ str: 10, dex: 11, con: 12, int: 13, wis: 14, cha: 15 })).toMatchObject({ cha: 15 });
  });

  it('rejects malformed API response shapes instead of spreading them into UI state', () => {
    expect(() => entityListResponse({ players: {} }, 'players')).toThrow('invalid players list');
    expect(() => saveResponse({ player: 'not-an-object' }, 'players')).toThrow('invalid players save');
    expect(() => locationsResponse({ locations: [{ name: 3 }] })).toThrow('invalid locations');
    expect(() => statsResponse({ str: 20 })).toThrow('invalid stats');
  });
});
