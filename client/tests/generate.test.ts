import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyPlayer, type PlayerInfo } from '../src/components/player_info';

const { apiPostMock } = vi.hoisted(() => ({ apiPostMock: vi.fn() }));
vi.mock('../src/api', () => ({ default: { post: apiPostMock } }));

import { CharacterGenerationError, complete_character_generation } from '../src/services/generate';
import { recommendedSpellSlots } from '../src/components/spellSlots';

function completePlayer(): PlayerInfo {
  return {
    ...createEmptyPlayer(), name: 'Kept Name', gender: 'female', physical_description: 'Described',
    background: 'Written', str: 12, dex: 12, con: 12, int: 12, wis: 12, cha: 12,
    current_hp: 9, max_hp: 9, level: 1, alignment: 'neutral good', classes: ['Fighter'],
    titles: ['Scout'], races: ['Human'], locations: [{ id: '1', clientId: '1', name: 'Home', relation: 'Home', background: 'Village' }],
    inventory: [{ id: '1', clientId: 'item-1', name: 'Sword', item_type: 'Weapon', description: 'A dependable blade.', quantity: 1, str_modifier: 0, dex_modifier: 0, con_modifier: 0, int_modifier: 0, wis_modifier: 0, cha_modifier: 0, effectiveness: 50 }],
    statuses: [{ clientId: 'status-1', name: 'Focused', str_modifier: 0, dex_modifier: 0, con_modifier: 0, int_modifier: 1, wis_modifier: 0, cha_modifier: 0 }],
    skills: [{ id: '1', clientId: 'skill-1', name: 'Arcana', description: 'Recall magical lore.', str_modifier: 0, dex_modifier: 0, con_modifier: 0, int_modifier: 1, wis_modifier: 0, cha_modifier: 0 }],
  };
}

