import { beforeEach, describe, expect, it, vi } from 'vitest';

const { supabaseMock } = vi.hoisted(() => ({ supabaseMock: { from: vi.fn() } }));
vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn(() => supabaseMock) }));
vi.mock('@google/genai', () => ({ GoogleGenAI: vi.fn(function GoogleGenAI() {}) }));

import { isMissingSkillsSchemaError } from '../services/characterChildren.js';
import { get_npc, get_player } from '../controllers/characters.js';

function ownerQuery(result) {
  const query = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn().mockResolvedValue(result) };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  return query;
}

function detailQuery(result) {
  const query = { select: vi.fn(), eq: vi.fn(), single: vi.fn().mockResolvedValue(result) };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  return query;
}

function dependentQuery(result) {
  const query = { select: vi.fn(), eq: vi.fn().mockResolvedValue(result) };
  query.select.mockReturnValue(query);
  return query;
}

function response() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
}

function arrangeDetail({ table, locationTable, row, skillsResult }) {
  const locations = [{ id: 'location-1', name: 'Keep', relation: 'Home', background: 'Stone' }];
  const inventory = [{ id: 'item-1', name: 'Sword', item_type: 'Weapon', description: 'A steel blade.', effectiveness: 7 }];
  supabaseMock.from
    .mockReturnValueOnce(ownerQuery({ data: { id: row.id, user_id: 'user-1' }, error: null }))
    .mockReturnValueOnce(detailQuery({ data: row, error: null }))
    .mockReturnValueOnce(dependentQuery({ data: locations, error: null }))
    .mockReturnValueOnce(dependentQuery({ data: inventory, error: null }))
    .mockReturnValueOnce(dependentQuery(skillsResult));
  return { locations, inventory, expectedTables: [table, table, locationTable, 'items', 'skills'] };
}

describe('entity detail responses', () => {
  beforeEach(() => {
    supabaseMock.from.mockReset();
    vi.restoreAllMocks();
  });

  it.each([
    ['player', get_player, 'players', 'player_locations', { id: 'player-1', name: 'Arannis' }],
    ['npc', get_npc, 'npcs', 'npc_locations', { id: 'npc-1', name: 'Sildar', type: 'Non-Player Ally' }],
  ])('returns owned %s details with persisted skills', async (label, handler, table, locationTable, row) => {
    const skills = [{ id: 'skill-1', name: 'Arcana', description: 'Recall lore.' }];
    const arranged = arrangeDetail({ table, locationTable, row, skillsResult: { data: skills, error: null } });
    const res = response();

    await handler({ validated: { params: { infoId: row.id } }, user: { id: 'user-1' } }, res);

    expect(supabaseMock.from.mock.calls.map(([name]) => name)).toEqual(arranged.expectedTables);
    expect(res.json).toHaveBeenCalledWith({
      [label]: expect.objectContaining({ ...row, locations: arranged.locations, inventory: arranged.inventory, skills }),
    });
  });

  it.each([
    ['player', get_player, 'players', 'player_locations', { id: 'player-1', name: 'Arannis' }],
    ['npc', get_npc, 'npcs', 'npc_locations', { id: 'npc-1', name: 'Sildar', type: 'Non-Player Ally' }],
  ])('returns owned %s details without skills only when the skills relation is missing', async (label, handler, table, locationTable, row) => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const missingSkills = { code: 'PGRST205', message: "Could not find the table 'public.skills' in the schema cache" };
    const arranged = arrangeDetail({ table, locationTable, row, skillsResult: { data: null, error: missingSkills } });
    const res = response();

    await handler({ validated: { params: { infoId: row.id } }, user: { id: 'user-1' } }, res);

    expect(res.json).toHaveBeenCalledWith({
      [label]: expect.objectContaining({ locations: arranged.locations, inventory: arranged.inventory, skills: [] }),
    });
    expect(warning).toHaveBeenCalledWith(expect.stringContaining('202609270001_character_skills.sql'));
  });

  it('keeps unrelated skills errors as server failures', async () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    arrangeDetail({
      table: 'players',
      locationTable: 'player_locations',
      row: { id: 'player-1', name: 'Arannis' },
      skillsResult: { data: null, error: { code: '42501', message: 'permission denied for table skills' } },
    });
    const res = response();

    await get_player({ validated: { params: { infoId: 'player-1' } }, user: { id: 'user-1' } }, res);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: 'Failed to fetch player' });
    expect(errorLog).toHaveBeenCalled();
  });

  it('checks ownership before querying detail or dependent tables', async () => {
    supabaseMock.from.mockReturnValueOnce(ownerQuery({ data: null, error: null }));
    const res = response();

    await get_npc({ validated: { params: { infoId: 'npc-1' } }, user: { id: 'other-user' } }, res);

    expect(supabaseMock.from).toHaveBeenCalledTimes(1);
    expect(supabaseMock.from).toHaveBeenCalledWith('npcs');
    expect(res.status).toHaveBeenCalledWith(404);
  });
});

describe('missing skills schema classification', () => {
  it('recognizes only missing skills relation and schema-cache errors', () => {
    expect(isMissingSkillsSchemaError({ code: '42P01', message: 'relation "public.skills" does not exist' })).toBe(true);
    expect(isMissingSkillsSchemaError({ code: 'PGRST205', message: "Could not find the table 'public.skills' in the schema cache" })).toBe(true);
    expect(isMissingSkillsSchemaError({ code: '42P01', message: 'relation "public.items" does not exist' })).toBe(false);
    expect(isMissingSkillsSchemaError({ code: '42501', message: 'permission denied for table skills' })).toBe(false);
    expect(isMissingSkillsSchemaError({ code: 'PGRST205', message: "Could not find the table 'public.items' in the schema cache" })).toBe(false);
  });
});
