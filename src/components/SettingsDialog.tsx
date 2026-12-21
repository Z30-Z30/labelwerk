import { useState, useRef, useEffect } from 'react'
import { X, Settings, Info, Usb, Network } from 'lucide-react'
import { PRINTER_MODELS, type PrinterModel } from '../lib/printer/labels'
import {
  getNetworkUrl, setNetworkUrl, getUsbPath, setUsbPath, testConnection, discoverDevices, readPrinterSettings, writePrinterSettings,
  checkPrinter, isNetworkPrinter, networkPrinterPath, type DiscoveredDevice, type PrinterOwnSettings,
} from '../lib/printer/networkPrint'
import { AUTO_POWER_OFF_MINUTES } from '../lib/printer/webusb'
import { UsbDeviceScanner } from './Printer/UsbDeviceScanner'
import { SupportedPrinters } from './Printer/SupportedPrinters'
import { LogViewer } from './LogViewer'
import { LOCALE_NAMES, setLocale as setI18nLocale, getLocale, type Locale } from '../lib/i18n'
import { Logo } from './Logo'
import { useTranslation } from '../hooks/useTranslation'
import { DEFAULT_SETTINGS, saveSettings, type AppSettings } from '../lib/settings'

const FONTS = ['Arial', 'Helvetica', 'Courier New', 'Georgia', 'Times New Roman', 'Verdana', 'Trebuchet MS', 'Impact', 'Comic Sans MS']
const LANGUAGES = Object.entries(LOCALE_NAMES).map(([id, label]) => ({ id, label }))

// Mounted only while open, so unsaved edits are discarded on cancel.
interface Props {
  onClose: () => void
  settings: AppSettings
  onSettingsChange: (settings: AppSettings) => void
  printer: PrinterModel
  onPrinterChange: (printer: PrinterModel) => void
  dark: boolean
  darkPreference: 'light' | 'dark' | 'system'
  onDarkPreferenceChange: (pref: 'light' | 'dark' | 'system') => void
  printMode: 'webusb' | 'system' | 'network'
  onPrintModeChange: (mode: 'webusb' | 'system' | 'network') => void
  printerConnected: boolean
  onPrinterConnect: (device?: USBDevice) => void
  isWebUsbSupported: boolean
  printerDevice: USBDevice | null
  /** Direct USB: read the printer's auto power-off time, or with `minutes` store it first */
  printerAutoPowerOff: (minutes?: number) => Promise<number>
}

