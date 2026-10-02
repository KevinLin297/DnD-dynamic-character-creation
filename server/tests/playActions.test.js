import { describe, expect, it } from 'vitest';
import { applyPlayAction, PlayActionError, publicPlayState } from '../services/playActions.js';

const row = () => ({
  id: 'player-1',
  current_hp: 8,
  max_hp: 10,
  statuses: ['Blessed'],
  spell_slots: { '1': 1, '2': 0, '3': 0, '4': 0, '5': 0, '6': 0, '7': 0, '8': 0, '9': 0 },
});

describe('play action state transitions', () => {
  it('clamps damage and healing to valid HP bounds', () => {
    expect(applyPlayAction(row(), { type: 'damage', amount: 99 })).toEqual({ current_hp: 0 });
    expect(applyPlayAction(row(), { type: 'heal', amount: 99 })).toEqual({ current_hp: 10 });
  });

  it('deduplicates statuses case-insensitively and removes a selected status', () => {
    expect(applyPlayAction(row(), { type: 'add_status', status: 'blessed' })).toEqual({ statuses: ['Blessed'] });
    expect(applyPlayAction(row(), { type: 'add_status', status: 'Hidden' })).toEqual({ statuses: ['Blessed', 'Hidden'] });
    expect(applyPlayAction(row(), { type: 'remove_status', status: 'BLESSED' })).toEqual({ statuses: [] });
  });

  it('spends and restores slots while rejecting exhausted or full levels', () => {
    expect(applyPlayAction(row(), { type: 'use_spell_slot', level: '1' }).spell_slots['1']).toBe(0);
    expect(applyPlayAction(row(), { type: 'restore_spell_slot', level: '2' }).spell_slots['2']).toBe(1);
    expect(() => applyPlayAction(row(), { type: 'use_spell_slot', level: '2' })).toThrow(PlayActionError);
    expect(() => applyPlayAction({ ...row(), spell_slots: { ...row().spell_slots, '2': 99 } }, { type: 'restore_spell_slot', level: '2' }))
      .toThrow('supported limit');
  });

  it('returns only authoritative play fields', () => {
    expect(publicPlayState({ ...row(), user_id: 'secret', background: 'private detail' })).toEqual(row());
  });
});
