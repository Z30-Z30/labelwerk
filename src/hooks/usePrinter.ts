import { useState, useCallback, useEffect, useRef } from 'react'
import type { PrinterState } from '../types'
import {
  connectPrinter, disconnectPrinter, sendData, requestStatus, waitForPrintResult,
  readAutoPowerOff, writeAutoPowerOff,
  isWebUSBSupported, BROTHER_VENDOR_ID, type PrinterStatusInfo, type PrintResult,
} from '../lib/printer/webusb'
import { findPrinterByProductId, type PrinterModel, type LoadedMedia } from '../lib/printer/labels'
import { logger } from '../lib/logger'

function mediaFromStatus(status: PrinterStatusInfo): LoadedMedia {
  return { widthMm: status.mediaWidthMm, lengthMm: status.mediaLengthMm, type: status.mediaType }
}

function sameMedia(a: LoadedMedia | null, b: LoadedMedia): boolean {
  return a !== null && a.widthMm === b.widthMm && a.lengthMm === b.lengthMm && a.type === b.type
}

interface Options {
  onPrinterDetected?: (model: PrinterModel) => void
  /** Called when the printer reports a different roll than before (also right after connecting) */
  onMediaChanged?: (media: LoadedMedia) => void
}

export function usePrinter({ onPrinterDetected, onMediaChanged }: Options = {}) {
  const [state, setState] = useState<PrinterState>({
    connected: false,
    device: null,
    status: 'idle',
  })
  const [detectedModel, setDetectedModel] = useState<PrinterModel | null>(null)
  // The roll in the printer, as last reported by it
  const [media, setMedia] = useState<LoadedMedia | null>(null)

  const deviceRef = useRef<USBDevice | null>(null)
  // While a label is printing nothing else may be sent to the printer —
  // a status request would cancel the job.
  const busyRef = useRef(false)
  const connectingRef = useRef<Promise<void> | null>(null)
  const statusRequestRef = useRef<Promise<PrinterStatusInfo | null> | null>(null)
  const settingsQueueRef = useRef<Promise<unknown>>(Promise.resolve())
  const mediaRef = useRef<LoadedMedia | null>(null)
  const callbacksRef = useRef({ onPrinterDetected, onMediaChanged })
  useEffect(() => {
    callbacksRef.current = { onPrinterDetected, onMediaChanged }
  })

  const updateMedia = useCallback((next: LoadedMedia | null) => {
    const changed = next !== null && !sameMedia(mediaRef.current, next)
    mediaRef.current = next
    setMedia(next)
    if (changed) callbacksRef.current.onMediaChanged?.(next)
  }, [])

  /** Ask the printer which roll is loaded. Returns null if it cannot be asked right now. */
  const checkStatus = useCallback((): Promise<PrinterStatusInfo | null> => {
    // Several callers at once (window focus, print dialog) share one request
    if (statusRequestRef.current) return statusRequestRef.current
    const device = deviceRef.current
    if (!device || busyRef.current) return Promise.resolve(null)

    busyRef.current = true
    const request = (async () => {
      try {
        const status = await requestStatus(device)
        if (deviceRef.current === device) updateMedia(mediaFromStatus(status))
        return status
      } catch (err) {
        logger.warn('usb', 'Statusabfrage fehlgeschlagen', err)
        return null
      } finally {
        busyRef.current = false
        statusRequestRef.current = null
      }
    })()
    statusRequestRef.current = request
    return request
  }, [updateMedia])

  /**
   * Connect to a printer. With a paired device it connects directly; without
   * one the browser's device chooser is shown (needs a click). `silent`
   * attempts (automatic reconnects) do not report failures to the user.
   */
  const connect = useCallback((pairedDevice?: USBDevice, options?: { silent?: boolean }): Promise<void> => {
    if (connectingRef.current) return connectingRef.current
    const silent = options?.silent ?? false

    const attempt = (async () => {
      if (!isWebUSBSupported()) {
        if (!silent) {
          setState(s => ({
            ...s,
            status: 'error',
            error: 'WebUSB wird von diesem Browser nicht unterstützt. Bitte Chrome oder Edge verwenden.',
          }))
        }
        return
      }
      if (deviceRef.current && (!pairedDevice || pairedDevice === deviceRef.current)) return // already connected

      if (!silent) setState(s => ({ ...s, status: 'connecting', error: undefined }))

      try {
        const device = await connectPrinter(pairedDevice)
        deviceRef.current = device
        setState({ connected: true, device, status: 'idle' })

        // Identify the connected printer model
        const model = findPrinterByProductId(device.productId)
        if (model) {
          setDetectedModel(model)
          callbacksRef.current.onPrinterDetected?.(model)
          logger.info('usb', `Drucker verbunden: ${model.name}`, { productId: device.productId, vendorId: device.vendorId })
        } else {
          logger.info('usb', 'Drucker verbunden (unbekanntes Modell)', { productId: device.productId })
        }
        await checkStatus()
      } catch (err) {
        // Closing the browser's device chooser is not an error
        const cancelled = err instanceof DOMException && err.name === 'NotFoundError'
        if (silent || cancelled) {
          if (!cancelled) logger.debug('usb', 'Automatisches Verbinden nicht möglich', err)
          if (!silent) setState(s => ({ ...s, status: 'idle' }))
          return
        }
        logger.error('usb', 'Verbindung fehlgeschlagen', err)
        setState({
          connected: false,
          device: null,
          status: 'error',
          error: err instanceof Error ? err.message : 'Verbindung fehlgeschlagen',
        })
      }
    })()

    connectingRef.current = attempt
    void attempt.finally(() => { connectingRef.current = null })
    return attempt
  }, [checkStatus])

  // Reconnect to a printer that was paired earlier — on start and whenever it
  // is plugged in — so the chooser is only needed the very first time.
  useEffect(() => {
    if (!isWebUSBSupported()) return

    navigator.usb.getDevices().then(devices => {
      const brother = devices.find(d => d.vendorId === BROTHER_VENDOR_ID)
      if (brother) void connect(brother, { silent: true })
    }).catch(() => {})

    const onConnect = (e: USBConnectionEvent) => {
      if (e.device.vendorId === BROTHER_VENDOR_ID) void connect(e.device, { silent: true })
    }
    const onDisconnect = (e: USBConnectionEvent) => {
      if (e.device.vendorId !== BROTHER_VENDOR_ID) return
      if (deviceRef.current && e.device !== deviceRef.current) return
      deviceRef.current = null
      busyRef.current = false
      setDetectedModel(null)
      updateMedia(null)
      setState({ connected: false, device: null, status: 'idle' })
    }

    // The roll may have been swapped while the window was in the background
    let lastCheck = 0
    const onFocus = () => {
      if (Date.now() - lastCheck < 5000) return
      lastCheck = Date.now()
      void checkStatus()
    }

    navigator.usb.addEventListener('connect', onConnect)
    navigator.usb.addEventListener('disconnect', onDisconnect)
    window.addEventListener('focus', onFocus)
    return () => {
      navigator.usb.removeEventListener('connect', onConnect)
      navigator.usb.removeEventListener('disconnect', onDisconnect)
      window.removeEventListener('focus', onFocus)
    }
  }, [connect, checkStatus, updateMedia])

  const disconnect = useCallback(async () => {
    const device = deviceRef.current
    deviceRef.current = null
    if (device) {
      try {
        await disconnectPrinter(device)
      } catch (err) {
        logger.warn('usb', 'Trennen fehlgeschlagen', err)
      }
    }
    setDetectedModel(null)
    updateMedia(null)
    setState({ connected: false, device: null, status: 'idle' })
  }, [updateMedia])

  /**
   * Print one label and wait until the printer reports it finished or failed.
   * Throws if the data cannot be sent at all.
   */
  const print = useCallback(async (data: Uint8Array, timeoutMs: number): Promise<PrintResult> => {
    const device = deviceRef.current
    if (!device) {
      setState(s => ({ ...s, status: 'error', error: 'Drucker nicht verbunden' }))
      throw new Error('Drucker nicht verbunden')
    }
    if (busyRef.current) throw new Error('Der Drucker ist gerade beschäftigt')

    busyRef.current = true
    setState(s => ({ ...s, status: 'printing', error: undefined }))
    logger.info('print', `Druckauftrag gestartet (${data.length} Bytes)`)
    try {
      await sendData(device, data)
      const result = await waitForPrintResult(device, timeoutMs)
      if (result.outcome === 'error') {
        updateMedia(mediaFromStatus(result.status))
        logger.error('print', 'Drucker meldet Fehler', { fehler: result.status.errorMessages, error1: result.status.error1, error2: result.status.error2 })
      } else if (result.outcome === 'unknown') {
        logger.warn('print', 'Keine Rückmeldung vom Drucker nach dem Druckauftrag')
      } else {
        logger.info('print', 'Etikett gedruckt')
      }
      setState(s => ({ ...s, status: 'idle' }))
      return result
    } catch (err) {
      logger.error('print', 'Druckfehler', err)
      setState(s => ({ ...s, status: 'error', error: err instanceof Error ? err.message : 'Druckfehler' }))
      throw err // let the print dialog show the failure instead of closing silently
    } finally {
      busyRef.current = false
    }
  }, [updateMedia])

  /**
   * The printer's auto power-off time in minutes (0 = never): read it, or
   * with `minutes` store that first. Throws if the printer cannot be asked.
   */
  const autoPowerOff = useCallback((minutes?: number): Promise<number> => {
    const ask = async () => {
      // A status request that is under way finishes first
      await statusRequestRef.current
      const device = deviceRef.current
      if (!device) throw new Error('Drucker nicht verbunden')
      if (busyRef.current) throw new Error('Der Drucker ist gerade beschäftigt')

      busyRef.current = true
      try {
        const stored = minutes === undefined ? await readAutoPowerOff(device) : await writeAutoPowerOff(device, minutes)
        if (minutes !== undefined) logger.info('usb', `Abschaltzeit des Druckers: ${stored === 0 ? 'nie' : `${stored} Minuten`}`)
        return stored
      } finally {
        busyRef.current = false
      }
    }
    // One conversation at a time: a second question waits for the first
    const answer = settingsQueueRef.current.then(ask, ask)
    settingsQueueRef.current = answer.catch(() => {})
    return answer
  }, [])

  return {
    ...state,
    detectedModel,
    media,
    connect,
    disconnect,
    print,
    checkStatus,
    autoPowerOff,
    isSupported: isWebUSBSupported(),
  }
}
