import { beforeEach, describe, expect, it, vi } from 'vitest';

const { supabaseMock } = vi.hoisted(() => ({ supabaseMock: { from: vi.fn() } }));
vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn(() => supabaseMock) }));
vi.mock('@google/genai', () => ({ GoogleGenAI: vi.fn(function GoogleGenAI() {}) }));

import { get_copy_item, get_copy_location } from '../controllers/characters.js';

function singleQuery(result) {
  const query = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn().mockResolvedValue(result) };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  return query;
}

function response() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
}

describe('copy source lookups', () => {
  beforeEach(() => {
    supabaseMock.from.mockReset();
  });

  it('returns an owned item without exposing its owner ID', async () => {
    supabaseMock.from
      .mockReturnValueOnce(singleQuery({ data: { id: 42, player_id: 'player-1', npc_id: null, name: 'Sword' }, error: null }))
      .mockReturnValueOnce(singleQuery({ data: { id: 'player-1', user_id: 'user-1' }, error: null }));
    const res = response();

    await get_copy_item({ validated: { params: { itemId: '42' } }, user: { id: 'user-1' } }, res);

    expect(supabaseMock.from.mock.calls.map(([table]) => table)).toEqual(['items', 'players']);
    expect(res.json).toHaveBeenCalledWith({ item: { id: '42', name: 'Sword' } });
  });

  it('returns an owned location from the explicitly selected owner table', async () => {
    supabaseMock.from
      .mockReturnValueOnce(singleQuery({ data: { id: 17, npc_id: 'npc-1', name: 'Keep', relation: 'Home', background: 'Stone' }, error: null }))
      .mockReturnValueOnce(singleQuery({ data: { id: 'npc-1', user_id: 'user-1' }, error: null }));
    const res = response();

    await get_copy_location({ validated: { params: { ownerKind: 'npcs', locationId: '17' } }, user: { id: 'user-1' } }, res);

    expect(supabaseMock.from.mock.calls.map(([table]) => table)).toEqual(['npc_locations', 'npcs']);
    expect(res.json).toHaveBeenCalledWith({ location: { id: '17', name: 'Keep', relation: 'Home', background: 'Stone' } });
  });

  it('does not reveal an unowned copy source', async () => {
    supabaseMock.from
      .mockReturnValueOnce(singleQuery({ data: { id: 42, player_id: 'player-1', npc_id: null, name: 'Sword' }, error: null }))
      .mockReturnValueOnce(singleQuery({ data: null, error: null }));
    const res = response();

    await get_copy_item({ validated: { params: { itemId: '42' } }, user: { id: 'other-user' } }, res);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ error: 'Item not found' });
  });
});
