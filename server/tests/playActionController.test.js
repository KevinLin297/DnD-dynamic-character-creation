import { beforeEach, describe, expect, it, vi } from 'vitest';

const { supabaseMock } = vi.hoisted(() => ({ supabaseMock: { from: vi.fn() } }));
vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn(() => supabaseMock) }));
vi.mock('@google/genai', () => ({ GoogleGenAI: vi.fn(function GoogleGenAI() {}) }));

import { play_player_action } from '../controllers/characters.js';

function fetchQuery(result) {
  const query = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn().mockResolvedValue(result) };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  return query;
}

function updateQuery(result) {
  const query = { update: vi.fn(), eq: vi.fn(), select: vi.fn(), single: vi.fn().mockResolvedValue(result) };
  query.update.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.select.mockReturnValue(query);
  return query;
}

function response() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
}

const player = { id: 'player-1', current_hp: 8, max_hp: 10, statuses: [], spell_slots: { '1': 1 } };

describe('play action controller ownership', () => {
  beforeEach(() => supabaseMock.from.mockReset());

  it('updates only play fields for an owned actor and scopes the update by user', async () => {
    const update = updateQuery({ data: { ...player, current_hp: 5 }, error: null });
    supabaseMock.from.mockReturnValueOnce(fetchQuery({ data: player, error: null })).mockReturnValueOnce(update);
    const res = response();

    await play_player_action({ user: { id: 'user-1' }, validated: { params: { infoId: 'player-1' }, body: { type: 'damage', amount: 3 } } }, res);

    expect(update.update).toHaveBeenCalledWith({ current_hp: 5 });
    expect(update.eq).toHaveBeenNthCalledWith(1, 'id', 'player-1');
    expect(update.eq).toHaveBeenNthCalledWith(2, 'user_id', 'user-1');
    expect(res.json).toHaveBeenCalledWith({ actor: expect.objectContaining({ kind: 'players', current_hp: 5 }) });
  });

  it('rejects an unowned damage target without issuing an update', async () => {
    supabaseMock.from
      .mockReturnValueOnce(fetchQuery({ data: player, error: null }))
      .mockReturnValueOnce(fetchQuery({ data: null, error: null }));
    const res = response();

    await play_player_action({ user: { id: 'user-1' }, validated: { params: { infoId: 'player-1' }, body: { type: 'deal_damage', targetKind: 'npcs', targetId: 'npc-2', amount: 3 } } }, res);

    expect(supabaseMock.from).toHaveBeenCalledTimes(2);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ error: 'Damage target not found' });
  });
});
