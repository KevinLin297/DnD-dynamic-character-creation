import { once } from 'node:events';
import { createServer, get } from 'node:http';
import { expect, it, vi } from 'vitest';

vi.mock('../supabaseAdmin.ts', () => ({ supabase: {} }));

function upgrade(port, origin) {
  return new Promise((resolve, reject) => {
    const request = get({
      host: '127.0.0.1', port, path: '/socket.io/?EIO=4&transport=websocket',
      headers: {
        Origin: origin, Connection: 'Upgrade', Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==',
      },
    });
    request.on('error', reject);
    request.on('upgrade', (response, socket) => {
      socket.destroy();
      resolve(response.statusCode);
    });
    request.on('response', response => {
      response.resume();
      resolve(response.statusCode);
    });
  });
}

it.each([
  [undefined, 'https://dnd-creator.me', 'https://other.example.org'],
  ['http://localhost, https://play.example.org/,', 'https://play.example.org', 'https://dnd-creator.me'],
])('checks socket upgrades with TRUSTED_ORIGINS=%s', async (origins, trusted, denied) => {
  vi.resetModules();
  vi.stubEnv('TRUSTED_ORIGINS', origins);
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const { createSessionServer } = await import('../sessionServer.js');
  const server = createServer();
  const io = createSessionServer(server);
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const { port } = server.address();
    expect(await upgrade(port, trusted)).toBe(101);
    expect(await upgrade(port, denied)).toBe(400);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('TRUSTED_ORIGINS'));
  } finally {
    await io.close();
    warn.mockRestore();
    vi.unstubAllEnvs();
  }
});
