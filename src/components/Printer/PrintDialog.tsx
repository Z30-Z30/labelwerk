import { useState, useEffect } from 'react'
import type * as fabric from 'fabric'
import { X, Printer, AlertTriangle, Info, Settings, Usb, Loader2 } from 'lucide-react'
import type { LabelSize } from '../../types'
import {
  getPrintGeometry, isDieCutLabel, isTwoColorLabel, mediaLengthMm, printerTakesLabel, labelMatchesMedia, findLabelForMedia,
  type LoadedMedia, type PrinterModel,
} from '../../lib/printer/labels'
import {
  exportCanvasForPrint,
  imageToPlanes,
  generateRasterCommands,
} from '../../lib/printer/raster'
import type { PrinterStatusInfo, PrintResult } from '../../lib/printer/webusb'
import { describeMedia, isNoMedia } from '../../lib/printer/describeMedia'
import { systemPrint } from '../../lib/printer/systemPrint'
import { networkPrint, getUsbPath, isNetworkPrinter } from '../../lib/printer/networkPrint'
import { useTranslation } from '../../hooks/useTranslation'

// Mounted only while open: preview, copies and errors start fresh every time.
interface Props {
  onClose: () => void
  canvas: fabric.Canvas | null
  labelSize: LabelSize
  currentLengthMm: number
  connected: boolean
  connecting: boolean
  /** Connect to the printer (shows the browser's device chooser if none is paired) */
  onConnect: () => void
  /** Ask the printer for its status; null if it cannot be asked */
  onCheckStatus: () => Promise<PrinterStatusInfo | null>
  /** Print one label and wait for the printer's verdict */
  onPrint: (data: Uint8Array, timeoutMs: number) => Promise<PrintResult>
  /** Called after all copies were printed */
  onPrinted: (copies: number) => void
  printMode: 'webusb' | 'system' | 'network'
  /** The model the job is made for: the connected printer's, or the one chosen in the settings */
  printer: PrinterModel
  detectedModel?: string
  onOpenSettings: () => void
  /** Switch the editor to another label (used when the loaded roll differs) */
  onSelectLabel: (label: LabelSize) => void
}

// After a failed job the printer may keep its red light flashing.
const CLEAR_ERROR_HINT = 'Blinkt die rote LED am Drucker weiter, den Drucker kurz aus- und wieder einschalten.'

