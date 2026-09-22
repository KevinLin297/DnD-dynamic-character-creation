import { describe, expect, it, vi } from 'vitest';
import { checkInfoAccess } from '../services/infoAccess.js';

function createSupabaseMock({ data = null, error = null } = {}) {
  const maybeSingle = vi.fn().mockResolvedValue({ data, error });
  const query = { select: vi.fn(), eq: vi.fn(), maybeSingle };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  return { from: vi.fn(() => query), query };
}

describe('checkInfoAccess', () => {
  it('queries the selected entity table and scopes ownership', async () => {
    const record = { id: 'npc-1', user_id: 'user-1' };
    const supabase = createSupabaseMock({ data: record });
    await expect(checkInfoAccess(supabase, 'npcs', 'npc-1', 'user-1')).resolves.toEqual(record);
    expect(supabase.from).toHaveBeenCalledWith('npcs');
    expect(supabase.query.eq).toHaveBeenNthCalledWith(1, 'id', 'npc-1');
    expect(supabase.query.eq).toHaveBeenNthCalledWith(2, 'user_id', 'user-1');
  });

  it('does not query for a new record id', async () => {
    const supabase = createSupabaseMock();
    await expect(checkInfoAccess(supabase, 'players', '0', 'user-1')).resolves.toBeNull();
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it.each([
    ['players', null, 'user-1', 'Record ID must be provided.'],
    ['players', 'player-1', null, 'User ID must be provided.'],
    ['quests', 'quest-1', 'user-1', 'Unsupported record table.'],
  ])('rejects invalid access arguments', async (table, id, userId, message) => {
    await expect(checkInfoAccess(createSupabaseMock(), table, id, userId)).rejects.toThrow(message);
  });
});
