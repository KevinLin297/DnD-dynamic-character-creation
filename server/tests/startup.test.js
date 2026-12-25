import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { expect, it } from 'vitest';

it('exits with actionable guidance when another server owns the port', async () => {
    const listener = createServer().listen(0);
    await once(listener, 'listening');
    try {
        const { port } = listener.address();
        const result = spawnSync(process.execPath, ['server.js'], {
            cwd: new URL('../', import.meta.url),
            env: {
                ...process.env,
                PORT: String(port),
                SUPABASE_URL: 'http://127.0.0.1:54321',
                SUPABASE_SECRET_KEY: 'test-key',
                GEMINI_API_KEY: 'test-key',
                REDIS_URL: '',
            },
            encoding: 'utf8',
            timeout: 10000,
        });
        expect(result.error).toBeUndefined();
        expect(result.status).toBe(1);
        expect(result.stderr).toContain(`Port ${port} is already in use`);
        expect(result.stderr).not.toContain("Unhandled 'error' event");
    } finally {
        listener.close();
    }
}, 15000);
