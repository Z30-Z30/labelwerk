import { useState, useEffect } from 'react'
import type * as fabric from 'fabric'
import { X, Printer, AlertTriangle, Info, Settings } from 'lucide-react'
import type { LabelSize } from '../../types'
import { mmToPx } from '../../lib/printer/labels'
import {
  exportCanvasForPrint,
  imageToMonochrome,
  generateRasterCommands,
} from '../../lib/printer/raster'
import { requestStatus, type PrinterStatusInfo } from '../../lib/printer/webusb'
import { systemPrint } from '../../lib/printer/systemPrint'
import { networkPrint } from '../../lib/printer/networkPrint'
import { useTranslation } from '../../hooks/useTranslation'

// Mounted only while open: preview, copies and errors start fresh every time.
interface Props {
  onClose: () => void
  canvas: fabric.Canvas | null
  labelSize: LabelSize
  currentLengthMm: number
  connected: boolean
  device: USBDevice | null
  onPrint: (data: Uint8Array) => Promise<void>
  printMode: 'webusb' | 'system' | 'network'
  detectedModel?: string
  onOpenSettings: () => void
}

export function PrintDialog({
  onClose, canvas, labelSize, currentLengthMm,
  connected, device, onPrint, printMode, detectedModel, onOpenSettings,
}: Props) {
  const { t } = useTranslation()
  const [copies, setCopies] = useState(1)
  const [printing, setPrinting] = useState(false)
  // Snapshot of the label as it is when the dialog opens
  const [previewUrl] = useState(() => canvas ? canvas.toDataURL({ format: 'png', multiplier: 1 }) : null)
  const [printError, setPrintError] = useState<string | null>(null)
  const [printerStatus, setPrinterStatus] = useState<PrinterStatusInfo | null>(null)

  // Ask the printer for its status (loaded media, errors) once per connection
  useEffect(() => {
    if (!connected || !device) return
    let cancelled = false
    requestStatus(device)
      .then(status => {
        if (cancelled) return
        setPrinterStatus(status)
        setPrintError(status.hasError ? status.errorMessages.join(', ') : null)
      })
      .catch(() => { /* status is optional — printing works without it */ })
    return () => { cancelled = true }
  }, [connected, device])

  const canPrint = printMode === 'system' || printMode === 'network' || (printMode === 'webusb' && connected)

  const buildRasterCommands = (c: fabric.Canvas) => {
    const imageData = exportCanvasForPrint(c, labelSize.widthMm, mmToPx(currentLengthMm))
    return generateRasterCommands(imageToMonochrome(imageData), {
      labelWidthMm: labelSize.widthMm,
      labelHeightMm: labelSize.heightMm,
      printLengthMm: currentLengthMm,
    })
  }

  const handlePrint = async () => {
    if (!canvas) return

    // System print mode
    if (printMode === 'system') {
      systemPrint(canvas, labelSize.widthMm, currentLengthMm)
      return
    }

    if (printMode === 'webusb' && !connected) return

    setPrinting(true)
    setPrintError(null)
    try {
      const commands = buildRasterCommands(canvas)

      // Network print mode
      if (printMode === 'network') {
        for (let i = 0; i < copies; i++) {
          await networkPrint(commands)
        }
        onClose()
        return
      }

      // WebUSB print mode
      for (let i = 0; i < copies; i++) {
        await onPrint(commands)
      }

      if (device) {
        await new Promise(r => setTimeout(r, 500))
        try {
          const status = await requestStatus(device)
          setPrinterStatus(status)
          if (status.hasError) {
            setPrintError('Druckerfehler: ' + status.errorMessages.join(', '))
            return
          }
        } catch {
          // No status after printing — assume the job went through
        }
      }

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
            </div>
            <button
              onClick={onOpenSettings}
              className="p-1.5 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-500"
              title={t('app.settings')}
            >
              <Settings size={16} />
            </button>
          </div>

          {/* Printer status from device */}
          {printMode === 'webusb' && printerStatus && !printerStatus.hasError && (
            <div className="flex items-center gap-2 text-sm text-blue-700 bg-blue-50 rounded-lg p-3">
              <Info size={16} className="shrink-0" />
              <span>
                {t('printDialog.media', { width: printerStatus.mediaWidthMm, type: printerStatus.mediaType === 'die-cut' ? t('printDialog.dieCut') : t('printDialog.continuous') })}
              </span>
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

          {/* Not connected warning for WebUSB mode */}
          {printMode === 'webusb' && !connected && (
            <div className="flex items-center gap-2 text-sm text-yellow-700 bg-yellow-50 rounded-lg p-3">
              <AlertTriangle size={16} />
              <div>
                <p>{t('printDialog.notConnected')}</p>
                <button onClick={onOpenSettings} className="text-blue-600 hover:underline text-xs mt-1">
                  → {t('printer.configureInSettings')}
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
