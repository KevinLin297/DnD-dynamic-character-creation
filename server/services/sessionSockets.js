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
        const expiry = setTimeout(() => socket.disconnect(true), socket.data.expiresAt - Date.now());
        expiry.unref();
        let watches = 0;
        let windowStart = Date.now();
        socket.on('session:watch', sessionId => {
            if (Date.now() - windowStart >= 60000) {
                watches = 0;
                windowStart = Date.now();
            }
            if (++watches > 30 || Date.now() >= socket.data.expiresAt) return socket.disconnect(true);
            stopWatching?.();
            if (!z.uuid().safeParse(sessionId).success) {
                socket.emit('session:error', sessionId, 'Invalid session ID');
                return;
            }
            let active = true;
            let loading = false;
            let dirty = false;
            let failures = 0;
            async function refresh() {
                dirty = true;
                if (loading) return;
                loading = true;
                // A change arriving during a read schedules one fresh snapshot after it.
                while (active && dirty) {
                    dirty = false;
                    try {
                        const snapshot = await sessionServiceInstance.getSnapshot(sessionId, socket.data.userId);
                        if (Date.now() >= socket.data.expiresAt) return socket.disconnect(true);
                        failures = 0;
                        if (active) socket.emit('session:snapshot', snapshot);
                    } catch (error) {
                        if (active) {
                            const status = error instanceof SessionError ? error.status : 500;
                            socket.emit('session:error', sessionId, error instanceof SessionError ? error.message : 'Session unavailable', status);
                            // The existing poll retries transient failures without spinning.
                            dirty = false;
                            if (status === 403 || status === 404 || ++failures >= 3) stopWatching();
                        }
                    }
                }
                loading = false;
            }
            const group = watchers.get(sessionId) ?? new Set();
            watchers.set(sessionId, group);
            group.add(refresh);
            // Even a subscribed broadcast feed can miss a deletion. Recheck access
            // through the same serialized read, including for externally edited rows.
            let ticks = 0;
            const check = setInterval(() => {
                // Fall back to five-second snapshots without re-subscribing the socket.
                if (live && ++ticks < 2) return;
                ticks = 0;
                void refresh();
            }, 5000);
            check.unref?.();
            stopWatching = () => {
                clearInterval(check);
                active = false;
                group.delete(refresh);
                if (!group.size) watchers.delete(sessionId);
                stopWatching = undefined;
            };
            socket.emit('session:live', live);
            void refresh();
        });
        socket.on('session:unwatch', () => stopWatching?.());
        socket.on('disconnect', () => { clearTimeout(expiry); stopWatching?.(); });
    });
}
