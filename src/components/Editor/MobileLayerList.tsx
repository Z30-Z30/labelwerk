import { useState, useEffect } from 'react'
import * as fabric from 'fabric'
import { Eye, EyeOff, Lock, Unlock } from 'lucide-react'
import { useTranslation } from '../../hooks/useTranslation'

interface Props {
  canvas: fabric.Canvas | null
  selectedObject: fabric.FabricObject | null
  onSelect: (obj: fabric.FabricObject) => void
}

function getLabel(obj: fabric.FabricObject): string {
  if (obj instanceof fabric.Textbox || obj instanceof fabric.IText) return `T: ${(obj as any).text?.slice(0, 15) ?? ''}`
  if ((obj as any).barcodeLabel) return (obj as any).barcodeLabel
  if ((obj as any).barcodeType) return (obj as any).barcodeType
  if (obj instanceof fabric.Rect) return 'Rect'
  if (obj instanceof fabric.Circle) return 'Circle'
  if (obj instanceof fabric.Line) return 'Line'
  if (obj instanceof fabric.FabricImage) return 'Image'
  return obj.type ?? 'Object'
}

export function MobileLayerList({ canvas, selectedObject, onSelect }: Props) {
  const { t } = useTranslation()
  const [, setTick] = useState(0)

  useEffect(() => {
    if (!canvas) return
    const r = () => setTick(t => t + 1)
    canvas.on('object:added', r); canvas.on('object:removed', r); canvas.on('object:modified', r)
    canvas.on('selection:created', r); canvas.on('selection:updated', r); canvas.on('selection:cleared', r)
    return () => { canvas.off('object:added', r); canvas.off('object:removed', r); canvas.off('object:modified', r); canvas.off('selection:created', r); canvas.off('selection:updated', r); canvas.off('selection:cleared', r) }
  }, [canvas])

  if (!canvas) return null
  const objects = [...canvas.getObjects()].reverse()

  if (objects.length === 0) return <p className="text-xs text-gray-400 p-2">{t('layers.noElements')}</p>

  return (
    <div className="flex flex-wrap gap-1">
      {objects.map((obj, i) => {
        const sel = obj === selectedObject
        const locked = obj.lockMovementX === true && obj.hasControls === false
        return (
          <button
            key={i}
            onClick={() => { canvas.setActiveObject(obj); canvas.renderAll(); onSelect(obj) }}
            className={`px-2 py-1 rounded text-xs border ${sel ? 'bg-blue-100 border-blue-300 text-blue-700 dark:bg-blue-900/30 dark:border-blue-500' : 'border-gray-200 dark:border-gray-600'} ${obj.visible === false ? 'opacity-40' : ''}`}
          >
            {locked && <Lock size={10} className="inline mr-1" />}
            {getLabel(obj)}
          </button>
        )
      })}
    </div>
  )
}
