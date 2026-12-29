import { ownsImage, withImages } from '../services/images.js';
import { InputError } from '../validation/inputError.js';
import { rollSave, rollDamage } from '../services/combatRolls.js';
import { supabase } from '../supabaseAdmin.ts';
import { checkInfoAccess } from '../services/infoAccess.js';
import { prepareInfoInsert, publicInfo } from '../services/infoData.js';
import { applyPlayAction, itemFitsSlot, PlayActionError, publicPlayState } from '../services/playActions.js';
import { fetchLocations, publicChild } from '../services/characterChildren.js';

const configs = {
  players: {
    table: 'players',
    locationTable: 'player_locations',
    foreignKey: 'player_id',
    singular: 'player',
  },
  npcs: {
    table: 'npcs',
    locationTable: 'npc_locations',
    foreignKey: 'npc_id',
    singular: 'npc',
  },
};

function clearMissingEquipment(infoRow, inventory) {
  const itemIds = new Set(inventory.map((item) => item.id).filter(Boolean).map(String));
  infoRow.equipped_items = Object.fromEntries(Object.entries(infoRow.equipped_items || {}).map(([slot, itemId]) => [slot, itemId !== null && itemIds.has(String(itemId)) ? String(itemId) : null]));
}

function validateEquipmentAssignments(equippedItems, inventory) {
  const assignments = Object.entries(equippedItems || {}).filter(([, itemId]) => itemId !== null);
  const itemIds = assignments.map(([, itemId]) => String(itemId));
  if (new Set(itemIds).size !== itemIds.length) throw new InputError('An inventory item can be equipped in only one slot.');
  if (itemIds.length === 0) return;
  const byId = new Map(inventory.filter((item) => item.id).map((item) => [String(item.id), item]));
  for (const [slot, itemId] of assignments) {
    const item = byId.get(String(itemId));
    if (!item || !itemFitsSlot(item.item_type, slot)) throw new InputError('One or more equipped items do not fit their assigned slots.');
  }
}

async function presentSheet(data, kind, owner) {
  const [sheet] = await withImages([publicInfo(data, kind)], owner);
  for (const field of ['locations', 'inventory', 'skills']) sheet[field] = data[field].map(publicChild);
  return sheet;
}

function sheetError(res, error, fallback) {
  if (error instanceof InputError) return res.status(400).json({ error: error.message });
  if (['PT404','PT409'].includes(error.code)) return res.status(Number(error.code.slice(2))).json({ error: error.message });
  return res.status(500).json({ error: fallback });
}

async function saveInfo(req, res, kind) {
  const { singular } = configs[kind];
  const { sheet_revision, request_id, ...body } = req.validated.body;
  const id = req.validated.params.infoId ?? null;
  const owner = req.user.id;
  try {
    const { infoRow, locations, inventory, skills } = body.section
      ? { infoRow: body, inventory: body.inventory ?? [], locations: body.locations, skills: body.skills }
      : prepareInfoInsert(body, owner, kind);
    if (infoRow.image_path && !ownsImage(owner, infoRow.image_path)) throw new InputError('Invalid image path');
    if (!id && [...locations,...inventory,...skills].some(entry => entry.id)) {
      throw new InputError('New characters cannot reference existing locations, items, or skills.');
    }
    if (!body.section) infoRow.image_url = '';
    if (!body.section || body.section === 'inventory') {
      clearMissingEquipment(infoRow, inventory);
      validateEquipmentAssignments(infoRow.equipped_items, inventory);
    }
    const { data, error } = await supabase.rpc('save_sheet', {
      p_user: owner, p_kind: kind, p_id: id, p_revision: sheet_revision ?? null,
      p_request: id ? null : request_id ?? crypto.randomUUID(),
      p_body: body.section ? infoRow : { ...infoRow, locations, inventory, skills },
    });
    if (error) throw error;
    return res.status(id ? 200 : 201).json({
      [singular + '_id']: data.id, [singular]: await presentSheet(data, kind, owner),
    });
  } catch (error) {
    return sheetError(res, error, 'Failed to save ' + singular);
  }
}

