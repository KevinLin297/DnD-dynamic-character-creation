import { beforeEach, describe, expect, it, vi } from 'vitest';

const { supabaseMock } = vi.hoisted(() => ({ supabaseMock: { from: vi.fn() } }));
vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn(() => supabaseMock) }));
vi.mock('@google/genai', () => ({ GoogleGenAI: vi.fn(function GoogleGenAI() {}) }));

import { get_npc_locations, get_player_locations } from '../controllers/characters.js';

function ownerQuery(result) {
  const query = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn().mockResolvedValue(result) };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  return query;
}

function locationQuery(result) {
  const query = { select: vi.fn(), eq: vi.fn().mockResolvedValue(result) };
  query.select.mockReturnValue(query);
  return query;
}

function response() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
}

describe('entity location endpoints', () => {
  beforeEach(() => supabaseMock.from.mockReset());

  it.each([
    ['player', get_player_locations, 'players', 'player_locations', 'player_id'],
    ['npc', get_npc_locations, 'npcs', 'npc_locations', 'npc_id'],
  ])('returns owned %s locations from its corresponding table', async (_label, handler, ownerTable, locationTable, foreignKey) => {
    const owner = ownerQuery({ data: { id: 'info-1', user_id: 'user-1' }, error: null });
    const locations = [{ id: 'location-1', [foreignKey]: 'info-1' }];
    const location = locationQuery({ data: locations, error: null });
    supabaseMock.from.mockImplementation((table) => table === ownerTable ? owner : location);
    const res = response();

    await handler({ validated: { params: { infoId: 'info-1' } }, user: { id: 'user-1' } }, res);

    expect(supabaseMock.from).toHaveBeenNthCalledWith(1, ownerTable);
    expect(supabaseMock.from).toHaveBeenNthCalledWith(2, locationTable);
    expect(res.json).toHaveBeenCalledWith({ locations: [{ id: 'location-1' }] });
  });

  it('does not expose NPC locations to another user', async () => {
    const owner = ownerQuery({ data: null, error: null });
    supabaseMock.from.mockReturnValue(owner);
    const res = response();
    await get_npc_locations({ validated: { params: { infoId: 'npc-1' } }, user: { id: 'user-2' } }, res);
    expect(supabaseMock.from).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(404);
  });
});
