import { useRef, useCallback, useEffect } from 'react'
import type * as fabric from 'fabric'

const MAX_HISTORY = 50

export function useHistory(canvas: fabric.Canvas | null) {
  const undoStack = useRef<string[]>([])
  const redoStack = useRef<string[]>([])
  const isRestoring = useRef(false)

  // Listen for canvas changes
  useEffect(() => {
    if (!canvas) return

    // Save initial state
    undoStack.current = [JSON.stringify(canvas.toJSON())]
    redoStack.current = []

    let disposed = false
    let snapshotQueued = false

    const takeSnapshot = () => {
      snapshotQueued = false
      if (disposed || isRestoring.current) return
      const json = JSON.stringify(canvas.toJSON())
      const stack = undoStack.current
      if (stack[stack.length - 1] === json) return // nothing actually changed
      stack.push(json)
      if (stack.length > MAX_HISTORY) stack.shift()
      // Any new action clears the redo stack
      redoStack.current = []
    }

    const handler = (e?: { target?: fabric.FabricObject }) => {
      // Ignore changes caused by undo/redo itself and temporary helper objects
      if (isRestoring.current || e?.target?._tempDot) return
      // One user action often fires several events in a row (add + position,
      // replace = remove + add, deleting a multi-selection). Snapshot once
      // they are all done, so each action is exactly one undo step and the
      // snapshot contains the final state.
      if (snapshotQueued) return
      snapshotQueued = true
      queueMicrotask(takeSnapshot)
    }
    canvas.on('object:added', handler)
    canvas.on('object:removed', handler)
    canvas.on('object:modified', handler)

    return () => {
      disposed = true
      canvas.off('object:added', handler)
      canvas.off('object:removed', handler)
      canvas.off('object:modified', handler)
    }
  }, [canvas])

  const restore = useCallback(async (json: string) => {
    if (!canvas) return
    isRestoring.current = true
    try {
      await canvas.loadFromJSON(JSON.parse(json))
      canvas.renderAll()
    } finally {
      // Never leave history recording switched off if loading fails
      isRestoring.current = false
    }
  }, [canvas])

  const undo = useCallback(async () => {
    if (isRestoring.current || undoStack.current.length <= 1) return
    // Move current state to redo, restore the one before it
    redoStack.current.push(undoStack.current.pop()!)
    await restore(undoStack.current[undoStack.current.length - 1])
  }, [restore])

  const redo = useCallback(async () => {
    if (isRestoring.current || redoStack.current.length === 0) return
    const next = redoStack.current.pop()!
    undoStack.current.push(next)
    await restore(next)
  }, [restore])

  return { undo, redo }
}
