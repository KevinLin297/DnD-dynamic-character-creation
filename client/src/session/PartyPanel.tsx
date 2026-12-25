import { useState } from 'react'
import { FiEdit3 } from 'react-icons/fi'
import { useEncounterCommand } from '../hooks/useEncounterCommand'
import { sessionError } from '../hooks/sessionError'
import type { SessionSnapshot, TokenSymbol } from '../socket'
import { coordinate, mapTokens, tokenSymbols } from './sessionGrid'
import TokenIcon from './TokenIcon'

export default function PartyPanel({ game, inspect, openNpc }: { openNpc?: (id: string) => void; game: SessionSnapshot; inspect: (id: string) => void }) {
  const change = useEncounterCommand(game)
  const [editing, setEditing] = useState('')
  const { dmIcon, players, enemies } = game.encounter
  const isDm = game.viewer.role === 'dm'

  function picker(id: string, name: string, icon: TokenSymbol) {
    if (!isDm && id !== game.viewer.characterId) return null
    return <>
      <button title="Change icon" className="edit-icon" aria-label={`Change icon for ${name}`} aria-expanded={editing === id}
        onClick={() => setEditing(editing === id ? '' : id)}><FiEdit3 /></button>
      {editing === id && <div className="token-picker" role="group" aria-label={`Icon for ${name}`}>
        {tokenSymbols.map(symbol => <button key={symbol} disabled={change.isPending}
          title={symbol} aria-label={symbol} aria-pressed={symbol === (icon ?? 'default')}
          onClick={() => change.mutate({ type: 'icon', targetId: id === 'dm' ? null : id, icon: symbol },
            { onSuccess: () => setEditing('') })}>
          <TokenIcon icon={symbol} label="Reset" />
        </button>)}
      </div>}
    </>
  }

  return <div className="table-section">
    <p>{players.length} {players.length === 1 ? 'player' : 'players'} · {enemies.length} {enemies.length === 1 ? 'NPC' : 'NPCs'}</p>
    <div className="party-row">
      <div className="roster-entry"><b><TokenIcon icon={dmIcon} label="DM" /></b>Dungeon Master</div>
      {picker('dm', 'Dungeon Master', dmIcon)}
    </div>
    {mapTokens(game).map(token => <div className="party-row" key={token.id}>
      <button className="roster-entry" onClick={() => inspect(token.id)}>
        <b data-disposition={token.disposition}><TokenIcon corpse={token.disposition === 'corpse'} icon={token.icon} label={token.label} /></b>
        <span>{token.name}{token.id === game.viewer.characterId && ' (you)'}
          <small>{token.turn && 'On turn · '}{token.npc && `${token.disposition} · `}{token.cell == null ? 'Unplaced' : coordinate(token.cell)}</small>
        </span>
        {token.hp} HP
      </button>
      {token.npc && token.hp > 0 && isDm && openNpc && <button onClick={() => openNpc(token.id)}>Sheet</button>}
      {token.disposition !== 'corpse' && picker(token.id, token.name, token.icon)}
    </div>)}
    {change.error && <p role="alert">{sessionError(change.error, 'Could not update icon.')}</p>}
    {!players.length && isDm && <p>Invite players with the join code.</p>}
  </div>
}
