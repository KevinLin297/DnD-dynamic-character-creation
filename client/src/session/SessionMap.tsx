import TokenIcon from './TokenIcon'
import { useLayoutEffect, useRef, useState } from 'react'
import { FiMinus, FiPlus, FiMaximize, FiX } from 'react-icons/fi'
import { useEncounterCommand } from '../hooks/useEncounterCommand'
import { movementError } from '../hooks/sessionError'
import type { SessionSnapshot } from '../socket'
import { distanceFeet, coordinate, mapTokens, adjacentCell } from './sessionGrid'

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
  const move = useEncounterCommand(game)
  const tokens = mapTokens(game)
  const active = tokens.find(t => t.id === selected)
  const occupied = new Map(tokens.map(t => [t.cell, t]))
  useLayoutEffect(() => {
    const box = viewport.current!
    box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2
    box.scrollTop = (box.scrollHeight - box.clientHeight) / 2
  }, [zoom])

  const reachable = (cell: number) => !game.encounter.round || active?.cell == null || distanceFeet(active.cell, cell) <= 30

  function choose(cell: number) {
    if (move.isPending) return
    move.reset()
    const token = occupied.get(cell)
    if (token) select(token.id === selected ? '' : token.id)
    else if (active?.canMove && reachable(cell)) {
      move.mutate({ type: 'move', targetId: active.id, cell }, { onSuccess: () => select('') })
    }
  }

  return <div className="map-workspace">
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
          const label = coordinate(cell) + (token ? ` · ${token.label} ${token.name} (${token.disposition}) · ${token.hp} HP` : '')
          return <button key={cell} data-reachable={Boolean(game.encounter.round && active?.canMove && !token && reachable(cell))} title={label} aria-label={label}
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
        {move.error ? movementError(move.error) : move.isPending ? 'Moving…'
          : active ? `${active.name} (${active.disposition}) · ${active.hp} HP${active.canMove ? (game.encounter.round ? ' · Move up to 30 ft' : ' · Choose an empty square') : ' · View only'}`
          : tokens.length ? 'Select a token' : 'Invite players or add an NPC'}
        {active?.npc && active.hp > 0 && game.viewer.role === 'dm' && openNpc &&
          <button onClick={() => openNpc(active.id)}>NPC sheet</button>}
        {(active || move.error) && <button aria-label="Clear selection" onClick={() => { select(''); move.reset() }}><FiX /></button>}
      </div>
      <div className="zoom-tools">
        {zoom > 1 && <><button aria-label="Zoom out" onClick={() => setZoom(zoom - .5)}><FiMinus /></button>
        <button aria-label="Fit map" onClick={() => setZoom(1)}><FiMaximize /></button></>}
        <button aria-label="Zoom in" disabled={zoom === 4} onClick={() => setZoom(zoom + .5)}><FiPlus /></button>
      </div>
    </div>
  </div>
}
