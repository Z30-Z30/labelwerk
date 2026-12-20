import { useState } from 'react'
import {
  PRINTER_MODELS, getLabelsForPrinter, createCustomLabel, CUSTOM_LABEL_LIMITS,
  labelMatchesMedia, findLabelForMedia, type PrinterModel, type LoadedMedia,
} from '../../lib/printer/labels'
import { describeMedia, isNoMedia } from '../../lib/printer/describeMedia'
import type { LabelSize } from '../../types'
import { ScrubInput } from '../ui/ScrubInput'
import { Settings2, CheckCircle2, AlertTriangle } from 'lucide-react'
import { useTranslation } from '../../hooks/useTranslation'

interface Props {
  selected: LabelSize
  onChange: (size: LabelSize) => void
  printer: PrinterModel
  onPrinterChange: (printer: PrinterModel) => void
  bgColor: string
  onBgColorChange: (color: string) => void
  /** The roll the connected printer reports, if any */
  media?: LoadedMedia | null
  /** True when the printer model was read from the connected device */
  printerDetected?: boolean
}

export function LabelSizeSelector({ selected, onChange, printer, onPrinterChange, bgColor, onBgColorChange, media = null, printerDetected = false }: Props) {
  const { t } = useTranslation()
  const [showCustom, setShowCustom] = useState(false)
  const [customW, setCustomW] = useState(62)
  const [customH, setCustomH] = useState(50)
  const [customContinuous, setCustomContinuous] = useState(false)

  const compatibleLabels = getLabelsForPrinter(printer)
  const maxW = printer.maxWidthMm

  // The label that belongs to the roll in the printer is offered first
  const loadedLabel = media && !isNoMedia(media) ? findLabelForMedia(media) : undefined
  const otherLabels = compatibleLabels.filter(l => l.id !== loadedLabel?.id)
  const continuousLabels = otherLabels.filter(l => l.heightMm === null)
  const dieCutLabels = otherLabels.filter(l => l.heightMm !== null)
  const isCustom = selected.id.startsWith('custom-')
  const selectable = loadedLabel ? [loadedLabel, ...otherLabels] : otherLabels

  const rollMatches = media !== null && labelMatchesMedia(selected, media)

  const applyCustom = () => {
    const w = Math.max(CUSTOM_LABEL_LIMITS.minWidthMm, Math.min(maxW, customW))
    const h = customContinuous ? null : Math.max(CUSTOM_LABEL_LIMITS.minLengthMm, Math.min(CUSTOM_LABEL_LIMITS.maxLengthMm, customH))
    onChange(createCustomLabel(w, h))
    setShowCustom(false)
  }

  const option = (size: LabelSize) => (
    <option key={size.id} value={size.id}>{size.name} — {size.description}</option>
  )

  return (
    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1.5 sm:py-2 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-xs sm:text-sm">
      {/* Label selector */}
      <label htmlFor="label-size" className="text-gray-500 text-xs shrink-0 hidden sm:inline">{t('label.label')}</label>
      <select
        id="label-size"
        value={selected.id}
        onChange={e => {
          const size = selectable.find(s => s.id === e.target.value)
          if (size) onChange(size)
        }}
        className="border border-gray-300 rounded-lg px-2 py-1.5 bg-white text-xs flex-1 min-w-40 max-w-sm"
      >
        {loadedLabel && <optgroup label={t('label.groupLoaded')}>{option(loadedLabel)}</optgroup>}
        {continuousLabels.length > 0 && <optgroup label={t('label.groupContinuous')}>{continuousLabels.map(option)}</optgroup>}
        {dieCutLabels.length > 0 && <optgroup label={t('label.groupDieCut')}>{dieCutLabels.map(option)}</optgroup>}
        {isCustom && (
          <optgroup label={t('label.groupCustom')}>
            <option value={selected.id}>{selected.description}</option>
          </optgroup>
        )}
      </select>

      {/* Custom size button */}
      <button
        onClick={() => setShowCustom(!showCustom)}
        className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border text-xs ${showCustom ? 'bg-blue-100 border-blue-300 text-blue-700' : 'border-gray-300 hover:bg-gray-100'}`}
        title={t('label.customSize')}
        aria-expanded={showCustom}
      >
        <Settings2 size={14} />
        <span className="hidden sm:inline">{t('label.customSize')}</span>
      </button>

      {selected.heightMm === null && (
        <span className="text-xs text-blue-600 bg-blue-50 px-2 py-1 rounded-md shrink-0" title={t('label.autoLengthHint')}>
          {t('label.autoLength')}
        </span>
      )}

      {/* What the printer has loaded, and whether the chosen label fits it */}
      {media && (
        rollMatches ? (
          <span className="flex items-center gap-1 text-xs text-green-700 bg-green-50 px-2 py-1 rounded-md shrink-0">
            <CheckCircle2 size={13} /> {t('label.rollMatches')}
          </span>
        ) : (
          <span className="flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 dark:text-amber-300 pl-2 pr-1 py-0.5 rounded-md shrink-0">
            <AlertTriangle size={13} />
            {isNoMedia(media) ? t('label.noRoll') : t('label.loadedRoll', { media: describeMedia(media, t) })}
            {loadedLabel ? (
              <button
                onClick={() => onChange(loadedLabel)}
                className="px-2 py-0.5 rounded bg-amber-600 text-white font-medium hover:bg-amber-700"
              >
                {t('label.useLoadedRoll')}
              </button>
            ) : <span className="pr-1" />}
          </span>
        )
      )}

      <div className="w-px h-5 bg-gray-300 dark:bg-gray-600" />

      {/* Label background color */}
      <div className="flex items-center gap-1.5 shrink-0">
        <label htmlFor="label-bg" className="text-gray-500 text-xs">{t('label.background')}</label>
        <input
          id="label-bg"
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

      {/* Printer model: only needed while no printer is connected to tell us */}
      {!printerDetected && (
        <div className="flex items-center gap-1.5 shrink-0 sm:ml-auto" title={t('label.printerHint')}>
          <label htmlFor="printer-model" className="text-gray-500 text-xs shrink-0 hidden sm:inline">{t('label.printer')}</label>
          <select
            id="printer-model"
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
        </div>
      )}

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
