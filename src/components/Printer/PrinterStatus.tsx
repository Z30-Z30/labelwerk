import { Usb, Unplug, Loader2, Monitor, Globe } from 'lucide-react'
import { useTranslation } from '../../hooks/useTranslation'

interface Props {
  connected: boolean
  status: string
  error?: string
  isSupported: boolean
  detectedModel?: string
  printMode: 'webusb' | 'system' | 'network'
  onClick: () => void
}

export function PrinterStatus({ connected, status, error, isSupported, detectedModel, printMode, onClick }: Props) {
  const { t } = useTranslation()

  if (status === 'connecting') {
    return (
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-xs">
        <Loader2 size={14} className="animate-spin" />
        <span>{t('printer.connecting')}</span>
      </div>
    )
  }

  if (status === 'printing') {
    return (
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-green-50 text-green-700 text-xs">
        <Loader2 size={14} className="animate-spin" />
        <span>{t('printer.printing')}</span>
      </div>
    )
  }

  // Clickable status indicator — opens settings
  if (printMode === 'system') {
    return (
      <button
        onClick={onClick}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gray-100 text-gray-700 text-xs hover:bg-gray-200 transition-colors dark:bg-gray-700 dark:text-gray-300"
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
        onClick={onClick}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-purple-50 text-purple-700 text-xs hover:bg-purple-100 transition-colors dark:bg-purple-900/30 dark:text-purple-400"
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
        onClick={onClick}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-green-50 text-green-700 text-xs hover:bg-green-100 transition-colors"
        title={t('app.settings')}
      >
        <Usb size={14} />
        <span>{t('printer.connected', { model: detectedModel ?? 'Drucker' })}</span>
      </button>
    )
  }

  return (
    <button
      onClick={onClick}
      className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-yellow-50 text-yellow-700 text-xs hover:bg-yellow-100 transition-colors"
      title={t('printer.configureInSettings')}
    >
      <Unplug size={14} />
      <span>{t('printer.disconnected')}</span>
    </button>
  )
}
