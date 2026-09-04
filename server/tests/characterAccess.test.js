import { describe, expect, it, vi } from 'vitest';
import { checkCharacterAccess } from '../services/characterAccess.js';

function createSupabaseMock({ data = null, error = null } = {}) {
  const maybeSingle = vi.fn().mockResolvedValue({ data, error });
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    maybeSingle,
  };

  return { from: vi.fn(() => query), query, maybeSingle };
}

describe('checkCharacterAccess', () => {
  it('rejects a missing character id', async () => {
    await expect(checkCharacterAccess(createSupabaseMock(), null, 'user-1')).rejects.toThrow('Character ID must be provided.');
  });

  it('rejects a missing user id', async () => {
    await expect(checkCharacterAccess(createSupabaseMock(), 'char-1', null)).rejects.toThrow('User ID must be provided.');
  });

  it('rejects a zero user id', async () => {
    await expect(checkCharacterAccess(createSupabaseMock(), 'char-1', 0)).rejects.toThrow('User ID cannot be zero.');
  });

  it('returns without querying for a new character id', async () => {
    const supabase = createSupabaseMock();

    await expect(checkCharacterAccess(supabase, '0', 'user-1')).resolves.toBeNull();
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('returns the matching character access record', async () => {
    const record = { id: 'char-1', user_id: 'user-1' };
    const supabase = createSupabaseMock({ data: record });

    await expect(checkCharacterAccess(supabase, 'char-1', 'user-1')).resolves.toEqual(record);
    expect(supabase.query.select).toHaveBeenCalledWith('id, user_id');
    expect(supabase.query.eq).toHaveBeenNthCalledWith(1, 'id', 'char-1');
    expect(supabase.query.eq).toHaveBeenNthCalledWith(2, 'user_id', 'user-1');
  });

  it('returns null when the character belongs to another user', async () => {
    await expect(checkCharacterAccess(createSupabaseMock(), 'char-1', 'user-1')).resolves.toBeNull();
  });

  it('propagates Supabase query errors', async () => {
    const supabaseError = new Error('database unavailable');

    await expect(checkCharacterAccess(createSupabaseMock({ error: supabaseError }), 'char-1', 'user-1')).rejects.toThrow('database unavailable');
  });
});
