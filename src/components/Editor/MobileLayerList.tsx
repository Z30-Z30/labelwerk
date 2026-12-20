import type * as fabric from 'fabric'
import { Lock } from 'lucide-react'
import { useTranslation } from '../../hooks/useTranslation'
import { useCanvasRefresh, OBJECT_LIST_EVENTS } from '../../hooks/useCanvasRefresh'
import { getObjectLabel, objectKey } from '../../lib/canvas/objects'

interface Props {
  canvas: fabric.Canvas | null
  selectedObject: fabric.FabricObject | null
  onSelect: (obj: fabric.FabricObject) => void
}

export function MobileLayerList({ canvas, selectedObject, onSelect }: Props) {
  const { t } = useTranslation()
  useCanvasRefresh(canvas, OBJECT_LIST_EVENTS)

  if (!canvas) return null
  const objects = canvas.getObjects().filter(o => !o._tempDot).reverse()

  if (objects.length === 0) return <p className="text-xs text-gray-400 p-2">{t('layers.noElements')}</p>

  return (
    <div className="flex flex-wrap gap-1">
      {objects.map(obj => {
        const sel = obj === selectedObject
        const locked = obj.lockMovementX === true && obj.hasControls === false
        return (
          <button
            key={objectKey(obj)}
            onClick={() => { canvas.setActiveObject(obj); canvas.renderAll(); onSelect(obj) }}
            className={`px-2 py-1 rounded text-xs border ${sel ? 'bg-blue-100 border-blue-300 text-blue-700 dark:bg-blue-900/30 dark:border-blue-500' : 'border-gray-200 dark:border-gray-600'} ${obj.visible === false ? 'opacity-40' : ''}`}
          >
            {locked && <Lock size={10} className="inline mr-1" />}
            {getObjectLabel(obj, 15)}
          </button>
        )
      })}
    </div>
  )
}
