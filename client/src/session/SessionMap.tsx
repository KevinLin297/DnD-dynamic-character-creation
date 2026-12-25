import TerrainIcon from './TerrainIcon'
import TokenIcon from './TokenIcon'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { FiMinus, FiPlus, FiMaximize, FiCompass } from 'react-icons/fi'
import CloseButton from '../components/CloseButton'
import { useEncounterCommand } from '../hooks/useEncounterCommand'
import { sessionError, movementError } from '../hooks/sessionError'
import type { SessionSnapshot } from '../socket'
import { movementSteps, coordinate, mapTokens, adjacentCell } from './sessionGrid'

type Props = {
  game: SessionSnapshot
  openNpc?: (id: string) => void
  selected: string
  select: (id: string) => void
}

export default function SessionMap({ game, selected, select, openNpc }: Props) {
  const viewport = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  const dragged = useRef(false)
  const [zoom, setZoom] = useState(1)
  const [cursor, setCursor] = useState(0)
  const [hint, setHint] = useState('')
  const move = useEncounterCommand(game)
  const terrain = game.encounter.terrain
  const blocked = useMemo(() => new Set(terrain?.blocked), [terrain])
  const items = new Map(terrain?.items.map(item => [item.cell, item]))
  const seat = game.encounter.players.find(player => player.id === game.viewer.characterId)
  const underfoot = seat?.cell != null ? items.get(seat.cell) : undefined
  const canPickUp = seat && seat.hp > 0 && (!game.encounter.round || game.encounter.turn === seat.id)
  const tokens = mapTokens(game)
  const active = tokens.find(t => t.id === selected)
  const occupied = new Map(tokens.map(t => [t.cell, t]))
  useLayoutEffect(() => {
    const box = viewport.current!
    box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2
    box.scrollTop = (box.scrollHeight - box.clientHeight) / 2
  }, [zoom])

  const origin = active?.cell ?? null
  const steps = active?.canMove ? movementSteps(origin, blocked) : null
  const reachable = (cell: number) => steps !== null && steps[cell] <= (game.encounter.round ? 6 : 191)

  function traverse() {
    if (!window.confirm('Travel to a new area? Uncollected items will be left behind.')) return
    move.mutate({ type: 'traverse' }, { onSuccess: () => select('') })
  }

  function choose(cell: number) {
    if (move.isPending) return
    move.reset()
    setHint('')
    const item = items.get(cell)
    if (blocked.has(cell)) {
      setHint(coordinate(cell) + ' is blocked. Choose an open square.')
      return
    }
    const token = occupied.get(cell)
    if (token) select(token.id === selected ? '' : token.id)
    else if (active?.canMove && reachable(cell)) {
      move.mutate({ type: 'move', targetId: active.id, cell }, { onSuccess: () => select('') })
    } else if (steps) {
      setHint(steps[cell] === Infinity ? 'No open route.' : 'Route is ' + steps[cell] * 5 + ' ft. Move up to 30 ft.')
    } else if (item) {
      setHint(item.name + ' at ' + coordinate(cell) + '. Move onto the chest to collect it.')
    }
  }

  return <div className="map-workspace" data-biome={terrain?.biome}>
    {terrain && <div className="terrain-strip">
      <strong>Area {terrain.area} &middot; {terrain.biome}</strong>
      <span><TerrainIcon kind={terrain.biome}/> Blocked</span>
      <span><TerrainIcon kind="loot"/> {items.size} left</span>
      {game.viewer.role === 'dm' && <button type="button" disabled={move.isPending} onClick={traverse}>
        <FiCompass aria-hidden="true"/> Traverse
      </button>}
    </div>}
    <div className="map-scroll" ref={viewport}
      onPointerDown={e => {
        dragged.current = false
        if (e.pointerType !== 'mouse' || e.button !== 0) return
        drag.current = { x: e.clientX, y: e.clientY, left: e.currentTarget.scrollLeft, top: e.currentTarget.scrollTop }
      }}
      onPointerMove={e => {
        const start = drag.current
        if (!start || !e.buttons) return
        const dx = start.x - e.clientX, dy = start.y - e.clientY
        if (!dragged.current && Math.hypot(dx, dy) < 5) return
        dragged.current = true
        e.currentTarget.setPointerCapture(e.pointerId)
        e.currentTarget.scrollLeft = start.left + dx
        e.currentTarget.scrollTop = start.top + dy
      }}
      onPointerUp={() => { drag.current = null }}
      onPointerCancel={() => { drag.current = null }}>
      <div className="battle-grid" role="group" aria-label="Battle map. Use arrow keys and Enter to select squares."
        style={{ width: `calc(min(94cqw, 122cqh) * ${zoom})`, height: `calc(min(94cqw, 122cqh) * ${zoom * .75})` }}>
        {Array.from({ length: 192 }, (_, cell) => {
          const token = occupied.get(cell)
          const item = items.get(cell)
          const wall = blocked.has(cell)
          const extra = wall ? ' \u00b7 Blocked' : item ? ' \u00b7 ' + item.name + ' (' + item.type + ')' : ''
          const label = coordinate(cell) + (token ? ` · ${token.label} ${token.name} (${token.disposition}) · ${token.hp} HP` : '') + extra
          return <button key={cell} data-wall={wall || undefined} data-reachable={Boolean((terrain || game.encounter.round) && active?.canMove && !token && reachable(cell))} title={label} aria-label={label}
            tabIndex={cursor === cell ? 0 : -1}
            onFocus={() => setCursor(cell)}
            onClick={event => { if (!event.detail || !dragged.current) choose(cell) }}
            onKeyDown={event => {
              const next = adjacentCell(cell, event.key)
              if (next == null) return
              event.preventDefault()
              const square = event.currentTarget.parentElement!.children[next] as HTMLButtonElement
              square.focus()
            }}>
            {cell < 16 && <small>{coordinate(cell)[0]}</small>}
            {cell % 16 === 0 && <small className="row-number">{1 + cell / 16}</small>}
            {terrain && wall && <TerrainIcon kind={terrain.biome}/>}
            {item && <span className="map-loot" data-covered={!!token}><TerrainIcon kind="loot"/></span>}
            {token && <span className={token.npc ? 'map-token npc' : 'map-token'}
              data-disposition={token.disposition} data-active={token.id === selected} data-turn={token.turn}>
              <TokenIcon corpse={token.disposition === 'corpse'} icon={token.icon} label={token.label} />
            </span>}
          </button>
        })}
      </div>
    </div>
    <div className="map-tools">
      <div aria-live="polite" className="map-hint">
        {move.error ? (move.variables?.type === 'move' ? movementError(move.error) : sessionError(move.error, 'Map update failed. Try again.'))
          : move.isPending ? 'Updating map...'
          : hint ? hint
          : underfoot ? underfoot.name + (canPickUp ? ' at your feet' : ' \u00b7 Collect on your turn')
          : active ? `${active.name} (${active.disposition}) · ${active.hp} HP${active.canMove ? (game.encounter.round ? ' · Move up to 30 ft' : ' · Choose an empty square') : ' · View only'}`
          : tokens.length ? 'Select a token' : 'Invite players or add an NPC'}
        {underfoot && canPickUp && <button className="loot-pickup" disabled={move.isPending}
          onClick={() => move.mutate({ type: 'pickup', cell: underfoot.cell }, {
            onSuccess: () => setHint(underfoot.name + ' added to inventory.')
          })}>Pick up {underfoot.name}</button>}
        {active?.npc && active.hp > 0 && game.viewer.role === 'dm' && openNpc &&
          <button onClick={() => openNpc(active.id)}>NPC sheet</button>}
        {(active || move.error || hint) && <CloseButton label="Clear selection" onClick={() => { select(''); setHint(''); move.reset() }} />}
      </div>
      <div className="zoom-tools">
        {zoom > 1 && <><button aria-label="Zoom out" onClick={() => setZoom(zoom - .5)}><FiMinus /></button>
        <button aria-label="Fit map" onClick={() => setZoom(1)}><FiMaximize /></button></>}
        <button aria-label="Zoom in" disabled={zoom === 4} onClick={() => setZoom(zoom + .5)}><FiPlus /></button>
      </div>
    </div>
  </div>
}
