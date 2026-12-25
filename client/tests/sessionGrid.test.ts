import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import EncounterNpcSheet from '../src/session/EncounterNpcSheet'
import { createEmptyNpc } from '../src/components/player_info'
import PartyPanel from '../src/session/PartyPanel'
import SessionMap from '../src/session/SessionMap'
import { expect, it, vi } from 'vitest'
import { movementSteps, adjacentCell, coordinate, mapTokens } from '../src/session/sessionGrid'
import { movementError } from '../src/hooks/sessionError'
import type { SessionSnapshot } from '../src/socket'

const game: SessionSnapshot = {
  sessionId: 'table', viewer: { role: 'player', characterId: 'a' }, characterIds: ['a', 'b'],
  encounter: {
    moveUsed: false, actionUsed: false, dmIcon: 'default', token: 'turn', round: 1, turn: 'b',
    players: [{ id: 'a', name: 'A', icon: 'default', hp: 5, cell: null }, { id: 'b', name: 'B', icon: 'default', hp: 7, cell: 0 }],
    enemies: [{ id: 'c', name: 'Wolf', disposition: 'enemy', icon: 'default', hp: 4, maxHp: 11, cell: 191 }],
  },
}

it('keeps keyboard navigation inside the labeled map', () => {
  expect(coordinate(0)).toBe('A1')
  expect(coordinate(191)).toBe('P12')
  expect(adjacentCell(16, 'ArrowLeft')).toBe(16)
  expect(adjacentCell(15, 'ArrowRight')).toBe(15)
  expect(adjacentCell(0, 'ArrowUp')).toBe(0)
  expect(adjacentCell(191, 'ArrowDown')).toBe(191)
  expect(adjacentCell(16, 'ArrowDown')).toBe(32)
  expect(adjacentCell(15, 'Enter')).toBeUndefined()
})

it('labels both sides and limits movement to the active player or DM', () => {
  const tokens = mapTokens(game)
  expect(tokens.map(t => t.label)).toEqual(['P1', 'P2', 'E1'])
  expect(tokens.map(t => t.turn)).toEqual([false, true, false])
  expect(tokens.every(t => !t.canMove)).toBe(true)
  const ownTurn = mapTokens({ ...game, encounter: { ...game.encounter, turn: 'a' } })
  expect(ownTurn.map(t => t.canMove)).toEqual([true, false, false])
  const dm = mapTokens({ ...game, viewer: { role: 'dm', characterId: null } })
  expect(dm.every(t => !t.canMove)).toBe(true)
  const enemyTurn: SessionSnapshot = {
    ...game, viewer: { role: 'dm', characterId: null }, encounter: { ...game.encounter, turn: null, npcTurn: 'c' },
  }
  expect(mapTokens(enemyTurn).map(t => t.canMove)).toEqual([false, false, true])
  enemyTurn.encounter.moveUsed = true
  expect(mapTokens(enemyTurn).every(t => !t.canMove)).toBe(true)
  const spent = mapTokens({ ...game, encounter: { ...game.encounter, turn: 'a', moveUsed: true } })
  expect(spent.every(t => !t.canMove)).toBe(true)
  const exploring = mapTokens({ ...game, encounter: { ...game.encounter, turn: null, round: 0 } })
  expect(exploring.filter(t => t.canMove).map(t => t.id)).toEqual(['a'])
  expect(exploring.some(t => t.turn)).toBe(false)
})

vi.mock('../src/hooks/useEncounterCommand', () => ({
  useEncounterCommand: () => ({ isPending: false }),
}))

