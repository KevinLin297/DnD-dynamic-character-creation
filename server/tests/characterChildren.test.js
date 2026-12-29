import { expect, it } from 'vitest';
import { publicChild } from '../services/characterChildren.js';

it('exposes only public child fields', () => {
  expect(publicChild({id:1,name:'Lore',player_id:'private',npc_id:null,internal:1})).toEqual({id:1,name:'Lore'});
});
