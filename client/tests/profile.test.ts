import { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../src/api', () => ({ default: { get } }));
vi.mock('../src/supabaseClient', () => ({ supabase: {} }));
import { profileQueryOptions } from '../src/hooks/useProfile';

describe('profile cache', () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  afterEach(() => { client.clear(); get.mockReset(); });

  it('reuses a fresh username and isolates accounts', async () => {
    get.mockResolvedValueOnce({ data: { username: 'Archer' } })
      .mockResolvedValueOnce({ data: { username: 'Mage' } });
    expect(await client.fetchQuery(profileQueryOptions('user-1'))).toEqual({ username: 'Archer' });
    expect(await client.fetchQuery(profileQueryOptions('user-1'))).toEqual({ username: 'Archer' });
    expect(get).toHaveBeenCalledTimes(1);
    expect(await client.fetchQuery(profileQueryOptions('user-2'))).toEqual({ username: 'Mage' });
    expect(client.getQueryData(['profile', 'user-1'])).toEqual({ username: 'Archer' });
    expect(get).toHaveBeenCalledWith('/api/profile', { signal: expect.any(AbortSignal) });
  });

  it('accepts missing profiles and rejects malformed responses', async () => {
    get.mockResolvedValueOnce({ data: { username: null } });
    expect(await client.fetchQuery(profileQueryOptions('user-1'))).toEqual({ username: null });
    get.mockResolvedValueOnce({ data: {} });
    await expect(client.fetchQuery(profileQueryOptions('user-2'))).rejects.toThrow('Invalid profile response');
  });

  it('disables profile fetching without an authenticated user', () => {
    expect(profileQueryOptions(null).enabled).toBe(false);
    expect(profileQueryOptions(undefined).enabled).toBe(false);
  });
});