it('renders the grid with a single tab stop and accessible token details', () => {
  const html = renderToStaticMarkup(createElement(SessionMap, { game, selected: 'a', select: vi.fn() }))
  expect(html.match(/aria-label="[A-P]\d+/g)).toHaveLength(192)
  expect(html.match(/tabindex="0"/gi)).toHaveLength(1)
  expect(html).toContain('P12')
  expect(html).toContain('E1 Wolf')
  expect(html).toContain('View only')
})

it('distinguishes outdated move validation from a blocked destination', () => {
  const rejected = (field: string) => ({
    isAxiosError: true, response: { status: 400, data: { error: 'Invalid request input', details: [{ field }] } },
  })
  expect(movementError(rejected('type'))).toContain('Restart the API')
  expect(movementError(rejected('cell'))).toContain('inside the map')
  expect(movementError({ isAxiosError: true, response: {
    status: 409, data: { error: 'That square is occupied.' },
  } })).toBe('That square is occupied.')
})

it('restricts icon controls to owned tokens and renders the chosen symbol on the grid', () => {
  const party = renderToStaticMarkup(createElement(PartyPanel, { game, inspect: vi.fn() }))
  expect(party.match(/Change icon for/g)).toHaveLength(1)
  expect(party).toContain('Change icon for A')
  const dm: SessionSnapshot = { ...game, viewer: { role: 'dm', characterId: null } }
  const controls = renderToStaticMarkup(createElement(PartyPanel, { game: dm, inspect: vi.fn() }))
  expect(controls.match(/Change icon for/g)).toHaveLength(4)
  expect(controls).toContain('Change icon for Wolf')
  const custom = structuredClone(game)
  custom.encounter.enemies[0].icon = 'moon'
  const html = renderToStaticMarkup(createElement(SessionMap, { game: custom, selected: '', select: vi.fn() }))
  expect(html).toMatch(/class="map-token npc"[^>]*><svg/)
  expect(html).toContain('E1 Wolf')
})

it('exposes the NPC sheet to the DM and keeps token disposition separate from movement ownership', () => {
  const table = structuredClone(game)
  table.encounter.enemies[0].disposition = 'friendly'
  table.encounter.turn = null
  table.encounter.npcTurn = 'c'
  const render = () => renderToStaticMarkup(createElement(SessionMap, {
    game: table, selected: 'c', select: vi.fn(), openNpc: vi.fn(),
  }))
  expect(render()).not.toContain('NPC sheet')
  expect(render()).toContain('A1 Wolf (friendly)')
  expect(mapTokens(table)[2].canMove).toBe(false)
  table.viewer = { role: 'dm', characterId: null }
  expect(render()).toContain('NPC sheet')
  expect(mapTokens(table)[2].canMove).toBe(true)
  table.encounter.enemies[0].disposition = 'neutral'
  expect(render()).toContain('data-disposition="neutral"')
  expect(render()).toContain('N1 Wolf (neutral)')
  expect(render()).toContain('data-disposition="friendly"')
})

vi.mock('../src/hooks/useNpcs', () => ({
  useNpcQuery: (id: string) => ({
    data: id ? { ...createEmptyNpc(), name: 'Saved wolf', current_hp: 99, background: 'Patrols the woods' } : undefined,
  }),
}))

it('shows encounter HP separately from the saved NPC and hides the sheet for players', () => {
  const table = structuredClone(game)
  const npc = table.encounter.enemies[0]
  const render = () => renderToStaticMarkup(createElement(EncounterNpcSheet, { game: table, npc }))
  expect(render()).toBe('')
  table.viewer = { role: 'dm', characterId: null }
  expect(render()).toContain('Heal this NPC')
  expect(render()).toContain('Wait for this NPC’s turn')
  npc.sourceNpcId = 'source'
  table.encounter.turn = null
  table.encounter.npcTurn = 'c'
  const sheet = render()
  expect(sheet).toContain('Patrols the woods')
  expect(sheet).toContain('Ability checks')
  expect(sheet).toContain('<strong>4</strong>')
  expect(sheet).not.toContain('<strong>99</strong>')
  expect(sheet).not.toContain('Wait for this NPC’s turn')
  table.encounter.actionUsed = true
  expect(render()).toContain('NPC action used')
})

it('marks corpses and removes their DM controls even outside combat', () => {
  const table = structuredClone(game)
  table.viewer = {role:'dm',characterId:null}
  table.encounter.round = 0
  const npc = table.encounter.enemies[0]
  npc.hp = 0
  expect(mapTokens(table)[2]).toMatchObject({ disposition:'corpse', canMove:false, turn:false })
  const map = renderToStaticMarkup(createElement(SessionMap, {game:table, selected:npc.id, select:vi.fn(), openNpc:vi.fn()}))
  expect(map).toContain('Wolf (corpse)')
  expect(map).toContain('<title>Corpse</title>')
  expect(map).not.toContain('NPC sheet')
  const sheet = renderToStaticMarkup(createElement(EncounterNpcSheet, {game:table,npc}))
  expect(sheet).not.toContain('<button')
})

it('counts detours, rejects sealed cells and never wraps at the map edge', () => {
  const steps = movementSteps(0, new Set([1]))
  expect(steps[1]).toBe(Infinity)
  expect(steps[2]).toBe(4)
  expect(movementSteps(0, new Set([1, 16]))[17]).toBe(Infinity)
  expect(movementSteps(15, new Set())[16]).toBe(15)
  expect(movementSteps(null, new Set([5]))[5]).toBe(Infinity)
})