export function PrintDialog({
  onClose, canvas, labelSize, currentLengthMm,
  connected, connecting, onConnect, onCheckStatus, onPrint, onPrinted,
  printMode, printer, detectedModel, onOpenSettings, onSelectLabel,
}: Props) {
  const { t } = useTranslation()
  const [copies, setCopies] = useState(1)
  const [printing, setPrinting] = useState(false)
  // Snapshot of the label as it is when the dialog opens
  const [previewUrl] = useState(() => canvas ? canvas.toDataURL({ format: 'png', multiplier: 1 }) : null)
  const [printError, setPrintError] = useState<string | null>(null)
  const [printerStatus, setPrinterStatus] = useState<PrinterStatusInfo | null>(null)

  // Ask the printer for its status (loaded roll, errors) once it is connected
  useEffect(() => {
    if (!connected || printMode !== 'webusb') return
    let cancelled = false
    onCheckStatus().then(status => {
      if (cancelled || !status) return
      setPrinterStatus(status)
      setPrintError(status.hasError ? status.errorMessages.join(', ') : null)
    })
    return () => { cancelled = true }
  }, [connected, printMode, onCheckStatus])

  // The roll in the printer, as far as the printer told us
  const loadedMedia: LoadedMedia | null = printMode === 'webusb' && connected && printerStatus
    ? { widthMm: printerStatus.mediaWidthMm, lengthMm: printerStatus.mediaLengthMm, type: printerStatus.mediaType }
    : null
  const noMedia = loadedMedia !== null && isNoMedia(loadedMedia)
  // The printer refuses a job made for a different roll, so don't send one
  const mediaMismatch = loadedMedia !== null && !noMedia && !labelMatchesMedia(labelSize, loadedMedia)
  const matchingLabel = mediaMismatch && loadedMedia ? findLabelForMedia(loadedMedia) : undefined

  // A roll this model cannot take at all (too wide, or black/red on a one-colour printer)
  const wrongPrinter = printMode !== 'system' && !printerTakesLabel(printer, labelSize)

  const canPrint = printMode === 'system'
    || (printMode === 'network' && !wrongPrinter)
    || (printMode === 'webusb' && connected && !mediaMismatch && !noMedia && !wrongPrinter)

  const buildRasterCommands = (c: fabric.Canvas) => {
    const geometry = getPrintGeometry(labelSize, currentLengthMm, printer)
    const imageData = exportCanvasForPrint(c, geometry)
    // A black/red roll needs a job in two colours, even for a label without red
    const planes = imageToPlanes(imageData, printer.twoColor && isTwoColorLabel(labelSize))
    return {
      commands: generateRasterCommands(planes, {
        printer,
        labelWidthMm: labelSize.widthMm,
        labelLengthMm: isDieCutLabel(labelSize) ? mediaLengthMm(labelSize) : null,
        rasterLines: geometry.rasterLines,
        feedMarginDots: geometry.feedMarginDots,
      }),
      rasterLines: geometry.rasterLines,
    }
  }

  const handlePrint = async () => {
    if (!canvas) return

    // System print mode
    if (printMode === 'system') {
      systemPrint(canvas, labelSize.widthMm, currentLengthMm)
      return
    }

    if (!canPrint) return

    setPrinting(true)
    setPrintError(null)
    try {
      const { commands, rasterLines } = buildRasterCommands(canvas)

      // Network print mode
      if (printMode === 'network') {
        await networkPrint(commands, copies)
        onPrinted(copies)
        onClose()
        return
      }

      // WebUSB print mode: one label at a time. The printer reports each one
      // as finished or failed, and accepts nothing else until then.
      const timeoutMs = 10000 + rasterLines * 10
      for (let i = 0; i < copies; i++) {
        const result = await onPrint(commands, timeoutMs)
        if (result.outcome === 'error') {
          setPrinterStatus(result.status)
          setPrintError(`Der Drucker hat den Auftrag abgelehnt: ${result.status.errorMessages.join(', ')}. ${CLEAR_ERROR_HINT}`)
          return
        }
        if (result.outcome === 'unknown') {
          setPrintError('Der Drucker hat den Druck nicht bestätigt. Bitte am Gerät prüfen, ob das Etikett gedruckt wurde.')
          return
        }
      }

      onPrinted(copies)
      onClose()
    } catch (err) {
      setPrintError(err instanceof Error ? err.message : t('printer.error'))
    } finally {
      setPrinting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-md">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-lg font-semibold">{t('printDialog.title')}</h2>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700">
            <X size={20} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Preview */}
          {previewUrl && (
            <div className="bg-gray-100 dark:bg-gray-700 rounded-lg p-4 flex items-center justify-center">
              <img src={previewUrl} alt={t('printDialog.preview')} className="max-w-full max-h-48 border border-gray-300 bg-white" />
            </div>
          )}

          {/* Label info */}
          <div className="text-sm text-gray-600 dark:text-gray-400">
            <p><strong>{t('printDialog.label')}</strong> {labelSize.name} — {labelSize.description}</p>
            <p>
              <strong>{t('printDialog.size')}</strong> {labelSize.widthMm} x {currentLengthMm} mm
              {labelSize.heightMm === null && <span className="text-blue-500 ml-1">{t('printDialog.auto')}</span>}
            </p>
          </div>

          {/* Print mode indicator */}
          <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
            <div className="text-sm">
              <span className="text-gray-500 dark:text-gray-400">{t('printer.mode')}:</span>
              <span className="ml-2 font-medium">
                {printMode === 'webusb' ? t('printer.modeWebusb') : printMode === 'system' ? t('printer.modeSystem') : t('printer.modeNetwork')}
              </span>
              {printMode === 'webusb' && connected && (
                <span className="ml-2 text-green-600 text-xs">✓ {detectedModel ?? ''}</span>
              )}
              {printMode === 'webusb' && !connected && (
                <span className="ml-2 text-yellow-600 text-xs">⚠ {t('printer.disconnected')}</span>
              )}
              {printMode === 'network' && (
                <span className="ml-2 text-gray-500 dark:text-gray-400 text-xs">
                  {printer.name}{isNetworkPrinter(getUsbPath()) ? ` · ${getUsbPath().replace(/^tcp:\/\//, '')}` : ''}
                </span>
              )}
            </div>
            <button
              onClick={onOpenSettings}
              className="p-1.5 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-500"
              title={t('app.settings')}
            >
              <Settings size={16} />
            </button>
          </div>

          {/* Roll loaded in the printer */}
          {loadedMedia && !noMedia && !mediaMismatch && (
            <div className="flex items-center gap-2 text-sm text-blue-700 bg-blue-50 rounded-lg p-3">
              <Info size={16} className="shrink-0" />
              <span>{t('printDialog.loadedMedia', { media: describeMedia(loadedMedia, t) })}</span>
            </div>
          )}
          {noMedia && (
            <div className="flex items-center gap-2 text-sm text-red-700 bg-red-50 rounded-lg p-3">
              <AlertTriangle size={16} className="shrink-0" />
              <span>{t('printDialog.noMedia')}</span>
            </div>
          )}
          {mediaMismatch && loadedMedia && (
            <div className="flex items-start gap-2 text-sm text-red-700 bg-red-50 rounded-lg p-3">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">{t('printDialog.mismatchTitle')}</p>
                <p>{t('printDialog.mismatchLoaded', { media: describeMedia(loadedMedia, t) })}</p>
                <p>{t('printDialog.mismatchSelected', { label: `${labelSize.name} — ${labelSize.description}` })}</p>
                <p className="mt-1">{t('printDialog.mismatchHint')}</p>
                {matchingLabel && (
                  <button
                    onClick={() => { onSelectLabel(matchingLabel); onClose() }}
                    className="mt-2 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700"
                  >
                    {t('printDialog.switchLabel', { label: matchingLabel.name })}
                  </button>
                )}
              </div>
            </div>
          )}

          {wrongPrinter && (
            <div className="flex items-start gap-2 text-sm text-red-700 bg-red-50 rounded-lg p-3">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <span>{t('printDialog.wrongPrinter', { printer: printer.name, label: `${labelSize.name} — ${labelSize.description}` })}</span>
            </div>
          )}

          {/* Copies (for WebUSB and Network — system print handles its own copies) */}
          {printMode !== 'system' && (
            <div className="flex items-center gap-3">
              <label className="text-sm font-medium">{t('printDialog.copies')}</label>
              <input
                type="number" min={1} max={99} value={copies}
                onChange={e => setCopies(Math.max(1, Number(e.target.value)))}
                className="w-20 border border-gray-300 rounded-lg px-3 py-1.5 text-sm"
              />
            </div>
          )}

          {/* Not connected: connect right here */}
          {printMode === 'webusb' && !connected && (
            <div className="flex items-start gap-2 text-sm text-yellow-700 bg-yellow-50 rounded-lg p-3">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <div className="flex-1">
                <p>{t('printDialog.notConnectedHint')}</p>
                <button
                  onClick={onConnect}
                  disabled={connecting}
                  className="mt-2 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 disabled:opacity-60"
                >
                  {connecting ? <Loader2 size={14} className="animate-spin" /> : <Usb size={14} />}
                  {connecting ? t('printer.connecting') : t('printer.connectGeneric')}
                </button>
              </div>
            </div>
          )}

          {/* Error */}
          {printError && (
            <div className="flex items-center gap-2 text-sm text-red-700 bg-red-50 rounded-lg p-3">
              <AlertTriangle size={16} className="shrink-0" />
              <span>{printError}</span>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 px-5 py-4 border-t border-gray-200 dark:border-gray-700">
          <button onClick={onClose} className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 hover:bg-gray-50">
            {t('printDialog.cancel')}
          </button>
          <button
            onClick={handlePrint}
            disabled={!canPrint || printing}
            className="flex items-center gap-2 px-5 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Printer size={16} />
            {printing ? t('printDialog.printing') : (
              printMode === 'system'
                ? t('printDialog.systemPrint')
                : t('printDialog.print', { count: copies })
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
