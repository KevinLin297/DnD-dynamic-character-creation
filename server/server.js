import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import router from './routes.js';
dotenv.config();

const app = express();

app.use(cors({accessControlAllowOrigin: "localhost:3001"}));

app.use(express.json());

app.use("/api", router)

app.get('/api/data', (req, res) => {
    res.json({ message: 'Hello from the server!' });
});

const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});

