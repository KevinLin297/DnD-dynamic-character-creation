import { supabase } from '../supabaseAdmin.ts';
import { sessionCache } from './sessionCache.js';

export class SessionError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

async function callSessionFunction(name, args) {
    const { data, error } = await supabase.rpc(name, args);
    if (error) {
        if (['PT403', 'PT404', 'PT409'].includes(error.code)) {
            throw new SessionError(Number(error.code.slice(2)), error.message);
        }
        throw new SessionError(500, 'Session database request failed');
    }
    return data;
}

export const sessionServiceInstance = {
    encounter(sessionId, userId, command) {
        return callSessionFunction('session_encounter', { p_session: sessionId, p_user: userId, p_command: command });
    },
    listSessions(userId) {
        return callSessionFunction('list_game_sessions', { p_user: userId });
    },
    createSession(userId) {
        return callSessionFunction('create_game_session', { p_user: userId });
    },
    resumeSession(sessionId, userId) {
        return callSessionFunction('resume_game_session', { p_session: sessionId, p_user: userId });
    },
    joinSession(userId, joinCode, characterId) {
        return callSessionFunction('join_game_session', {
            p_user: userId, p_code: joinCode, p_character: characterId,
        });
    },
    leaveSession(sessionId, userId) {
        return callSessionFunction('leave_game_session', { p_session: sessionId, p_user: userId });
    },
    endSession(sessionId, userId) {
        return callSessionFunction('end_game_session', { p_session: sessionId, p_user: userId });
    },
    async getSnapshot(sessionId, userId) {
        const cached = await sessionCache.read(sessionId);
        const { revision, characterIds, ...snapshot } = await callSessionFunction('read_game_session', {
            p_session: sessionId, p_user: userId, p_cached_revision: cached?.revision ?? null,
        });
        if (characterIds) {
            await sessionCache.write(sessionId, { revision, characterIds });
        }
        return { ...snapshot, characterIds: characterIds ?? cached.characterIds };
    },
};