export function SettingsDialog({ onClose, settings, onSettingsChange, printer, onPrinterChange, dark, darkPreference, onDarkPreferenceChange, printMode, onPrintModeChange, printerConnected, onPrinterConnect, isWebUsbSupported, printerDevice, printerAutoPowerOff }: Props) {
  const { t } = useTranslation()
  const [local, setLocal] = useState<AppSettings>(settings)
  const [tab, setTab] = useState<'general' | 'printer' | 'editor' | 'print' | 'log' | 'about'>('general')
  const importRef = useRef<HTMLInputElement>(null)

  const update = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setLocal(s => ({ ...s, [key]: value }))
  }

  const handleSave = () => {
    onSettingsChange(local)
    saveSettings(local)
    onClose()
  }

  const handleReset = () => {
    setLocal(DEFAULT_SETTINGS)
  }

  const tabBtn = (id: typeof tab, label: string) => (
    <button
      onClick={() => setTab(id)}
      className={`shrink-0 whitespace-nowrap px-3 sm:px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
        tab === id
          ? 'border-blue-500 text-blue-600 dark:text-blue-400'
          : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
      }`}
    >
      {label}
    </button>
  )

  const label = 'text-sm font-medium text-gray-700 dark:text-gray-300'
  const hint = 'text-xs text-gray-400 mt-0.5'
  const input = 'w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700'
  const toggle = 'relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-2 sm:p-4">
      <div className={`bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-h-[94dvh] sm:max-h-[85dvh] flex flex-col ${tab === 'log' ? 'max-w-4xl' : 'max-w-2xl'}`}>
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-200 dark:border-gray-700 shrink-0">
          <div className="flex items-center gap-2">
            <Settings size={20} />
            <h2 className="text-lg font-semibold">{t('settings.title')}</h2>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700">
            <X size={20} />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-200 dark:border-gray-700 px-1 sm:px-6 shrink-0 overflow-x-auto overflow-y-hidden [scrollbar-width:none]">
          {tabBtn('general', t('settings.general'))}
          {tabBtn('printer', t('label.printer').replace(':', ''))}
          {tabBtn('editor', t('settings.editor'))}
          {tabBtn('print', t('settings.print'))}
          {tabBtn('log', t('settings.log'))}
          {tabBtn('about', t('settings.about'))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">

          {/* General */}
          {tab === 'general' && (
            <>
              <div className="space-y-2">
                <label className={label}>{t('settings.appearance')}</label>
                <div className="flex gap-2">
                  {([
                    { id: 'light' as const, lbl: t('settings.light'), icon: '☀️' },
                    { id: 'dark' as const, lbl: t('settings.dark'), icon: '🌙' },
                    { id: 'system' as const, lbl: t('settings.system'), icon: '💻' },
                  ]).map(opt => (
                    <button
                      key={opt.id}
                      onClick={() => onDarkPreferenceChange(opt.id)}
                      className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-sm font-medium transition-colors ${
                        darkPreference === opt.id
                          ? 'bg-blue-100 border-blue-300 text-blue-700 dark:bg-blue-900/30 dark:border-blue-500 dark:text-blue-400'
                          : 'border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'
                      }`}
                    >
                      <span>{opt.icon}</span>
                      <span>{opt.lbl}</span>
                    </button>
                  ))}
                </div>
                <p className={hint}>
                  {darkPreference === 'system'
                    ? t('settings.followsBrowser', { mode: dark ? t('settings.dark') : t('settings.light') })
                    : darkPreference === 'dark' ? t('settings.alwaysDark') : t('settings.alwaysLight')}
                </p>
              </div>

              <div className="space-y-1">
                <label className={label}>{t('settings.language')}</label>
                <select
                  value={getLocale()}
                  onChange={e => {
                    setI18nLocale(e.target.value as Locale)
                    update('language', e.target.value)
                  }}
                  className={input}
                >
                  {LANGUAGES.map(l => <option key={l.id} value={l.id}>{l.label}</option>)}
                </select>
                <p className={hint}>{t('settings.languageHint')}</p>
              </div>

              <div className="space-y-1">
                <label className={label}>{t('settings.autoSave')}</label>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600 dark:text-gray-400">{t('settings.autoSaveDesc')}</span>
                  <button
                    onClick={() => update('autoSave', !local.autoSave)}
                    className={`${toggle} ${local.autoSave ? 'bg-blue-600' : 'bg-gray-300'}`}
                  >
                    <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${local.autoSave ? 'translate-x-4.5' : 'translate-x-0.5'}`} />
                  </button>
                </div>
                {local.autoSave && (
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-xs text-gray-500">{t('settings.autoSaveInterval')}</span>
                    <input type="number" min={5} max={300} value={local.autoSaveInterval} onChange={e => update('autoSaveInterval', Number(e.target.value))} className="w-16 border border-gray-300 dark:border-gray-600 rounded px-2 py-1 text-xs bg-white dark:bg-gray-700" />
                    <span className="text-xs text-gray-500">{t('settings.seconds')}</span>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label className={label}>{t('settings.history')}</label>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-gray-600 dark:text-gray-400">{t('settings.undoSteps')}</span>
                  <input type="number" min={10} max={200} value={local.undoSteps} onChange={e => update('undoSteps', Number(e.target.value))} className="w-16 border border-gray-300 dark:border-gray-600 rounded px-2 py-1 text-xs bg-white dark:bg-gray-700" />
                </div>
              </div>

            </>
          )}

          {/* Printer Tab */}
          {tab === 'printer' && (
            <>
              <div className="space-y-3">
                <label className={label}>{t('label.printer')}</label>

                {/* Print mode selection */}
                <div className="space-y-1">
                  <span className="text-xs text-gray-500">{t('printer.mode')}</span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => onPrintModeChange('webusb')}
                      className={`flex-1 px-3 py-2 rounded-lg border text-xs font-medium text-center transition-colors ${
                        printMode === 'webusb'
                          ? 'bg-blue-100 border-blue-300 text-blue-700 dark:bg-blue-900/30 dark:border-blue-500 dark:text-blue-400'
                          : 'border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700'
                      }`}
                    >
                      🔌 {t('printer.modeWebusb')}
                    </button>
                    <button
                      onClick={() => onPrintModeChange('system')}
                      className={`flex-1 px-3 py-2 rounded-lg border text-xs font-medium text-center transition-colors ${
                        printMode === 'system'
                          ? 'bg-blue-100 border-blue-300 text-blue-700 dark:bg-blue-900/30 dark:border-blue-500 dark:text-blue-400'
                          : 'border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700'
                      }`}
                    >
                      🖥️ {t('printer.modeSystem')}
                    </button>
                    <button
                      onClick={() => onPrintModeChange('network')}
                      className={`flex-1 px-3 py-2 rounded-lg border text-xs font-medium text-center transition-colors ${
                        printMode === 'network'
                          ? 'bg-blue-100 border-blue-300 text-blue-700 dark:bg-blue-900/30 dark:border-blue-500 dark:text-blue-400'
                          : 'border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700'
                      }`}
                    >
                      🌐 {t('printer.modeNetwork')}
                    </button>
                  </div>
                  <p className={hint}>
                    {printMode === 'webusb' ? t('printer.modeWebusbHint') : printMode === 'system' ? t('printer.modeSystemHint') : t('printer.modeNetworkHint')}
                  </p>
                </div>

                {/* WebUSB: Single unified scanner */}
                {printMode === 'webusb' && (
                  <div className="space-y-3 pt-2 border-t border-gray-100 dark:border-gray-700">
                    <UsbDeviceScanner
                      isSupported={isWebUsbSupported}
                      activeDevice={printerConnected ? printerDevice : null}
                      onSelect={(device, model) => {
                        if (model) onPrinterChange(model)
                        // Connect to the chosen device directly — no second chooser
                        onPrinterConnect(device)
                      }}
                    />
                    {printerConnected && printerDevice && (
                      <AutoPowerOff key={printerDevice.serialNumber ?? printerDevice.productId} direct={printerAutoPowerOff} />
                    )}
                  </div>
                )}

                {/* System mode: hint */}
                {printMode === 'system' && (
                  <div className="pt-2 border-t border-gray-100 dark:border-gray-700">
                    <p className="text-xs text-gray-500">ℹ️ {t('printer.driverRequired')}</p>
                    <select
                      value={printer.id}
                      onChange={e => { const p = PRINTER_MODELS.find(m => m.id === e.target.value); if (p) onPrinterChange(p) }}
                      className="w-full border border-gray-300 dark:border-gray-600 rounded px-2 py-1.5 text-xs bg-white dark:bg-gray-700 mt-2"
                    >
                      {PRINTER_MODELS.map(p => (
                        <option key={p.id} value={p.id}>{p.name} (max {p.maxWidthMm}mm)</option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Network mode: Server URL + USB path */}
                {printMode === 'network' && (
                  <NetworkSettings printer={printer} onPrinterChange={onPrinterChange} />
                )}

                <SupportedPrinters currentId={printer.id} />
              </div>
            </>
          )}

          {/* Editor */}
          {tab === 'editor' && (
            <>
              <div className="space-y-1">
                <label className={label}>{t('settings.defaultFont')}</label>
                <select value={local.defaultFontFamily} onChange={e => update('defaultFontFamily', e.target.value)} className={input}>
                  {FONTS.map(f => <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>)}
                </select>
              </div>

              <div className="space-y-1">
                <label className={label}>{t('settings.defaultFontSize')}</label>
                <input type="number" min={6} max={120} value={local.defaultFontSize} onChange={e => update('defaultFontSize', Number(e.target.value))} className={input} />
              </div>

              <div className="space-y-1">
                <label className={label}>{t('settings.showRulers')}</label>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600 dark:text-gray-400">{t('settings.showRulersDesc')}</span>
                  <button
                    onClick={() => update('showRulers', !local.showRulers)}
                    className={`${toggle} ${local.showRulers ? 'bg-blue-600' : 'bg-gray-300'}`}
                  >
                    <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${local.showRulers ? 'translate-x-4.5' : 'translate-x-0.5'}`} />
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className={label}>{t('settings.snapToObjects')}</label>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600 dark:text-gray-400">{t('settings.snapToObjectsDesc')}</span>
                  <button
                    onClick={() => update('snapToObjects', !local.snapToObjects)}
                    className={`${toggle} ${local.snapToObjects ? 'bg-blue-600' : 'bg-gray-300'}`}
                  >
                    <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${local.snapToObjects ? 'translate-x-4.5' : 'translate-x-0.5'}`} />
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className={label}>{t('settings.defaultGridSize')}</label>
                <div className="flex items-center gap-2">
                  <input type="number" min={5} max={100} value={local.gridSize} onChange={e => update('gridSize', Number(e.target.value))} className="w-20 border border-gray-300 dark:border-gray-600 rounded px-2 py-1 text-sm bg-white dark:bg-gray-700" />
                  <span className="text-sm text-gray-500">{t('settings.pixels')}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className={label}>{t('settings.defaultBarColor')}</label>
                  <div className="flex items-center gap-2">
                    <input type="color" value={local.defaultBarColor} onChange={e => update('defaultBarColor', e.target.value)} className="w-8 h-8 cursor-pointer rounded border-0 p-0" />
                    <span className="text-xs font-mono text-gray-500">{local.defaultBarColor}</span>
                  </div>
                </div>
                <div className="space-y-1">
                  <label className={label}>{t('settings.defaultBgColor')}</label>
                  <div className="flex items-center gap-2">
                    <input type="color" value={local.defaultBgColor} onChange={e => update('defaultBgColor', e.target.value)} className="w-8 h-8 cursor-pointer rounded border-0 p-0" />
                    <span className="text-xs font-mono text-gray-500">{local.defaultBgColor}</span>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Print */}
          {tab === 'print' && (
            <>
              <div className="space-y-1">
                <label className={label}>{t('settings.defaultCopies')}</label>
                <input type="number" min={1} max={99} value={local.printCopies} onChange={e => update('printCopies', Number(e.target.value))} className={input} />
              </div>

              <div className="space-y-1">
                <label className={label}>{t('settings.printMargin')}</label>
                <div className="flex items-center gap-2">
                  <input type="number" min={0} max={20} value={local.printMargin} onChange={e => update('printMargin', Number(e.target.value))} className="w-20 border border-gray-300 dark:border-gray-600 rounded px-2 py-1 text-sm bg-white dark:bg-gray-700" />
                  <span className="text-sm text-gray-500">mm</span>
                </div>
                <p className={hint}>{t('settings.printMarginHint')}</p>
              </div>

              <div className="space-y-1">
                <label className={label}>{t('settings.highQuality')}</label>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600 dark:text-gray-400">{t('settings.highQualityDesc')}</span>
                  <button
                    onClick={() => update('highQualityPrint', !local.highQualityPrint)}
                    className={`${toggle} ${local.highQualityPrint ? 'bg-blue-600' : 'bg-gray-300'}`}
                  >
                    <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${local.highQualityPrint ? 'translate-x-4.5' : 'translate-x-0.5'}`} />
                  </button>
                </div>
                <p className={hint}>{t('settings.highQualityHint')}</p>
              </div>

              <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg text-sm text-blue-700 dark:text-blue-300">
                {t('settings.printTip')}
              </div>
            </>
          )}

          {/* About */}
          {tab === 'log' && (
            <div className="h-96">
              <LogViewer />
            </div>
          )}

          {tab === 'about' && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <Logo size={48} className="shrink-0" />
                <div>
                  <h3 className="font-semibold text-lg">Labelwerk</h3>
                  <p className="text-sm text-gray-500">{t('settings.aboutVersion', { version: __APP_VERSION__ })}</p>
                </div>
              </div>

              <p className="text-sm text-gray-600 dark:text-gray-400">
                {t('settings.aboutDesc')}
              </p>

              <div className="space-y-2 text-sm">
                <div className="flex items-start gap-2">
                  <Info size={14} className="mt-0.5 text-gray-400 shrink-0" />
                  <span className="text-gray-600 dark:text-gray-400">{t('settings.aboutAllModels')}</span>
                </div>
                <div className="flex items-start gap-2">
                  <Info size={14} className="mt-0.5 text-gray-400 shrink-0" />
                  <span className="text-gray-600 dark:text-gray-400">{t('settings.aboutChrome')}</span>
                </div>
                <div className="flex items-start gap-2">
                  <Info size={14} className="mt-0.5 text-gray-400 shrink-0" />
                  <span className="text-gray-600 dark:text-gray-400">{t('settings.aboutMobile')}</span>
                </div>
                <div className="flex items-start gap-2">
                  <Info size={14} className="mt-0.5 text-gray-400 shrink-0" />
                  <span className="text-gray-600 dark:text-gray-400">{t('settings.aboutLocal')}</span>
                </div>
              </div>

              <div className="pt-3 border-t border-gray-200 dark:border-gray-700">
                <h4 className="font-medium text-sm mb-2">{t('settings.shortcuts')}</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs">
                  {[
                    ['Ctrl+Z', 'Rückgängig'],
                    ['Ctrl+Y', 'Wiederherstellen'],
                    ['Ctrl+C', 'Kopieren'],
                    ['Ctrl+V', 'Einfügen'],
                    ['Ctrl+X', 'Ausschneiden'],
                    ['Ctrl+D', 'Duplizieren'],
                    ['Ctrl+A', 'Alles auswählen'],
                    ['Delete', 'Löschen'],
                    ['Pfeiltasten', 'Verschieben (1px)'],
                    ['Shift+Pfeiltasten', 'Verschieben (10px)'],
                    ['Escape', 'Auswahl aufheben'],
                    ['Ctrl+Scroll', 'Zoom'],
                  ].map(([key, desc]) => (
                    <div key={key} className="flex justify-between gap-2 py-0.5">
                      <kbd className="px-1.5 py-0.5 bg-gray-100 dark:bg-gray-700 rounded text-xs font-mono">{key}</kbd>
                      <span className="text-gray-500">{desc}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-gray-200 dark:border-gray-700">
                <h4 className="font-medium text-sm mb-2">{t('settings.storage')}</h4>
                <button
                  onClick={() => {
                    if (confirm(t('settings.clearConfirm'))) {
                      localStorage.clear()
                      alert(t('settings.clearDone'))
                      location.reload()
                    }
                  }}
                  className="px-3 py-1.5 text-sm font-medium rounded-lg border border-red-300 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                >
                  {t('settings.clearAll')}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        {tab !== 'about' && (
          <div className="flex flex-wrap justify-between gap-2 px-3 sm:px-6 py-3 sm:py-4 border-t border-gray-200 dark:border-gray-700 shrink-0">
            <div className="flex flex-wrap gap-2">
              <button onClick={handleReset} className="px-3 py-2 text-sm font-medium rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700">
                {t('settings.reset')}
              </button>
              <button
                onClick={() => {
                  const json = JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), settings: local, printer: printer.id }, null, 2)
                  const blob = new Blob([json], { type: 'application/json' })
                  const url = URL.createObjectURL(blob)
                  const a = document.createElement('a')
                  a.href = url
                  a.download = `labelwerk-settings-${new Date().toISOString().slice(0, 10)}.json`
                  a.click()
                  URL.revokeObjectURL(url)
                }}
                className="px-3 py-2 text-sm font-medium rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700"
                title={t('settings.export')}
              >
                {t('settings.export')}
              </button>
              <button
                onClick={() => importRef.current?.click()}
                className="px-3 py-2 text-sm font-medium rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700"
                title={t('settings.import')}
              >
                {t('settings.import')}
              </button>
            </div>
            <div className="flex gap-2 sm:gap-3 ml-auto">
              <button onClick={onClose} className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700">
                {t('settings.cancel')}
              </button>
              <button onClick={handleSave} className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700">
                {t('settings.save')}
              </button>
            </div>
          </div>
        )}

        <input
          ref={importRef}
          type="file"
          accept=".json"
          className="hidden"
          onChange={e => {
            const file = e.target.files?.[0]
            if (!file) return
            const reader = new FileReader()
            reader.onload = ev => {
              try {
                const data = JSON.parse(ev.target?.result as string)
                const imported = data.settings ?? data
                setLocal({ ...DEFAULT_SETTINGS, ...imported })
                if (data.printer) {
                  const p = PRINTER_MODELS.find(m => m.id === data.printer)
                  if (p) onPrinterChange(p)
                }
                alert(t('settings.settingsImported'))
              } catch {
                alert(t('settings.importFailed'))
              }
            }
            reader.readAsText(file)
            e.target.value = ''
          }}
        />
      </div>
    </div>
  )
}

type AutoOffState =
  | { status: 'reading' }
  | { status: 'ready'; stored: number; choices: number[] }
  | { status: 'failed'; message: string }

/**
 * When the printer switches itself off: a setting the printer itself keeps.
 * With `direct` it is read and stored over the browser's own USB connection,
 * otherwise through the server.
 */
function AutoPowerOff({ direct }: { direct?: (minutes?: number) => Promise<number> }) {
  const { t } = useTranslation()
  const [state, setState] = useState<AutoOffState>({ status: 'reading' })
  const [attempt, setAttempt] = useState(0)
  const [chosen, setChosen] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    let cancelled = false
    const reading: Promise<PrinterOwnSettings> = direct
      ? direct().then(autoPowerOff => ({ autoPowerOff, autoPowerOffChoices: AUTO_POWER_OFF_MINUTES }))
      : readPrinterSettings()
    reading
      .then((settings) => { if (!cancelled) setState({ status: 'ready', stored: settings.autoPowerOff, choices: settings.autoPowerOffChoices }) })
      .catch((error: unknown) => { if (!cancelled) setState({ status: 'failed', message: error instanceof Error ? error.message : String(error) }) })
    return () => { cancelled = true }
  }, [attempt, direct])

  const retry = () => { setState({ status: 'reading' }); setAttempt(n => n + 1) }

  const save = async () => {
    if (state.status !== 'ready' || chosen === null) return
    setSaving(true)
    try {
      const settings = direct
        ? { autoPowerOff: await direct(chosen), autoPowerOffChoices: AUTO_POWER_OFF_MINUTES }
        : await writePrinterSettings(chosen)
      setState({ status: 'ready', stored: settings.autoPowerOff, choices: settings.autoPowerOffChoices })
      setChosen(null)
      setSaved(true)
    } catch (error) {
      setState({ status: 'failed', message: error instanceof Error ? error.message : String(error) })
    } finally {
      setSaving(false)
    }
  }

  const label = (minutes: number) => (minutes === 0 ? t('printer.autoOffNever') : t('printer.autoOffMinutes', { count: minutes }))

  return (
    <div className="space-y-1">
      <span className="text-xs text-gray-500">{t('printer.autoOff')}</span>
      {state.status === 'reading' && <p className="text-xs text-gray-400" role="status">{t('printer.autoOffReading')}</p>}
      {state.status === 'failed' && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-red-500" role="alert">{state.message}</span>
          <button onClick={retry} className="px-2 py-1 text-xs font-medium rounded border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700">
            {t('printer.autoOffRetry')}
          </button>
        </div>
      )}
      {state.status === 'ready' && (
        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={chosen ?? state.stored}
            onChange={e => { setChosen(Number(e.target.value) === state.stored ? null : Number(e.target.value)); setSaved(false) }}
            disabled={saving}
            aria-label={t('printer.autoOff')}
            className="flex-1 min-w-0 border border-gray-300 dark:border-gray-600 rounded px-2 py-1.5 text-xs bg-white dark:bg-gray-700"
          >
            {[...new Set([...state.choices, state.stored])].sort((a, b) => a - b).map(minutes => (
              <option key={minutes} value={minutes}>{label(minutes)}</option>
            ))}
          </select>
          <button
            onClick={save}
            disabled={chosen === null || saving}
            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? '...' : t('printer.autoOffSave')}
          </button>
          {saved && <span className="text-xs font-medium text-green-600" role="status">✓ {t('printer.autoOffSaved')}</span>}
        </div>
      )}
      <p className="text-xs text-gray-400">{t('printer.autoOffHint')}</p>
    </div>
  )
}

// Printing through the server: which server, and which of its printers
function NetworkSettings({ printer, onPrinterChange }: { printer: PrinterModel; onPrinterChange: (p: PrinterModel) => void }) {
  const { t } = useTranslation()
  const [url, setUrl] = useState(getNetworkUrl())
  const [path, setPath] = useState(getUsbPath())
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)
  const [testing, setTesting] = useState(false)
  const [devices, setDevices] = useState<DiscoveredDevice[]>([])
  const [searching, setSearching] = useState(true)
  const [searched, setSearched] = useState(false)
  const [address, setAddress] = useState(() => (isNetworkPrinter(getUsbPath()) ? getUsbPath().replace(/^tcp:\/\//i, '') : ''))
  const [check, setCheck] = useState<{ ok: boolean; message: string } | null>(null)
  const [checking, setChecking] = useState(false)

  // The printer in use: the chosen one, or with "automatic" the server's first
  const current = path === 'auto' ? devices[0] : devices.find(dev => dev.path === path)
  const overNetwork = isNetworkPrinter(path) || current?.kind === 'network'

  const search = async (serverUrl: string) => {
    setSearching(true)
    const found = await discoverDevices(serverUrl)
    setDevices(found)
    setSearching(false)
    setSearched(true)
  }

  // Show right away what the server has
  useEffect(() => {
    let cancelled = false
    discoverDevices(getNetworkUrl()).then((found) => {
      if (cancelled) return
      setDevices(found)
      setSearching(false)
      setSearched(true)
    })
    return () => { cancelled = true }
  }, [])

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)
    setNetworkUrl(url)
    const result = await testConnection(url)
    setTestResult(result)
    setTesting(false)
  }

  const handleSearch = () => {
    setNetworkUrl(url)
    void search(url)
  }

  const choose = (next: string) => {
    setPath(next)
    setUsbPath(next)
  }

  const selectDevice = (dev: DiscoveredDevice) => {
    choose(dev.path)
    // A USB printer says which model it is
    if (dev.productId) {
      const match = PRINTER_MODELS.find(p => p.usbProductIds.includes(dev.productId!))
      if (match) onPrinterChange(match)
    }
  }

  const typedPath = networkPrinterPath(address)

  const handleCheck = async () => {
    if (!typedPath) {
      setCheck({ ok: false, message: t('printer.networkBadAddress') })
      return
    }
    setChecking(true)
    setCheck(null)
    setNetworkUrl(url)
    try {
      await checkPrinter(typedPath, url)
      setCheck({ ok: true, message: t('printer.networkReachable') })
    } catch (error) {
      setCheck({ ok: false, message: error instanceof Error ? error.message : String(error) })
    } finally {
      setChecking(false)
    }
  }

  const handleUseAddress = () => {
    if (!typedPath) {
      setCheck({ ok: false, message: t('printer.networkBadAddress') })
      return
    }
    choose(typedPath)
  }

  const field = 'w-full border border-gray-300 dark:border-gray-600 rounded px-2 py-1.5 text-xs bg-white dark:bg-gray-700'
  const smallButton = 'px-3 py-1.5 text-xs font-medium rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50'
  const row = (active: boolean) => `flex items-center gap-2 px-2 py-1.5 border-t first:border-t-0 border-gray-100 dark:border-gray-700 text-xs ${active ? 'bg-blue-50 dark:bg-blue-900/20' : ''}`
  const selectButton = (active: boolean, onClick: () => void) => (
    active
      ? <span className="ml-2 px-2 py-1 text-xs font-medium text-blue-700 dark:text-blue-400 shrink-0">✓ {t('printer.selected')}</span>
      : (
        <button onClick={onClick} className="ml-2 px-2 py-1 rounded bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 shrink-0">
          {t('printer.selectDevice')}
        </button>
      )
  )

  return (
    <div className="pt-2 border-t border-gray-100 dark:border-gray-700 space-y-3">
      {/* Server URL */}
      <div className="space-y-1">
        <span className="text-xs text-gray-500">{t('printer.networkUrl')}</span>
        <input
          type="text"
          value={url}
          onChange={e => setUrl(e.target.value)}
          onBlur={() => setNetworkUrl(url)}
          placeholder="http://192.168.1.20:8080"
          className={`${field} font-mono`}
        />
        <p className="text-xs text-gray-400">{t('printer.networkUrlHint')}</p>
      </div>

      {/* Test + Search buttons */}
      <div className="flex items-center gap-2 flex-wrap">
        <button onClick={handleTest} disabled={testing} className={smallButton}>
          {testing ? '...' : t('printer.networkTest')}
        </button>
        <button onClick={handleSearch} disabled={searching} className={smallButton}>
          {searching ? t('printer.searching') : `🔍 ${t('printer.searchDevices')}`}
        </button>
        {testResult && (
          <span className={`text-xs font-medium ${testResult.ok ? 'text-green-600' : 'text-red-500'}`}>
            {testResult.ok ? `✓ ${t('printer.networkOk')}` : `✗ ${testResult.message}`}
          </span>
        )}
      </div>

      {/* Which printer of the server */}
      <div className="space-y-1">
        <span className="text-xs text-gray-500">{t('printer.serverPrinter')}</span>
        <div className="border border-gray-200 dark:border-gray-600 rounded-lg overflow-hidden">
          <div className={row(path === 'auto')}>
            <div className="min-w-0 flex-1">
              <div className="font-medium">{t('printer.auto')}</div>
              <div className="text-gray-400">{t('printer.autoHint')}</div>
            </div>
            {selectButton(path === 'auto', () => choose('auto'))}
          </div>
          {devices.map(dev => (
            <div key={dev.path} className={row(path === dev.path)}>
              {dev.kind === 'network' ? <Network size={14} className="shrink-0 text-gray-400" /> : <Usb size={14} className="shrink-0 text-gray-400" />}
              <div className="min-w-0 flex-1">
                <div className="font-medium truncate">{dev.name || dev.path}</div>
                <div className="text-gray-400 font-mono truncate">{dev.path}</div>
              </div>
              {selectButton(path === dev.path, () => selectDevice(dev))}
            </div>
          ))}
          {/* An address typed in below is not in the server's list */}
          {path !== 'auto' && !devices.some(dev => dev.path === path) && (
            <div className={row(true)}>
              {isNetworkPrinter(path) ? <Network size={14} className="shrink-0 text-gray-400" /> : <Usb size={14} className="shrink-0 text-gray-400" />}
              <div className="min-w-0 flex-1 font-mono truncate">{path}</div>
              {selectButton(true, () => {})}
            </div>
          )}
        </div>
        {searched && !searching && devices.length === 0 && (
          <p className="text-xs text-gray-400">{t('printer.noDevicesFound')} — {t('printer.bridgeRequired')}</p>
        )}
      </div>

      {/* A printer in the network, by its address */}
      <div className="space-y-1">
        <span className="text-xs text-gray-500">{t('printer.networkPrinter')}</span>
        <div className="flex items-center gap-2 flex-wrap">
          <input
            type="text"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={address}
            onChange={e => { setAddress(e.target.value); setCheck(null) }}
            placeholder="192.168.1.50"
            aria-label={t('printer.networkAddress')}
            className={`${field} font-mono flex-1 min-w-36 w-auto`}
          />
          <button onClick={handleCheck} disabled={checking || !address.trim()} className={smallButton}>
            {checking ? '...' : t('printer.networkCheck')}
          </button>
          <button
            onClick={handleUseAddress}
            disabled={!address.trim() || typedPath === path}
            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {t('printer.networkUse')}
          </button>
        </div>
        {check && (
          <p className={`text-xs font-medium ${check.ok ? 'text-green-600' : 'text-red-500'}`} role="status">
            {check.ok ? '✓' : '✗'} {check.message}
          </p>
        )}
        <p className="text-xs text-gray-400">{t('printer.networkPrinterHint')}</p>
      </div>

      {/* Model */}
      <div className="space-y-1">
        <label htmlFor="server-printer-model" className="text-xs text-gray-500">{t('printer.model')}</label>
        <select
          id="server-printer-model"
          value={printer.id}
          onChange={e => { const p = PRINTER_MODELS.find(m => m.id === e.target.value); if (p) onPrinterChange(p) }}
          className={field}
        >
          {PRINTER_MODELS.map(p => (
            <option key={p.id} value={p.id}>{p.name} (max {p.maxWidthMm}mm)</option>
          ))}
        </select>
        <p className={`text-xs ${overNetwork ? 'text-amber-600 dark:text-amber-400' : 'text-gray-400'}`}>
          {overNetwork ? t('printer.modelHintNetwork') : t('printer.modelHintUsb')}
        </p>
      </div>

      {/* Which kind of printer it is shows once the server has listed its printers */}
      {!searched ? null : overNetwork ? (
        <p className="text-xs text-gray-400">{t('printer.autoOffUsbOnly')}</p>
      ) : (
        <>
          <AutoPowerOff key={path} />

          {/* Docker hint */}
          <div className="text-xs text-gray-400 bg-gray-50 dark:bg-gray-900 rounded p-2 font-mono">
            <p className="font-sans mb-1">🐳 {t('printer.dockerHint')}</p>
            <code>-v /dev/usb:/dev/usb \<br/>  --device-cgroup-rule="c 180:* rmw"</code>
          </div>
        </>
      )}
    </div>
  )
}
