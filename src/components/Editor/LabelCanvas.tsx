import { useEffect, useLayoutEffect, useRef, useState, useCallback, type ReactNode } from 'react'
import * as fabric from 'fabric'
import type { LabelSize } from '../../types'
import { DISPLAY_SCALE, mmToPx, pxToMm } from '../../lib/printer/labels'
import { ZoomIn, ZoomOut, Maximize } from 'lucide-react'
import { CanvasControls, GridOverlay, GuidesOverlay, type Guide, type GridSettings } from './CanvasOverlays'
import { logger } from '../../lib/logger'
import { useTranslation } from '../../hooks/useTranslation'
import { getObjectLabel } from '../../lib/canvas/objects'

interface Props {
  labelSize: LabelSize
  onCanvasReady: (canvas: fabric.Canvas) => void
  onSelectionChange: (obj: fabric.FabricObject | null) => void
  onLengthChange?: (lengthMm: number) => void
  /** Shown below the label while it has no elements (quick start) */
  emptyState?: ReactNode
}

const PADDING_PX = 30
const MIN_LENGTH_MM = 20
// An empty endless label is shown at a natural size instead of a narrow strip
const EMPTY_LENGTH_MM = 60
const RULER_SIZE = 24
const MIN_ZOOM = 0.1
const MAX_ZOOM = 4
// Automatic zoom never enlarges beyond this, so small labels stay crisp
const MAX_FIT_ZOOM = 2
const QUICK_START_HEIGHT = 110

// Large enough for a finger on touch screens, compact with a mouse
const zoomButton = 'p-2 lg:p-1 rounded hover:bg-gray-100'

function clampZoom(z: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(z * 100) / 100))
}

