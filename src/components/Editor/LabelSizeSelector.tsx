import { useState } from 'react'
import { LABEL_SIZES, PRINTER_MODELS, DEFAULT_PRINTER, getLabelsForPrinter, CUSTOM_LABEL_LIMITS, type PrinterModel } from '../../lib/printer/labels'
import type { LabelSize } from '../../types'
import { ScrubInput } from '../ui/ScrubInput'
import { Settings2 } from 'lucide-react'
import { useTranslation } from '../../hooks/useTranslation'

interface Props {
  selected: LabelSize
  onChange: (size: LabelSize) => void
  printer: PrinterModel
  onPrinterChange: (printer: PrinterModel) => void
  bgColor: string
  onBgColorChange: (color: string) => void
}

export function LabelSizeSelector({ selected, onChange, printer, onPrinterChange, bgColor, onBgColorChange }: Props) {
  const { t } = useTranslation()
  const [showCustom, setShowCustom] = useState(false)
  const [customW, setCustomW] = useState(62)
  const [customH, setCustomH] = useState(50)
  const [customContinuous, setCustomContinuous] = useState(false)

  const compatibleLabels = getLabelsForPrinter(printer)
  const maxW = printer.maxWidthMm

  const applyCustom = () => {
    const w = Math.max(CUSTOM_LABEL_LIMITS.minWidthMm, Math.min(maxW, customW))
    const h = customContinuous ? null : Math.max(CUSTOM_LABEL_LIMITS.minLengthMm, Math.min(CUSTOM_LABEL_LIMITS.maxLengthMm, customH))
    const mmToPx = (mm: number) => Math.round((mm / 25.4) * 300)
    const size: LabelSize = {
      id: `custom-${w}x${h ?? 'endlos'}`,
      name: `Eigenes Format`,
      widthMm: w,
      heightMm: h,
      widthPx: mmToPx(w),
      heightPx: mmToPx(h ?? 80),
      description: `${w}mm${h ? ` x ${h}mm` : ' endlos'} (benutzerdefiniert)`,
    }
    onChange(size)
    setShowCustom(false)
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1.5 sm:py-2 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-xs sm:text-sm">
      {/* Printer selector */}
      <label className="text-gray-500 text-xs shrink-0 hidden sm:inline">{t('label.printer')}</label>
      <select
        value={printer.id}
        onChange={e => {
          const p = PRINTER_MODELS.find(m => m.id === e.target.value)
          if (p) onPrinterChange(p)
        }}
        className="border border-gray-300 rounded-lg px-2 py-1 bg-white text-xs"
      >
        {PRINTER_MODELS.map(p => (
          <option key={p.id} value={p.id}>{p.name} (max {p.maxWidthMm}mm)</option>
        ))}
      </select>

      <div className="w-px h-5 bg-gray-300" />

      {/* Label selector */}
      <label className="text-gray-500 text-xs shrink-0 hidden sm:inline">{t('label.label')}</label>
      <select
        value={selected.id}
        onChange={e => {
          const size = compatibleLabels.find(s => s.id === e.target.value)
          if (size) onChange(size)
        }}
        className="border border-gray-300 rounded-lg px-2 py-1.5 bg-white text-xs flex-1 max-w-sm"
      >
        {compatibleLabels.map(size => (
          <option key={size.id} value={size.id}>
            {size.name} — {size.description}
          </option>
        ))}
        {selected.id.startsWith('custom-') && (
          <option value={selected.id}>{selected.description}</option>
        )}
      </select>

      {/* Custom size button */}
      <button
        onClick={() => setShowCustom(!showCustom)}
        className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border text-xs ${showCustom ? 'bg-blue-100 border-blue-300 text-blue-700' : 'border-gray-300 hover:bg-gray-100'}`}
        title={t('label.customSize')}
      >
        <Settings2 size={14} />
        <span className="hidden sm:inline">{t('label.customSize')}</span>
      </button>

      {selected.heightMm === null && (
        <span className="text-xs text-blue-600 bg-blue-50 px-2 py-1 rounded-md shrink-0">
          {t('label.autoLength')}
        </span>
      )}

      <div className="w-px h-5 bg-gray-300 dark:bg-gray-600" />

      {/* Label background color */}
      <div className="flex items-center gap-1.5 shrink-0">
        <label className="text-gray-500 text-xs">{t('label.background')}</label>
        <input
          type="color"
          value={bgColor}
          onChange={e => onBgColorChange(e.target.value)}
          className="w-6 h-6 cursor-pointer rounded border border-gray-300 p-0"
        />
        {bgColor !== '#ffffff' && (
          <button
            onClick={() => onBgColorChange('#ffffff')}
            className="text-xs text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
          >
            {t('label.white')}
          </button>
        )}
      </div>

      {/* Custom size panel */}
      {showCustom && (
        <div className="w-full flex flex-wrap items-end gap-3 pt-2 mt-1 border-t border-gray-200">
          <div>
            <label className="text-xs text-gray-500">{t('label.width')}</label>
            <ScrubInput
              value={customW}
              onChange={setCustomW}
              min={CUSTOM_LABEL_LIMITS.minWidthMm}
              max={maxW}
              className="block w-20 border border-gray-300 rounded px-2 py-1 text-xs mt-0.5"
            />
            <span className="text-xs text-gray-400">{t('label.max', { value: maxW })}</span>
          </div>
          {!customContinuous && (
            <div>
              <label className="text-xs text-gray-500">{t('label.length')}</label>
              <ScrubInput
                value={customH}
                onChange={setCustomH}
                min={CUSTOM_LABEL_LIMITS.minLengthMm}
                max={CUSTOM_LABEL_LIMITS.maxLengthMm}
                className="block w-20 border border-gray-300 rounded px-2 py-1 text-xs mt-0.5"
              />
              <span className="text-xs text-gray-400">{t('label.max', { value: CUSTOM_LABEL_LIMITS.maxLengthMm })}</span>
            </div>
          )}
          <label className="flex items-center gap-1.5 text-xs text-gray-600">
            <input
              type="checkbox"
              checked={customContinuous}
              onChange={e => setCustomContinuous(e.target.checked)}
              className="rounded"
            />
            {t('label.continuous')}
          </label>
          <button
            onClick={applyCustom}
            className="px-3 py-1 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
          >
            {t('label.apply')}
          </button>
        </div>
      )}
    </div>
  )
}
