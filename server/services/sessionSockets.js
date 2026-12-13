import { z } from 'zod';
import { sessionServiceInstance, SessionError } from './sessions.js';
import { supabase } from '../supabaseAdmin.ts';

export function attachSessionUpdates(io) {
    // Each replica receives the same committed changes and updates its own viewers.
    const channel = supabase.channel('game-session-updates', { config: { private: true } });
    let live = false;
    const watchers = new Map();

    channel.on('broadcast', { event: 'changed' }, ({ payload }) => {
        for (const refresh of watchers.get(payload?.sessionId) ?? []) refresh();
    }).subscribe(status => {
        live = status === 'SUBSCRIBED';
        for (const socket of io.sockets.sockets.values()) socket.emit('session:live', live);
        if (live) {
            for (const group of watchers.values()) for (const refresh of group) refresh();
        }
    });

    io.on('connection', socket => {
        let stopWatching;
        socket.on('session:watch', sessionId => {
            stopWatching?.();
            if (!z.uuid().safeParse(sessionId).success) {
                socket.emit('session:error', sessionId, 'Invalid session ID');
                return;
            }
            let active = true;
            let loading = false;
            let dirty = false;
            async function refresh() {
                dirty = true;
                if (loading) return;
                loading = true;
                // A change arriving during a read schedules one fresh snapshot after it.
                while (active && dirty) {
                    dirty = false;
                    try {
                        const snapshot = await sessionServiceInstance.getSnapshot(sessionId, socket.data.userId);
                        if (active) socket.emit('session:snapshot', snapshot);
                    } catch (error) {
                        if (active) {
                            socket.emit('session:error', sessionId, error instanceof SessionError ? error.message : 'Session unavailable');
                            stopWatching();
                        }
                    }
                }
                loading = false;
            }
            const group = watchers.get(sessionId) ?? new Set();
            watchers.set(sessionId, group);
            group.add(refresh);
            stopWatching = () => {
                active = false;
                group.delete(refresh);
                if (!group.size) watchers.delete(sessionId);
                stopWatching = undefined;
            };
            socket.emit('session:live', live);
            void refresh();
        });
        socket.on('session:unwatch', () => stopWatching?.());
        socket.on('disconnect', () => stopWatching?.());
    });
}
