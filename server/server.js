import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { authenticateSocket } from './auth/socketAuth.js';
import { attachSessionUpdates } from './services/sessionSockets.js';
import cors from 'cors';
import dotenv from 'dotenv';
import router from './routes.js';
import { validate } from './validation/middleware.js';
import { contracts } from './validation/schemas.js';
dotenv.config();

const app = express();

const corsOptions = {
    origin: 'http://localhost:5173',
    optionsSuccessStatus: 200
}

app.use(cors(corsOptions));

app.use(express.json());

app.get('/health', validate(contracts.none), (_req, res) => {
    res.status(200).json({ status: 'ok' });
});

app.use("/api", router)

app.get('/api/data', validate(contracts.none), (_req, res) => {
    res.json({ message: 'Hello from the server!' });
});

const PORT = process.env.PORT || 3001;

const httpServer = createServer(app);
const io = new Server(httpServer, { cors: corsOptions, transports: ['websocket'] });
io.use(authenticateSocket);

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

