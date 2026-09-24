import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyNpc, createEmptyPlayer } from '../src/components/player_info';

const { apiPostMock } = vi.hoisted(() => ({ apiPostMock: vi.fn() }));
vi.mock('../api', () => ({ default: { post: apiPostMock } }));

import {
  CharacterGenerationError,
  complete_character_generation,
  PLACEHOLDER_DISCLOSURE,
} from '../src/hooks/generate';

function httpError(status: number) {
  return { isAxiosError: true, response: { status } };
}

function completePlayer() {
  return {
    ...createEmptyPlayer(),
    name: 'Kept Name',
    gender: 'female',
    physical_description: 'Already described',
    background: 'Already written',
    str: 12,
    dex: 12,
    con: 12,
    int: 12,
    wis: 12,
    cha: 12,
    hp: 9,
    level: 1,
    alignment: 'neutral good',
    classes: ['Fighter'],
    titles: ['Scout'],
    races: ['Human'],
    locations: [{ id: 'location-1', clientId: 'client-1', name: 'Home', relation: 'Home', background: 'A village' }],
  };
}

describe('character generation fallback', () => {
  beforeEach(() => apiPostMock.mockReset());

  it('discloses the required placeholder message', () => {
    expect(PLACEHOLDER_DISCLOSURE).toBe('AI generation is temporarily unavailable. A placeholder character was used.');
  });

  it('uses the fallback on a background 503 and skips stats and appearance calls', async () => {
    apiPostMock.mockRejectedValueOnce(httpError(503));

    const result = await complete_character_generation(createEmptyPlayer(), 'players', true);

    expect(result.usedFallback).toBe(true);
    expect(result.info.name).toBe('Mara Stonepath');
    expect(apiPostMock).toHaveBeenCalledTimes(1);
    expect(apiPostMock).toHaveBeenCalledWith('/api/players/generation/background', expect.any(Object));
  });

  it('adapts the same fallback safely for an NPC', async () => {
    apiPostMock.mockRejectedValueOnce(httpError(503));

    const result = await complete_character_generation(createEmptyNpc(), 'npcs', true);

    expect(result.info).toMatchObject({ name: 'Mara Stonepath', type: 'Non-Player Neutral' });
    expect(apiPostMock).toHaveBeenCalledTimes(1);
    expect(apiPostMock).toHaveBeenCalledWith('/api/npcs/generation/background', expect.any(Object));
  });

  it('uses the fallback on a stats 503 and skips the later appearance call', async () => {
    apiPostMock.mockRejectedValueOnce(httpError(503));
    const player = { ...completePlayer(), level: 5, str: 0 };

    const result = await complete_character_generation(player, 'players', true);

    expect(result.usedFallback).toBe(true);
    expect(result.info.name).toBe('Kept Name');
    expect(result.info.locations[0].id).toBe('location-1');
    expect(apiPostMock).toHaveBeenCalledTimes(1);
    expect(apiPostMock.mock.calls[0][0]).toBe('/api/players/generation/stats');
  });

  it('uses the original draft after background succeeds and stats returns 503', async () => {
    apiPostMock
      .mockResolvedValueOnce({
        data: {
          name: 'AI replacement',
          gender: 'male',
          physical_description: 'AI description',
          background: 'AI background',
          alignment: 'chaotic evil',
          classes: ['Wizard'],
          titles: ['AI title'],
          races: ['Tiefling'],
          locations: [{ name: 'AI location', relation: 'AI relation', background: 'AI location background' }],
        },
      })
      .mockRejectedValueOnce(httpError(503));
    const original = {
      ...completePlayer(),
      id: 'player-1',
      name: 'Original Name',
      physical_description: 'Original description',
      background: '',
      image_path: 'user/original.png',
      level: 5,
      str: 0,
    };

    const result = await complete_character_generation(original, 'players', true);

    expect(result.usedFallback).toBe(true);
    expect(result.info).toMatchObject({
      id: 'player-1',
      name: 'Original Name',
      physical_description: 'Original description',
      image_url: '',
      image_path: 'user/original.png',
      classes: ['Fighter'],
    });
    expect(result.info.background).toBe('Mara is a dependable caravan guide who learned to protect travelers and map safe roads between distant settlements.');
    expect(result.info.locations).toEqual(original.locations);
    expect(result.info.locations[0]).toMatchObject({ id: 'location-1', clientId: 'client-1' });
    expect(apiPostMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/players/generation/background',
      '/api/players/generation/stats',
    ]);
  });

  it('uses the fallback on an appearance 503 while preserving character data', async () => {
    apiPostMock.mockRejectedValueOnce(httpError(503));
    const player = completePlayer();

    const result = await complete_character_generation(player, 'players', true);

    expect(result).toMatchObject({ usedFallback: true, info: { name: 'Kept Name', background: 'Already written' } });
    expect(apiPostMock).toHaveBeenCalledTimes(1);
    expect(apiPostMock.mock.calls[0][0]).toBe('/api/players/generation/appearance');
  });

  it('uses the original draft after stats succeeds and appearance returns 503', async () => {
    apiPostMock
      .mockResolvedValueOnce({ data: { str: 18, dex: 18, con: 18, int: 18, wis: 18, cha: 18 } })
      .mockRejectedValueOnce(httpError(503));
    const original = {
      ...completePlayer(),
      id: 'player-2',
      name: 'Original Scout',
      image_url: '',
      image_path: 'user/scout.png',
      level: 5,
      str: 2,
      dex: 0,
    };

    const result = await complete_character_generation(original, 'players', true);

    expect(result.usedFallback).toBe(true);
    expect(result.info).toMatchObject({
      id: 'player-2',
      name: 'Original Scout',
      image_path: 'user/scout.png',
      str: 2,
      dex: 12,
    });
    expect(result.info.locations).toEqual(original.locations);
    expect(result.info.locations[0]).toMatchObject({ id: 'location-1', clientId: 'client-1' });
    expect(apiPostMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/players/generation/stats',
      '/api/players/generation/appearance',
    ]);
  });

  it('does not hide non-503 generation failures', async () => {
    apiPostMock.mockRejectedValueOnce(httpError(502));

    await expect(complete_character_generation(createEmptyPlayer(), 'players', true))
      .rejects.toMatchObject<CharacterGenerationError>({ stage: 'background' });
    expect(apiPostMock).toHaveBeenCalledTimes(1);
  });

  it('preserves valid high-level hit points through generation', async () => {
    const player = { ...completePlayer(), hp: 120, level: 20 };
    const result = await complete_character_generation(player, 'players', false);
    expect(result).toMatchObject({ usedFallback: false, info: { hp: 120, level: 20 } });
    expect(apiPostMock).not.toHaveBeenCalled();
  });
});
