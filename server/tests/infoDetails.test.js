import { expect, it, vi } from 'vitest';
import { get_player, get_npc } from '../controllers/characters.js';
import { supabase } from '../supabaseAdmin.ts';
import { player } from './characterFixture.js';

vi.mock('../supabaseAdmin.ts', () => ({ supabase: { rpc: vi.fn() } }));

for (const [kind,handler] of [['player',get_player],['npc',get_npc]]) {
  const body = {...player,...(kind==='npc' && {type:'Non-Player Ally'}),sheet_revision:'before'};
  async function submit(result, data = body, infoId = '42') {
    supabase.rpc.mockResolvedValueOnce(result);
    const res = {status:vi.fn().mockReturnThis(),json:vi.fn()};
    await handler({user:{id:'owner'},validated:{params:{infoId},body:data}},res);
    return res;
  }

  it('scopes read of '+kind+' and projects only public fields',async () => {
    const res = await submit({data:{...body,id:'42',internal:1,skills:[{id:1,name:'Lore',private:1}]}});
    expect(supabase.rpc).toHaveBeenLastCalledWith('read_sheet',expect.objectContaining({
      p_kind:kind+'s',p_id:'42',p_user:'owner',
    }));
    expect(res.json.mock.calls[0][0][kind]).toEqual({...body,id:'42',skills:[{id:1,name:'Lore'}]});
  });

  it.each([['PT404',404],['PT409',409],['unknown',500]])('maps '+kind+' %s safely',async (code,status) => {
    const res = await submit({error:{code,message:'detail'}});
    expect(res.status).toHaveBeenCalledWith(status);
    if (status===500) expect(JSON.stringify(res.json.mock.calls)).not.toContain('detail');
  });

}
