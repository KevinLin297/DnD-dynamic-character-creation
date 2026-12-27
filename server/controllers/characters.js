import { ownsImage, withImages } from '../services/images.js';
import { InputError } from '../validation/inputError.js';
import { rollSave, rollDamage } from '../services/combatRolls.js';
import { supabase } from '../supabaseAdmin.ts';
import { checkInfoAccess } from '../services/infoAccess.js';
import { prepareInfoInsert, publicInfo } from '../services/infoData.js';
import { applyPlayAction, itemFitsSlot, PlayActionError, publicPlayState } from '../services/playActions.js';
import {
  assertOwnedChildren, fetchLocations, hasPersistedIds, isMissingSkillsSchemaError,
  loadChildren, publicChild, syncChildren,
} from '../services/characterChildren.js';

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

async function saveInfo(req, res, kind) {
  const config = configs[kind];
  const userId = req.user.id;
  const { body, params } = req.validated;
  const infoId = params.infoId;
  let createdInfoId = null;
  try {
    const { infoRow, locations, inventory, skills } = prepareInfoInsert({ ...body, id: infoId }, userId, kind);
    if (infoRow.image_path && !ownsImage(userId, infoRow.image_path)) {
      return res.status(400).json({ error: 'Invalid image path' });
    }
    // Persist only the object path. Never trust or store a submitted URL.
    infoRow.image_url = '';
    clearMissingEquipment(infoRow, inventory);
    if (infoId && infoId !== '0' && infoId !== 0) {
      if (!await checkInfoAccess(supabase, config.table, infoId, userId)) {
        return res.status(404).json({ error: `User does not have access to this ${config.singular}` });
      }
      await assertOwnedChildren(config.locationTable, config.foreignKey, infoId, locations, 'locations');
      await assertOwnedChildren('items', config.foreignKey, infoId, inventory, 'items');
      await assertOwnedChildren('skills', config.foreignKey, infoId, skills, 'skills');
      validateEquipmentAssignments(infoRow.equipped_items, inventory);
      const { data, error } = await supabase.from(config.table).update(infoRow)
        .eq('id', infoId).eq('user_id', userId).select('id');
      if (error) throw error;
      if (!data?.length) return res.status(404).json({ error: `${config.singular} not found` });
      const skillsAvailable = await syncChildren(config, infoId, locations, inventory, skills);
      const { data: savedInfo, error: savedError } = await supabase.from(config.table).select()
        .eq('id', infoId).eq('user_id', userId).single();
      if (savedError) throw savedError;
      return res.json({
        message: `${config.singular} updated successfully`,
        [`${config.singular}_id`]: infoId,
        [config.singular]: { ...(await withImages([publicInfo(savedInfo, kind)], req.user.id))[0], ...await loadChildren(config, infoId, skillsAvailable) },
      });
    }

    if (hasPersistedIds(locations) || hasPersistedIds(inventory) || hasPersistedIds(skills)) {
      return res.status(400).json({ error: 'New characters cannot reference existing locations, items, or skills.' });
    }
    const { data: inserted, error } = await supabase.from(config.table).insert(infoRow).select().single();
    if (error) throw error;
    createdInfoId = inserted.id;
    const skillsAvailable = await syncChildren(config, inserted.id, locations, inventory, skills);
    return res.status(201).json({
      message: `${config.singular} created successfully`,
      [`${config.singular}_id`]: inserted.id,
      [config.singular]: { ...(await withImages([publicInfo(inserted, kind)], req.user.id))[0], ...await loadChildren(config, inserted.id, skillsAvailable) },
    });
  } catch (error) {
    if (createdInfoId) {
      try {
        const { error: cleanupError } = await supabase.from(config.table).delete().eq('id', createdInfoId).eq('user_id', userId);
        if (cleanupError) console.error(`Failed to roll back incomplete ${config.singular} creation:`);
      } catch (cleanupError) {
        console.error(`Failed to roll back incomplete ${config.singular} creation:`);
      }
    }
    if (error instanceof InputError) return res.status(400).json({ error: error.message });
    if (error.code === 'PT409') return res.status(409).json({ error: error.message });
    if (isMissingSkillsSchemaError(error)) return res.status(503).json({ error: 'Skills storage is not ready. Apply the pending database migration and try again.' });
    console.error(`Error saving ${config.singular}:`);
    return res.status(500).json({ error: `Failed to save ${config.singular}` });
  }
}

async function listInfo(req, res, kind) {
  const config = configs[kind];
  try {
    const { data, error } = await supabase.from(config.table).select().eq('user_id', req.user.id);
    if (error) throw error;
    return res.json({ [config.table]: await withImages((data || []).map(info => publicInfo(info, kind)), req.user.id) });
  } catch (error) {
    console.error(`Error listing ${config.table}:`);
    return res.status(500).json({ error: `Failed to fetch ${config.table}` });
  }
}

async function getInfo(req, res, kind) {
  const config = configs[kind];
  const infoId = req.validated.params.infoId;
  try {
    if (!await checkInfoAccess(supabase, config.table, infoId, req.user.id)) {
      return res.status(404).json({ error: `User does not have access to this ${config.singular}` });
    }
    const { data, error } = await supabase.from(config.table).select()
      .eq('id', infoId).eq('user_id', req.user.id).single();
    if (error) throw error;
    return res.json({ [config.singular]: { ...(await withImages([publicInfo(data, kind)], req.user.id))[0], ...await loadChildren(config, infoId) } });
  } catch (error) {
    console.error(`Error fetching ${config.singular}:`);
    return res.status(500).json({ error: `Failed to fetch ${config.singular}` });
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
    return res.json({ locations: data });
  } catch (error) {
    console.error(`Error fetching ${config.singular} locations:`);
    return res.status(500).json({ error: `Failed to fetch ${config.singular} locations` });
  }
}

async function deleteInfo(req, res, kind) {
  const config = configs[kind];
  const infoId = req.validated.params.infoId;
  try {
    if (!await checkInfoAccess(supabase, config.table, infoId, req.user.id)) {
      return res.status(404).json({ error: `User does not have access to this ${config.singular}` });
    }
    const { error: locationError } = await supabase.from(config.locationTable).delete().eq(config.foreignKey, infoId);
    if (locationError) throw locationError;
    const { error: itemError } = await supabase.from('items').delete().eq(config.foreignKey, infoId);
    if (itemError) throw itemError;
    const { error: skillError } = await supabase.from('skills').delete().eq(config.foreignKey, infoId);
    if (skillError) throw skillError;
    const { error } = await supabase.from(config.table).delete().eq('id', infoId).eq('user_id', req.user.id);
    if (error) throw error;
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
    return res.json({ item: publicChild(item) });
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
    return res.json({ location: publicChild(location) });
  } catch (error) {
    console.error('Error fetching location copy source:');
    return res.status(500).json({ error: 'Failed to fetch location' });
  }
}

async function fetchOwnedPlayRow(config, infoId, userId) {
  return supabase.from(config.table).select('id,classes,level,current_hp,max_hp,statuses,spell_slots,equipped_items')
    .eq('id', infoId).eq('user_id', userId).maybeSingle();
}

async function updatePlayRow(config, infoId, userId, values) {
  return supabase.from(config.table).update(values).eq('id', infoId).eq('user_id', userId)
    .select('id,current_hp,max_hp,statuses,spell_slots,equipped_items').single();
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

    const { data: updatedActor, error: updateError } = await updatePlayRow(
      config,
      actorId,
      userId,
      applyPlayAction(actor, action),
    );
    if (updateError) throw updateError;
    return res.json({ actor: { kind, ...publicPlayState(updatedActor) } });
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
