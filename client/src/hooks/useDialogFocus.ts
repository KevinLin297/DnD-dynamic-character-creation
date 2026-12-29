import { useEffect, useRef, type KeyboardEvent } from 'react'

export function useDialogFocus<T extends HTMLElement>(open: boolean, close: () => void, pending = false) {
  const ref = useRef<T>(null)
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement
    ref.current?.querySelector<HTMLElement>('button:not([disabled])')?.focus()
    return () => { if (previous instanceof HTMLElement) previous.focus() }
  }, [open])

  function onKeyDown(event: KeyboardEvent<T>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      if (!pending) close()
    }
    if (event.key !== 'Tab') return
    const elements = event.currentTarget.querySelectorAll<HTMLElement>(
      'button:enabled, input:enabled, select:enabled, textarea:enabled, a[href]'
    )
    const first = elements[0], last = elements[elements.length - 1]
    if (!first || event.target !== (event.shiftKey ? first : last)) return
    event.preventDefault()
    const destination = event.shiftKey ? last : first
    destination.focus()
  }
  return { ref, onKeyDown }
}
