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
    expect(await denied).toEqual([sessionId, 'User not in session', 403]);
    broadcast({ payload: { sessionId } });
    expect(read.mock.calls).toEqual([[sessionId, 'viewer'], [sessionId, 'viewer']]);
});

it('detects a deletion even when the subscribed feed misses the change', async () => {
    vi.useFakeTimers();
    try {
        const feed = { on: vi.fn().mockReturnThis(), subscribe: vi.fn(cb => cb('SUBSCRIBED')) };
        supabase.channel.mockReturnValue(feed);
        const io = new EventEmitter();
        io.sockets = { sockets: new Map() };
        attachSessionUpdates(io);
        const socket = new EventEmitter();
        socket.data = { userId: 'viewer' };
        io.emit('connection', socket);
        const sessionId = crypto.randomUUID();
        const read = vi.spyOn(sessionServiceInstance, 'getSnapshot').mockClear()
            .mockResolvedValueOnce({ sessionId, characterIds: [] })
            .mockRejectedValueOnce(new SessionError(404, 'Session not found'));
        const denied = vi.fn();
        socket.on('session:error', denied);
        socket.emit('session:watch', sessionId);
        await vi.advanceTimersByTimeAsync(30000);
        expect(denied).toHaveBeenCalledWith(sessionId, 'Session not found', 404);
        expect(read).toHaveBeenCalledTimes(2);
        expect(vi.getTimerCount()).toBe(0);
    } finally {
        vi.useRealTimers();
    }
});

it('uses one polling schedule per viewer and stops it on unwatch', async () => {
    vi.useFakeTimers();
    try {
        const feed = { on: vi.fn().mockReturnThis(), subscribe: vi.fn() };
        supabase.channel.mockReturnValue(feed);
        const io = new EventEmitter();
        io.sockets = { sockets: new Map() };
        attachSessionUpdates(io);
        const socket = new EventEmitter();
        socket.data = { userId: 'viewer' };
        io.emit('connection', socket);
        const sessionId = crypto.randomUUID();
        const read = vi.spyOn(sessionServiceInstance, 'getSnapshot').mockClear()
            .mockResolvedValue({ sessionId, characterIds: [] });
        socket.emit('session:watch', sessionId);
        await vi.advanceTimersByTimeAsync(5000);
        expect(read).toHaveBeenCalledTimes(2);
        feed.subscribe.mock.calls[0][0]('SUBSCRIBED');
        await vi.advanceTimersByTimeAsync(5000);
        expect(read).toHaveBeenCalledTimes(3);
        await vi.advanceTimersByTimeAsync(5000);
        expect(read).toHaveBeenCalledTimes(4);
        socket.emit('session:unwatch');
        expect(vi.getTimerCount()).toBe(0);
    } finally {
        vi.useRealTimers();
    }
});
