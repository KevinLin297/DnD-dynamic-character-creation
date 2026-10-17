import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { prepareInfoInsert, publicInfo } from '../services/infoData.js';

describe('info payload preparation', () => {
  it('strips server-owned fields and type from player rows', () => {
    const locations = [{ id: 'location-1', name: 'Waterdeep' }];
    const result = prepareInfoInsert({ id: '0', user_id: 'spoofed', type: 'Non-Player Enemy', name: 'Arannis', locations }, 'user-1', 'players');
    expect(result).toEqual({ infoRow: { name: 'Arannis', user_id: 'user-1' }, locations, inventory: [], skills: [] });
  });

  it('separates inventory and strips spoofed owner fields', () => {
    const inventory = [{ name: 'Sword' }];
    expect(prepareInfoInsert({ name: 'Arannis', inventory, player_id: 'other', npc_id: 'other' }, 'user-1', 'players'))
      .toEqual({ infoRow: { name: 'Arannis', user_id: 'user-1' }, locations: [], inventory, skills: [] });
  });

  it('separates skills from the entity row and strips spoofed owner fields', () => {
    const skills = [{ id: '1', name: 'Arcana', description: 'Lore' }];
    expect(prepareInfoInsert({ name: 'Arannis', skills, player_id: 'other', npc_id: 'other' }, 'user-1', 'players'))
      .toEqual({ infoRow: { name: 'Arannis', user_id: 'user-1' }, locations: [], inventory: [], skills });
  });

  it('keeps an allowed NPC type', () => {
    expect(prepareInfoInsert({ name: 'Goblin', type: 'Non-Player Enemy' }, 'user-1', 'npcs').infoRow)
      .toEqual({ name: 'Goblin', type: 'Non-Player Enemy', user_id: 'user-1' });
  });

  it('rejects unsupported NPC types', () => {
    expect(() => prepareInfoInsert({ type: 'Player' }, 'user-1', 'npcs')).toThrow('NPC type must be');
  });

  it('never exposes a legacy type field in a player response', () => {
    expect(publicInfo({ id: '1', name: 'Arannis', type: 'Player' }, 'players'))
      .toEqual({ id: '1', name: 'Arannis' });
  });
});

describe('dependent record persistence controller contract', () => {
  const controller = readFileSync(new URL('../controllers.js', import.meta.url), 'utf8');

  it('scopes every submitted child ID, writes server-owned owner keys, and projects owner-free skills', () => {
    expect(controller).toContain('async function assertOwnedChildren');
    expect(controller).toContain("await assertOwnedChildren(config.locationTable, config.foreignKey, infoId, locations, 'locations')");
    expect(controller).toContain("await assertOwnedChildren('items', config.itemOwnerKey, infoId, inventory, 'items')");
    expect(controller).toContain("await assertOwnedChildren('skills', config.skillOwnerKey, infoId, skills, 'skills')");
    expect(controller).toContain("supabase.from('skills').insert([{ ...values, [config.skillOwnerKey]: infoId }])");
    expect(controller).toContain('delete result.player_id');
    expect(controller).toContain('delete result.npc_id');
    expect(controller).toContain('New characters cannot reference existing locations, items, or skills.');
    expect(controller).toContain('let createdInfoId = null');
    expect(controller).toContain("supabase.from(config.table).delete().eq('id', createdInfoId).eq('user_id', userId)");
  });

  it('deletes persisted inventory rows omitted from a character update', () => {
    expect(controller).toContain("let deleteQuery = supabase.from('items').delete().eq(config.itemOwnerKey, infoId)");
    expect(controller).toContain("deleteQuery = deleteQuery.not('id', 'in', `(${submittedIds.join(',')})`)");
    expect(controller).toContain('if (deleteError) throw deleteError');
  });
});
