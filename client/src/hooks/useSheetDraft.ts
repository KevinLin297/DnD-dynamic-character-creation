import { useEffect, useReducer, useState } from 'react'
import { useDraftStorage } from '../drafts'
import type { EditableInfo, NpcAction, PlayerAction, PlayEntityKind } from '../components/player_info'
import { npcReducer, normalizeNpc, normalizePlayer, playerReducer } from '../reducers/infoReducer'
import { draftForStorage } from '../validation/character'

function newRequest() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  return Array.from(bytes, (n,i) => ([4,6,8,10].includes(i) ? '-' : '') + n.toString(16).padStart(2,'0')).join('')
}

export function useSheetDraft(kind: PlayEntityKind) {
  const drafts = useDraftStorage()
  const key = kind === 'npcs' ? 'npcDraft' : 'playerDraft'
  const normalizeInfo = (value?: Partial<EditableInfo>) =>
    kind === 'npcs' ? normalizeNpc(value) : normalizePlayer(value)
  const reduce = (state: EditableInfo, action: PlayerAction | NpcAction) =>
    kind === 'npcs' ? npcReducer(state as ReturnType<typeof normalizeNpc>, action as NpcAction)
      : playerReducer(state, action as PlayerAction)
  const [charInfo, send] = useReducer(reduce, undefined, (): EditableInfo => {
    let draft
    try {
      draft = normalizeInfo(JSON.parse(drafts.getItem(key) || 'null'))
    } catch {
      draft = normalizeInfo()
    }
    return draft.id === '0' ? { ...draft, request_id: draft.request_id || newRequest() } : draft
  })
  const [warning, setWarning] = useState('')
  const dispatch = (action: PlayerAction | NpcAction) => {
    if (action.type === 'RESET' || (action.type === 'REPLACE' && action.info.id === '0' && !action.info.request_id)) {
      const info = action.type === 'RESET' ? normalizeInfo() : action.info
      send({ type: 'REPLACE', info: { ...info, request_id: newRequest() } } as PlayerAction | NpcAction)
    } else send(action)
  }
  useEffect(() => {
    const persist = () => {
      try {
        drafts.setItem(key, JSON.stringify(draftForStorage(charInfo, kind)))
        setWarning('')
      } catch {
        setWarning('Browser storage unavailable. Save before leaving this page.')
      }
    }
    persist()
  }, [charInfo, drafts, key, kind])
  return { charInfo, dispatch, normalizeInfo, warning }
}
