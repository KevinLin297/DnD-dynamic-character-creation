import express from 'express';
import multer from 'multer';
import { SessionError } from './services/sessions.js';
import { authMiddleware } from './auth/authMiddleware.js';
import {
  delete_npc,
  delete_player,
  generate_npc_background,
  generate_npc_stats,
  generate_player_background,
  generate_player_stats,
  get_copy_item,
  get_copy_location,
  get_npc,
  get_npc_locations,
  get_player,
  get_player_locations,
  get_profile,
  get_profile_picture,
  put_profile_picture,
  list_npcs,
  list_players,
  play_npc_action,
  play_player_action,
  save_npc,
  save_player,
  submit_image,
  create_session,
  resume_session,
  update_encounter,
  join_session,
  leave_session,
  delete_session,
  get_session_snapshot,
} from './controllers.js';
import { validate, validateImage, validationErrorHandler } from './validation/middleware.js';
import { contracts, LIMITS } from './validation/schemas.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: LIMITS.imageBytes } });

router.get('/', validate(contracts.none), (_req, res) => res.send('hi'));
router.use(authMiddleware);
router.get('/profile', validate(contracts.none), get_profile);
router.get('/profile/picture', validate(contracts.none), get_profile_picture);
router.put('/profile/picture', upload.single('image'), validate(contracts.image), validateImage, put_profile_picture);

router.get('/copy/items/:itemId', validate(contracts.itemCopy), get_copy_item);
router.get('/copy/locations/:ownerKind/:locationId', validate(contracts.locationCopy), get_copy_location);


function registerSessionRoutes(path, handlers) {
  router.post(path, validate(contracts.none), handlers.create);
  router.post(`${path}/:sessionId/resume`, validate(contracts.sessionId), resume_session);
  router.post(`${path}/join`, validate(contracts.sessionJoin), handlers.join);
  router.get(`${path}/:sessionId`, validate(contracts.sessionId), handlers.playerInfo);
  router.delete(`${path}/:sessionId/members/me`, validate(contracts.sessionId), handlers.leavePlayer);
  router.delete(`${path}/:sessionId`, validate(contracts.sessionId), handlers.deleteSession);
}

registerSessionRoutes('/sessions', {
  create: create_session,
  join: join_session,
  playerInfo: get_session_snapshot,
  leavePlayer: leave_session,
  deleteSession: delete_session,
});
router.post('/sessions/:sessionId/encounter', validate(contracts.encounter), update_encounter);

function registerInfoRoutes(path, handlers) {
  const create = path === '/players' ? contracts.playerCreate : contracts.npcCreate;
  const update = path === '/players' ? contracts.playerUpdate : contracts.npcUpdate;
  const background = path === '/players' ? contracts.playerBackground : contracts.npcBackground;
  router.get(path, validate(contracts.none), handlers.list);
  router.post(path, validate(create), handlers.save);
  router.get(`${path}/:infoId`, validate(contracts.infoId), handlers.get);
  router.put(`${path}/:infoId`, validate(update), handlers.save);
  router.delete(`${path}/:infoId`, validate(contracts.infoId), handlers.remove);
  router.get(`${path}/:infoId/locations`, validate(contracts.infoId), handlers.locations);
  router.post(`${path}/:infoId/actions`, validate(contracts.playAction), handlers.action);
  router.post(`${path}/generation/background`, validate(background), handlers.background);
  router.post(`${path}/generation/stats`, validate(contracts.stats), handlers.stats);
  router.post(`${path}/images`, upload.single('image'), validate(contracts.image), validateImage, submit_image);
}

registerInfoRoutes('/players', {
  list: list_players,
  get: get_player,
  save: save_player,
  remove: delete_player,
  locations: get_player_locations,
  background: generate_player_background,
  stats: generate_player_stats,
  action: play_player_action,
});

registerInfoRoutes('/npcs', {
  list: list_npcs,
  get: get_npc,
  save: save_npc,
  remove: delete_npc,
  locations: get_npc_locations,
  background: generate_npc_background,
  stats: generate_npc_stats,
  action: play_npc_action,
});

router.use('/sessions', (error, _req, res, next) => {
  if (error instanceof SessionError) return res.status(error.status).json({ error: error.message });
  return next(error);
});

router.use(validationErrorHandler);

export default router;
