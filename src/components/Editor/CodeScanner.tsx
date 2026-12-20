import { useState, useRef, useEffect, useCallback } from 'react'
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'
import { Camera, X, SwitchCamera, Loader2 } from 'lucide-react'
import { useTranslation } from '../../hooks/useTranslation'

interface ScanResult {
  text: string
  format: string
}

interface Props {
  open: boolean
  onClose: () => void
  onScanned: (result: ScanResult) => void
}

// Map html5-qrcode format names to our bcid types
const FORMAT_TO_BCID: Record<string, string> = {
  'QR_CODE': 'qrcode',
  'DATA_MATRIX': 'datamatrix',
  'AZTEC': 'azteccode',
  'PDF_417': 'pdf417',
  'MAXICODE': 'maxicode',
  'CODE_128': 'code128',
  'CODE_39': 'code39',
  'CODE_93': 'code93',
  'CODABAR': 'rationalizedCodabar',
  'ITF': 'interleaved2of5',
  'EAN_13': 'ean13',
  'EAN_8': 'ean8',
  'UPC_A': 'upca',
  'UPC_E': 'upce',
  'UPC_EAN_EXTENSION': 'ean5',
  'RSS_14': 'databaromni',
  'RSS_EXPANDED': 'databarexpanded',
}

export function CodeScanner({ open, onClose, onScanned }: Props) {
  const { t } = useTranslation()
  const [status, setStatus] = useState<'idle' | 'starting' | 'scanning' | 'error'>('idle')
  const [error, setError] = useState('')
  const [cameras, setCameras] = useState<{ id: string; label: string }[]>([])
  const [cameraIdx, setCameraIdx] = useState(0)
  const [lastResult, setLastResult] = useState<ScanResult | null>(null)
  const scannerRef = useRef<Html5Qrcode | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const scannerIdRef = useRef(`scanner-${Date.now()}`)

  const stopScanner = useCallback(async () => {
    try {
      if (scannerRef.current?.isScanning) {
        await scannerRef.current.stop()
      }
      scannerRef.current?.clear()
    } catch {
      // Ignore cleanup errors
    }
    scannerRef.current = null
  }, [])

  const startScanner = useCallback(async (camId?: string) => {
    await stopScanner()
    setStatus('starting')
    setError('')
    setLastResult(null)

    try {
      const devices = await Html5Qrcode.getCameras()
      if (devices.length === 0) {
        setError(t('scanner.noCamera'))
        setStatus('error')
        return
      }
      setCameras(devices)

      const scanner = new Html5Qrcode(scannerIdRef.current, {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.QR_CODE,
          Html5QrcodeSupportedFormats.DATA_MATRIX,
          Html5QrcodeSupportedFormats.AZTEC,
          Html5QrcodeSupportedFormats.PDF_417,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.CODE_93,
          Html5QrcodeSupportedFormats.CODABAR,
          Html5QrcodeSupportedFormats.ITF,
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
        ],
        // Use BarcodeDetector API if available (Chrome) — supports all orientations natively
        useBarCodeDetectorIfSupported: true,
        verbose: false,
      })
      scannerRef.current = scanner

      const selectedCam = camId ?? devices[cameraIdx]?.id ?? devices[0].id

      await scanner.start(
        selectedCam,
        {
          fps: 15,
          qrbox: (viewfinderWidth, viewfinderHeight) => {
            // Use a large square scan region for any orientation
            const size = Math.min(viewfinderWidth, viewfinderHeight) * 0.8
            return { width: Math.round(size), height: Math.round(size) }
          },
        },
        (decodedText, result) => {
          const formatName = result?.result?.format?.formatName ?? 'UNKNOWN'
          const bcid = FORMAT_TO_BCID[formatName] ?? 'code128'
          setLastResult({ text: decodedText, format: bcid })
        },
        () => {},
      )
      setStatus('scanning')
    } catch (err) {
      setError(err instanceof Error ? err.message : t('scanner.cameraFailed'))
      setStatus('error')
    }
  }, [cameraIdx, stopScanner])

  // Start on open
  useEffect(() => {
    if (open) {
      startScanner()
    }
    return () => { stopScanner() }
  }, [open])

  const handleSwitchCamera = async () => {
    const nextIdx = (cameraIdx + 1) % cameras.length
    setCameraIdx(nextIdx)
    await startScanner(cameras[nextIdx].id)
  }

  const handleAccept = () => {
    if (lastResult) {
      onScanned(lastResult)
      stopScanner()
      onClose()
    }
  }

  const handleClose = () => {
    stopScanner()
    onClose()
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
          <div className="flex items-center gap-2">
            <Camera size={18} />
            <h3 className="font-semibold text-gray-900">{t('scanner.title')}</h3>
          </div>
          <button onClick={handleClose} className="p-1 rounded-lg hover:bg-gray-100">
            <X size={20} />
          </button>
        </div>

        {/* Camera viewport */}
        <div className="relative bg-black">
          <div id={scannerIdRef.current} ref={containerRef} className="w-full" />

          {status === 'starting' && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/50">
              <div className="flex items-center gap-2 text-white">
                <Loader2 size={20} className="animate-spin" />
                <span className="text-sm">{t('scanner.starting')}</span>
              </div>
            </div>
          )}

          {status === 'error' && (
            <div className="p-8 flex flex-col items-center gap-3">
              <p className="text-sm text-red-500 text-center">{error}</p>
              <button
                onClick={() => startScanner()}
                className="px-3 py-1.5 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
              >
                {t('scanner.retry')}
              </button>
            </div>
          )}
        </div>

        {/* Controls */}
        <div className="p-4 space-y-3">
          {/* Camera switch */}
          {cameras.length > 1 && (
            <button
              onClick={handleSwitchCamera}
              className="flex items-center gap-2 text-sm text-gray-600 hover:text-blue-600"
            >
              <SwitchCamera size={16} />
              {t('scanner.switchCamera')} ({cameras[cameraIdx]?.label || `${cameraIdx + 1}`})
            </button>
          )}

          {/* Scan result */}
          {lastResult && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-3 space-y-2">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                <span className="text-sm font-medium text-green-800">{t('scanner.detected')}</span>
              </div>
              <div className="text-xs text-green-700">
                <p><strong>{t('scanner.type')}</strong> {lastResult.format}</p>
                <p className="break-all"><strong>{t('scanner.data')}</strong> {lastResult.text.slice(0, 200)}{lastResult.text.length > 200 ? '...' : ''}</p>
              </div>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex justify-end gap-2">
            <button
              onClick={handleClose}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 hover:bg-gray-50"
            >
              {t('scanner.cancel')}
            </button>
            <button
              onClick={handleAccept}
              disabled={!lastResult}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {t('scanner.accept')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
