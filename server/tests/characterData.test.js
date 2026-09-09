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

    expect(result.locations).toBe(locations);
    expect(result.characterRow).toEqual({
      name: 'Arannis',
      str: 14,
      dex: 12,
      user_id: 'user-1',
    });
    expect(result.characterRow).not.toHaveProperty('locations');
    expect(result.characterRow).not.toHaveProperty('id');
  });

  it('handles a missing locations field', () => {
    expect(prepareCharacterInsert({ name: 'Arannis' }, 'user-1')).toEqual({
      characterRow: { name: 'Arannis', user_id: 'user-1' },
      locations: [],
    });
  });

  it('does not mutate the original character data', () => {
    const character = { name: 'Arannis', locations: [{ name: 'Neverwinter' }] };
    prepareCharacterInsert(character, 'user-1');

    expect(character).toEqual({ name: 'Arannis', locations: [{ name: 'Neverwinter' }] });
  });
});
