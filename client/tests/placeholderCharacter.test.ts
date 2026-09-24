import { describe, expect, it } from 'vitest';
import { createEmptyNpc, createEmptyPlayer } from '../src/components/player_info';
import { createPlaceholderCharacter } from '../src/data/placeholderCharacter';

describe('placeholder character', () => {
  it('creates a complete player without an NPC type', () => {
    const player = createPlaceholderCharacter(createEmptyPlayer(), 'players');

    expect(player).toMatchObject({
      id: '0',
      name: 'Mara Stonepath',
      level: 1,
      classes: ['Fighter'],
    });
    expect(player).not.toHaveProperty('type');
    expect(player.locations).toHaveLength(1);
  });

  it('uses a valid neutral NPC type and preserves supplied nonblank data and image metadata', () => {
    const npc = createPlaceholderCharacter({
      ...createEmptyNpc(),
      id: 'npc-1',
      name: 'Existing Name',
      image_url: 'blob:preview',
      image_path: 'user/image.png',
      races: ['Elf'],
    }, 'npcs');

    expect(npc).toMatchObject({
      id: 'npc-1',
      name: 'Existing Name',
      type: 'Non-Player Neutral',
      image_url: 'blob:preview',
      image_path: 'user/image.png',
      races: ['Elf'],
    });
  });

  it('returns independent nested copies for each use', () => {
    const first = createPlaceholderCharacter(createEmptyPlayer(), 'players');
    const second = createPlaceholderCharacter(createEmptyPlayer(), 'players');

    first.classes.push('Wizard');
    first.locations[0].name = 'Changed';

    expect(second.classes).toEqual(['Fighter']);
    expect(second.locations[0].name).toBe('Stonebridge');
  });
});
