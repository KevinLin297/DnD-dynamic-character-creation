import { Server } from 'socket.io';
import { authenticateSocket } from './auth/socketAuth.js';
import { allowed, corsOptions } from './security.js';

export function createSessionServer(httpServer) {
  const io = new Server(httpServer, {
    cors: corsOptions,
    maxHttpBufferSize: 16384,
    transports: ['websocket'],
    allowRequest: (req, done) => done(null, allowed(req.headers.origin)),
  });
  io.engine.on('connection_error', ({ code, message }) => {
    // Never log handshake headers, credentials or query strings.
    if (code === 4) console.warn('Socket.IO origin rejected. Check TRUSTED_ORIGINS against the public frontend URL.');
    else console.warn('Socket.IO handshake failed', code, message);
  });
  io.use(authenticateSocket);
  return io;
}
