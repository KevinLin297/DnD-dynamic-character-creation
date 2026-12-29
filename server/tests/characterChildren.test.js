import { expect, it, vi } from 'vitest';
import { publicChild } from '../services/characterChildren.js';

vi.mock('../supabaseAdmin.ts', () => ({ supabase: {} }));

it('exposes only public child fields', () => {
  expect(publicChild({id:1,name:'Lore',player_id:'private',npc_id:null,internal:1})).toEqual({id:1,name:'Lore'});
});
