import { useState, useEffect, useRef } from 'react'
import type * as fabric from 'fabric'
import { ScrubInput } from '../ui/ScrubInput'
import { ColorPicker } from '../ui/ColorPicker'
import { getFontsGrouped, loadSystemFonts, isLocalFontsSupported } from '../../lib/fonts'
import { useTranslation } from '../../hooks/useTranslation'
import { useCanvasRefresh, OBJECT_MODIFIED_EVENTS } from '../../hooks/useCanvasRefresh'
import { createCodeImage, isCodeObject, isTextObject, objectKey } from '../../lib/canvas/objects'
import { is2dCode } from '../../lib/barcode'
import { logger } from '../../lib/logger'

interface Props {
  canvas: fabric.Canvas | null
  selectedObject: fabric.FabricObject | null
}

// How long to wait after the last property change before recording an undo step
const COMMIT_DELAY_MS = 400

export function PropertiesPanel({ canvas, selectedObject }: Props) {
  const { t } = useTranslation()
  // Re-render when object is modified
  const refresh = useCanvasRefresh(canvas, OBJECT_MODIFIED_EVENTS)
  const commitTimer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(commitTimer.current), [])

  if (!selectedObject) {
    return (
      <div className="w-64 shrink-0 border-l border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 text-sm text-gray-500 dark:text-gray-400 hidden lg:block">
        <p>{t('props.selectHint')}</p>
      </div>
    )
  }

  const isText = isTextObject(selectedObject)
  const isBarcode = isCodeObject(selectedObject)

  const updateProp = (key: string, value: unknown) => {
    selectedObject.set(key, value)
    selectedObject.setCoords() // keep selection handles and hit area in sync
    canvas?.renderAll()
    refresh()

    // Record the change for undo/redo once the user stops adjusting
    // (scrubbing a value fires many updates in a row).
    window.clearTimeout(commitTimer.current)
    commitTimer.current = window.setTimeout(() => {
      canvas?.fire('object:modified', { target: selectedObject })
    }, COMMIT_DELAY_MS)
  }

  const changeLayer = (move: (c: fabric.Canvas) => void) => {
    if (!canvas) return
    move(canvas)
    canvas.renderAll()
    canvas.fire('object:modified', { target: selectedObject })
  }

  const updateBarcodeData = async (newValue: string) => {
    if (!canvas || newValue === selectedObject.barcodeData) return
    const old = selectedObject
    const type = old.barcodeType || 'code128'
    try {
      // Same settings the code was created with; only the data changes
      const img = await createCodeImage({
        type,
        label: old.barcodeLabel,
        data: newValue,
        scale: old.barcodeScale ?? (is2dCode(type) ? 3 : 2),
        ecLevel: old.barcodeEcLevel,
        barColor: old.barcodeBarColor,
        bgColor: old.barcodeBgColor,
      })
      img.set({
        left: old.left,
        top: old.top,
        originX: old.originX,
        originY: old.originY,
        scaleX: old.scaleX,
        scaleY: old.scaleY,
        angle: old.angle,
      })

      canvas.remove(old)
      canvas.add(img)
      canvas.setActiveObject(img)
      canvas.renderAll()
    } catch (err) {
      logger.error('code', 'Code konnte nicht aktualisiert werden', err)
    }
  }

  return (
    <div className="w-64 shrink-0 border-l border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 space-y-4 text-sm overflow-y-auto hidden lg:block">
      <h3 className="font-semibold text-gray-900">{t('props.title')}</h3>

      {selectedObject.lockMovementX === true && selectedObject.lockMovementY === true && selectedObject.hasControls === false && (
        <div className="text-xs text-amber-600 bg-amber-50 rounded-lg px-3 py-2">
          {t('props.locked')}
        </div>
      )}

      {/* Position */}
      <div className="space-y-2">
        <label className="text-gray-500 text-xs uppercase tracking-wide">{t('props.position')}</label>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <span className="text-xs text-gray-400">X</span>
            <ScrubInput
              value={Math.round(selectedObject.left ?? 0)}
              onChange={v => updateProp('left', v)}
            />
          </div>
          <div>
            <span className="text-xs text-gray-400">Y</span>
            <ScrubInput
              value={Math.round(selectedObject.top ?? 0)}
              onChange={v => updateProp('top', v)}
            />
          </div>
        </div>
      </div>

      {/* Rotation */}
      <div className="space-y-2">
        <label className="text-gray-500 text-xs uppercase tracking-wide">{t('props.rotation')}</label>
        <div className="flex items-center gap-2">
          <ScrubInput
            value={Math.round(selectedObject.angle ?? 0)}
            onChange={v => updateProp('angle', v % 360)}
            min={-360}
            max={360}
            className="w-20 border border-gray-300 rounded px-2 py-1 text-sm"
          />
          <span className="text-xs text-gray-400">°</span>
          <button
            onClick={() => updateProp('angle', ((selectedObject.angle ?? 0) - 90) % 360)}
            className="px-2 py-1 rounded border border-gray-300 text-xs hover:bg-gray-50"
            title={t('props.rotateCCW')}
          >
            ↶ 90°
          </button>
          <button
            onClick={() => updateProp('angle', ((selectedObject.angle ?? 0) + 90) % 360)}
            className="px-2 py-1 rounded border border-gray-300 text-xs hover:bg-gray-50"
            title={t('props.rotateCW')}
          >
            ↷ 90°
          </button>
          <button
            onClick={() => updateProp('angle', 0)}
            className="px-2 py-1 rounded border border-gray-300 text-xs hover:bg-gray-50"
            title={t('props.rotateReset')}
          >
            0°
          </button>
        </div>
      </div>

      {/* Layer order */}
      <div className="space-y-2">
        <label className="text-gray-500 text-xs uppercase tracking-wide">{t('props.layer')}</label>
        <div className="grid grid-cols-2 gap-1">
          <button
            onClick={() => changeLayer(c => c.bringObjectToFront(selectedObject))}
            className="px-2 py-1 rounded border border-gray-300 text-xs hover:bg-gray-50"
          >
            {t('props.layerFront')}
          </button>
          <button
            onClick={() => changeLayer(c => c.sendObjectToBack(selectedObject))}
            className="px-2 py-1 rounded border border-gray-300 text-xs hover:bg-gray-50"
          >
            {t('props.layerBack')}
          </button>
          <button
            onClick={() => changeLayer(c => c.bringObjectForward(selectedObject))}
            className="px-2 py-1 rounded border border-gray-300 text-xs hover:bg-gray-50"
          >
            {t('props.layerUp')}
          </button>
          <button
            onClick={() => changeLayer(c => c.sendObjectBackwards(selectedObject))}
            className="px-2 py-1 rounded border border-gray-300 text-xs hover:bg-gray-50"
          >
            {t('props.layerDown')}
          </button>
        </div>
      </div>

      {/* Opacity */}
      <div className="space-y-2">
        <label className="text-gray-500 text-xs uppercase tracking-wide">
          {t('props.opacity', { value: Math.round((selectedObject.opacity ?? 1) * 100) })}
        </label>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round((selectedObject.opacity ?? 1) * 100)}
          onChange={e => updateProp('opacity', Number(e.target.value) / 100)}
          className="w-full"
        />
      </div>

      {/* Text properties */}
      {isText && (
        <>
          <FontSelector
            value={(selectedObject as fabric.Textbox).fontFamily ?? 'Arial'}
            onChange={v => updateProp('fontFamily', v)}
          />
          <div className="space-y-2">
            <label className="text-gray-500 text-xs uppercase tracking-wide">{t('props.fontSize')}</label>
            <ScrubInput
              value={(selectedObject as fabric.Textbox).fontSize ?? 20}
              onChange={v => updateProp('fontSize', v)}
              min={6}
              max={120}
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => updateProp('fontWeight', (selectedObject as fabric.Textbox).fontWeight === 'bold' ? 'normal' : 'bold')}
              className={`px-3 py-1 rounded border text-sm font-bold ${(selectedObject as fabric.Textbox).fontWeight === 'bold' ? 'bg-blue-100 border-blue-300 text-blue-700' : 'border-gray-300'}`}
            >
              B
            </button>
            <button
              onClick={() => updateProp('fontStyle', (selectedObject as fabric.Textbox).fontStyle === 'italic' ? 'normal' : 'italic')}
              className={`px-3 py-1 rounded border text-sm italic ${(selectedObject as fabric.Textbox).fontStyle === 'italic' ? 'bg-blue-100 border-blue-300 text-blue-700' : 'border-gray-300'}`}
            >
              I
            </button>
            <button
              onClick={() => updateProp('underline', !(selectedObject as fabric.Textbox).underline)}
              className={`px-3 py-1 rounded border text-sm underline ${(selectedObject as fabric.Textbox).underline ? 'bg-blue-100 border-blue-300 text-blue-700' : 'border-gray-300'}`}
            >
              U
            </button>
          </div>
          <div className="space-y-2">
            <label className="text-gray-500 text-xs uppercase tracking-wide">{t('props.textAlign')}</label>
            <div className="flex gap-1">
              {(['left', 'center', 'right'] as const).map(align => (
                <button
                  key={align}
                  onClick={() => updateProp('textAlign', align)}
                  className={`flex-1 px-2 py-1 rounded border text-xs capitalize ${
                    (selectedObject as fabric.Textbox).textAlign === align
                      ? 'bg-blue-100 border-blue-300 text-blue-700'
                      : 'border-gray-300'
                  }`}
                >
                  {align === 'left' ? t('props.alignLeft') : align === 'center' ? t('props.alignCenter') : t('props.alignRight')}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Barcode data */}
      {isBarcode && (
        <div className="space-y-2">
          <label className="text-gray-500 text-xs uppercase tracking-wide">
            {selectedObject.barcodeType === 'qrcode' ? 'QR-Code Inhalt' : 'Barcode Daten'}
          </label>
          <input
            key={objectKey(selectedObject)}
            type="text"
            defaultValue={selectedObject.barcodeData}
            onBlur={e => updateBarcodeData(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
            className="w-full border border-gray-300 rounded px-2 py-1"
          />
        </div>
      )}

      {/* Stroke/Fill for shapes */}
      {!isText && !isBarcode && (
        <>
          <div className="space-y-2">
            <label className="text-gray-500 text-xs uppercase tracking-wide">{t('props.stroke')}</label>
            <ColorPicker
              value={(selectedObject.stroke as string) ?? '#000000'}
              onChange={v => updateProp('stroke', v)}
            />
          </div>
          <div className="space-y-2">
            <label className="text-gray-500 text-xs uppercase tracking-wide">{t('props.strokeWidth')}</label>
            <ScrubInput
              value={selectedObject.strokeWidth ?? 1}
              onChange={v => updateProp('strokeWidth', v)}
              min={0}
              max={20}
            />
          </div>
        </>
      )}

      {/* Background section */}
      <div className="space-y-3 pt-2 border-t border-gray-100">
        <label className="text-gray-500 text-xs uppercase tracking-wide">{t('props.background')}</label>

        {/* Color picker + transparent toggle */}
        <ColorPicker
          value={(selectedObject.backgroundColor as string) || '#ffffff'}
          onChange={v => updateProp('backgroundColor', v)}
          allowTransparent
          onTransparent={() => updateProp('backgroundColor', '')}
          isTransparent={!selectedObject.backgroundColor}
        />

        {/* Rounded corners */}
        <div className="space-y-1">
          <label className="text-gray-500 text-xs uppercase tracking-wide">{t('props.cornerRadius')}</label>
          <ScrubInput
            value={selectedObject._bgRadius ?? 0}
            onChange={v => updateProp('_bgRadius', v)}
            min={0}
            max={100}
          />
        </div>

        {/* Individual padding */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-gray-500 text-xs uppercase tracking-wide">{t('props.offset')}</label>
            <button
              onClick={() => {
                const val = selectedObject._bgPadTop ?? 0
                updateProp('_bgPadTop', val)
                updateProp('_bgPadRight', val)
                updateProp('_bgPadBottom', val)
                updateProp('_bgPadLeft', val)
              }}
              className="text-xs text-blue-600 hover:underline"
            >
              {t('props.offsetAll')}
            </button>
          </div>

          {/* Top */}
          <div className="grid grid-cols-3 gap-1 items-center">
            <div />
            <div>
              <span className="text-xs text-gray-400 block text-center">{t('props.offsetTop')}</span>
              <ScrubInput
                value={selectedObject._bgPadTop ?? 0}
                onChange={v => updateProp('_bgPadTop', v)}
                min={0} max={100}
                className="w-full border border-gray-300 rounded px-1.5 py-0.5 text-xs text-center"
              />
            </div>
            <div />
          </div>

          {/* Left + Right */}
          <div className="grid grid-cols-3 gap-1 items-center">
            <div>
              <span className="text-xs text-gray-400 block text-center">{t('props.offsetLeft')}</span>
              <ScrubInput
                value={selectedObject._bgPadLeft ?? 0}
                onChange={v => updateProp('_bgPadLeft', v)}
                min={0} max={100}
                className="w-full border border-gray-300 rounded px-1.5 py-0.5 text-xs text-center"
              />
            </div>
            <div className="flex items-center justify-center">
              <div className="w-6 h-6 border-2 border-dashed border-gray-300 rounded" />
            </div>
            <div>
              <span className="text-xs text-gray-400 block text-center">{t('props.offsetRight')}</span>
              <ScrubInput
                value={selectedObject._bgPadRight ?? 0}
                onChange={v => updateProp('_bgPadRight', v)}
                min={0} max={100}
                className="w-full border border-gray-300 rounded px-1.5 py-0.5 text-xs text-center"
              />
            </div>
          </div>

          {/* Bottom */}
          <div className="grid grid-cols-3 gap-1 items-center">
            <div />
            <div>
              <span className="text-xs text-gray-400 block text-center">{t('props.offsetBottom')}</span>
              <ScrubInput
                value={selectedObject._bgPadBottom ?? 0}
                onChange={v => updateProp('_bgPadBottom', v)}
                min={0} max={100}
                className="w-full border border-gray-300 rounded px-1.5 py-0.5 text-xs text-center"
              />
            </div>
            <div />
          </div>
        </div>
      </div>
    </div>
  )
}

// Font selector with grouped fonts and system font loading
function FontSelector({ value, onChange }: { value: string; onChange: (family: string) => void }) {
  const { t } = useTranslation()
  const [systemLoaded, setSystemLoaded] = useState(false)
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open && !systemLoaded && isLocalFontsSupported()) {
      loadSystemFonts().then(() => setSystemLoaded(true))
    }
  }, [open, systemLoaded])

  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  const groups = getFontsGrouped()
  const filtered = search
    ? groups.map(g => ({ ...g, fonts: g.fonts.filter(f => f.family.toLowerCase().includes(search.toLowerCase())) })).filter(g => g.fonts.length > 0)
    : groups

  return (
    <div className="space-y-2" ref={ref}>
      <label className="text-gray-500 text-xs uppercase tracking-wide">{t('props.font')}</label>
      <div className="relative">
        <button
          onClick={() => setOpen(!open)}
          className="w-full flex items-center justify-between border border-gray-300 rounded px-2 py-1 text-sm text-left hover:bg-gray-50 dark:hover:bg-gray-700"
        >
          <span style={{ fontFamily: value }}>{value}</span>
          <span className="text-gray-400 text-xs">▾</span>
        </button>

        {open && (
          <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg shadow-xl z-50 max-h-64 flex flex-col">
            <div className="p-1.5 border-b border-gray-100 dark:border-gray-600">
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder={t('props.searchFont')}
                className="w-full border border-gray-300 dark:border-gray-600 rounded px-2 py-1 text-xs bg-white dark:bg-gray-800"
                autoFocus
              />
            </div>
            <div className="flex-1 overflow-y-auto">
              {filtered.map(group => (
                <div key={group.label}>
                  <div className="px-2 py-1 text-xs font-semibold text-gray-400 uppercase tracking-wide bg-gray-50 dark:bg-gray-800 sticky top-0">
                    {group.label}
                  </div>
                  {group.fonts.map(f => (
                    <button
                      key={f.family}
                      onClick={() => { onChange(f.family); setOpen(false); setSearch('') }}
                      className={`w-full text-left px-2 py-1.5 text-sm hover:bg-blue-50 dark:hover:bg-blue-900/30 ${
                        f.family === value ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400' : ''
                      }`}
                      style={{ fontFamily: f.family }}
                    >
                      {f.family}
                    </button>
                  ))}
                </div>
              ))}
              {!systemLoaded && isLocalFontsSupported() && (
                <div className="px-2 py-2 text-xs text-gray-400 text-center">
                  {t('fonts.loading')}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
