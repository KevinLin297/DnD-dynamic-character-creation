import express from 'express';
import {generate_background,generate_stats} from './controllers.js';

const router = express.Router();
router.get('/', (req, res) => {
        console.log("Hey youre on the home page!")
        res.send("hi");
    }
)

router.post('/generate/background', generate_background);
router.post('/generate/stats', generate_stats);

export default router;