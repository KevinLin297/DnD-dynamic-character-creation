import { afterEach, expect, it, vi } from 'vitest';
import api from '../src/api';

const auth = vi.hoisted(() => ({ getSession: vi.fn(), signOut: vi.fn() }));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth }) }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it.each([401, 403, 409, 500])('handles HTTP %i without losing unrelated browser data', async status => {
  const removeItem = vi.fn();
  const dispatchEvent = vi.fn();
  vi.stubGlobal('localStorage', { removeItem });
  vi.stubGlobal('window', { dispatchEvent });
  auth.getSession.mockResolvedValue({ data: { session: { access_token: 'test-token' } } });
  const error = { response: { status } };
  const adapter = vi.fn().mockRejectedValue(error);
  await expect(api.get('/api/players', { adapter })).rejects.toBe(error);
  expect(adapter.mock.calls[0][0].headers.Authorization).toBe('Bearer test-token');
  if (status === 401) {
    expect(auth.signOut).toHaveBeenCalledOnce();
    expect(removeItem.mock.calls.flat().sort()).toEqual(['characters', 'npcDraft', 'playerDraft', 'user']);
    expect(dispatchEvent).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ type: 'auth-expired' }));
  } else {
    expect(auth.signOut).not.toHaveBeenCalled();
    expect(removeItem).not.toHaveBeenCalled();
    expect(dispatchEvent).not.toHaveBeenCalled();
  }
});
