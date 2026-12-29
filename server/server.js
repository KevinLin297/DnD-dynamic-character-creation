import 'dotenv/config';
import { quotaStore } from './services/quotaStore.js';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { allowed, corsOptions, safeError } from './security.js';
import express from 'express';
import { jsonBody } from './validation/jsonBody.js';
import { createServer } from 'node:http';
import { createSessionServer } from './sessionServer.js';
import { attachSessionUpdates } from './services/sessionSockets.js';
import cors from 'cors';
import router from './routes.js';
import { validate } from './validation/middleware.js';
import { contracts } from './validation/schemas.js';

const app = express();
// Only accept forwarded addresses from explicitly configured ingress networks.
if (process.env.TRUSTED_PROXY) app.set('trust proxy', process.env.TRUSTED_PROXY);

app.use(helmet({ strictTransportSecurity: process.env.NODE_ENV === 'production' }));
app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!allowed(req.headers.origin)) return res.status(403).json({ error: 'Origin denied' });
    next();
});
app.use(cors(corsOptions));

app.use('/api', rateLimit({ store: quotaStore('ip'), windowMs: 60_000, limit: 600, legacyHeaders: false, standardHeaders: 'draft-7' }));
app.use('/api', jsonBody);

app.get('/health', validate(contracts.none), (_req, res) => {
    res.status(200).json({ status: 'ok' });
});

app.use("/api", router)

app.get('/api/data', validate(contracts.none), (_req, res) => {
    res.json({ message: 'Hello from the server!' });
});

app.use(safeError);

const PORT = process.env.PORT || 3001;

const httpServer = createServer(app);
const io = createSessionServer(httpServer);

function onListenError(error) {
    if (error.code !== 'EADDRINUSE') throw error;
    console.error(`Port ${PORT} is already in use. Use the running server, stop it before restarting, or set PORT to a free port and update the client's VITE_API_URL.`);
    process.exitCode = 1;
}

httpServer.once('error', onListenError);
httpServer.listen(PORT, () => {
    httpServer.off('error', onListenError);
    attachSessionUpdates(io);
    console.log(`Server is running on port ${PORT}`);
});

