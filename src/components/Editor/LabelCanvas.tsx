import { useEffect, useRef, useState, useCallback } from 'react'
import * as fabric from 'fabric'
import type { LabelSize } from '../../types'
import { DISPLAY_SCALE, pxToMm } from '../../lib/printer/labels'
import { ZoomIn, ZoomOut, Maximize } from 'lucide-react'
import { CanvasControls, GridOverlay, GuidesOverlay, type Guide, type GridSettings } from './CanvasOverlays'
import { logger } from '../../lib/logger'
import { useTranslation } from '../../hooks/useTranslation'

interface Props {
  labelSize: LabelSize
  canvas: fabric.Canvas | null
  onCanvasReady: (canvas: fabric.Canvas) => void
  onSelectionChange: (obj: fabric.FabricObject | null) => void
  onLengthChange?: (lengthMm: number) => void
}

const PADDING_PX = 30
const MIN_LENGTH_MM = 20
const RULER_SIZE = 24

export function LabelCanvas({ labelSize, canvas, onCanvasReady, onSelectionChange, onLengthChange }: Props) {
  const { t } = useTranslation()
  const canvasElRef = useRef<HTMLCanvasElement>(null)
  const fabricRef = useRef<fabric.Canvas | null>(null)
  const initializedRef = useRef(false)
  const [currentLengthMm, setCurrentLengthMm] = useState(0)
  const [displayWidth, setDisplayWidth] = useState(0)
  const [displayHeight, setDisplayHeight] = useState(0)
  const [zoom, setZoom] = useState(1)
  const containerRef = useRef<HTMLDivElement>(null)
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
        lengthMm = MIN_LENGTH_MM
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

      const pxPerMm = 300 / 25.4
      const newHeightPx = Math.round(lengthMm * pxPerMm)
      const dw = Math.round(newHeightPx * DISPLAY_SCALE)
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

    setDisplayWidth(dw)
    setDisplayHeight(dh)
    setCurrentLengthMm(labelSize.heightMm ?? pxToMm(labelSize.heightPx))

    c.on('selection:created', (e) => onSelectionChange(e.selected?.[0] ?? null))
    c.on('selection:updated', (e) => onSelectionChange(e.selected?.[0] ?? null))
    c.on('selection:cleared', () => onSelectionChange(null))

    // Auto-fit + logging
    const getObjLabel = (obj: fabric.FabricObject) => {
      if (obj instanceof fabric.Textbox || obj instanceof fabric.IText) return `Text "${(obj as any).text?.slice(0, 20) ?? ''}"`
      if ((obj as any).barcodeType) return (obj as any).barcodeLabel ?? (obj as any).barcodeType
      if (obj instanceof fabric.Rect) return 'Rechteck'
      if (obj instanceof fabric.Circle) return 'Kreis'
      if (obj instanceof fabric.Line) return 'Linie'
      if (obj instanceof fabric.Path) return 'Pfad'
      if (obj instanceof fabric.FabricImage) return 'Bild'
      return obj.type ?? 'Objekt'
    }

    const autoFit = () => updateDimensions(c)
    c.on('object:added', (e) => {
      autoFit()
      if (e.target && !(e.target as any)._tempDot) {
        logger.debug('canvas', `Element hinzugefügt: ${getObjLabel(e.target)}`, { left: Math.round(e.target.left ?? 0), top: Math.round(e.target.top ?? 0) })
      }
    })
    c.on('object:removed', (e) => {
      autoFit()
      if (e.target) logger.debug('canvas', `Element entfernt: ${getObjLabel(e.target)}`)
    })
    c.on('object:modified', (e) => {
      autoFit()
      if (e.target) {
        const t = e.target
        logger.debug('canvas', `Element geändert: ${getObjLabel(t)}`, {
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

  const zoomIn = () => setZoom(z => Math.min(4, Math.round((z + 0.25) * 100) / 100))
  const zoomOut = () => setZoom(z => Math.max(0.1, Math.round((z - 0.25) * 100) / 100))

  const calcFitZoom = useCallback(() => {
    const container = containerRef.current
    if (!container || !displayWidth) return 1
    const availW = container.clientWidth - 40 // padding
    const canvasW = displayWidth + RULER_SIZE
    if (canvasW > availW) return Math.round((availW / canvasW) * 100) / 100
    return 1
  }, [displayWidth])

  const zoomReset = () => setZoom(1)
  const zoomFit = () => setZoom(calcFitZoom())

  // Auto-fit on mobile when label changes
  useEffect(() => {
    if (window.innerWidth < 1024 && displayWidth > 0) {
      setZoom(calcFitZoom())
    }
  }, [displayWidth, calcFitZoom])

  // Drag from ruler to create guide
  const handleRulerDrag = useCallback((axis: 'x' | 'y', startEvent: React.MouseEvent) => {
    const canvasEl = document.querySelector('.shadow-lg') as HTMLElement
    if (!canvasEl) return
    const rect = canvasEl.getBoundingClientRect()

    const onMove = (e: MouseEvent) => {
      // Visual feedback could go here
    }
    const onUp = (e: MouseEvent) => {
      document.removeEventListener('mousemove', onMove)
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

    document.addEventListener('mousemove', onMove)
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
        setZoom(z => {
          const delta = e.deltaY > 0 ? -0.1 : 0.1
          return Math.max(0.25, Math.min(4, Math.round((z + delta) * 100) / 100))
        })
      }
    }
    el.addEventListener('wheel', handler, { passive: false })
    return () => el.removeEventListener('wheel', handler)
  }, [])

  const scaledW = Math.round(displayWidth * zoom)
  const scaledH = Math.round(displayHeight * zoom)

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Grid/Guides controls */}
      <CanvasControls
        grid={grid}
        onGridChange={setGrid}
        guides={guides}
        onGuidesChange={setGuides}
        canvasWidth={displayWidth}
        canvasHeight={displayHeight}
      />

      <div ref={containerRef} className="relative flex-1 overflow-hidden lg:overflow-auto bg-gray-100 dark:bg-gray-950">
        {/* Zoom controls — fixed position so they're always visible */}
        <div className="fixed lg:absolute top-auto lg:top-2 bottom-16 lg:bottom-auto right-2 z-30 lg:z-10 flex items-center gap-1 bg-white/90 dark:bg-gray-800/90 backdrop-blur rounded-lg border border-gray-200 dark:border-gray-700 shadow-sm px-1 py-0.5">
          <button onClick={zoomOut} className="p-1 rounded hover:bg-gray-100" title={t('canvas.zoomOut')}><ZoomOut size={14} /></button>
          <button onClick={zoomReset} className="px-1.5 py-0.5 text-xs font-mono hover:bg-gray-100 rounded min-w-10 text-center" title={t('canvas.zoomReset')}>
            {Math.round(zoom * 100)}%
          </button>
          <button onClick={zoomIn} className="p-1 rounded hover:bg-gray-100" title={t('canvas.zoomIn')}><ZoomIn size={14} /></button>
          <button onClick={zoomFit} className="p-1 rounded hover:bg-gray-100" title={t('canvas.zoomFit')}><Maximize size={14} /></button>
        </div>

        {/* Scrollable + zoomable content */}
        <div className="min-h-full flex items-center justify-center p-2 sm:p-6">
          <div className="flex flex-col items-center gap-2" style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}>
            <div className="relative" style={{ paddingLeft: RULER_SIZE, paddingTop: RULER_SIZE }}>
              {/* Rulers — draggable to create guides */}
              <div onMouseDown={e => handleRulerDrag('x', e)}>
                <TopRuler widthPx={displayWidth} lengthMm={currentLengthMm} />
              </div>
              <div onMouseDown={e => handleRulerDrag('y', e)}>
                <LeftRuler heightPx={displayHeight} widthMm={widthMm} />
              </div>
              <div
                className="absolute top-0 left-0 bg-gray-200 border-r border-b border-gray-300"
                style={{ width: RULER_SIZE, height: RULER_SIZE }}
              />
              <div className="relative" style={{ width: displayWidth, height: displayHeight }}>
                <div className="shadow-lg border border-gray-300 bg-white overflow-hidden absolute inset-0">
                  <canvas ref={canvasElRef} />
                </div>
                {/* Grid + Guides overlays — on top but pointer-events-none */}
                <GridOverlay grid={grid} width={displayWidth} height={displayHeight} />
                <GuidesOverlay guides={guides} width={displayWidth} height={displayHeight} onRemove={removeGuide} />
              </div>
            </div>
            <div className="text-xs text-gray-500 font-mono mt-1">
              {widthMm} x {currentLengthMm} mm
              {labelSize.heightMm === null && (
                <span className="ml-2 text-blue-500">(auto)</span>
              )}
            </div>
          </div>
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
