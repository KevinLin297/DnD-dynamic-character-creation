import { EventEmitter, once } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';
import { attachSessionUpdates } from '../services/sessionSockets.js';
import { supabase } from '../supabaseAdmin.ts';
import { sessionServiceInstance, SessionError } from '../services/sessions.js';

vi.mock('../supabaseAdmin.ts', () => ({ supabase: { channel: vi.fn() } }));

afterEach(() => vi.restoreAllMocks());

it('refreshes matching viewers on remote changes and drops a viewer who loses access', async () => {
    const feed = { on: vi.fn().mockReturnThis(), subscribe: vi.fn() };
    supabase.channel.mockReturnValue(feed);
    const io = new EventEmitter();
    io.sockets = { sockets: new Map() };
    attachSessionUpdates(io);
    const socket = new EventEmitter();
    socket.data = { userId: 'viewer', expiresAt: Date.now() + 60000 };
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
        socket.data = { userId: 'viewer', expiresAt: Date.now() + 60000 };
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
        expect(vi.getTimerCount()).toBe(1); // Token expiry remains until disconnect.
        socket.emit('disconnect');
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
        socket.data = { userId: 'viewer', expiresAt: Date.now() + 60000 };
        io.emit('connection', socket);
        const sessionId = crypto.randomUUID();
        const read = vi.spyOn(sessionServiceInstance, 'getSnapshot').mockClear()
            .mockRejectedValueOnce(new SessionError(500,'Temporary failure'))
            .mockResolvedValue({ sessionId, characterIds: [] });
        const received = vi.fn();
        socket.on('session:snapshot', received);
        socket.emit('session:watch', sessionId);
        await vi.advanceTimersByTimeAsync(5000);
        expect(read).toHaveBeenCalledTimes(2);
        expect(received).toHaveBeenCalledOnce();
        feed.subscribe.mock.calls[0][0]('SUBSCRIBED');
        await vi.advanceTimersByTimeAsync(5000);
        expect(read).toHaveBeenCalledTimes(3);
        await vi.advanceTimersByTimeAsync(5000);
        expect(read).toHaveBeenCalledTimes(4);
        socket.emit('session:unwatch');
        expect(vi.getTimerCount()).toBe(1); // Token expiry remains until disconnect.
        socket.emit('disconnect');
        expect(vi.getTimerCount()).toBe(0);
    } finally {
        vi.useRealTimers();
    }
});

it.each(['snapshot', 'error'])('ignores a delayed %s after switching sessions', async outcome => {
    const feed = { on: vi.fn().mockReturnThis(), subscribe: vi.fn() };
    supabase.channel.mockReturnValue(feed);
    const io = new EventEmitter();
    io.sockets = { sockets: new Map() };
    attachSessionUpdates(io);
    const socket = new EventEmitter();
    socket.data = { userId: 'viewer', expiresAt: Date.now() + 60000 };
    io.emit('connection', socket);
    const previous = crypto.randomUUID();
    const current = crypto.randomUUID();
    const delayed = Promise.withResolvers();
    const read = vi.spyOn(sessionServiceInstance, 'getSnapshot')
        .mockReturnValueOnce(delayed.promise)
        .mockResolvedValue({ sessionId: current });
    const received = vi.fn();
    const failed = vi.fn();
    socket.on('session:snapshot', received);
    socket.on('session:error', failed);
    try {
        socket.emit('session:watch', previous);
        socket.emit('session:watch', current);
        if (outcome === 'snapshot') delayed.resolve({ sessionId: previous });
        else delayed.reject(new SessionError(403, 'Lost access'));
        await delayed.promise.catch(() => {});
        expect(received).toHaveBeenCalledExactlyOnceWith({ sessionId: current });
        expect(failed).not.toHaveBeenCalled();

        const broadcast = feed.on.mock.calls[0][2];
        broadcast({ payload: { sessionId: previous } });
        broadcast({ payload: { sessionId: current } });
        await Promise.resolve();
        expect(read.mock.calls.map(([id]) => id)).toEqual([previous, current, current]);
        expect(received).toHaveBeenCalledTimes(2);
    } finally {
        socket.emit('disconnect');
    }
});

it('disconnects an idle viewer when the authenticated token expires', async () => {
    vi.useFakeTimers();
    try {
        supabase.channel.mockReturnValue({ on: vi.fn().mockReturnThis(), subscribe: vi.fn() });
        const io = new EventEmitter();
        attachSessionUpdates(io);
        const socket = new EventEmitter();
        socket.data = { userId: 'viewer', expiresAt: Date.now() + 1000 };
        socket.disconnect = vi.fn(() => socket.emit('disconnect'));
        io.emit('connection', socket);
        await vi.advanceTimersByTimeAsync(999);
        expect(socket.disconnect).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(socket.disconnect).toHaveBeenCalledWith(true);
    } finally {
        vi.useRealTimers();
    }
});
