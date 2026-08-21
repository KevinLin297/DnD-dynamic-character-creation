import express from 'express';
import multer from 'multer';
import { authMiddleware } from './auth/authMiddleware.js';
import {
    generate_background,
    generate_stats,
    generate_appearance,
    submit_image,
    upload_character,
    get_character_list,
    delete_character,
    get_char_locations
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

router.use(authMiddleware);

router.get('/characters', get_character_list);
router.post('/characters', upload_character);
router.put('/characters/:charId', (req, _res, next) => {
    req.body.id = req.params.charId;
    next();
}, upload_character);
router.delete('/characters/:charId', delete_character);
router.get('/characters/:charId/locations', get_char_locations);

router.post('/characters/generation/background', generate_background);
router.post('/characters/generation/stats', generate_stats);
router.post('/characters/generation/appearance', generate_appearance);
router.post('/characters/images', upload.single('image'), submit_image);
export default router;