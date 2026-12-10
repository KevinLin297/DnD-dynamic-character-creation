import { beforeEach, describe, expect, it, vi } from 'vitest';

const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn(() => ({ from })) }));
vi.mock('@google/genai', () => ({ GoogleGenAI: vi.fn(function GoogleGenAI() {}) }));
import { get_profile } from '../controllers.js';

describe('profile endpoint', () => {
  beforeEach(() => from.mockReset());

  async function request(result) {
    const query = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn().mockResolvedValue(result) };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    from.mockReturnValue(query);
    const res = { set: vi.fn(), status: vi.fn(), json: vi.fn() };
    res.status.mockReturnValue(res);
    await get_profile({ user: { id: 'authenticated-user' }, query: { id: 'other-user' } }, res);
    return { query, res };
  }

  it('selects only the authenticated user username and prevents HTTP caching', async () => {
    const { query, res } = await request({ data: { username: 'Archer' }, error: null });
    expect(from).toHaveBeenCalledWith('profiles');
    expect(query.select).toHaveBeenCalledWith('username');
    expect(query.eq).toHaveBeenCalledWith('id', 'authenticated-user');
    expect(res.set).toHaveBeenCalledWith('Cache-Control', 'no-store');
    expect(res.json).toHaveBeenCalledWith({ username: 'Archer' });
  });

  it('returns null for a missing profile', async () => {
    const { res } = await request({ data: null, error: null });
    expect(res.json).toHaveBeenCalledWith({ username: null });
  });

  it('does not expose database error details', async () => {
    const { res } = await request({ data: null, error: { message: 'private database detail' } });
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: 'Unable to load profile' });
  });

  it('handles unexpected database failures', async () => {
    const query = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn().mockRejectedValue(new Error('private detail')) };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    from.mockReturnValue(query);
    const res = { set: vi.fn(), status: vi.fn(), json: vi.fn() };
    res.status.mockReturnValue(res);
    await get_profile({ user: { id: 'user' } }, res);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: 'Unable to load profile' });
  });
});
