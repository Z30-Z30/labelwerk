import type { JSX } from 'react'
import { Grid3x3, Magnet, Ruler, X } from 'lucide-react'
import { ScrubInput } from '../ui/ScrubInput'
import { useTranslation } from '../../hooks/useTranslation'

export interface Guide {
  id: string
  axis: 'x' | 'y'
  position: number // in display pixels
}

export interface GridSettings {
  visible: boolean
  snap: boolean
  size: number // in display pixels
}

interface Props {
  grid: GridSettings
  onGridChange: (g: GridSettings) => void
  guides: Guide[]
  onGuidesChange: (guides: Guide[]) => void
  canvasWidth: number
  canvasHeight: number
}

export function CanvasControls({ grid, onGridChange, guides, onGuidesChange }: Props) {
  const { t } = useTranslation()
  return (
    <div className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs overflow-x-auto">
      {/* Grid toggle */}
      <button
        onClick={() => onGridChange({ ...grid, visible: !grid.visible })}
        className={`flex items-center gap-1 px-2 py-1 rounded border transition-colors ${
          grid.visible ? 'bg-blue-100 border-blue-300 text-blue-700' : 'border-gray-300 text-gray-600 hover:bg-gray-50'
        }`}
        title={t('canvas.grid')}
      >
        <Grid3x3 size={13} />
        <span>{t('canvas.grid')}</span>
      </button>

      {/* Snap toggle */}
      <button
        onClick={() => onGridChange({ ...grid, snap: !grid.snap })}
        className={`flex items-center gap-1 px-2 py-1 rounded border transition-colors ${
          grid.snap ? 'bg-blue-100 border-blue-300 text-blue-700' : 'border-gray-300 text-gray-600 hover:bg-gray-50'
        }`}
        title={t('canvas.snap')}
      >
        <Magnet size={13} />
        <span>{t('canvas.snap')}</span>
      </button>

      {/* Grid size */}
      {grid.visible && (
        <div className="flex items-center gap-1">
          <span className="text-gray-400">{t('canvas.gridSize')}</span>
          <ScrubInput
            value={grid.size}
            onChange={v => onGridChange({ ...grid, size: v })}
            min={5}
            max={100}
            className="w-12 border border-gray-300 rounded px-1 py-0.5 text-xs text-center"
          />
          <span className="text-gray-400">px</span>
        </div>
      )}

      <div className="w-px h-4 bg-gray-200" />

      {/* Guides info */}
      <div className="flex items-center gap-1">
        <Ruler size={13} className="text-gray-400" />
        <span className="text-gray-500">{t('canvas.guides', { count: guides.length })}</span>
        {guides.length > 0 && (
          <button
            onClick={() => onGuidesChange([])}
            className="text-red-400 hover:text-red-600 ml-1"
            title="Alle Hilfslinien entfernen"
          >
            <X size={12} />
          </button>
        )}
      </div>

      <span className="text-gray-400 ml-1 hidden sm:inline">{t('canvas.guidesHint')}</span>
    </div>
  )
}

// Grid overlay rendered on top of canvas
export function GridOverlay({ grid, width, height }: { grid: GridSettings; width: number; height: number }) {
  if (!grid.visible || !width || !height) return null

  const lines: JSX.Element[] = []
  const s = grid.size

  // Vertical lines
  for (let x = s; x < width; x += s) {
    lines.push(
      <line key={`v${x}`} x1={x} y1={0} x2={x} y2={height}
        stroke="#cbd5e1" strokeWidth={x % (s * 5) === 0 ? 0.5 : 0.25} />
    )
  }
  // Horizontal lines
  for (let y = s; y < height; y += s) {
    lines.push(
      <line key={`h${y}`} x1={0} y1={y} x2={width} y2={y}
        stroke="#cbd5e1" strokeWidth={y % (s * 5) === 0 ? 0.5 : 0.25} />
    )
  }

  return (
    <svg className="absolute inset-0 pointer-events-none" width={width} height={height} style={{ zIndex: 1 }}>
      {lines}
    </svg>
  )
}

// Guide lines overlay
export function GuidesOverlay({ guides, width, height }: {
  guides: Guide[]; width: number; height: number; onRemove?: (id: string) => void
}) {
  if (!guides.length) return null

  return (
    <svg className="absolute inset-0" width={width} height={height} style={{ zIndex: 2, pointerEvents: 'none' }}>
      {guides.map(g => (
        <g key={g.id}>
          {g.axis === 'x' ? (
            <line x1={g.position} y1={0} x2={g.position} y2={height}
              stroke="#3b82f6" strokeWidth={1} strokeDasharray="4 3" />
          ) : (
            <line x1={0} y1={g.position} x2={width} y2={g.position}
              stroke="#3b82f6" strokeWidth={1} strokeDasharray="4 3" />
          )}
        </g>
      ))}
    </svg>
  )
}
