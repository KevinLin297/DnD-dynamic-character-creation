import { beforeEach, describe, expect, it, vi } from 'vitest';

const { generateContentMock } = vi.hoisted(() => ({ generateContentMock: vi.fn() }));
vi.mock('@google/genai', () => ({
  GoogleGenAI: vi.fn(function GoogleGenAI() {
    return { models: { generateContent: generateContentMock } };
  }),
}));
vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn(() => ({ storage: { from: vi.fn() } })) }));

import {
  GENERATION_UNAVAILABLE_MESSAGE,
  generate_npc_background,
  generate_npc_stats,
  generate_player_background,
  generate_player_stats,
} from '../controllers.js';

function response() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
}

describe('generation error responses', () => {
  beforeEach(() => {
    generateContentMock.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it.each([
    ['player background', generate_player_background],
    ['player stats', generate_player_stats],
    ['NPC background', generate_npc_background],
    ['NPC stats', generate_npc_stats],
  ])('preserves an upstream 503 for %s without exposing provider details', async (_endpoint, handler) => {
    generateContentMock.mockRejectedValue({ status: 503, message: 'secret provider failure' });
    const res = response();
    await handler({ body: {}, user: { id: 'user-1' } }, res);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith({ error: GENERATION_UNAVAILABLE_MESSAGE });
    expect(res.json).not.toHaveBeenCalledWith(expect.objectContaining({ error: expect.stringContaining('provider') }));
  });

  it('preserves existing background and stats rate-limit behavior', async () => {
    generateContentMock.mockRejectedValue({ status: 429 });
    for (const handler of [generate_player_background, generate_player_stats]) {
      const res = response();
      await handler({ body: {}, user: { id: 'user-1' } }, res);
      expect(res.status).toHaveBeenCalledWith(429);
      expect(res.json).toHaveBeenCalledWith({ error: 'Rate limit exceeded. Please try again later.' });
    }
  });

  it('preserves the existing generic background and stats failure behavior', async () => {
    generateContentMock.mockRejectedValue({ status: 500 });
    for (const handler of [generate_player_background, generate_player_stats]) {
      const res = response();
      await handler({ body: {}, user: { id: 'user-1' } }, res);
      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith({ error: 'An unexpected error occurred' });
    }
  });

  it('returns a sanitized bad-gateway response for malformed provider output', async () => {
    generateContentMock.mockResolvedValue({ text: '{"name":"Incomplete"}' });
    for (const handler of [generate_player_background, generate_player_stats]) {
      const res = response();
      await handler({ body: { ASbonuses: 1, stats: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, classes: [] }, user: { id: 'user-1' } }, res);
      expect(res.status).toHaveBeenCalledWith(502);
      expect(res.json).toHaveBeenCalledWith({ error: 'The generation provider returned an invalid response.' });
    }
  });
});
