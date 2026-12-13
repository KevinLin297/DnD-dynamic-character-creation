import { createClient } from 'redis';
import { z } from 'zod';

const roster = z.object({ revision: z.uuid(), characterIds: z.array(z.uuid()) });
let client;

function readyClient() {
    if (!process.env.REDIS_URL) return;
    if (!client) {
        client = createClient({
            url: process.env.REDIS_URL,
            disableOfflineQueue: true,
            commandOptions: { timeout: 300 },
            socket: { connectTimeout: 1000 },
        });
        client.on('error', () => {}); // Redis is optional. Reads fall back to Postgres.
        client.connect().catch(() => {});
    }
    return client.isReady ? client : undefined;
}

const key = id => `dnd:session:${id}:roster:v1`;

export const sessionCache = {
    async read(id) {
        try {
            const raw = await readyClient()?.get(key(id));
            if (raw) return roster.safeParse(JSON.parse(raw)).data;
        } catch { /* Unavailable cache or malformed entry. */ }
        return null;
    },
    async write(id, data) {
        try {
            await readyClient()?.set(key(id), JSON.stringify(data), { EX: 300 });
        } catch { /* The database has already supplied the current roster. */ }
    },
};
