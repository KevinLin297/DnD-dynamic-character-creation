import { beforeEach, expect, it, vi } from 'vitest';
import { supabase } from '../supabaseAdmin.ts';
import { assertOwnedChildren, publicChild, syncChildren } from '../services/characterChildren.js';

vi.mock('../supabaseAdmin.ts', () => ({ supabase: { from: vi.fn() } }));

const calls = [];
const config = { singular: 'player', foreignKey: 'player_id', locationTable: 'player_locations' };

beforeEach(() => {
  calls.length = 0;
  supabase.from.mockImplementation(table => {
    const query = {};
    for (const method of ['select', 'in', 'eq', 'not', 'delete', 'insert', 'update']) {
      query[method] = (...args) => {
        calls.push([table, method, ...args]);
        return query;
      };
    }
    return query;
  });
});

it.each(['player', 'npc'])('scopes all %s child writes and ignores supplied owner keys', async singular => {
  const foreignKey = singular + '_id';
  const locationTable = singular + '_locations';
  const entries = [
    { id: '7', name: 'kept', player_id: 'bad', npc_id: 'bad' },
    { id: '0', name: 'new', player_id: 'bad', npc_id: 'bad' },
  ];
  await syncChildren({ singular, foreignKey, locationTable }, '42', entries, entries, entries);
  for (const table of [locationTable, 'items', 'skills']) {
    expect(calls.filter(call => call[0] === table)).toEqual([
      [table, 'delete'], [table, 'eq', foreignKey, '42'], [table, 'not', 'id', 'in', '(7)'],
      [table, 'update', { name: 'kept' }], [table, 'eq', 'id', '7'], [table, 'eq', foreignKey, '42'],
      [table, 'insert', [{ name: 'new', [foreignKey]: '42' }]],
    ]);
  }
  expect(publicChild(entries[0])).toEqual({ id: '7', name: 'kept' });
});

it('rejects child IDs missing from the owner query', async () => {
  await expect(assertOwnedChildren('items', 'player_id', '42', [{ id: '7' }], 'items'))
    .rejects.toThrow('do not belong');
  expect(calls).toEqual([
    ['items', 'select', 'id'], ['items', 'eq', 'player_id', '42'], ['items', 'in', 'id', ['7']],
  ]);
});

it('stops on a failed delete before overwriting other rows', async () => {
  const error = new Error('delete failed');
  supabase.from.mockReturnValueOnce({ delete: () => ({ eq: () => ({ error }) }) });
  await expect(syncChildren(config, '42', [], [{ name: 'new' }], [])).rejects.toBe(error);
  expect(calls).toEqual([]);
});
