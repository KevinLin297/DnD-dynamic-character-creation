export const PLAY_LIMITS = Object.freeze({
  amount: 500,
  statuses: 50,
  statusLength: 160,
  spellSlots: 99,
});

export class PlayActionError extends Error {
  constructor(message, status = 409) {
    super(message);
    this.name = 'PlayActionError';
    this.status = status;
  }
}

function slots(row) {
  return { ...(row.spell_slots || {}) };
}

function statuses(row) {
  return Array.isArray(row.statuses) ? [...row.statuses] : [];
}

export function publicPlayState(row) {
  return {
    id: String(row.id),
    current_hp: row.current_hp,
    max_hp: row.max_hp,
    statuses: statuses(row),
    spell_slots: slots(row),
  };
}

export function applyPlayAction(row, action) {
  switch (action.type) {
    case 'damage':
      return { current_hp: Math.max(0, row.current_hp - action.amount) };
    case 'heal':
      return { current_hp: Math.min(row.max_hp, row.current_hp + action.amount) };
    case 'add_status': {
      const current = statuses(row);
      if (current.some((entry) => entry.toLocaleLowerCase() === action.status.toLocaleLowerCase())) {
        return { statuses: current };
      }
      if (current.length >= PLAY_LIMITS.statuses) {
        throw new PlayActionError(`A character can have at most ${PLAY_LIMITS.statuses} statuses.`);
      }
      return { statuses: [...current, action.status] };
    }
    case 'remove_status':
      return { statuses: statuses(row).filter((entry) => entry.toLocaleLowerCase() !== action.status.toLocaleLowerCase()) };
    case 'use_spell_slot': {
      const current = slots(row);
      if ((current[action.level] || 0) <= 0) throw new PlayActionError(`No level ${action.level} spell slots remain.`);
      return { spell_slots: { ...current, [action.level]: current[action.level] - 1 } };
    }
    case 'restore_spell_slot': {
      const current = slots(row);
      if ((current[action.level] || 0) >= PLAY_LIMITS.spellSlots) {
        throw new PlayActionError(`Level ${action.level} spell slots are already at the supported limit.`);
      }
      return { spell_slots: { ...current, [action.level]: (current[action.level] || 0) + 1 } };
    }
    default:
      throw new PlayActionError('Unsupported play action.', 400);
  }
}
