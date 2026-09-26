import { describe, expect, it } from 'vitest';
import { classOptions, createEmptyNpc, createEmptyPlayer, npcTypeOptions } from '../src/components/player_info';
import { normalizeNpc, normalizePlayer } from '../src/reducers/infoReducer';

describe('player and NPC models', () => {
  it('creates players without a type field', () => {
    const player = createEmptyPlayer();
    expect(player).toMatchObject({ id: '0', str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0, current_hp: 0, max_hp: 0, level: 0 });
    expect(player).not.toHaveProperty('type');
    expect(normalizePlayer({ ...player, type: 'Non-Player Enemy' } as never)).not.toHaveProperty('type');
  });

  it('creates NPCs with only a reserved NPC type', () => {
    expect(createEmptyNpc().type).toBe('Non-Player Neutral');
    expect(npcTypeOptions).toEqual(['Non-Player Enemy', 'Non-Player Neutral', 'Non-Player Ally']);
    expect(normalizeNpc({ type: 'Player' as never }).type).toBe('Non-Player Neutral');
  });

  it('normalizes editable locations with stable client ids', () => {
    const player = normalizePlayer({ locations: [
      { id: 'location-1', name: 'Waterdeep', relation: 'Home', background: 'A harbor city.' },
      { id: 'location-2', clientId: 'existing-client-id', name: 'Candlekeep', relation: 'Study', background: 'A library.' },
    ] });
    expect(player.locations[0].clientId).toEqual(expect.any(String));
    expect(player.locations[1].clientId).toBe('existing-client-id');
  });

  it('exposes all supported class options', () => {
    expect(classOptions).toHaveLength(12);
  });

  it('migrates legacy local draft HP into current and max HP', () => {
    expect(normalizePlayer({ hp: 23 } as never)).toMatchObject({ current_hp: 23, max_hp: 23 });
  });
});
