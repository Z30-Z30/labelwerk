import { useEffect, useRef, useState } from 'react'
import { Camera, X, SwitchCamera, Loader2, Flashlight, ImagePlus } from 'lucide-react'
import type { Barcode, Format, ScanResult as TapirResult } from 'tapirscan/browser/medium'
import { useTranslation } from '../../hooks/useTranslation'

type TapirScanner = import('tapirscan/browser/medium').Scanner
type TapirCamera = import('tapirscan/camera').CameraScanner

interface ScanResult {
  text: string
  /** Code type as the editor names it (bwip-js) */
  format: string
}

interface Props {
  onClose: () => void
  onScanned: (result: ScanResult) => void
}

interface FoundCode extends ScanResult {
  id: string
  /** Name of the code type for people */
  label: string
}

/*
 * One scanner for the whole app (Tapirscan, WebAssembly in a worker): it is
 * loaded when scanning is first used and kept, as compiling it again is slow.
 * It reads every code type at any angle; frames never leave the device.
 */
let shared: Promise<TapirScanner> | null = null
const getScanner = () => (shared ??= import('tapirscan/browser/medium').then(({ Scanner }) => new Scanner({ formats: 'all' })))

/** Scanner format → [the editor's code type, name shown to people] */
const FORMATS: Partial<Record<Format, [string, string]>> = {
  QRCode: ['qrcode', 'QR-Code'],
  MicroQRCode: ['microqrcode', 'Micro QR'],
  DataMatrix: ['datamatrix', 'Data Matrix'],
  Aztec: ['azteccode', 'Aztec'],
  PDF417: ['pdf417', 'PDF417'],
  MaxiCode: ['maxicode', 'MaxiCode'],
  EAN13: ['ean13', 'EAN-13'],
  EAN8: ['ean8', 'EAN-8'],
  UPCA: ['upca', 'UPC-A'],
  UPCE: ['upce', 'UPC-E'],
  Code128: ['code128', 'Code 128'],
  Code39: ['code39', 'Code 39'],
  Code39Extended: ['code39ext', 'Code 39 Extended'],
  Code93: ['code93', 'Code 93'],
  Codabar: ['rationalizedCodabar', 'Codabar'],
  ITF: ['interleaved2of5', 'ITF (2 of 5)'],
  DataBar: ['databaromni', 'GS1 DataBar'],
  DataBarExpanded: ['databarexpanded', 'GS1 DataBar Expanded'],
  DataBarLimited: ['databarlimited', 'GS1 DataBar Limited'],
}

/** GS1 variants of a format: [the editor's code type, name] */
const GS1_FORMATS: Partial<Record<Format, [string, string]>> = {
  Code128: ['gs1-128', 'GS1-128'],
  DataMatrix: ['gs1datamatrix', 'GS1 Data Matrix'],
  QRCode: ['gs1qrcode', 'GS1 QR-Code'],
}

/** What the editor needs to print the same code again */
function toFound(barcode: Barcode): FoundCode {
  let [format, label] = FORMATS[barcode.format] ?? ['code128', barcode.format]
  let text = barcode.text

  if (barcode.content?.kind === 'GS1' && GS1_FORMATS[barcode.format]) {
    // The editor writes GS1 data with the identifiers in brackets: (01)0401234…(10)AB
    ;[format, label] = GS1_FORMATS[barcode.format]!
    text = barcode.content.fields.map(field => `(${field.name})${field.value}`).join('')
  } else if (barcode.content?.kind === 'SwissQRBill' && barcode.format === 'QRCode') {
    format = 'swissqrcode'
    label = 'Swiss QR'
  } else if (barcode.format === 'Codabar') {
    // The scanner leaves out the start and stop letters, the generator needs them
    const [start = 'A', stop = 'B'] = barcode.codabarStartStop ?? ''
    text = `${start}${text}${stop}`
  }
  return { id: `${format}\n${text}`, format, label, text }
}

const MAX_FOUND = 6

/** Newly read codes go to the top; the list stays the same object when nothing changed */
function mergeFound(current: FoundCode[], read: readonly Barcode[]): FoundCode[] {
  let next = current
  for (const barcode of read) {
    const code = toFound(barcode)
    if (next.some(known => known.id === code.id)) continue
    next = [code, ...next].slice(0, MAX_FOUND)
  }
  return next
}

/**
 * Camera scanner dialog. Mounted only while open (it is loaded on demand).
 * Without a camera — or where the page may not use it — a photo does the same.
 */
