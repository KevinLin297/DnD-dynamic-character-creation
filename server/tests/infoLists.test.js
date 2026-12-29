import { beforeEach, describe, expect, it, vi } from 'vitest';

const { supabaseMock } = vi.hoisted(() => ({ supabaseMock: { from: vi.fn(), rpc: vi.fn(async () => ({ data: [] })) } }));
vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn(() => supabaseMock) }));
vi.mock('@google/genai', () => ({ GoogleGenAI: vi.fn(function GoogleGenAI() {}) }));

import { list_npcs, list_players } from '../controllers/characters.js';

function listQuery(result) {
  const query = { select: vi.fn(), eq: vi.fn().mockResolvedValue(result) };
  query.select.mockReturnValue(query);
  return query;
}

function response() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
}

describe('entity list responses', () => {
  beforeEach(() => supabaseMock.from.mockReset());

  it('returns players without a type field', async () => {
    supabaseMock.from.mockReturnValue(listQuery({ data: [{ id: 'player-1', name: 'Arannis', type: 'Player' }], error: null }));
    const res = response();
    await list_players({ user: { id: 'user-1' } }, res);
    expect(supabaseMock.from).toHaveBeenCalledWith('players');
    expect(res.json).toHaveBeenCalledWith({ players: [{ id: 'player-1', name: 'Arannis' }] });
  });

  it('returns NPCs with their reserved type field', async () => {
    const npc = { id: 'npc-1', name: 'Sildar', type: 'Non-Player Ally' };
    supabaseMock.from.mockReturnValue(listQuery({ data: [npc], error: null }));
    const res = response();
    await list_npcs({ user: { id: 'user-1' } }, res);
    expect(supabaseMock.from).toHaveBeenCalledWith('npcs');
    expect(res.json).toHaveBeenCalledWith({ npcs: [npc] });
  });
});
