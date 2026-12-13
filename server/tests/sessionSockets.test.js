import { EventEmitter, once } from 'node:events';
import { expect, it, vi } from 'vitest';
import { attachSessionUpdates } from '../services/sessionSockets.js';
import { supabase } from '../supabaseAdmin.ts';
import { sessionServiceInstance, SessionError } from '../services/sessions.js';

vi.mock('../supabaseAdmin.ts', () => ({ supabase: { channel: vi.fn() } }));

it('refreshes matching viewers on remote changes and drops a viewer who loses access', async () => {
    const feed = { on: vi.fn().mockReturnThis(), subscribe: vi.fn() };
    supabase.channel.mockReturnValue(feed);
    const io = new EventEmitter();
    io.sockets = { sockets: new Map() };
    attachSessionUpdates(io);
    const socket = new EventEmitter();
    socket.data = { userId: 'viewer' };
    io.emit('connection', socket);
    const sessionId = crypto.randomUUID();
    const read = vi.spyOn(sessionServiceInstance, 'getSnapshot')
        .mockResolvedValueOnce({ sessionId, characterIds: [] })
        .mockRejectedValueOnce(new SessionError(403, 'User not in session'));
    const first = once(socket, 'session:snapshot');
    socket.emit('session:watch', sessionId);
    expect(await first).toEqual([{ sessionId, characterIds: [] }]);
    const broadcast = feed.on.mock.calls[0][2];
    broadcast({ payload: { sessionId: crypto.randomUUID() } });
    const denied = once(socket, 'session:error');
    broadcast({ payload: { sessionId } });
    expect(await denied).toEqual([sessionId, 'User not in session']);
    broadcast({ payload: { sessionId } });
    expect(read.mock.calls).toEqual([[sessionId, 'viewer'], [sessionId, 'viewer']]);
});
