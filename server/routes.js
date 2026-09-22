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

function characterKind(kind) {
    return (req, _res, next) => {
        req.characterKind = kind;
        next();
    };
}

router.get('/characters/players', characterKind('player'), get_character_list);
router.post('/characters/players', characterKind('player'), upload_character);
router.put('/characters/players/:charId', characterKind('player'), upload_character);
router.get('/characters/npcs', characterKind('npc'), get_character_list);
router.post('/characters/npcs', characterKind('npc'), upload_character);
router.put('/characters/npcs/:charId', characterKind('npc'), upload_character);
router.get('/characters', get_character_list);
router.post('/characters', upload_character);
router.put('/characters/:charId', upload_character);
router.delete('/characters/:charId', delete_character);
router.get('/characters/:charId/locations', get_char_locations);

router.post('/characters/generation/background', generate_background);
router.post('/characters/generation/stats', generate_stats);
router.post('/characters/generation/appearance', generate_appearance);
router.post('/characters/images', upload.single('image'), submit_image);
export default router;