export function LabelCanvas({ labelSize, onCanvasReady, onSelectionChange, onLengthChange, emptyState }: Props) {
  const { t } = useTranslation()
  const canvasElRef = useRef<HTMLCanvasElement>(null)
  const fabricRef = useRef<fabric.Canvas | null>(null)
  const initializedRef = useRef(false)
  const [currentLengthMm, setCurrentLengthMm] = useState(0)
  const [displayWidth, setDisplayWidth] = useState(0)
  const [displayHeight, setDisplayHeight] = useState(0)
  // null = automatic: the label is scaled to fit the workspace
  const [manualZoom, setManualZoom] = useState<number | null>(null)
  const [workspace, setWorkspace] = useState({ width: 0, height: 0 })
  const zoomRef = useRef(1)
  const containerRef = useRef<HTMLDivElement>(null)
  const labelBoxRef = useRef<HTMLDivElement>(null)
  // The spot of the label that has to stay where it is on screen while the zoom changes
  const zoomAnchorRef = useRef<{ x: number; y: number; clientX: number; clientY: number } | null>(null)
  const canvasFrameRef = useRef<HTMLDivElement>(null)
  const [grid, setGrid] = useState<GridSettings>({ visible: false, snap: false, size: 20 })
  const [guides, setGuides] = useState<Guide[]>([])
  const gridRef = useRef(grid)
  const guidesRef = useRef(guides)
  gridRef.current = grid
  guidesRef.current = guides

  // Keep a ref to the current labelSize so event handlers always see the latest
  const labelSizeRef = useRef(labelSize)
  labelSizeRef.current = labelSize

  const onLengthChangeRef = useRef(onLengthChange)
  onLengthChangeRef.current = onLengthChange

  // Resize Fabric canvas + its wrapper div
  const resizeCanvas = useCallback((c: fabric.Canvas, dw: number, dh: number) => {
    c.setDimensions({ width: dw, height: dh })
    const wrapperEl = c.getElement().parentElement
    if (wrapperEl) {
      wrapperEl.style.width = `${dw}px`
      wrapperEl.style.height = `${dh}px`
    }
    c.renderAll()
  }, [])

  // Calculate + apply auto-fit dimensions using the CURRENT labelSize ref
  const updateDimensions = useCallback((c: fabric.Canvas) => {
    const ls = labelSizeRef.current
    let lengthMm: number

    if (ls.heightMm === null) {
      // Continuous label: auto-length based on content
      const objects = c.getObjects()
      if (objects.length === 0) {
        lengthMm = EMPTY_LENGTH_MM
      } else {
        let maxRight = 0
        objects.forEach(obj => {
          const bound = obj.getBoundingRect()
          const right = bound.left + bound.width
          if (right > maxRight) maxRight = right
        })
        const printPx = maxRight / DISPLAY_SCALE + PADDING_PX
        lengthMm = Math.max(MIN_LENGTH_MM, Math.ceil(pxToMm(printPx)))
      }

      const dw = Math.round(mmToPx(lengthMm) * DISPLAY_SCALE)
      const dh = Math.round(ls.widthPx * DISPLAY_SCALE)
      setDisplayWidth(dw)
      setDisplayHeight(dh)
      resizeCanvas(c, dw, dh)
    } else {
      // Die-cut label: fixed dimensions
      lengthMm = ls.heightMm
      const dw = Math.round(ls.heightPx * DISPLAY_SCALE)
      const dh = Math.round(ls.widthPx * DISPLAY_SCALE)
      setDisplayWidth(dw)
      setDisplayHeight(dh)
      resizeCanvas(c, dw, dh)
    }

    setCurrentLengthMm(lengthMm)
    onLengthChangeRef.current?.(lengthMm)
  }, [resizeCanvas])

  // Initialize Fabric canvas once
  useEffect(() => {
    if (initializedRef.current || !canvasElRef.current) return
    initializedRef.current = true

    const dw = Math.round(labelSize.heightPx * DISPLAY_SCALE)
    const dh = Math.round(labelSize.widthPx * DISPLAY_SCALE)

    const c = new fabric.Canvas(canvasElRef.current, {
      width: dw,
      height: dh,
      backgroundColor: '#ffffff',
      selection: true,
    })
    // Render at the zoomed resolution, so an enlarged label is not blurry.
    // (Capped: very long labels would otherwise need a huge bitmap.)
    c.getRetinaScaling = () => {
      const wanted = (window.devicePixelRatio || 1) * Math.max(1, zoomRef.current)
      const sizeLimit = 8192 / Math.max(c.width, c.height, 1)
      return Math.max(1, Math.min(wanted, 4, sizeLimit))
    }

    setDisplayWidth(dw)
    setDisplayHeight(dh)
    setCurrentLengthMm(labelSize.heightMm ?? pxToMm(labelSize.heightPx))

    c.on('selection:created', (e) => onSelectionChange(e.selected?.[0] ?? null))
    c.on('selection:updated', (e) => onSelectionChange(e.selected?.[0] ?? null))
    c.on('selection:cleared', () => onSelectionChange(null))

    // Auto-fit + logging (temporary helper objects affect neither)
    const autoFit = () => updateDimensions(c)
    c.on('object:added', (e) => {
      if (e.target?._tempDot) return
      autoFit()
      if (e.target) {
        logger.debug('canvas', `Element hinzugefügt: ${getObjectLabel(e.target)}`, { left: Math.round(e.target.left ?? 0), top: Math.round(e.target.top ?? 0) })
      }
    })
    c.on('object:removed', (e) => {
      if (e.target?._tempDot) return
      autoFit()
      if (e.target) logger.debug('canvas', `Element entfernt: ${getObjectLabel(e.target)}`)
    })
    c.on('object:modified', (e) => {
      autoFit()
      if (e.target) {
        const t = e.target
        logger.debug('canvas', `Element geändert: ${getObjectLabel(t)}`, {
          left: Math.round(t.left ?? 0), top: Math.round(t.top ?? 0),
          scaleX: Math.round((t.scaleX ?? 1) * 100) / 100,
          scaleY: Math.round((t.scaleY ?? 1) * 100) / 100,
          angle: Math.round(t.angle ?? 0),
        })
      }
    })

    // Snap to grid + guides while moving
    c.on('object:moving', (e) => {
      const obj = e.target
      if (!obj) return
      const g = gridRef.current
      const gds = guidesRef.current
      let left = obj.left ?? 0
      let top = obj.top ?? 0
      const snapDist = 6

      // Calculate the bounding box edges in logical canvas coordinates
      // Account for originX/originY which may be 'center' after centerObject()
      const w = (obj.width ?? 0) * (obj.scaleX ?? 1)
      const h = (obj.height ?? 0) * (obj.scaleY ?? 1)

      // Determine offset from left/top to actual edges based on origin
      const ox = obj.originX === 'center' ? -w / 2 : obj.originX === 'right' ? -w : 0
      const oy = obj.originY === 'center' ? -h / 2 : obj.originY === 'bottom' ? -h : 0

      // Actual edges
      const edgeLeft = left + ox
      const edgeTop = top + oy
      const edgeRight = edgeLeft + w
      const edgeBottom = edgeTop + h
      const edgeCenterX = edgeLeft + w / 2
      const edgeCenterY = edgeTop + h / 2

      // Snap to grid
      if (g.snap && g.size > 0) {
        left = Math.round(left / g.size) * g.size
        top = Math.round(top / g.size) * g.size
      }

      // Snap to guides — find closest snap for each axis
      if (gds.length > 0) {
        let bestSnapX = { dist: snapDist, offset: 0 }
        let bestSnapY = { dist: snapDist, offset: 0 }

        for (const guide of gds) {
          const gp = guide.position
          if (guide.axis === 'x') {
            const dLeft = Math.abs(edgeLeft - gp)
            if (dLeft < bestSnapX.dist) bestSnapX = { dist: dLeft, offset: gp - edgeLeft }
            const dRight = Math.abs(edgeRight - gp)
            if (dRight < bestSnapX.dist) bestSnapX = { dist: dRight, offset: gp - edgeRight }
            const dCenter = Math.abs(edgeCenterX - gp)
            if (dCenter < bestSnapX.dist) bestSnapX = { dist: dCenter, offset: gp - edgeCenterX }
          } else {
            const dTop = Math.abs(edgeTop - gp)
            if (dTop < bestSnapY.dist) bestSnapY = { dist: dTop, offset: gp - edgeTop }
            const dBottom = Math.abs(edgeBottom - gp)
            if (dBottom < bestSnapY.dist) bestSnapY = { dist: dBottom, offset: gp - edgeBottom }
            const dCenter = Math.abs(edgeCenterY - gp)
            if (dCenter < bestSnapY.dist) bestSnapY = { dist: dCenter, offset: gp - edgeCenterY }
          }
        }

        left += bestSnapX.offset
        top += bestSnapY.offset
      }

      obj.set({ left, top })
    })

    // Snap edges while scaling — use bounding rect for actual edge positions
    c.on('object:scaling', (e) => {
      const obj = e.target
      if (!obj) return
      const g = gridRef.current
      const gds = guidesRef.current
      if (!g.snap && gds.length === 0) return
      const snapDist = 6

      // Get the actual visual bounding box (in canvas logical coords)
      const br = obj.getBoundingRect()

      // Collect snap targets
      const xSnaps: number[] = []
      const ySnaps: number[] = []
      for (const guide of gds) {
        if (guide.axis === 'x') xSnaps.push(guide.position)
        else ySnaps.push(guide.position)
      }
      if (g.snap && g.size > 0) {
        for (let v = 0; v <= (c.width ?? 1000); v += g.size) xSnaps.push(v)
        for (let v = 0; v <= (c.height ?? 1000); v += g.size) ySnaps.push(v)
      }

      const edges = {
        left: br.left,
        right: br.left + br.width,
        top: br.top,
        bottom: br.top + br.height,
      }

      const w = obj.width ?? 1
      const h = obj.height ?? 1

      // Check each X snap target against left and right edges
      let bestXSnap: { edge: 'left' | 'right'; dist: number; target: number } | null = null
      for (const sp of xSnaps) {
        const dL = Math.abs(edges.left - sp)
        const dR = Math.abs(edges.right - sp)
        if (dL < snapDist && (!bestXSnap || dL < bestXSnap.dist)) {
          bestXSnap = { edge: 'left', dist: dL, target: sp }
        }
        if (dR < snapDist && (!bestXSnap || dR < bestXSnap.dist)) {
          bestXSnap = { edge: 'right', dist: dR, target: sp }
        }
      }

      let bestYSnap: { edge: 'top' | 'bottom'; dist: number; target: number } | null = null
      for (const sp of ySnaps) {
        const dT = Math.abs(edges.top - sp)
        const dB = Math.abs(edges.bottom - sp)
        if (dT < snapDist && (!bestYSnap || dT < bestYSnap.dist)) {
          bestYSnap = { edge: 'top', dist: dT, target: sp }
        }
        if (dB < snapDist && (!bestYSnap || dB < bestYSnap.dist)) {
          bestYSnap = { edge: 'bottom', dist: dB, target: sp }
        }
      }

      // Apply X snap by adjusting scaleX
      if (bestXSnap) {
        if (bestXSnap.edge === 'right' && obj.originX === 'left') {
          // Right edge moving, left is anchor
          const newW = bestXSnap.target - (obj.left ?? 0)
          if (newW > 1) obj.scaleX = newW / w
        } else if (bestXSnap.edge === 'left' && obj.originX === 'right') {
          // Left edge moving, right is anchor
          const newW = (obj.left ?? 0) - bestXSnap.target
          if (newW > 1) obj.scaleX = newW / w
        }
      }

      // Apply Y snap by adjusting scaleY
      if (bestYSnap) {
        if (bestYSnap.edge === 'bottom' && obj.originY === 'top') {
          const newH = bestYSnap.target - (obj.top ?? 0)
          if (newH > 1) obj.scaleY = newH / h
        } else if (bestYSnap.edge === 'top' && obj.originY === 'bottom') {
          const newH = (obj.top ?? 0) - bestYSnap.target
          if (newH > 1) obj.scaleY = newH / h
        }
      }
    })

    fabricRef.current = c
    onCanvasReady(c)

    return () => {
      c.dispose()
      fabricRef.current = null
      initializedRef.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // When labelSize changes, re-calculate dimensions
  useEffect(() => {
    const c = fabricRef.current
    if (!c) return
    updateDimensions(c)
  }, [labelSize, updateDimensions])

  const widthMm = labelSize.widthMm

  // Follow the size of the workspace (window resized, side panels, mobile)
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const observer = new ResizeObserver(() => {
      setWorkspace(prev => (
        prev.width === el.clientWidth && prev.height === el.clientHeight
          ? prev
          : { width: el.clientWidth, height: el.clientHeight }
      ))
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Zoom at which the whole label (with rulers) is visible
  let fitZoom = 1
  if (displayWidth && displayHeight && workspace.width && workspace.height) {
    const padding = workspace.width < 640 ? 16 : 48
    // Room for the size text and the quick start under the label. Reserved
    // above as well (the label is centred) and always, so that adding the
    // first element neither moves nor rescales the label.
    // A low workspace (phone with a panel open) cannot afford that: there the label comes first.
    const reserved = workspace.height < 480 ? 40 : 56 + 2 * QUICK_START_HEIGHT
    const availW = workspace.width - padding
    const availH = workspace.height - padding - reserved
    const raw = Math.min(availW / (displayWidth + RULER_SIZE), availH / (displayHeight + RULER_SIZE))
    // Steps instead of a continuous value, so the view does not jitter while editing
    const stepped = raw >= 1 ? Math.floor(raw * 4) / 4 : Math.floor(raw * 20) / 20
    fitZoom = Math.max(0.25, Math.min(MAX_FIT_ZOOM, stepped))
  }
  const zoom = manualZoom ?? fitZoom
  const autoZoom = manualZoom === null

  // Another label format starts with the whole label in view again
  const [shownFormat, setShownFormat] = useState(labelSize.id)
  if (shownFormat !== labelSize.id) {
    setShownFormat(labelSize.id)
    setManualZoom(null)
  }

  useEffect(() => {
    zoomRef.current = zoom
    // Re-apply the canvas size so its bitmap matches the new zoom
    const c = fabricRef.current
    if (c) resizeCanvas(c, c.width, c.height)
  }, [zoom, resizeCanvas])

  // Zoom so that the given point of the screen keeps showing the same spot of the label
  const zoomAt = useCallback((next: number, clientX: number, clientY: number) => {
    const box = labelBoxRef.current?.getBoundingClientRect()
    if (box) {
      zoomAnchorRef.current = {
        x: (clientX - box.left) / zoomRef.current,
        y: (clientY - box.top) / zoomRef.current,
        clientX,
        clientY,
      }
    }
    setManualZoom(next)
  }, [])

  useLayoutEffect(() => {
    const anchor = zoomAnchorRef.current
    const el = containerRef.current
    const box = labelBoxRef.current?.getBoundingClientRect()
    zoomAnchorRef.current = null
    if (!anchor || !el || !box) return
    el.scrollLeft += box.left + anchor.x * zoom - anchor.clientX
    el.scrollTop += box.top + anchor.y * zoom - anchor.clientY
  }, [zoom])

  const zoomAtCentre = (next: number) => {
    const area = containerRef.current?.getBoundingClientRect()
    if (area) zoomAt(next, area.left + area.width / 2, area.top + area.height / 2)
    else setManualZoom(next)
  }
  const zoomIn = () => zoomAtCentre(clampZoom(zoom + 0.25))
  const zoomOut = () => zoomAtCentre(clampZoom(zoom - 0.25))
  const zoomReset = () => zoomAtCentre(1)
  const zoomFit = () => setManualZoom(null)

  // Drag from ruler to create guide
  const handleRulerDrag = useCallback((axis: 'x' | 'y') => {
    const canvasEl = canvasFrameRef.current
    if (!canvasEl) return
    const rect = canvasEl.getBoundingClientRect()

    const onUp = (e: MouseEvent) => {
      document.removeEventListener('mouseup', onUp)
      document.body.style.cursor = ''

      // Calculate position relative to canvas
      let pos: number
      if (axis === 'x') {
        pos = (e.clientX - rect.left) / zoom
      } else {
        pos = (e.clientY - rect.top) / zoom
      }

      // Only add if inside canvas bounds
      if (pos > 0 && ((axis === 'x' && pos < displayWidth) || (axis === 'y' && pos < displayHeight))) {
        setGuides(prev => [...prev, { id: `g-${Date.now()}`, axis, position: Math.round(pos) }])
      }
    }

    document.addEventListener('mouseup', onUp)
    document.body.style.cursor = axis === 'x' ? 'col-resize' : 'row-resize'
  }, [zoom, displayWidth, displayHeight])

  const removeGuide = useCallback((id: string) => {
    setGuides(prev => prev.filter(g => g.id !== id))
  }, [])

  // Ctrl+Scroll to zoom
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const handler = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault()
        const delta = e.deltaY > 0 ? -0.1 : 0.1
        zoomAt(clampZoom(Math.max(0.25, zoomRef.current + delta)), e.clientX, e.clientY)
      }
    }
    el.addEventListener('wheel', handler, { passive: false })
    return () => el.removeEventListener('wheel', handler)
  }, [zoomAt])

  // Touch screens: two fingers zoom (pinch) and move the view, anywhere on the workspace.
  // One finger keeps its meaning: on the label it edits, beside it it scrolls.
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    let pinch: { distance: number; zoom: number; x: number; y: number } | null = null

    const fingers = (e: TouchEvent) => {
      const [a, b] = [e.touches[0], e.touches[1]]
      return {
        x: (a.clientX + b.clientX) / 2,
        y: (a.clientY + b.clientY) / 2,
        distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
      }
    }

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) return
      // The first finger may already have begun to move an element: put it back
      const c = fabricRef.current
      const transform = c?._currentTransform
      if (c && transform) {
        const { left, top, scaleX, scaleY, angle } = transform.original
        transform.target.set({ left, top, scaleX, scaleY, angle })
        transform.target.setCoords()
        c._currentTransform = null
        c.requestRenderAll()
      }
      pinch = { ...fingers(e), zoom: zoomRef.current }
      if (e.cancelable) e.preventDefault()
      e.stopPropagation()
    }

    const onMove = (e: TouchEvent) => {
      if (!pinch) return
      // Until every finger is lifted, the label below gets none of this gesture
      if (e.cancelable) e.preventDefault()
      e.stopPropagation()
      if (e.touches.length !== 2) return
      const now = fingers(e)
      el.scrollLeft -= now.x - pinch.x
      el.scrollTop -= now.y - pinch.y
      pinch.x = now.x
      pinch.y = now.y
      const next = clampZoom(Math.max(0.25, pinch.zoom * (now.distance / pinch.distance)))
      if (next !== zoomRef.current) zoomAt(next, now.x, now.y)
    }

    const onEnd = (e: TouchEvent) => {
      if (!pinch) return
      if (e.touches.length === 0) pinch = null
      else if (e.touches.length === 2) pinch = { ...fingers(e), zoom: zoomRef.current }
    }

    el.addEventListener('touchstart', onStart, { capture: true, passive: false })
    el.addEventListener('touchmove', onMove, { capture: true, passive: false })
    el.addEventListener('touchend', onEnd, { capture: true })
    el.addEventListener('touchcancel', onEnd, { capture: true })
    return () => {
      el.removeEventListener('touchstart', onStart, { capture: true })
      el.removeEventListener('touchmove', onMove, { capture: true })
      el.removeEventListener('touchend', onEnd, { capture: true })
      el.removeEventListener('touchcancel', onEnd, { capture: true })
    }
  }, [zoomAt])

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0">
      {/* Grid/Guides controls */}
      <CanvasControls
        grid={grid}
        onGridChange={setGrid}
        guides={guides}
        onGuidesChange={setGuides}
        canvasWidth={displayWidth}
        canvasHeight={displayHeight}
      />

      <div className="relative flex-1 min-h-0 bg-gray-100 dark:bg-gray-950">
      <div
        ref={containerRef}
        className="absolute inset-0 overflow-auto overscroll-contain"
        onMouseDown={e => {
          // A click on the empty workspace around the label deselects (and ends text editing)
          if ((e.target as HTMLElement).closest('[data-keep-selection]')) return
          const c = fabricRef.current
          if (!c || !c.getActiveObject()) return
          c.discardActiveObject()
          c.requestRenderAll()
        }}
      >
        {/* Scrollable content: the label, scaled, with its real size reserved so it can be scrolled */}
        <div className="min-h-full min-w-fit flex flex-col items-center justify-center gap-2 p-2 sm:p-6">
          <div ref={labelBoxRef} data-keep-selection className="shrink-0" style={{ width: (displayWidth + RULER_SIZE) * zoom, height: (displayHeight + RULER_SIZE) * zoom }}>
            <div
              className="relative"
              style={{
                width: displayWidth + RULER_SIZE,
                height: displayHeight + RULER_SIZE,
                paddingLeft: RULER_SIZE,
                paddingTop: RULER_SIZE,
                transform: `scale(${zoom})`,
                transformOrigin: 'top left',
              }}
            >
              {/* Rulers — draggable to create guides */}
              <div onMouseDown={() => handleRulerDrag('x')}>
                <TopRuler widthPx={displayWidth} lengthMm={currentLengthMm} />
              </div>
              <div onMouseDown={() => handleRulerDrag('y')}>
                <LeftRuler heightPx={displayHeight} widthMm={widthMm} />
              </div>
              <div
                className="absolute top-0 left-0 bg-gray-200 dark:bg-gray-700 border-r border-b border-gray-300"
                style={{ width: RULER_SIZE, height: RULER_SIZE }}
              />
              <div className="relative" style={{ width: displayWidth, height: displayHeight }}>
                <div ref={canvasFrameRef} className="shadow-lg border border-gray-300 bg-white overflow-hidden absolute inset-0">
                  <canvas ref={canvasElRef} />
                </div>
                {/* Grid + Guides overlays — on top but pointer-events-none */}
                <GridOverlay grid={grid} width={displayWidth} height={displayHeight} />
                <GuidesOverlay guides={guides} width={displayWidth} height={displayHeight} onRemove={removeGuide} />
              </div>
            </div>
          </div>
          <div className="relative text-xs text-gray-500 font-mono">
            {widthMm} x {currentLengthMm} mm
            {labelSize.heightMm === null && (
              <span className="ml-2 text-blue-500" title={t('label.autoLengthHint')}>(auto)</span>
            )}
            {/* Out of the layout flow: appearing and disappearing must not move the label */}
            {emptyState && (
              <div className="absolute top-full left-1/2 -translate-x-1/2 w-max max-w-[92vw] font-sans">{emptyState}</div>
            )}
          </div>
        </div>
      </div>

        {/* Zoom controls: outside the scrolling area, so they stay where they are */}
        <div data-keep-selection className="absolute bottom-2 lg:bottom-auto lg:top-2 right-2 z-10 flex items-center gap-1 bg-white/90 dark:bg-gray-800/90 backdrop-blur rounded-lg border border-gray-200 dark:border-gray-700 shadow-sm px-1 py-0.5">
          <button onClick={zoomOut} className={zoomButton} title={t('canvas.zoomOut')} aria-label={t('canvas.zoomOut')}><ZoomOut size={16} /></button>
          <button onClick={zoomReset} className="px-1.5 py-2 lg:py-0.5 text-xs font-mono hover:bg-gray-100 rounded min-w-11 text-center" title={t('canvas.zoomReset')}>
            {Math.round(zoom * 100)}%
          </button>
          <button onClick={zoomIn} className={zoomButton} title={t('canvas.zoomIn')} aria-label={t('canvas.zoomIn')}><ZoomIn size={16} /></button>
          <button
            onClick={zoomFit}
            className={`${zoomButton} ${autoZoom ? 'bg-blue-100 text-blue-700' : ''}`}
            title={`${t('canvas.zoomFit')}${autoZoom ? ` (${t('canvas.auto')})` : ''}`}
            aria-label={t('canvas.zoomFit')}
            aria-pressed={autoZoom}
          >
            <Maximize size={16} />
          </button>
        </div>
      </div>
    </div>
  )
}

