import { recommendedSpellSlots } from './spellSlots.ts';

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

const ITEM_SLOTS = Object.freeze({
  Weapon: ['main_hand', 'off_hand'], Chestplate: ['chestplate'], Gauntlets: ['gauntlets'], Leggings: ['leggings'], Shield: ['off_hand'], Headwear: ['head'], Footwear: ['feet'], Accessory: ['accessory'], Tool: ['main_hand', 'off_hand'], Consumable: [], 'Quest Item': [], Miscellaneous: [],
});

export function itemFitsSlot(itemType, slot) {
  return ITEM_SLOTS[itemType]?.includes(slot) === true;
}

function slots(row) {
  return { ...(row.spell_slots || {}) };
}

function statuses(row) {
  return Array.isArray(row.statuses) ? [...row.statuses] : [];
}

function equipment(row) {
  const stored = row.equipped_items || {};
  return {
    main_hand: stored.main_hand ?? null,
    off_hand: stored.off_hand ?? null,
    chestplate: stored.chestplate ?? stored.armor ?? null,
    head: stored.head ?? null,
    gauntlets: stored.gauntlets ?? null,
    leggings: stored.leggings ?? null,
    feet: stored.feet ?? null,
    accessory: stored.accessory ?? null,
  };
}

export function publicPlayState(row) {
  return {
    id: String(row.id),
    sheet_revision: row.sheet_revision,
    current_hp: row.current_hp,
    ...(row.death_saves && { death_saves: row.death_saves }),
    max_hp: row.max_hp,
    statuses: statuses(row),
    spell_slots: slots(row),
    equipped_items: equipment(row),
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
      if (current.some((entry) => entry.name.toLocaleLowerCase() === action.status.name.toLocaleLowerCase())) {
        return { statuses: current };
      }
      if (current.length >= PLAY_LIMITS.statuses) {
        throw new PlayActionError(`A character can have at most ${PLAY_LIMITS.statuses} statuses.`);
      }
      return { statuses: [...current, action.status] };
    }
    case 'remove_status':
      return { statuses: statuses(row).filter((entry) => entry.name.toLocaleLowerCase() !== action.status.toLocaleLowerCase()) };
    case 'equip_item': {
      const current = equipment(row);
      const itemId = String(action.itemId);
      const next = Object.fromEntries(
        Object.entries(current).map(([slot, equippedItemId]) => [slot, equippedItemId === itemId ? null : equippedItemId]),
      );
      return { equipped_items: { ...next, [action.slot]: itemId } };
    }
    case 'unequip_item':
      return { equipped_items: { ...equipment(row), [action.slot]: null } };
    case 'use_spell_slot': {
      const current = slots(row);
      if (!recommendedSpellSlots(row)[action.level] || (current[action.level] || 0) <= 0) throw new PlayActionError(`No level ${action.level} spell slots remain.`);
      return { spell_slots: { ...current, [action.level]: current[action.level] - 1 } };
    }
    case 'restore_spell_slot': {
      const current = slots(row);
      if ((current[action.level] || 0) >= recommendedSpellSlots(row)[action.level]) {
        throw new PlayActionError(`Level ${action.level} spell slots are already at the supported limit.`);
      }
      return { spell_slots: { ...current, [action.level]: (current[action.level] || 0) + 1 } };
    }
    default:
      throw new PlayActionError('Unsupported play action.', 400);
  }
}