describe('character generation', () => {
  beforeEach(() => apiPostMock.mockReset());
  afterEach(() => vi.restoreAllMocks());

  it('does not call an appearance endpoint for a complete character', async () => {
    const player = completePlayer();
    const result = await complete_character_generation(player, 'players');
    expect(result.info.name).toBe('Kept Name');
    expect(result.info.skills).toEqual(player.skills);
    expect(apiPostMock).not.toHaveBeenCalled();
  });

  it('surfaces provider failures rather than substituting character data', async () => {
    apiPostMock.mockRejectedValueOnce({ response: { status: 503 } });
    const draft = createEmptyPlayer();
    const result = complete_character_generation(draft, 'players');
    await expect(result).rejects.toBeInstanceOf(CharacterGenerationError);
    await expect(result).rejects.toMatchObject({ stage: 'background' });
    expect(draft).toEqual(createEmptyPlayer());
  });

  it('requests and applies generated inventory when a character has none', async () => {
    const generatedItem = { name: 'Traveler’s Blade', item_type: 'Weapon', description: 'A road-worn longsword.', quantity: 1, str_modifier: 1, dex_modifier: 0, con_modifier: 0, int_modifier: 0, wis_modifier: 0, cha_modifier: 0, effectiveness: 60 };
    apiPostMock.mockResolvedValueOnce({ data: { inventory: [generatedItem] } });

    const result = await complete_character_generation({ ...completePlayer(), inventory: [] }, 'players');

    expect(apiPostMock).toHaveBeenCalledWith('/api/players/generation/background', expect.objectContaining({ inventory: [] }));
    expect(result.info.inventory[0]).toMatchObject(generatedItem);
  });

  it('requests and applies generated statuses and passives when both are empty', async () => {
    const generatedStatus = { name: 'Inspired', str_modifier: 0, dex_modifier: 0, con_modifier: 0, int_modifier: 1, wis_modifier: 0, cha_modifier: 0 };
    const generatedPassive = { name: 'Keen Mind', description: 'Remembers details precisely.', str_modifier: 0, dex_modifier: 0, con_modifier: 0, int_modifier: 1, wis_modifier: 0, cha_modifier: 0 };
    apiPostMock.mockResolvedValueOnce({ data: { statuses: [generatedStatus], skills: [generatedPassive] } });

    const result = await complete_character_generation({ ...completePlayer(), statuses: [], skills: [] }, 'players');

    expect(apiPostMock).toHaveBeenCalledWith('/api/players/generation/background', expect.objectContaining({ statuses: [], skills: [] }));
    expect(result.info.statuses).toEqual([generatedStatus]);
    expect(result.info.skills).toEqual([generatedPassive]);
  });

  it('generates max HP and sets current HP when stats are incomplete', async () => {
    const result = await complete_character_generation({ ...completePlayer(), max_hp: 0, current_hp: 0 }, 'players');
    expect(result.info.max_hp).toBeGreaterThan(0);
    expect(result.info.current_hp).toBe(result.info.max_hp);
  });

  it('never subtracts hit points when a low-CON character gains a level', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const result = await complete_character_generation({
      ...completePlayer(),
      classes: ['Wizard'],
      con: 4,
      level: 3,
      max_hp: 0,
      current_hp: 0,
    }, 'players');
    expect(result.info.max_hp).toBe(5);
    expect(result.info.current_hp).toBe(5);
  });

  it('applies standard spell-slot progressions during generation', async () => {
    expect(recommendedSpellSlots({ classes: ['Wizard'], level: 5 })).toMatchObject({ '1': 4, '2': 3, '3': 2, '4': 0 });
    expect(recommendedSpellSlots({ classes: ['Wizard'], level: 20 })).toMatchObject({ '5': 3, '6': 2, '7': 2, '8': 1, '9': 1 });
    expect(recommendedSpellSlots({ classes: ['Paladin'], level: 5 })).toMatchObject({ '1': 4, '2': 2, '3': 0 });
    expect(recommendedSpellSlots({ classes: ['Ranger'], level: 17 })).toMatchObject({ '1': 4, '2': 3, '3': 3, '4': 3, '5': 1 });
    expect(recommendedSpellSlots({ classes: ['Warlock'], level: 9 })).toMatchObject({ '4': 0, '5': 2, '6': 0 });
    expect(recommendedSpellSlots({ classes: ['Fighter'], level: 20 })).toEqual(createEmptyPlayer().spell_slots);

    const result = await complete_character_generation({ ...completePlayer(), classes: ['Wizard'], level: 5 }, 'players');
    expect(result.info.spell_slots).toMatchObject({ '1': 4, '2': 3, '3': 2, '4': 0 });
  });

  it('recalculates stale spell slots during generation', async () => {
    const spellSlots = { ...completePlayer().spell_slots, '1': 1 };
    const result = await complete_character_generation({ ...completePlayer(), classes: ['Wizard'], level: 5, spell_slots: spellSlots }, 'players');
    expect(result.info.spell_slots).toMatchObject({ '1': 4, '2': 3, '3': 2, '4': 0 });
  });

  it('does not allocate an already spent point or regenerate intentionally empty effects', async () => {
    const partial = {...completePlayer(), level:4, str:19, dex:18, max_hp:0, current_hp:0};
    const filled = await complete_character_generation(partial,'players');
    expect(filled.info.dex).toBe(18);
    expect(apiPostMock).not.toHaveBeenCalled();
    apiPostMock.mockResolvedValueOnce({data:{statuses:[],skills:[],physical_description:'New'}});
    const generated = await complete_character_generation({...filled.info,physical_description:'',statuses:[],skills:[]},'players');
    await complete_character_generation(generated.info,'players');
    expect(apiPostMock).toHaveBeenCalledOnce();
  });

  it('applies generated gender and alignment to empty identity fields', async () => {
    apiPostMock.mockResolvedValueOnce({ data: { gender: 'Woman', alignment: 'Chaotic Evil' } });
    const result = await complete_character_generation({ ...completePlayer(), gender: '', alignment: '' }, 'players');
    expect(result.info).toMatchObject({ gender: 'female', alignment: 'chaotic evil' });
  });

  it('fills supported identity values when the provider omits them', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    apiPostMock.mockResolvedValueOnce({ data: { gender: '', alignment: '' } });
    const result = await complete_character_generation({ ...completePlayer(), gender: '', alignment: '' }, 'players');
    expect(result.info).toMatchObject({ gender: 'male', alignment: 'lawful good' });
  });
});