async function listInfo(req, res, kind) {
  const config = configs[kind];
  try {
    const fields = 'id,name,gender,level,classes,titles,races,alignment,background,str,dex,con,int,wis,cha,current_hp,max_hp,image_path';
    const { data, error } = await supabase.from(config.table).select(kind === 'players' ? fields : fields + ',type').eq('user_id', req.user.id);
    if (error) throw error;
    return res.json({ [config.table]: await withImages((data || []).map(info => publicInfo(info, kind)), req.user.id) });
  } catch (error) {
    console.error(`Error listing ${config.table}:`);
    return res.status(500).json({ error: `Failed to fetch ${config.table}` });
  }
}

async function getInfo(req, res, kind) {
  const { singular } = configs[kind];
  try {
    const { data, error } = await supabase.rpc('read_sheet', {
      p_user: req.user.id, p_kind: kind, p_id: req.validated.params.infoId,
    });
    if (error) throw error;
    return res.json({ [singular]: await presentSheet(data, kind, req.user.id) });
  } catch (error) {
    return sheetError(res, error, 'Failed to fetch ' + singular);
  }
}

async function getLocations(req, res, kind) {
  const config = configs[kind];
  const infoId = req.validated.params.infoId;
  try {
    if (!await checkInfoAccess(supabase, config.table, infoId, req.user.id)) {
      return res.status(404).json({ error: `User does not have access to this ${config.singular}` });
    }
    const { data, error } = await fetchLocations(config, infoId);
    if (error) throw error;
    return res.json({ locations: data.map(publicChild) });
  } catch (error) {
    console.error(`Error fetching ${config.singular} locations:`);
    return res.status(500).json({ error: `Failed to fetch ${config.singular} locations` });
  }
}

async function deleteInfo(req, res, kind) {
  const config = configs[kind];
  const infoId = req.validated.params.infoId;
  try {
    const { data, error } = await supabase.from(config.table).delete()
      .eq('id', infoId).eq('user_id', req.user.id).select('id').maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Sheet not found' });
    return res.json({ message: `${config.singular} deleted successfully` });
  } catch (error) {
    console.error(`Error deleting ${config.singular}:`);
    return res.status(500).json({ error: `Failed to delete ${config.singular}` });
  }
}

export async function get_copy_item(req, res) {
  const itemId = req.validated.params.itemId;
  try {
    const { data: item, error } = await supabase.from('items').select().eq('id', itemId).maybeSingle();
    if (error) throw error;
    if (!item) return res.status(404).json({ error: 'Item not found' });
    const kind = item.player_id ? 'players' : 'npcs';
    const config = configs[kind];
    const ownerId = item[config.foreignKey];
    if (!ownerId || !await checkInfoAccess(supabase, config.table, ownerId, req.user.id)) {
      return res.status(404).json({ error: 'Item not found' });
    }
    return res.json({ item: { ...publicChild(item), id: itemId } });
  } catch (error) {
    console.error('Error fetching item copy source:');
    return res.status(500).json({ error: 'Failed to fetch item' });
  }
}

export async function get_copy_location(req, res) {
  const { ownerKind, locationId } = req.validated.params;
  const config = configs[ownerKind];
  try {
    const { data: location, error } = await supabase.from(config.locationTable).select().eq('id', locationId).maybeSingle();
    if (error) throw error;
    if (!location) return res.status(404).json({ error: 'Location not found' });
    const ownerId = location[config.foreignKey];
    if (!ownerId || !await checkInfoAccess(supabase, config.table, ownerId, req.user.id)) {
      return res.status(404).json({ error: 'Location not found' });
    }
    return res.json({ location: { ...publicChild(location), id: locationId } });
  } catch (error) {
    console.error('Error fetching location copy source:');
    return res.status(500).json({ error: 'Failed to fetch location' });
  }
}

async function fetchOwnedPlayRow(config, infoId, userId) {
  return supabase.from(config.table).select('id,sheet_revision,classes,level,current_hp,max_hp,statuses,spell_slots,equipped_items')
    .eq('id', infoId).eq('user_id', userId).maybeSingle();
}

