import { useRef } from 'react'
import tempMap from '../assets/tempMap.png'

export default function SessionMap() {
  const drag = useRef<{ id: number, x: number, y: number, left: number, top: number } | null>(null)

  return <div className="session-map" role="region" tabIndex={0}
    aria-label="Session map. Drag or use the arrow keys to pan."
    onPointerDown={event => {
      // Touch uses the browser's native two-axis scrolling.
      if (event.pointerType === 'touch' || event.button !== 0 || drag.current) return
      const viewport = event.currentTarget
      viewport.setPointerCapture(event.pointerId)
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY,
        left: viewport.scrollLeft, top: viewport.scrollTop }
    }}
    onPointerMove={event => {
      const start = drag.current
      if (start?.id !== event.pointerId) return
      event.currentTarget.scrollLeft = start.left + start.x - event.clientX
      event.currentTarget.scrollTop = start.top + start.y - event.clientY
    }}
    onLostPointerCapture={event => {
      if (drag.current?.id === event.pointerId) drag.current = null
    }}>
    <img src={tempMap} alt="Game session map" draggable={false} width={502} height={610}
      onLoad={event => {
        const viewport = event.currentTarget.parentElement!
        viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) / 2
        viewport.scrollTop = (viewport.scrollHeight - viewport.clientHeight) / 2
      }} />
  </div>
}
