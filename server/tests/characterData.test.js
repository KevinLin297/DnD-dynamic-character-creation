import { describe, expect, it } from 'vitest';
import { prepareCharacterInsert } from '../services/characterData.js';

describe('prepareCharacterInsert', () => {
  it('removes locations from the characters row and returns them separately', () => {
    const locations = [{ id: 'location-1', name: 'Waterdeep' }];
    const result = prepareCharacterInsert({
      id: '0',
      name: 'Arannis',
      str: 14,
      dex: 12,
      locations,
    }, 'user-1');

    expect(result.locations).toEqual([{ id: 'location-1', name: 'Waterdeep', relation: undefined, background: undefined }]);
    expect(result.characterRow).toEqual({
      name: 'Arannis',
      str: 14,
      dex: 12,
      type: 'Player',
      user_id: 'user-1',
    });
    expect(result.characterRow).not.toHaveProperty('locations');
    expect(result.characterRow).not.toHaveProperty('id');
  });

  it('handles a missing locations field', () => {
    expect(prepareCharacterInsert({ name: 'Arannis' }, 'user-1')).toEqual({
      characterRow: { name: 'Arannis', type: 'Player', user_id: 'user-1' },
      locations: [],
    });
  });

  it('does not mutate the original character data', () => {
    const character = { name: 'Arannis', locations: [{ name: 'Neverwinter' }] };
    prepareCharacterInsert(character, 'user-1');

    expect(character).toEqual({ name: 'Arannis', locations: [{ name: 'Neverwinter' }] });
  });

  it('accepts an NPC type and strips client and owner fields', () => {
    const result = prepareCharacterInsert({
      id: '0', user_id: 'other-user', clientId: 'client-only',
      type: 'Non-Player Ally', name: 'Scout',
      locations: [{ id: '0', clientId: 'draft', name: 'Camp', relation: '', background: '' }],
    }, 'user-1', 'npc');

    expect(result.characterRow).toEqual({ type: 'Non-Player Ally', name: 'Scout', user_id: 'user-1' });
    expect(result.locations).toEqual([{ id: '0', name: 'Camp', relation: '', background: '' }]);
  });

  it('rejects invalid types and locations', () => {
    expect(() => prepareCharacterInsert({ type: 'Player' }, 'user-1', 'npc')).toThrow('NPC type');
    expect(() => prepareCharacterInsert({ type: 'Non-Player Ally' }, 'user-1', 'player')).toThrow('Player characters');
    expect(() => prepareCharacterInsert({ type: 'dragon' }, 'user-1')).toThrow('Invalid character type');
    expect(() => prepareCharacterInsert({ locations: {} }, 'user-1')).toThrow('Locations');
    expect(() => prepareCharacterInsert({ locations: [{ name: 42 }] }, 'user-1')).toThrow('Locations');
  });
});
