import { useState, useEffect, useCallback } from 'react'
import { Plus, Trash2, Circle } from 'lucide-react'
import { useTranslation } from '../../hooks/useTranslation'
import { findPrinterByProductId, type PrinterModel } from '../../lib/printer/labels'
import { logger } from '../../lib/logger'
import { BROTHER_VENDOR_ID } from '../../lib/printer/webusb'

interface FoundDevice {
  productId: number
  productName: string
  serialNumber: string
  model: PrinterModel | undefined
  device: USBDevice
  connected: boolean
}

async function listPairedPrinters(): Promise<FoundDevice[]> {
  const usbDevices = await navigator.usb.getDevices()
  return usbDevices
    .filter(d => d.vendorId === BROTHER_VENDOR_ID)
    .map(d => ({
      productId: d.productId,
      productName: d.productName ?? `Brother (0x${d.productId.toString(16)})`,
      serialNumber: d.serialNumber ?? '',
      model: findPrinterByProductId(d.productId),
      device: d,
      connected: d.opened ?? false,
    }))
}

interface Props {
  onSelect: (device: USBDevice, model?: PrinterModel) => void
  isSupported: boolean
  activeDevice?: USBDevice | null
}

export function UsbDeviceScanner({ onSelect, isSupported, activeDevice }: Props) {
  const { t } = useTranslation()
  const [devices, setDevices] = useState<FoundDevice[]>([])
  const [loaded, setLoaded] = useState(false)

  const scanDevices = useCallback(async () => {
    if (!isSupported) return
    try {
      const brothers = await listPairedPrinters()
      setDevices(brothers)
      setLoaded(true)
      logger.debug('usb', `${brothers.length} gekoppelte Brother-Drucker gefunden`)
    } catch (err) {
      logger.error('usb', 'USB-Scan fehlgeschlagen', err)
    }
  }, [isSupported])

  // Auto-scan on mount + re-scan when activeDevice changes
  useEffect(() => {
    const timer = setTimeout(scanDevices, 0)
    return () => clearTimeout(timer)
  }, [scanDevices, activeDevice])

  const pairNewDevice = async () => {
    if (!isSupported) return
    try {
      const device = await navigator.usb.requestDevice({
        filters: [{ vendorId: BROTHER_VENDOR_ID }],
      })
      const model = findPrinterByProductId(device.productId)
      logger.info('usb', `Neues Gerät gekoppelt: ${device.productName ?? 'Brother'}`)
      onSelect(device, model)
      // Re-scan to update list
      setTimeout(scanDevices, 500)
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotFoundError') return
      logger.warn('usb', 'Gerätekopplung abgebrochen', err)
    }
  }

  const forgetDevice = async (dev: FoundDevice) => {
    try {
      await dev.device.forget()
      logger.info('usb', `Drucker vergessen: ${dev.model?.name ?? dev.productName}`)
      setDevices(prev => prev.filter(d => d !== dev))
    } catch (err) {
      logger.warn('usb', 'Drucker vergessen fehlgeschlagen', err)
    }
  }

  if (!isSupported) {
    return <p className="text-xs text-yellow-600">⚠ {t('printer.webusb.unsupported')} {t('printer.webusb.hint')}</p>
  }

  return (
    <div className="space-y-3">
      {/* Device list */}
      {devices.length > 0 && (
        <div className="border border-gray-200 dark:border-gray-600 rounded-lg overflow-hidden">
          {devices.map((dev, i) => {
            const isActive = activeDevice && activeDevice.productId === dev.productId
            return (
              <div
                key={`${dev.productId}-${dev.serialNumber}-${i}`}
                className={`flex items-center gap-3 px-3 py-2.5 border-b last:border-b-0 border-gray-100 dark:border-gray-700 ${
                  isActive ? 'bg-green-50 dark:bg-green-900/20' : ''
                }`}
              >
                {/* Status dot */}
                <div className="shrink-0" title={dev.connected ? 'Verbunden' : 'Nicht verbunden'}>
                  <Circle size={10} className={dev.connected ? 'text-green-500 fill-green-500' : 'text-gray-300 fill-gray-300 dark:text-gray-600 dark:fill-gray-600'} />
                </div>

                {/* Click to select */}
                <button
                  onClick={() => onSelect(dev.device, dev.model)}
                  className="flex-1 min-w-0 text-left"
                >
                  <div className="text-sm font-medium truncate">
                    {dev.model?.name ?? dev.productName}
                    {isActive && <span className="ml-1.5 text-green-600 text-xs">✓ aktiv</span>}
                  </div>
                  <div className="text-xs text-gray-400 truncate">
                    {dev.model ? `max ${dev.model.maxWidthMm}mm` : `PID: 0x${dev.productId.toString(16)}`}
                    {dev.serialNumber ? ` · SN: ${dev.serialNumber}` : ''}
                    {dev.connected ? '' : ' · getrennt'}
                  </div>
                </button>

                {/* Delete */}
                <button
                  onClick={() => forgetDevice(dev)}
                  className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-900/20 text-gray-300 hover:text-red-500 shrink-0"
                  title="Drucker vergessen"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            )
          })}
        </div>
      )}

      {loaded && devices.length === 0 && (
        <p className="text-xs text-gray-400">{t('printer.noUsbDevices')}</p>
      )}

      {/* Single button to add a new printer */}
      <button
        onClick={pairNewDevice}
        className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 w-full justify-center"
      >
        <Plus size={16} />
        {devices.length > 0 ? t('printer.scanUsbNew') : t('printer.connectGeneric')}
      </button>
    </div>
  )
}
