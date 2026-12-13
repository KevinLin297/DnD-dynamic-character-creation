import { beforeEach, expect, it, vi } from 'vitest';
import { authenticateSocket } from '../auth/socketAuth.js';
import { supabase } from '../supabaseAdmin.ts';

vi.mock('../supabaseAdmin.ts', () => ({ supabase: { auth: { getUser: vi.fn() } } }));
beforeEach(() => vi.resetAllMocks());

async function handshake(auth) {
    const socket = { handshake: { auth }, data: {} };
    const next = vi.fn();
    await authenticateSocket(socket, next);
    return { socket, next };
}

it('identifies a socket using the verified Supabase user', async () => {
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'verified' } } });
    const { socket, next } = await handshake({ token: 'access-token', userId: 'untrusted' });
    expect(supabase.auth.getUser).toHaveBeenCalledWith('access-token');
    expect(socket.data.userId).toBe('verified');
    expect(next).toHaveBeenCalledWith();
});

it.each([undefined, {}, { token: ' ' }, { token: 42 }])('rejects missing or malformed credentials', async (auth) => {
    const { next } = await handshake(auth);
    expect(next).toHaveBeenCalledWith(new Error('Unauthorized'));
    expect(supabase.auth.getUser).not.toHaveBeenCalled();
});

it('rejects invalid tokens and verification failures', async () => {
    supabase.auth.getUser
        .mockResolvedValueOnce({ data: { user: null }, error: new Error('Expired') })
        .mockRejectedValueOnce(new Error('Unavailable'));
    for (const token of ['expired', 'unverifiable']) {
        const { socket, next } = await handshake({ token });
        expect(socket.data).toEqual({});
        expect(next).toHaveBeenCalledWith(new Error('Unauthorized'));
    }
});
