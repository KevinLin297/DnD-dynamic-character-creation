import { InputError } from '../validation/inputError.js';
import { NPC_TYPES } from '../validation/schemas.js';

export function prepareInfoInsert(infoData, userId, kind) {
  const {
    id: _ignoredId,
    user_id: _ignoredUserId,
    player_id: _ignoredPlayerId,
    npc_id: _ignoredNpcId,
    locations = [],
    inventory = [],
    skills = [],
    ...infoRow
  } = infoData;

  if (kind === 'players') {
    delete infoRow.type;
  } else if (!NPC_TYPES.includes(infoRow.type)) {
    throw new InputError('NPC type must be Non-Player Enemy, Non-Player Neutral, or Non-Player Ally.');
  }

  return { infoRow: { ...infoRow, user_id: userId }, locations, inventory, skills };
}

export function publicInfo(info, kind) {
  const result = { ...info };
  if (kind === 'players') delete result.type;
  return result;
}
