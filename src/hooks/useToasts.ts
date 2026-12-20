import { useCallback, useRef, useState } from 'react'

export type ToastTone = 'success' | 'info' | 'warning'

export interface ToastOptions {
  tone?: ToastTone
  /** Optional button inside the message, e.g. to undo or to act on a hint */
  action?: { label: string; onClick: () => void }
}

export interface Toast extends ToastOptions {
  id: number
  message: string
}

/** Short messages that confirm an action or point something out, then disappear. */
export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => {
    setToasts(list => list.filter(t => t.id !== id))
  }, [])

  const show = useCallback((message: string, options: ToastOptions = {}) => {
    const id = nextId.current++
    setToasts(list => [...list.slice(-2), { id, message, ...options }])
    // Messages with a button stay longer, so there is time to use it
    window.setTimeout(() => dismiss(id), options.action ? 9000 : 4000)
  }, [dismiss])

  return { toasts, show, dismiss }
}
