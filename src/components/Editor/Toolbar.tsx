import { useEffect, useRef, useState } from 'react'
import * as fabric from 'fabric'
import {
  Type,
  Barcode,
  QrCode,
  Image as ImageIcon,
  Square,
  Minus,
  Trash2,
  Copy,
  Undo2,
  Redo2,
  Pencil,
  Spline,
  Circle,
  Check,
} from 'lucide-react'
import { ToolGroup } from './ToolGroup'
import type { CodeConfig } from './CodeDialog'
import { addNewObject, addTextbox } from '../../lib/canvas/objects'
import { useCanvasRefresh, OBJECT_LIST_EVENTS } from '../../hooks/useCanvasRefresh'
import { shortcut } from '../../lib/platform'
import { useTranslation } from '../../hooks/useTranslation'

interface Props {
  canvas: fabric.Canvas | null
  onUndo: () => void
  onRedo: () => void
  canUndo: boolean
  canRedo: boolean
  onOpenCodeDialog: () => void
  onInsertCode: (config: CodeConfig) => void
  /** Called when a tool was picked (the mobile tool sheet closes itself then) */
  onToolUsed?: () => void
}

export function Toolbar({ canvas, onUndo, onRedo, canUndo, canRedo, onOpenCodeDialog, onInsertCode, onToolUsed }: Props) {
  const { t } = useTranslation()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [drawingMode, setDrawingMode] = useState<'off' | 'free' | 'curve'>(() => (canvas?.isDrawingMode ? 'free' : 'off'))
  // Removes the click handler and point markers of an unfinished curve
  const cancelCurveRef = useRef<(() => void) | null>(null)
  // Re-render on selection changes, so "duplicate" and "delete" show whether they apply
  useCanvasRefresh(canvas, OBJECT_LIST_EVENTS)
  const hasSelection = (canvas?.getActiveObjects().length ?? 0) > 0

  const stopDrawing = () => {
    if (!canvas) return
    cancelCurveRef.current?.()
    canvas.set('isDrawingMode', false)
    setDrawingMode('off')
  }

  const toggleFreeDraw = () => {
    if (!canvas) return
    if (drawingMode === 'free') {
      stopDrawing()
      return
    }
    stopDrawing()
    // Fabric has no default brush — without one, drawing mode draws nothing
    const brush = new fabric.PencilBrush(canvas)
    brush.color = '#000000'
    brush.width = 2
    canvas.set({ freeDrawingBrush: brush, isDrawingMode: true })
    setDrawingMode('free')
    onToolUsed?.()
  }

  const startCurveDraw = () => {
    if (!canvas) return
    if (drawingMode === 'curve') {
      stopDrawing()
      return
    }
    stopDrawing()
    setDrawingMode('curve')
    onToolUsed?.()

    const points: { x: number; y: number }[] = []
    const dots: fabric.Circle[] = []

    const cleanup = () => {
      canvas.off('mouse:up', onClick)
      dots.forEach(d => canvas.remove(d))
      dots.length = 0
      cancelCurveRef.current = null
      canvas.requestRenderAll()
    }

    function onClick(opt: fabric.TPointerEventInfo) {
      const pointer = canvas!.getScenePoint(opt.e)
      points.push({ x: pointer.x, y: pointer.y })
      if (points.length >= 3) {
        cleanup()
        const path = new fabric.Path(buildSmoothPath(points), { fill: 'transparent', stroke: '#000000', strokeWidth: 2 })
        canvas!.add(path)
        canvas!.setActiveObject(path)
        canvas!.renderAll()
        setDrawingMode('off')
        return
      }
      // Point marker: not selectable, never saved, ignored by history and layers
      const dot = new fabric.Circle({
        left: pointer.x - 3, top: pointer.y - 3, radius: 3,
        fill: '#2563eb', selectable: false, evented: false, excludeFromExport: true,
      })
      dot._tempDot = true
      dots.push(dot)
      canvas!.add(dot)
      canvas!.renderAll()
    }

    canvas.on('mouse:up', onClick)
    cancelCurveRef.current = cleanup
  }

  // Escape leaves a drawing mode
  useEffect(() => {
    if (drawingMode === 'off' || !canvas) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      cancelCurveRef.current?.()
      canvas.set('isDrawingMode', false)
      setDrawingMode('off')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawingMode, canvas])

  const addAndCenter = (obj: fabric.FabricObject) => {
    if (!canvas) return
    stopDrawing()
    addNewObject(canvas, obj)
    onToolUsed?.()
  }

  // ─── Tool actions ───
  const addText = () => {
    if (!canvas) return
    stopDrawing()
    addTextbox(canvas)
    onToolUsed?.()
  }

  const addImage = () => fileInputRef.current?.click()

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canvas || !e.target.files?.[0]) return
    const file = e.target.files[0]
    const reader = new FileReader()
    reader.onload = (ev) => {
      const imgEl = new Image()
      imgEl.onload = () => {
        const img = new fabric.FabricImage(imgEl, { left: 0, top: 0 })
        const maxW = canvas.width! * 0.5
        const maxH = canvas.height! * 0.5
        const scale = Math.min(maxW / imgEl.width, maxH / imgEl.height, 1)
        img.scaleX = scale; img.scaleY = scale
        addAndCenter(img)
      }
      imgEl.src = ev.target?.result as string
    }
    reader.readAsDataURL(file)
    e.target.value = ''
  }

  const addRect = () => {
    if (!canvas) return
    addAndCenter(new fabric.Rect({ left: 0, top: 0, width: 80, height: 40, fill: 'transparent', stroke: '#000000', strokeWidth: 2 }))
  }

  const addCircle = () => {
    if (!canvas) return
    addAndCenter(new fabric.Circle({ left: 0, top: 0, radius: 30, fill: 'transparent', stroke: '#000000', strokeWidth: 2 }))
  }

  const addLine = () => {
    if (!canvas) return
    addAndCenter(new fabric.Line([0, 0, 150, 0], { left: 0, top: 0, stroke: '#000000', strokeWidth: 2 }))
  }

  const deleteSelected = () => {
    if (!canvas) return
    canvas.getActiveObjects().forEach(obj => canvas.remove(obj))
    canvas.discardActiveObject()
    canvas.renderAll()
  }

  const duplicateSelected = () => {
    if (!canvas) return
    const active = canvas.getActiveObject()
    if (!active) return
    active.clone().then((cloned: fabric.FabricObject) => {
      cloned.set({ left: (cloned.left ?? 0) + 15, top: (cloned.top ?? 0) + 15 })
      canvas.add(cloned); canvas.setActiveObject(cloned); canvas.renderAll()
    })
  }

  const btn = 'flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors hover:bg-blue-50 hover:text-blue-700 text-gray-700 dark:text-gray-300 dark:hover:bg-blue-900/30 dark:hover:text-blue-400 disabled:opacity-35 disabled:pointer-events-none'

  return (
      <div className="flex flex-wrap items-center gap-1 px-3 py-2 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
        {/* Text */}
        <button onClick={addText} className={btn} title={t('tool.addText')}>
          <Type size={18} /> <span className="hidden sm:inline">{t('tool.text')}</span>
        </button>

        {/* Codes (grouped) */}
        <ToolGroup options={[
          { id: 'code-dialog', label: t('tool.code'), icon: <Barcode size={18} />, action: () => { onOpenCodeDialog(); onToolUsed?.() } },
          { id: 'qr-quick', label: t('tool.qrQuick'), icon: <QrCode size={18} />, action: () => { onInsertCode({ type: 'qrcode', label: 'QR-Code', data: 'https://example.com', scale: 3, ecLevel: 'M' }); onToolUsed?.() } },
          { id: 'barcode-quick', label: t('tool.barcodeQuick'), icon: <Barcode size={18} />, action: () => { onInsertCode({ type: 'code128', label: 'Code 128', data: '1234567890', scale: 2 }); onToolUsed?.() } },
        ]} />

        {/* Image */}
        <button onClick={addImage} className={btn} title={t('tool.addImage')}>
          <ImageIcon size={18} /> <span className="hidden sm:inline">{t('tool.image')}</span>
        </button>

        {/* Shapes (grouped) */}
        <ToolGroup options={[
          { id: 'rect', label: t('tool.rect'), icon: <Square size={18} />, action: addRect },
          { id: 'circle', label: t('tool.circle'), icon: <Circle size={18} />, action: addCircle },
          { id: 'line', label: t('tool.line'), icon: <Minus size={18} />, action: addLine },
        ]} />

        {/* Drawing (grouped) */}
        <ToolGroup
          options={[
            { id: 'free', label: t('tool.freehand'), icon: <Pencil size={18} />, action: toggleFreeDraw },
            { id: 'curve', label: t('tool.curve'), icon: <Spline size={18} />, action: startCurveDraw },
          ]}
          activeId={drawingMode !== 'off' ? drawingMode : undefined}
        />

        <div className="w-px h-6 bg-gray-300 mx-1" />

        <button onClick={onUndo} disabled={!canUndo} className={btn} title={shortcut(t('tool.undo'))} aria-label={t('tool.undoShort')}>
          <Undo2 size={18} />
        </button>
        <button onClick={onRedo} disabled={!canRedo} className={btn} title={shortcut(t('tool.redo'))} aria-label={t('tool.redoShort')}>
          <Redo2 size={18} />
        </button>

        <div className="w-px h-6 bg-gray-300 mx-1" />

        <button onClick={duplicateSelected} disabled={!hasSelection} className={btn} title={shortcut(`${t('tool.duplicate')} (Ctrl+D)`)} aria-label={t('tool.duplicate')}>
          <Copy size={18} />
        </button>
        <button onClick={deleteSelected} disabled={!hasSelection} className={btn + ' hover:!text-red-600 hover:!bg-red-50'} title={`${t('tool.delete')} (Del)`} aria-label={t('tool.delete')}>
          <Trash2 size={18} />
        </button>

        {/* A drawing mode stays on until it is ended — say so, and offer the way out */}
        {drawingMode !== 'off' && (
          <div className="flex items-center gap-2 ml-auto pl-3 pr-1 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs">
            <span>{drawingMode === 'free' ? t('tool.drawingFree') : t('tool.drawingCurve')}</span>
            <button onClick={stopDrawing} className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-600 text-white font-medium hover:bg-blue-700">
              <Check size={14} /> {t('tool.done')}
            </button>
          </div>
        )}

        <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
      </div>
  )
}

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length < 2) return ''
  if (points.length === 2) return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`
  if (points.length === 3) return `M ${points[0].x} ${points[0].y} Q ${points[1].x} ${points[1].y} ${points[2].x} ${points[2].y}`
  let path = `M ${points[0].x} ${points[0].y}`
  for (let i = 1; i < points.length - 2; i++) {
    const xc = (points[i].x + points[i + 1].x) / 2
    const yc = (points[i].y + points[i + 1].y) / 2
    path += ` Q ${points[i].x} ${points[i].y} ${xc} ${yc}`
  }
  const last = points[points.length - 1], secondLast = points[points.length - 2]
  path += ` Q ${secondLast.x} ${secondLast.y} ${last.x} ${last.y}`
  return path
}
