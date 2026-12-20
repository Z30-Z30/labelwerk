import { useEffect, useReducer } from 'react'
import type * as fabric from 'fabric'

type CanvasEventName = keyof fabric.CanvasEvents

/** Events after which the list of objects (or their order/state) may differ. */
export const OBJECT_LIST_EVENTS: readonly CanvasEventName[] = [
  'object:added', 'object:removed', 'object:modified',
  'selection:created', 'selection:updated', 'selection:cleared',
  // Typing changes a text's name in the layer list; editing changes what applies to it
  'text:changed', 'text:editing:entered', 'text:editing:exited',
]

export const OBJECT_MODIFIED_EVENTS: readonly CanvasEventName[] = ['object:modified']

/**
 * Re-render the calling component whenever one of the given canvas events
 * fires. Returns a function to force a re-render manually.
 * `events` must be a stable array (module constant).
 */
export function useCanvasRefresh(canvas: fabric.Canvas | null, events: readonly CanvasEventName[]): () => void {
  const [, refresh] = useReducer((n: number) => n + 1, 0)

  useEffect(() => {
    if (!canvas) return
    events.forEach(name => canvas.on(name, refresh))
    return () => events.forEach(name => canvas.off(name, refresh))
  }, [canvas, events])

  return refresh
}
