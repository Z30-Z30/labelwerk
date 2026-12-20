import { useState, useEffect } from 'react'
import * as fabric from 'fabric'
import { Eye, EyeOff, ChevronUp, ChevronDown, GripVertical, Lock, Unlock } from 'lucide-react'
import { useTranslation } from '../../hooks/useTranslation'

interface Props {
  canvas: fabric.Canvas | null
  selectedObject: fabric.FabricObject | null
  onSelect: (obj: fabric.FabricObject) => void
}

function getObjectLabel(obj: fabric.FabricObject): string {
  if (obj instanceof fabric.Textbox || obj instanceof fabric.IText) {
    const text = (obj as fabric.Textbox).text ?? ''
    return `T: ${text.slice(0, 20)}${text.length > 20 ? '...' : ''}`
  }
  if ((obj as any).barcodeLabel) return (obj as any).barcodeLabel
  if ((obj as any).barcodeType === 'qrcode') return 'QR-Code'
  if ((obj as any).barcodeType) return 'Barcode'
  if (obj instanceof fabric.Rect) return 'Rechteck'
  if (obj instanceof fabric.Line) return 'Linie'
  if (obj instanceof fabric.FabricImage) return 'Bild'
  return obj.type ?? 'Objekt'
}

export function LayerPanel({ canvas, selectedObject, onSelect }: Props) {
  const { t } = useTranslation()
  const [, setTick] = useState(0)

  useEffect(() => {
    if (!canvas) return
    const refresh = () => setTick(t => t + 1)
    canvas.on('object:added', refresh)
    canvas.on('object:removed', refresh)
    canvas.on('object:modified', refresh)
    canvas.on('selection:created', refresh)
    canvas.on('selection:updated', refresh)
    canvas.on('selection:cleared', refresh)
    return () => {
      canvas.off('object:added', refresh)
      canvas.off('object:removed', refresh)
      canvas.off('object:modified', refresh)
      canvas.off('selection:created', refresh)
      canvas.off('selection:updated', refresh)
      canvas.off('selection:cleared', refresh)
    }
  }, [canvas])

  if (!canvas) return null

  // Get objects in reverse order (top layer first)
  const objects = [...canvas.getObjects()].reverse()

  if (objects.length === 0) {
    return (
      <div className="w-48 shrink-0 border-r border-gray-200 bg-white p-3 text-xs text-gray-400 hidden lg:block">
        <h3 className="font-semibold text-gray-700 text-sm mb-2">{t('layers.title')}</h3>
        <p>{t('layers.noElements')}</p>
      </div>
    )
  }

  const moveUp = (obj: fabric.FabricObject) => {
    canvas.bringObjectForward(obj)
    canvas.renderAll()
    canvas.fire('object:modified')
  }

  const moveDown = (obj: fabric.FabricObject) => {
    canvas.sendObjectBackwards(obj)
    canvas.renderAll()
    canvas.fire('object:modified')
  }

  const toggleVisibility = (obj: fabric.FabricObject) => {
    obj.set('visible', !obj.visible)
    canvas.renderAll()
    setTick(t => t + 1)
  }

  const toggleLock = (obj: fabric.FabricObject) => {
    const lock = obj.lockMovementX !== true
    obj.set({
      lockMovementX: lock,
      lockMovementY: lock,
      lockScalingX: lock,
      lockScalingY: lock,
      lockRotation: lock,
      hasControls: !lock,
      selectable: true,
    })
    canvas.renderAll()
    canvas.fire('object:modified')
  }

  return (
    <div className="w-48 shrink-0 border-r border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 flex flex-col hidden lg:flex" data-panel="layers">
      <h3 className="font-semibold text-gray-700 text-sm px-3 py-2 border-b border-gray-100">
        {t('layers.title')}
      </h3>
      <div className="flex-1 overflow-y-auto">
        {objects.map((obj, idx) => {
          const isSelected = obj === selectedObject
          const isVisible = obj.visible !== false
          return (
            <div
              key={idx}
              onClick={() => {
                canvas.setActiveObject(obj)
                canvas.renderAll()
                onSelect(obj)
              }}
              className={`flex items-center gap-1 px-2 py-1.5 text-xs cursor-pointer border-b border-gray-50 transition-colors ${
                isSelected
                  ? 'bg-blue-50 text-blue-700'
                  : 'hover:bg-gray-50 text-gray-700'
              } ${!isVisible ? 'opacity-40' : ''}`}
            >
              <GripVertical size={12} className="text-gray-300 shrink-0" />
              <span className="flex-1 truncate">{getObjectLabel(obj)}</span>
              <button
                onClick={e => { e.stopPropagation(); moveUp(obj) }}
                className="p-0.5 hover:bg-gray-200 rounded"
                title={t('layers.moveUp')}
              >
                <ChevronUp size={12} />
              </button>
              <button
                onClick={e => { e.stopPropagation(); moveDown(obj) }}
                className="p-0.5 hover:bg-gray-200 rounded"
                title={t('layers.moveDown')}
              >
                <ChevronDown size={12} />
              </button>
              <button
                onClick={e => { e.stopPropagation(); toggleLock(obj) }}
                className={`p-0.5 rounded ${obj.lockMovementX === true && obj.hasControls === false ? 'text-red-500 hover:bg-red-100' : 'hover:bg-gray-200'}`}
                title={obj.lockMovementX === true && obj.hasControls === false ? t('layers.unlock') : t('layers.lock')}
              >
                {obj.lockMovementX === true && obj.hasControls === false ? <Lock size={12} /> : <Unlock size={12} />}
              </button>
              <button
                onClick={e => { e.stopPropagation(); toggleVisibility(obj) }}
                className="p-0.5 hover:bg-gray-200 rounded"
                title={isVisible ? t('layers.hide') : t('layers.show')}
              >
                {isVisible ? <Eye size={12} /> : <EyeOff size={12} />}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
