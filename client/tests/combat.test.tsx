import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { createEmptyPlayer, createEmptyNpc } from '../src/components/player_info'
import { npcReducer, playerReducer } from '../src/reducers/infoReducer'
import { AttackPicker, SpellBook } from '../src/components/CombatOptions'
import { distanceFeet } from '../src/session/sessionGrid'

it('allocates at class and level changes and preserves spending on other edits', () => {
  const wizard = playerReducer({ ...createEmptyPlayer(), level: 3 }, { type: 'ADD_LIST_ITEM', field: 'classes', value: 'Wizard' })
  expect(wizard.spell_slots).toMatchObject({ 1: 4, 2: 2, 3: 0 })
  const spent = playerReducer(wizard, { type: 'SET_SPELL_SLOT', level: '1', value: 0 })
  expect(playerReducer(spent, { type: 'SET_FIELD', field: 'name', value: 'Ash' }).spell_slots['1']).toBe(0)
  expect(playerReducer(spent, { type: 'REMOVE_LIST_ITEM', field: 'classes', index: 0 }).spell_slots['2']).toBe(0)
  const npc = npcReducer({ ...createEmptyNpc(), classes: ['Warlock'] }, { type: 'SET_FIELD', field: 'level', value: 5 })
  expect(npc.spell_slots).toMatchObject({ 1: 0, 2: 0, 3: 2 })
})

it('measures diagonals without wrapping rows and reports attack limits', () => {
  expect(distanceFeet(0, 102)).toBe(30)
  expect(distanceFeet(15, 16)).toBe(75)
  expect(distanceFeet(null, 0)).toBe(Infinity)
  const picker = renderToStaticMarkup(<AttackPicker attack="ember" choose={() => {}} slot="1" distance={35} />)
  expect(picker).toContain('Out of range')
  expect(picker).toContain('1–12 HP')
  expect(picker).toContain('Reach 30 ft')
  const book = renderToStaticMarkup(<SpellBook available target="Wolf" />)
  expect(book).toContain('Target · Wolf')
  expect(book.match(/<svg/g)).toHaveLength(3)
})
