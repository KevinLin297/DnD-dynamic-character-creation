import express from 'express';
import multer from 'multer';
import {
    generate_background,
    generate_stats,
    generate_appearance,
    submit_image
} from './controllers.js';

const router = express.Router();
router.get('/', (req, res) => {
        console.log("Hey youre on the home page!")
        res.send("hi");
    }
)

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }, // limit file size to 5MB
});

router.post('/generate/background', generate_background);
router.post('/generate/stats', generate_stats);
router.post('/generate/appearance', generate_appearance);
router.post('/generate/submitImage', upload.single('image'), submit_image);
export default router;