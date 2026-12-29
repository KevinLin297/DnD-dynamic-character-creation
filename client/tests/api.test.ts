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
  const adapter = vi.fn(async config => { throw Object.assign(error, { config }); });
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

it('ignores a late unauthorized response after account change or token refresh', async () => {
  auth.getSession.mockResolvedValueOnce({data:{session:{access_token:'old'}}})
    .mockResolvedValue({data:{session:{access_token:'new'}}});
  await expect(api.get('/api/players', { adapter: async config => {
    throw { response: { status: 401 }, config };
  } })).rejects.toMatchObject({response:{status:401}});
  expect(auth.signOut).not.toHaveBeenCalled();
});

it('cancels a successful response that belongs to the previous account', async () => {
  auth.getSession.mockResolvedValueOnce({data:{session:{access_token:'old',user:{id:'A'}}}})
    .mockResolvedValue({data:{session:{access_token:'new',user:{id:'B'}}}});
  await expect(api.post('/api/players/images',{}, {adapter: async config => ({
    config, data:{imagePath:'old'}, status:200, statusText:'OK',headers:{},
  })})).rejects.toMatchObject({code:'ERR_CANCELED'});
});