export function CodeScanner({ onClose, onScanned }: Props) {
  const { t } = useTranslation()
  const video = useRef<HTMLVideoElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const photo = useRef<HTMLCanvasElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const camera = useRef<TapirCamera | null>(null)
  const [state, setState] = useState<'starting' | 'ready' | 'unavailable'>('starting')
  const [found, setFound] = useState<FoundCode[]>([])
  const [chosenId, setChosenId] = useState<string | null>(null)
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([])
  const [cameraId, setCameraId] = useState<string | null>(null)
  const [torchable, setTorchable] = useState(false)
  const [torch, setTorch] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  /** A chosen photo covers the camera picture until it is put away */
  const [showPhoto, setShowPhoto] = useState(false)

  const remember = (barcodes: readonly Barcode[]) => {
    if (barcodes.length === 0) return
    setFound(current => {
      const next = mergeFound(current, barcodes)
      if (next !== current) navigator.vibrate?.(60)
      return next
    })
  }

  /** Outline every code that was read, so it is plain what the scanner sees */
  const outline = (context: CanvasRenderingContext2D, barcodes: readonly Barcode[]) => {
    context.lineWidth = Math.max(3, context.canvas.width / 200)
    context.lineJoin = 'round'
    context.strokeStyle = '#22c55e'
    context.fillStyle = 'rgba(34, 197, 94, 0.18)'
    for (const { polygon } of barcodes) {
      context.beginPath()
      for (const [x, y] of polygon) context.lineTo(x, y)
      context.closePath()
      context.fill()
      context.stroke()
    }
  }

  const draw = ({ barcodes }: TapirResult) => {
    const canvas = overlay.current
    const frame = video.current
    if (!canvas || !frame) return
    canvas.width = frame.videoWidth // also clears the canvas
    canvas.height = frame.videoHeight
    const context = canvas.getContext('2d')
    if (context) outline(context, barcodes)
  }

  useEffect(() => {
    let stopped = false
    void (async () => {
      try {
        const [scanner, { CameraScanner }] = await Promise.all([getScanner(), import('tapirscan/camera')])
        if (stopped || !video.current) return
        const control = new CameraScanner(video.current, scanner, {
          onScan: (result) => {
            if (stopped) return
            draw(result)
            remember(result.barcodes)
          },
          onError: () => { if (!stopped) setState('unavailable') },
        })
        camera.current = control
        const open = await control.start()
        if (stopped) return control.stop()
        if (!open) return
        setState('ready')
        setTorchable(control.torchAvailable)
        // Labels and the full list are only known once the camera is allowed
        const devices = await CameraScanner.cameras().catch(() => [])
        if (stopped) return
        setCameras(devices)
        setCameraId(control.track?.getSettings().deviceId ?? null)
      } catch {
        if (!stopped) setState('unavailable')
      }
    })()
    return () => {
      stopped = true
      camera.current?.stop()
      camera.current = null
    }
    // Once per opening: the callbacks only use refs and state setters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const switchCamera = async () => {
    const control = camera.current
    if (!control || cameras.length < 2) return
    const index = cameras.findIndex(device => device.deviceId === cameraId)
    const next = cameras[(index + 1) % cameras.length]
    try {
      if (await control.start({ deviceId: next.deviceId })) {
        setCameraId(next.deviceId)
        setTorch(false)
        setTorchable(control.torchAvailable)
      }
    } catch {
      setState('unavailable')
    }
  }

  const toggleTorch = async () => {
    const next = !torch
    try {
      if (await camera.current?.setTorch(next)) setTorch(next)
      else setTorchable(false)
    } catch {
      setTorchable(false)
    }
  }

  const fromPhoto = async (file: File) => {
    setNote(t('scanner.reading'))
    try {
      // Show the photo itself, then mark what was read in it
      const picture = await createImageBitmap(file)
      const canvas = photo.current
      const context = canvas?.getContext('2d') ?? null
      if (canvas && context) {
        canvas.width = picture.width
        canvas.height = picture.height
        context.drawImage(picture, 0, 0)
        setShowPhoto(true)
      }
      picture.close()
      const result = await (await getScanner()).scan(file)
      if (context) outline(context, result.barcodes)
      remember(result.barcodes)
      setNote(result.barcodes.length > 0 ? null : t('scanner.noneInPhoto'))
    } catch {
      setNote(t('scanner.noneInPhoto'))
    }
  }

  // The newest code is taken unless another one was picked from the list
  const chosen = found.find(code => code.id === chosenId) ?? found[0] ?? null

  const accept = () => {
    if (!chosen) return
    onScanned({ text: chosen.text, format: chosen.format })
    onClose()
  }

  const cameraButton = 'w-10 h-10 flex items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/60 disabled:opacity-40'

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 sm:p-4"
      onKeyDown={e => { if (e.key === 'Escape') onClose() }}
    >
      <div className="bg-white sm:rounded-xl shadow-xl w-full sm:max-w-lg h-full sm:h-auto sm:max-h-full flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
          <div className="flex items-center gap-2">
            <Camera size={18} />
            <h3 className="font-semibold text-gray-900">{t('scanner.title')}</h3>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100" aria-label={t('general.close')}>
            <X size={20} />
          </button>
        </div>

        {/* Camera picture with the codes outlined */}
        <div className="relative bg-black flex-1 min-h-48 sm:flex-none sm:aspect-[4/3]">
          <video ref={video} className="absolute inset-0 w-full h-full object-cover" playsInline muted autoPlay aria-hidden="true" />
          <canvas ref={overlay} className="absolute inset-0 w-full h-full object-cover pointer-events-none" aria-hidden="true" />

          <canvas ref={photo} className={`absolute inset-0 w-full h-full object-contain bg-black ${showPhoto ? '' : 'hidden'}`} aria-hidden="true" />
          {showPhoto && state === 'ready' && (
            <button onClick={() => { setShowPhoto(false); setNote(null) }} className="absolute top-2 left-2 flex items-center gap-1.5 h-10 px-3 rounded-full bg-black/45 text-white text-sm hover:bg-black/60">
              <Camera size={16} /> {t('scanner.backToCamera')}
            </button>
          )}

          {state === 'ready' && !showPhoto && (
            <div className="absolute top-2 right-2 flex gap-2">
              {torchable && (
                <button onClick={toggleTorch} aria-pressed={torch} aria-label={t('scanner.torch')} title={t('scanner.torch')} className={torch ? `${cameraButton} !bg-amber-400 !text-gray-900` : cameraButton}>
                  <Flashlight size={18} />
                </button>
              )}
              {cameras.length > 1 && (
                <button onClick={switchCamera} aria-label={t('scanner.switchCamera')} title={t('scanner.switchCamera')} className={cameraButton}>
                  <SwitchCamera size={18} />
                </button>
              )}
            </div>
          )}

          {state === 'starting' && (
            <div className="absolute inset-0 flex items-center justify-center gap-2 text-white">
              <Loader2 size={20} className="animate-spin" />
              <span className="text-sm">{t('scanner.starting')}</span>
            </div>
          )}

          {state === 'unavailable' && !showPhoto && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
              <p className="text-sm text-white m-0">{t('scanner.unavailable')}</p>
              <button onClick={() => picker.current?.click()} className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700">
                <ImagePlus size={15} /> {t('scanner.photo')}
              </button>
            </div>
          )}

          {state === 'ready' && !showPhoto && found.length === 0 && (
            <p className="absolute inset-x-3 bottom-3 m-0 text-center text-sm font-medium text-white [text-shadow:0_1px_4px_rgb(0_0_0_/_0.9)] pointer-events-none">
              {t('scanner.hint')}
            </p>
          )}
        </div>

        {/* What was read */}
        <div className="p-4 space-y-3">
          <p className="text-xs text-gray-500 m-0" role="status">
            {note ?? (found.length > 1 ? t('scanner.pickOne', { count: found.length }) : found.length === 1 ? t('scanner.detected') : t('scanner.privacy'))}
          </p>

          {found.length > 0 && (
            <ul className="m-0 p-0 list-none space-y-1.5 max-h-40 overflow-y-auto">
              {found.map(code => {
                const active = code.id === chosen?.id
                return (
                  <li key={code.id}>
                    <button
                      onClick={() => setChosenId(code.id)}
                      aria-pressed={active}
                      className={`w-full flex items-baseline gap-2 px-3 py-2 rounded-lg border text-left ${active ? 'border-green-400 bg-green-50' : 'border-gray-200 hover:bg-gray-50'}`}
                    >
                      <span className={`shrink-0 text-xs font-semibold ${active ? 'text-green-800' : 'text-gray-600'}`}>{code.label}</span>
                      <span className={`min-w-0 truncate text-xs font-mono ${active ? 'text-green-800' : 'text-gray-600'}`}>{code.text}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}

          <div className="flex items-center justify-between gap-2">
            <button onClick={() => picker.current?.click()} className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg border border-gray-300 hover:bg-gray-50">
              <ImagePlus size={16} /> {t('scanner.photo')}
            </button>
            <div className="flex gap-2">
              <button onClick={onClose} className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 hover:bg-gray-50">
                {t('scanner.cancel')}
              </button>
              <button onClick={accept} disabled={!chosen} className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50">
                {t('scanner.accept')}
              </button>
            </div>
          </div>
        </div>

        <input
          ref={picker}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void fromPhoto(file)
          }}
        />
      </div>
    </div>
  )
}
