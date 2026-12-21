import { Usb, Network, Wifi, Bluetooth, CheckCircle2 } from 'lucide-react'
import { PRINTER_MODELS, type PrinterConnection } from '../../lib/printer/models'
import { useTranslation } from '../../hooks/useTranslation'

const ICONS: Record<PrinterConnection, typeof Usb> = { usb: Usb, lan: Network, wifi: Wifi, bluetooth: Bluetooth }

const REPORT_URL = 'https://github.com/Z30-Z30/labelwerk/issues'

/** Every printer Labelwerk can make jobs for, with how it connects and whether it has been tried */
export function SupportedPrinters({ currentId }: { currentId?: string }) {
  const { t } = useTranslation()

  return (
    <details className="rounded-lg border border-gray-200 dark:border-gray-700 text-xs">
      <summary className="cursor-pointer select-none px-3 py-2 font-medium text-gray-700 dark:text-gray-300">
        {t('printers.title')} <span className="font-normal text-gray-400">· {t('printers.count', { count: PRINTER_MODELS.length })}</span>
      </summary>
      <div className="px-3 pb-3 space-y-2">
        <p className="text-gray-500 dark:text-gray-400">{t('printers.intro')}</p>
        <ul className="divide-y divide-gray-100 dark:divide-gray-700 border-y border-gray-100 dark:border-gray-700">
          {PRINTER_MODELS.map(printer => (
            <li
              key={printer.id}
              className={`flex items-center gap-2 py-1.5 px-1 ${printer.id === currentId ? 'bg-blue-50 dark:bg-blue-900/20' : ''}`}
            >
              <div className="min-w-0 flex-1">
                <div className="font-medium text-gray-800 dark:text-gray-200">
                  Brother {printer.name}
                  {printer.tested && (
                    <span className="ml-1.5 inline-flex items-center gap-0.5 text-green-700 dark:text-green-400 font-normal">
                      <CheckCircle2 size={12} /> {t('printers.tested')}
                    </span>
                  )}
                </div>
                <div className="text-gray-400 truncate">
                  {t('printers.upTo', { width: printer.maxWidthMm })}
                  {printer.twoColor && ` · ${t('printers.twoColor')}`}
                  {!printer.hasCutter && ` · ${t('printers.noCutter')}`}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-x-1.5 max-w-[45%] sm:max-w-none shrink-0 text-gray-500 dark:text-gray-400">
                {printer.connections.map((connection) => {
                  const Icon = ICONS[connection]
                  // Bluetooth is listed for completeness; Labelwerk does not print over it
                  const usable = connection !== 'bluetooth'
                  return (
                    <span
                      key={connection}
                      className={`inline-flex items-center gap-0.5 ${usable ? '' : 'opacity-40'}`}
                    >
                      <Icon size={13} aria-hidden className="hidden sm:inline" />
                      <span>{t(`printers.${connection}`)}</span>
                    </span>
                  )
                })}
              </div>
            </li>
          ))}
        </ul>
        <p className="text-gray-500 dark:text-gray-400">{t('printers.howConnected')}</p>
        <p className="text-gray-500 dark:text-gray-400">{t('printers.notSupported')}</p>
        <p className="text-gray-500 dark:text-gray-400">
          {t('printers.report')}{' '}
          <a href={REPORT_URL} target="_blank" rel="noreferrer" className="text-blue-600 dark:text-blue-400 underline">github.com/Z30-Z30/labelwerk</a>
        </p>
      </div>
    </details>
  )
}