async function playAction(req, res, kind) {
  const config = configs[kind];
  const actorId = req.validated.params.infoId;
  const action = req.validated.body;
  const userId = req.user.id;
  try {
    const { data: actor, error: actorError } = await fetchOwnedPlayRow(config, actorId, userId);
    if (actorError) throw actorError;
    if (!actor) return res.status(404).json({ error: `${config.singular} not found` });

    if (action.type === 'death_save') {
      if (kind !== 'players') throw new PlayActionError('Only players roll death saves.', 400);
      const roll = rollSave();
      const { data, error } = await supabase.rpc('player_death_save', {
        p_user: userId, p_player: actorId, p_token: action.token ?? null, p_roll: roll,
      });
      if (error) throw error;
      return res.json({ actor: { kind, ...publicPlayState(data) }, roll });
    }
    if (actor.current_hp <= 0 && actor.max_hp > 0) throw new PlayActionError('Downed characters cannot act.');
    if (action.type === 'deal_damage') {
      if (action.targetKind === kind && String(action.targetId) === String(actorId)) {
        return res.status(400).json({ error: 'Choose another character as the damage target.' });
      }
      const targetConfig = configs[action.targetKind];
      const { data: target, error: targetError } = await fetchOwnedPlayRow(targetConfig, action.targetId, userId);
      if (targetError) throw targetError;
      if (!target) return res.status(404).json({ error: 'Damage target not found' });
      if (target.current_hp <= 0) throw new PlayActionError('Choose a living target.');
      const roll = rollDamage(action.attack);
      if (action.slot) applyPlayAction(actor, { type: 'use_spell_slot', level: action.slot });
      const { data: result, error: updateError } = await supabase.rpc('attack_owned_target', {
        p_attack: action.attack, p_slot: action.slot ?? null,
        p_user: userId, p_actor: actorId, p_kind: kind, p_target: action.targetId,
        p_target_kind: action.targetKind, p_amount: roll,
      });
      if (updateError) throw updateError;
      return res.json({
        roll,
        actor: { kind, ...publicPlayState(result.actor) },
        target: { kind: action.targetKind, ...publicPlayState(result.target) },
      });
    }

    if (action.type === 'equip_item') {
      const { data: item, error: itemError } = await supabase.from('items').select('id,item_type')
        .eq('id', action.itemId).eq(config.foreignKey, actorId).maybeSingle();
      if (itemError) throw itemError;
      if (!item) return res.status(404).json({ error: 'Inventory item not found' });
      if (!itemFitsSlot(item.item_type, action.slot)) return res.status(400).json({ error: `${item.item_type} items cannot be equipped in that slot.` });
    }

    const { data, error } = await supabase.rpc('update_play_state', {
      p_user: userId, p_kind: kind, p_id: actorId, p_revision: actor.sheet_revision,
      p_patch: applyPlayAction(actor, action),
    });
    if (error) throw error;
    return res.json({ actor: { kind, ...publicPlayState(data) } });
  } catch (error) {
    if (error instanceof PlayActionError) return res.status(error.status).json({ error: error.message });
    if (['PT409','PT404'].includes(error.code)) return res.status(Number(error.code.slice(2))).json({ error: error.message });
    console.error(`Error applying ${config.singular} play action:`);
    return res.status(500).json({ error: `Failed to update ${config.singular}` });
  }
}

export const save_player = (req, res) => saveInfo(req, res, 'players');
export const save_npc = (req, res) => saveInfo(req, res, 'npcs');
export const list_players = (req, res) => listInfo(req, res, 'players');
export const list_npcs = (req, res) => listInfo(req, res, 'npcs');
export const get_player = (req, res) => getInfo(req, res, 'players');
export const get_npc = (req, res) => getInfo(req, res, 'npcs');
export const get_player_locations = (req, res) => getLocations(req, res, 'players');
export const get_npc_locations = (req, res) => getLocations(req, res, 'npcs');
export const delete_player = (req, res) => deleteInfo(req, res, 'players');
export const delete_npc = (req, res) => deleteInfo(req, res, 'npcs');
export const play_player_action = (req, res) => playAction(req, res, 'players');
export const play_npc_action = (req, res) => playAction(req, res, 'npcs');
