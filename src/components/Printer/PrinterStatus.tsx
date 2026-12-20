import { Usb, Loader2, Monitor, Globe, AlertTriangle } from 'lucide-react'
import { useTranslation } from '../../hooks/useTranslation'

interface Props {
  connected: boolean
  status: string
  error?: string
  detectedModel?: string
  /** The roll in the printer, e.g. "62 mm endlos" */
  mediaText?: string
  printMode: 'webusb' | 'system' | 'network'
  /** Connect directly (WebUSB). Without it the chip opens the settings instead. */
  onConnect?: () => void
  onOpenSettings: () => void
}

const chip = 'flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-colors min-w-0'

/** Shows the printer connection at a glance; one click connects. */
export function PrinterStatus({ connected, status, error, detectedModel, mediaText, printMode, onConnect, onOpenSettings }: Props) {
  const { t } = useTranslation()

  if (status === 'connecting') {
    return (
      <div className={`${chip} bg-blue-50 text-blue-700`}>
        <Loader2 size={14} className="animate-spin" />
        <span>{t('printer.connecting')}</span>
      </div>
    )
  }

  if (status === 'printing') {
    return (
      <div className={`${chip} bg-green-50 text-green-700`}>
        <Loader2 size={14} className="animate-spin" />
        <span>{t('printer.printing')}</span>
      </div>
    )
  }

  if (printMode === 'system') {
    return (
      <button
        onClick={onOpenSettings}
        className={`${chip} bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-300`}
        title={t('printer.modeSystemHint')}
      >
        <Monitor size={14} />
        <span>{t('printer.modeSystem')}</span>
      </button>
    )
  }

  if (printMode === 'network') {
    return (
      <button
        onClick={onOpenSettings}
        className={`${chip} bg-purple-50 text-purple-700 hover:bg-purple-100 dark:bg-purple-900/30 dark:text-purple-400`}
        title={t('printer.modeNetworkHint')}
      >
        <Globe size={14} />
        <span>{t('printer.modeNetwork')}</span>
      </button>
    )
  }

  if (connected) {
    return (
      <button
        onClick={onOpenSettings}
        className={`${chip} bg-green-50 text-green-700 hover:bg-green-100`}
        title={t('printer.connectedHint')}
      >
        <span className="w-2 h-2 rounded-full bg-green-500 shrink-0" />
        <span className="truncate">
          {detectedModel ?? t('printer.genericName')}
          {mediaText && <span className="opacity-75"> · {mediaText}</span>}
        </span>
      </button>
    )
  }

  const connect = onConnect ?? onOpenSettings
  if (status === 'error') {
    return (
      <button onClick={connect} className={`${chip} bg-red-50 text-red-700 hover:bg-red-100`} title={error}>
        <AlertTriangle size={14} className="shrink-0" />
        <span className="truncate max-w-56">{t('printer.connectFailed')}</span>
      </button>
    )
  }

  return (
    <button
      onClick={connect}
      className={`${chip} font-medium border border-blue-300 text-blue-700 bg-blue-50 hover:bg-blue-100`}
      title={onConnect ? t('printer.connectHint') : t('printer.configureInSettings')}
    >
      <Usb size={14} className="shrink-0" />
      <span className="truncate">{t('printer.connectGeneric')}</span>
    </button>
  )
}
