import crypto from 'node:crypto';
import { checkInfoAccess } from './infoAccess.js';
import { supabase } from '../supabaseAdmin.ts';

export class SessionError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

export class sessionService {
    constructor() {
        this.sessionById = new Map();
        this.sessionIdByJoinCode = new Map();
        this.sessionIdByCharacterId = new Map();
    }


    createSession(dmUserId) {
        let sessionId = crypto.randomUUID();
        const session = {
            dmUserId,
            joinCode: null,
            members: new Map([[dmUserId, null]]),
        };
        while (this.sessionById.has(sessionId)) {
            sessionId = crypto.randomUUID();
        }
        let joinCode = crypto.randomBytes(3).toString('hex').toUpperCase();
        while (this.sessionIdByJoinCode.has(joinCode)) {
            joinCode = crypto.randomBytes(3).toString('hex').toUpperCase();
        }
        session.joinCode = joinCode;
        this.sessionById.set(sessionId, session);
        this.sessionIdByJoinCode.set(joinCode, sessionId);
        return { sessionId, joinCode };
    }

    async joinSession(userId, joinCode, characterId) {
        const sessionId = this.sessionIdByJoinCode.get(joinCode);
        if (!sessionId) {
            throw new SessionError(404, 'Invalid join code');
        }

        const character = await checkInfoAccess(supabase, 'players', characterId, userId);
        if (!character) {
            throw new SessionError(404, 'Character not found or does not belong to user');
        }
        
        const session = this.sessionById.get(sessionId);
        if (!session) {
            throw new SessionError(404, 'Session not found');
        }

        if (session.members.get(userId) === characterId) {
            return { sessionId };
        }
        if (session.members.has(userId)) {
            throw new SessionError(409, 'User already in session with a different character');
        }
        if (this.sessionIdByCharacterId.has(characterId)) {
            throw new SessionError(409, 'Character already in a session');
        }

        session.members.set(userId, characterId);
        this.sessionIdByCharacterId.set(characterId, sessionId);
        return { sessionId};
    }

    leaveSession(sessionId, userId) {
        const session = this.sessionById.get(sessionId);
        if (!session) {
            throw new SessionError(404, 'Session not found');
        }
        if (!session.members.has(userId)) {
            throw new SessionError(403, 'User not in session');
        }
        if (session.dmUserId === userId) {
            throw new SessionError(403, 'DM cannot leave the session, they must end it');
        }
        const characterId = session.members.get(userId);
        this.sessionIdByCharacterId.delete(characterId);
        session.members.delete(userId);
    }

    endSession(sessionId, userId) {
        const session = this.sessionById.get(sessionId);
        if (!session) {
            throw new SessionError(404, 'Session not found');
        }
        if (session.dmUserId !== userId) {
            throw new SessionError(403, 'Only the DM can end the session');
        }

        for (const characterId of session.members.values()) {
            if (characterId !== null) {
                this.sessionIdByCharacterId.delete(characterId);
            }
        }
        this.sessionById.delete(sessionId);
        this.sessionIdByJoinCode.delete(session.joinCode);
    }

    //will return more player info in the future, for now just returns sessionId, joinCode, and members
    getSnapshot(sessionId, userId) {
        const session = this.sessionById.get(sessionId);
        if (!session){
            throw new SessionError(404, 'Session not found');
        }
        if (!session.members.has(userId)) {
            throw new SessionError(403, 'User not in session');
        }
        const isDm = session.dmUserId === userId;
        return {
            sessionId,
            viewer: {
                role: isDm ? 'dm' : 'player',
                characterId: session.members.get(userId),
            },
            characterIds: [...session.members.values()].filter(id => id !== null),
            ...(isDm ? { joinCode: session.joinCode } : {}),
        };
    }
}
    
export const sessionServiceInstance = new sessionService();