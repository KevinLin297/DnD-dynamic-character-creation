import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { save_player, save_npc } from '../controllers/characters.js';
import { supabase } from '../supabaseAdmin.ts';
import { player } from './characterFixture.js';

vi.mock('../supabaseAdmin.ts', () => ({ supabase: { from: vi.fn() } }));

function query(result) {
  const chain = { ...result };
  for (const method of ['insert', 'delete', 'update', 'eq', 'select', 'single', 'maybeSingle', 'in']) {
    chain[method] = vi.fn().mockReturnValue(chain);
  }
  return chain;
}

beforeEach(() => supabase.from.mockReset());
afterEach(() => vi.restoreAllMocks());

describe.each([
  ['player', save_player, player],
  ['npc', save_npc, { ...player, type: 'Non-Player Ally' }],
])('%s persistence', (kind, save, sheet) => {
  async function submit(body, infoId) {
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    await save({ user: { id: 'owner' }, validated: { params: { infoId }, body: { ...sheet, ...body } } }, res);
    return res;
  }

  it.each([
    ['locations', kind + '_locations'], ['inventory', 'items'], ['skills', 'skills'],
  ])('rejects persisted %s on creation and checks ownership before updates', async (field, table) => {
    const body = { [field]: [{ id: '17' }] };
    expect((await submit(body)).status).toHaveBeenCalledWith(400);
    expect(supabase.from).not.toHaveBeenCalled();

    const parent = query({ data: { id: '42', user_id: 'owner' } });
    const child = query({ data: [] });
    supabase.from.mockReturnValueOnce(parent).mockReturnValueOnce(child);
    const response = await submit(body, '42');
    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.json).toHaveBeenCalledWith({ error: expect.stringContaining('do not belong') });
    expect(supabase.from.mock.calls).toEqual([[kind + 's'], [table]]);
    expect(child.eq).toHaveBeenCalledWith(kind + '_id', '42');
    expect(child.in).toHaveBeenCalledWith('id', ['17']);
    expect(parent.update).not.toHaveBeenCalled();
    expect(child.delete).not.toHaveBeenCalled();
  });

  it('rolls back only the newly created row for this owner when child persistence fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const creation = query({ data: { id: '42' } });
    const cleanup = query({});
    supabase.from.mockReturnValueOnce(creation)
      .mockReturnValueOnce(query({ error: new Error('private database detail') }))
      .mockReturnValueOnce(cleanup);
    const res = await submit({});
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: 'Failed to save ' + kind });
    expect(creation.insert).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'owner' }));
    expect(supabase.from.mock.calls).toEqual([[kind + 's'], [kind + '_locations'], [kind + 's']]);
    expect(cleanup.delete).toHaveBeenCalledOnce();
    expect(cleanup.eq.mock.calls).toEqual([['id', '42'], ['user_id', 'owner']]);
  });

  it('preserves an existing character when an encounter rejects a conflicting save', async () => {
    const update = query({ error: { code: 'PT409', message: 'Action already spent' } });
    supabase.from.mockReturnValueOnce(query({ data: { id: '42' } })).mockReturnValueOnce(update);
    const res = await submit({}, '42');
    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({ error: 'Action already spent' });
    expect(update.eq.mock.calls).toEqual([['id', '42'], ['user_id', 'owner']]);
    expect(supabase.from).toHaveBeenCalledTimes(2);
    expect(update.delete).not.toHaveBeenCalled();
  });
});
