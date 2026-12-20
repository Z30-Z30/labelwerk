import { useState, useCallback, useEffect } from 'react'
import type { PrinterState } from '../types'
import { connectPrinter, disconnectPrinter, sendData, isWebUSBSupported } from '../lib/printer/webusb'
import { PRINTER_MODELS, findPrinterByProductId, type PrinterModel } from '../lib/printer/labels'
import { logger } from '../lib/logger'

const BROTHER_VENDOR_ID = 0x04f9

export function usePrinter(onPrinterDetected?: (model: PrinterModel) => void) {
  const [state, setState] = useState<PrinterState>({
    connected: false,
    device: null,
    status: 'idle',
  })
  const [detectedModel, setDetectedModel] = useState<PrinterModel | null>(null)

  // Auto-detect: check already-paired USB devices on mount
  useEffect(() => {
    if (!isWebUSBSupported()) return

    navigator.usb.getDevices().then(devices => {
      const brother = devices.find(d => d.vendorId === BROTHER_VENDOR_ID)
      if (brother) {
        const model = findPrinterByProductId(brother.productId)
        if (model) {
          setDetectedModel(model)
          onPrinterDetected?.(model)
        }
      }
    }).catch(() => {})

    // Listen for USB connect/disconnect events
    const onConnect = (e: USBConnectionEvent) => {
      if (e.device.vendorId === BROTHER_VENDOR_ID) {
        const model = findPrinterByProductId(e.device.productId)
        if (model) {
          setDetectedModel(model)
          onPrinterDetected?.(model)
        }
      }
    }
    const onDisconnect = (e: USBConnectionEvent) => {
      if (e.device.vendorId === BROTHER_VENDOR_ID) {
        setDetectedModel(null)
        setState({ connected: false, device: null, status: 'idle' })
      }
    }

    navigator.usb.addEventListener('connect', onConnect)
    navigator.usb.addEventListener('disconnect', onDisconnect)
    return () => {
      navigator.usb.removeEventListener('connect', onConnect)
      navigator.usb.removeEventListener('disconnect', onDisconnect)
    }
  }, [onPrinterDetected])

  const connect = useCallback(async () => {
    if (!isWebUSBSupported()) {
      setState(s => ({
        ...s,
        status: 'error',
        error: 'WebUSB wird von diesem Browser nicht unterstützt. Bitte Chrome oder Edge verwenden.',
      }))
      return
    }

    setState(s => ({ ...s, status: 'connecting' }))

    try {
      const device = await connectPrinter()
      setState({ connected: true, device, status: 'idle' })

      // Identify the connected printer model
      const model = findPrinterByProductId(device.productId)
      if (model) {
        setDetectedModel(model)
        onPrinterDetected?.(model)
        logger.info('usb', `Drucker verbunden: ${model.name}`, { productId: device.productId, vendorId: device.vendorId })
      } else {
        logger.info('usb', 'Drucker verbunden (unbekanntes Modell)', { productId: device.productId })
      }
    } catch (err) {
      logger.error('usb', 'Verbindung fehlgeschlagen', err)
      setState({
        connected: false,
        device: null,
        status: 'error',
        error: err instanceof Error ? err.message : 'Verbindung fehlgeschlagen',
      })
    }
  }, [onPrinterDetected])

  const disconnect = useCallback(async () => {
    if (state.device) {
      try { await disconnectPrinter(state.device) } catch {}
    }
    setState({ connected: false, device: null, status: 'idle' })
  }, [state.device])

  const print = useCallback(
    async (data: Uint8Array) => {
      if (!state.device || !state.connected) {
        setState(s => ({ ...s, status: 'error', error: 'Drucker nicht verbunden' }))
        return
      }
      setState(s => ({ ...s, status: 'printing' }))
      logger.info('print', `Druckauftrag gestartet (${data.length} Bytes)`)
      try {
        await sendData(state.device, data)
        logger.info('print', 'Druckauftrag erfolgreich gesendet')
        setState(s => ({ ...s, status: 'idle' }))
      } catch (err) {
        logger.error('print', 'Druckfehler', err)
        setState(s => ({ ...s, status: 'error', error: err instanceof Error ? err.message : 'Druckfehler' }))
      }
    },
    [state.device, state.connected],
  )

  return {
    ...state,
    detectedModel,
    connect,
    disconnect,
    print,
    isSupported: isWebUSBSupported(),
  }
}
