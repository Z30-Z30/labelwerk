import { useRef, useCallback, useEffect } from 'react'
import type * as fabric from 'fabric'

const MAX_HISTORY = 50

export function useHistory(canvas: fabric.Canvas | null) {
  const undoStack = useRef<string[]>([])
  const redoStack = useRef<string[]>([])
  const isRestoring = useRef(false)

  // Save current state to undo stack
  const saveState = useCallback(() => {
    if (!canvas || isRestoring.current) return
    const json = JSON.stringify(canvas.toJSON())
    undoStack.current.push(json)
    if (undoStack.current.length > MAX_HISTORY) {
      undoStack.current.shift()
    }
    // Any new action clears the redo stack
    redoStack.current = []
  }, [canvas])

  // Listen for canvas changes
  useEffect(() => {
    if (!canvas) return

    // Save initial state
    const json = JSON.stringify(canvas.toJSON())
    undoStack.current = [json]
    redoStack.current = []

    const handler = () => saveState()
    canvas.on('object:added', handler)
    canvas.on('object:removed', handler)
    canvas.on('object:modified', handler)

    return () => {
      canvas.off('object:added', handler)
      canvas.off('object:removed', handler)
      canvas.off('object:modified', handler)
    }
  }, [canvas, saveState])

  const undo = useCallback(async () => {
    if (!canvas || undoStack.current.length <= 1) return
    isRestoring.current = true

    // Move current state to redo
    const current = undoStack.current.pop()!
    redoStack.current.push(current)

    // Restore previous state
    const prev = undoStack.current[undoStack.current.length - 1]
    await canvas.loadFromJSON(JSON.parse(prev))
    canvas.renderAll()

    isRestoring.current = false
  }, [canvas])

  const redo = useCallback(async () => {
    if (!canvas || redoStack.current.length === 0) return
    isRestoring.current = true

    // Pop from redo and push to undo
    const next = redoStack.current.pop()!
    undoStack.current.push(next)

    await canvas.loadFromJSON(JSON.parse(next))
    canvas.renderAll()

    isRestoring.current = false
  }, [canvas])

  return {
    undo,
    redo,
    canUndo: undoStack.current.length > 1,
    canRedo: redoStack.current.length > 0,
  }
}