function TopRuler({ widthPx, lengthMm }: { widthPx: number; lengthMm: number }) {
  if (!widthPx || !lengthMm) return null
  const pxPerMm = widthPx / lengthMm
  const step = rulerStep(lengthMm)
  const ticks: { pos: number; label: string; major: boolean }[] = []
  for (let mm = 0; mm <= lengthMm; mm += step) {
    ticks.push({ pos: mm * pxPerMm, label: `${mm}`, major: mm % (step * 5) === 0 || mm === 0 })
  }
  return (
    <svg className="absolute top-0 bg-gray-50 border-b border-gray-300" style={{ left: RULER_SIZE, width: widthPx, height: RULER_SIZE }}>
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={t.pos} y1={t.major ? 6 : 14} x2={t.pos} y2={RULER_SIZE} stroke="#9ca3af" strokeWidth={t.major ? 1 : 0.5} />
          {t.major && <text x={t.pos + 2} y={12} fill="#6b7280" fontSize={8} fontFamily="system-ui">{t.label}</text>}
        </g>
      ))}
    </svg>
  )
}

function LeftRuler({ heightPx, widthMm }: { heightPx: number; widthMm: number }) {
  if (!heightPx || !widthMm) return null
  const pxPerMm = heightPx / widthMm
  const step = rulerStep(widthMm)
  const ticks: { pos: number; label: string; major: boolean }[] = []
  for (let mm = 0; mm <= widthMm; mm += step) {
    ticks.push({ pos: mm * pxPerMm, label: `${mm}`, major: mm % (step * 5) === 0 || mm === 0 })
  }
  return (
    <svg className="absolute left-0 bg-gray-50 border-r border-gray-300" style={{ top: RULER_SIZE, width: RULER_SIZE, height: heightPx }}>
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={t.major ? 6 : 14} y1={t.pos} x2={RULER_SIZE} y2={t.pos} stroke="#9ca3af" strokeWidth={t.major ? 1 : 0.5} />
          {t.major && <text x={2} y={t.pos + 10} fill="#6b7280" fontSize={8} fontFamily="system-ui">{t.label}</text>}
        </g>
      ))}
    </svg>
  )
}

function rulerStep(totalMm: number): number {
  if (totalMm <= 20) return 1
  if (totalMm <= 50) return 2
  if (totalMm <= 100) return 5
  return 10
}
