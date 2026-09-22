import express from 'express';
import multer from 'multer';
import { authMiddleware } from './auth/authMiddleware.js';
import {
  delete_npc,
  delete_player,
  generate_npc_appearance,
  generate_npc_background,
  generate_npc_stats,
  generate_player_appearance,
  generate_player_background,
  generate_player_stats,
  get_npc,
  get_npc_locations,
  get_player,
  get_player_locations,
  list_npcs,
  list_players,
  save_npc,
  save_player,
  submit_image,
} from './controllers.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

router.get('/', (_req, res) => res.send('hi'));
router.use(authMiddleware);

function registerInfoRoutes(path, handlers) {
  router.get(path, handlers.list);
  router.post(path, handlers.save);
  router.get(`${path}/:infoId`, handlers.get);
  router.put(`${path}/:infoId`, handlers.save);
  router.delete(`${path}/:infoId`, handlers.remove);
  router.get(`${path}/:infoId/locations`, handlers.locations);
  router.post(`${path}/generation/background`, handlers.background);
  router.post(`${path}/generation/stats`, handlers.stats);
  router.post(`${path}/generation/appearance`, handlers.appearance);
  router.post(`${path}/images`, upload.single('image'), submit_image);
}

registerInfoRoutes('/players', {
  list: list_players,
  get: get_player,
  save: save_player,
  remove: delete_player,
  locations: get_player_locations,
  background: generate_player_background,
  stats: generate_player_stats,
  appearance: generate_player_appearance,
});

registerInfoRoutes('/npcs', {
  list: list_npcs,
  get: get_npc,
  save: save_npc,
  remove: delete_npc,
  locations: get_npc_locations,
  background: generate_npc_background,
  stats: generate_npc_stats,
  appearance: generate_npc_appearance,
});

export default router;
