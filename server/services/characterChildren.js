import { InputError } from '../validation/inputError.js';
import { supabase } from '../supabaseAdmin.ts';

export async function fetchLocations(config, infoId) {
  return supabase.from(config.locationTable).select().eq(config.foreignKey, infoId);
}

export function publicChild(item) {
  const result = { ...item };
  delete result.player_id;
  delete result.npc_id;
  return result;
}

export function isMissingSkillsSchemaError(error) {
  if (!error || typeof error !== 'object') return false;
  const code = typeof error.code === 'string' ? error.code.toUpperCase() : '';
  const message = typeof error.message === 'string' ? error.message : '';
  if (code === '42P01') {
    return /relation\s+["']?(?:public\.)?skills["']?\s+does not exist/i.test(message);
  }
  if (code === 'PGRST205') {
    return /could not find the table\s+["']?(?:public\.)?skills["']?\s+in the schema cache/i.test(message);
  }
  return false;
}

function hasId({ id }) {
  return Boolean(id) && String(id) !== '0';
}

function persistedIds(entries) {
  return entries.filter(hasId).map(entry => String(entry.id));
}

export function hasPersistedIds(entries) {
  return entries.some(hasId);
}

export async function assertOwnedChildren(table, ownerKey, infoId, entries, label) {
  const submittedIds = persistedIds(entries);
  if (submittedIds.length > 0) {
    const { data: owned, error: ownedError } = await supabase.from(table).select('id')
      .eq(ownerKey, infoId).in('id', submittedIds);
    if (ownedError) throw ownedError;
    const ownedIds = new Set((owned || []).map((entry) => String(entry.id)));
    if (submittedIds.some((id) => !ownedIds.has(id))) throw new InputError(`One or more submitted ${label} do not belong to this character.`);
  }
}

async function syncRows(table, ownerKey, infoId, entries) {
  const submittedIds = persistedIds(entries);
  let deleteQuery = supabase.from(table).delete().eq(ownerKey, infoId);
  if (submittedIds.length > 0) deleteQuery = deleteQuery.not('id', 'in', `(${submittedIds.join(',')})`);
  const { error: deleteError } = await deleteQuery;
  if (deleteError) throw deleteError;

  for (const entry of entries) {
    const { id, ...values } = publicChild(entry);
    const query = hasId(entry)
      ? supabase.from(table).update(values).eq('id', id).eq(ownerKey, infoId)
      : supabase.from(table).insert([{ ...values, [ownerKey]: infoId }]);
    const { error } = await query;
    if (error) throw error;
  }
}

export async function syncChildren(config, infoId, locations, inventory, skills) {
  const ownerKey = config.foreignKey;
  await syncRows(config.locationTable, ownerKey, infoId,
    locations.map(({ id, name, relation, background }) => ({ id, name, relation, background })));
  await syncRows('items', ownerKey, infoId, inventory);
  try {
    await syncRows('skills', ownerKey, infoId, skills);
    return true;
  } catch (error) {
    if (skills.length || !isMissingSkillsSchemaError(error)) throw error;
    console.warn('Skills unavailable while saving ' + config.singular + '. Apply migration 202609270001_character_skills.sql and refresh the Supabase schema cache.');
    return false;
  }
}

async function fetchRows(table, config, infoId) {
  const { data, error } = await supabase.from(table).select().eq(config.foreignKey, infoId);
  if (error) throw error;
  return (data || []).map(publicChild);
}

export async function loadChildren(config, infoId, skillsAvailable) {
  const { data: locations, error } = await fetchLocations(config, infoId);
  if (error) throw error;
  const inventory = await fetchRows('items', config, infoId);
  let skills = [];
  if (skillsAvailable !== false) {
    try {
      skills = await fetchRows('skills', config, infoId);
    } catch (error) {
      if (!isMissingSkillsSchemaError(error) || skillsAvailable === true) throw error;
      console.warn('Skills unavailable while fetching ' + config.singular + ' ' + infoId + '. Apply migration 202609270001_character_skills.sql and refresh the Supabase schema cache.');
    }
  }
  return { locations, inventory, skills };
}
