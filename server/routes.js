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

router.post('/uploadCharacter', upload_character);
router.get('/getCharacters', get_character_list);
router.post('/getCharLocations', get_char_locations);
router.post('/deleteCharacter', delete_character);
router.post('/generate/background', generate_background);
router.post('/generate/stats', generate_stats);
router.post('/generate/appearance', generate_appearance);
router.post('/generate/submitImage', upload.single('image'), submit_image);
export default router;