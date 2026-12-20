import { useState, useEffect, useRef } from 'react'
import { logger, type LogLevel, type LogCategory } from '../lib/logger'
import { Download, Trash2, Search, ChevronDown } from 'lucide-react'
import { useTranslation } from '../hooks/useTranslation'

const LEVEL_COLORS: Record<LogLevel, string> = {
  debug: 'text-gray-400',
  info: 'text-blue-400',
  warn: 'text-amber-400',
  error: 'text-red-400',
}

const LEVEL_BG: Record<LogLevel, string> = {
  debug: '',
  info: '',
  warn: 'bg-amber-950/20',
  error: 'bg-red-950/30',
}

const LEVEL_LABELS: Record<LogLevel, string> = {
  debug: 'DEBUG',
  info: 'INFO',
  warn: 'WARN',
  error: 'ERROR',
}

// These will be overridden with translations in the component
const LEVELS: { id: LogLevel; label: string; color: string }[] = [
  { id: 'error', label: 'Fehler', color: 'text-red-400' },
  { id: 'warn', label: 'Warnungen', color: 'text-amber-400' },
  { id: 'info', label: 'Info', color: 'text-blue-400' },
  { id: 'debug', label: 'Debug', color: 'text-gray-400' },
]

const CATEGORIES: { id: LogCategory; label: string }[] = [
  { id: 'app', label: 'App' },
  { id: 'canvas', label: 'Canvas' },
  { id: 'print', label: 'Druck' },
  { id: 'usb', label: 'USB' },
  { id: 'template', label: 'Vorlagen' },
  { id: 'code', label: 'Codes' },
  { id: 'export', label: 'Export' },
  { id: 'input', label: 'Eingabe' },
  { id: 'ui', label: 'UI' },
  { id: 'system', label: 'System' },
]

// Checkbox dropdown component
function CheckboxDropdown<T extends string>({ label, options, selected, onChange }: {
  label: string
  options: { id: T; label: string; color?: string }[]
  selected: Set<T>
  onChange: (selected: Set<T>) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  const toggle = (id: T) => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    onChange(next)
  }

  const selectAll = () => onChange(new Set())
  const activeCount = selected.size

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1 border border-gray-300 dark:border-gray-600 rounded px-2 py-1 text-xs bg-white dark:bg-gray-700 hover:bg-gray-50 dark:hover:bg-gray-600"
      >
        <span>{label}{activeCount > 0 ? ` (${activeCount})` : ''}</span>
        <ChevronDown size={12} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute top-full left-0 mt-1 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg shadow-xl z-50 min-w-40 py-1">
          <button
            onClick={selectAll}
            className={`w-full text-left px-3 py-1.5 text-xs hover:bg-gray-50 dark:hover:bg-gray-600 ${activeCount === 0 ? 'text-blue-500 font-medium' : 'text-gray-500'}`}
          >
            {t('log.showAll')}
          </button>
          <div className="border-t border-gray-100 dark:border-gray-600 my-0.5" />
          {options.map(opt => (
            <label
              key={opt.id}
              className="flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-gray-50 dark:hover:bg-gray-600 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={selected.has(opt.id)}
                onChange={() => toggle(opt.id)}
                className="rounded"
              />
              <span className={opt.color ?? ''}>{opt.label}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  )
}

export function LogViewer() {
  const { t } = useTranslation()
  const [, setTick] = useState(0)
  const [levelFilter, setLevelFilter] = useState<Set<LogLevel>>(new Set())
  const [categoryFilter, setCategoryFilter] = useState<Set<LogCategory>>(new Set())
  const [search, setSearch] = useState('')
  const [autoScroll, setAutoScroll] = useState(true)
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const unsubscribe = logger.subscribe(() => setTick(t => t + 1))
    return () => { unsubscribe() }
  }, [])

  useEffect(() => {
    if (autoScroll && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight
    }
  })

  const entries = logger.getEntries({
    levels: levelFilter.size > 0 ? levelFilter : undefined,
    categories: categoryFilter.size > 0 ? categoryFilter : undefined,
    search: search || undefined,
  })

  const stats = logger.getStats()

  const [showExportMenu, setShowExportMenu] = useState(false)
  const exportRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!showExportMenu) return
    const handler = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) setShowExportMenu(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [showExportMenu])

  const downloadFile = (content: string, filename: string, type: string) => {
    const blob = new Blob([content], { type })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = filename; a.click()
    URL.revokeObjectURL(url)
  }

  const ts = () => new Date().toISOString().slice(0, 19).replace(/:/g, '-')

  const exportVisibleTxt = () => {
    const lines = entries.map(e => {
      let line = `${e.timestamp}  ${LEVEL_LABELS[e.level].padEnd(5)}  ${e.category.padEnd(8)}  ${e.message}`
      if (expandedId === e.id && e.details) {
        line += '\n    ' + (typeof e.details === 'string' ? e.details : JSON.stringify(e.details, null, 2)).replace(/\n/g, '\n    ')
      }
      if (expandedId === e.id && e.stack) {
        line += '\n    [Stack] ' + e.stack.replace(/\n/g, '\n    ')
      }
      return line
    })
    const header = `Labelwerk Log — ${new Date().toLocaleString('de-CH')}\nFilter: ${levelFilter.size ? `Level: ${[...levelFilter].join(', ')}` : 'Alle Level'}, ${categoryFilter.size ? `Kategorien: ${[...categoryFilter].join(', ')}` : 'Alle Kategorien'}${search ? `, Suche: "${search}"` : ''}\n${entries.length} von ${logger.count} Einträgen\n${'─'.repeat(80)}\n`
    downloadFile(header + lines.join('\n'), `labelwerk-log-${ts()}.txt`, 'text/plain')
    setShowExportMenu(false)
  }

  const exportFilteredJson = () => {
    const data = {
      exportedAt: new Date().toISOString(),
      browser: navigator.userAgent,
      filter: {
        levels: levelFilter.size ? [...levelFilter] : 'alle',
        categories: categoryFilter.size ? [...categoryFilter] : 'alle',
        search: search || null,
      },
      totalInLog: logger.count,
      exportedEntries: entries.length,
      entries,
    }
    downloadFile(JSON.stringify(data, null, 2), `labelwerk-log-filtered-${ts()}.json`, 'application/json')
    setShowExportMenu(false)
  }

  const exportAllJson = () => {
    downloadFile(logger.export(), `labelwerk-log-full-${ts()}.json`, 'application/json')
    setShowExportMenu(false)
  }

  const formatTime = (iso: string) => {
    const d = new Date(iso)
    return d.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3 })
  }

  return (
    <div className="flex flex-col h-full">
      {/* Stats bar */}
      <div className="flex items-center gap-3 mb-3 text-xs">
        <span className="text-gray-500">{logger.count} {t('log.entries')}</span>
        <span className="text-blue-400">{stats.info} Info</span>
        <span className="text-amber-400">{stats.warn} Warn</span>
        <span className="text-red-400">{stats.error} Error</span>
        <span className="text-gray-500">{stats.debug} Debug</span>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="flex items-center gap-1 flex-1 min-w-32">
          <Search size={14} className="text-gray-400 shrink-0" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={t('log.search')}
            className="flex-1 border border-gray-300 dark:border-gray-600 rounded px-2 py-1 text-xs bg-white dark:bg-gray-700"
          />
        </div>

        <CheckboxDropdown
          label={t('log.level')}
          options={LEVELS}
          selected={levelFilter}
          onChange={setLevelFilter}
        />

        <CheckboxDropdown
          label={t('log.categories')}
          options={CATEGORIES}
          selected={categoryFilter}
          onChange={setCategoryFilter}
        />

        <label className="flex items-center gap-1 text-xs text-gray-500">
          <input type="checkbox" checked={autoScroll} onChange={e => setAutoScroll(e.target.checked)} className="rounded" />
          {t('log.autoScroll')}
        </label>

        <div ref={exportRef} className="relative">
          <button
            onClick={() => setShowExportMenu(!showExportMenu)}
            className="flex items-center gap-1 px-2 py-1 text-xs rounded border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700"
            title="Log exportieren"
          >
            <Download size={12} /> {t('log.export')} <ChevronDown size={10} />
          </button>
          {showExportMenu && (
            <div className="absolute top-full right-0 mt-1 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg shadow-xl z-50 w-64 py-1">
              <button onClick={exportVisibleTxt} className="w-full text-left px-3 py-2 text-xs hover:bg-gray-50 dark:hover:bg-gray-600">
                <div className="font-medium">{t('log.exportVisibleTxt')}</div>
                <div className="text-gray-400 mt-0.5">{t('log.exportVisibleTxtDesc', { count: entries.length })}</div>
              </button>
              <button onClick={exportFilteredJson} className="w-full text-left px-3 py-2 text-xs hover:bg-gray-50 dark:hover:bg-gray-600">
                <div className="font-medium">{t('log.exportFilteredJson')}</div>
                <div className="text-gray-400 mt-0.5">{t('log.exportFilteredJsonDesc', { count: entries.length })}</div>
              </button>
              <div className="border-t border-gray-100 dark:border-gray-600 my-0.5" />
              <button onClick={exportAllJson} className="w-full text-left px-3 py-2 text-xs hover:bg-gray-50 dark:hover:bg-gray-600">
                <div className="font-medium">{t('log.exportAllJson')}</div>
                <div className="text-gray-400 mt-0.5">{t('log.exportAllJsonDesc', { count: logger.count })}</div>
              </button>
            </div>
          )}
        </div>
        <button onClick={() => { logger.clear(); setTick(t => t + 1) }} className="flex items-center gap-1 px-2 py-1 text-xs rounded border border-red-300 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20" title="Log leeren">
          <Trash2 size={12} /> {t('log.clear')}
        </button>
      </div>

      {/* Log entries */}
      <div ref={listRef} className="flex-1 overflow-y-auto border border-gray-200 dark:border-gray-700 rounded-lg bg-gray-950 font-mono text-xs">
        {entries.length === 0 ? (
          <div className="p-4 text-center text-gray-500">{search || levelFilter.size > 0 || categoryFilter.size > 0 ? t('log.noEntriesFilter') : t('log.noEntries')}</div>
        ) : (
          entries.map(entry => (
            <div
              key={entry.id}
              className={`border-b border-gray-800 hover:bg-gray-900 cursor-pointer ${LEVEL_BG[entry.level]}`}
              onClick={() => setExpandedId(expandedId === entry.id ? null : entry.id)}
            >
              <div className="flex items-start gap-2 px-2 py-1">
                <span className="text-gray-600 shrink-0 w-20">{formatTime(entry.timestamp)}</span>
                <span className={`shrink-0 w-11 font-bold ${LEVEL_COLORS[entry.level]}`}>
                  {LEVEL_LABELS[entry.level]}
                </span>
                <span className="text-purple-400 shrink-0 w-16 truncate">{entry.category}</span>
                <span className="text-gray-300 flex-1 break-all">{entry.message}</span>
              </div>

              {expandedId === entry.id && (
                <div className="px-2 pb-2 ml-[7.5rem] space-y-1">
                  {entry.details != null && (
                    <pre className="text-green-400 text-xs whitespace-pre-wrap bg-gray-900 rounded p-2 max-h-48 overflow-auto">
                      {typeof entry.details === 'string' ? entry.details : JSON.stringify(entry.details, null, 2)}
                    </pre>
                  )}
                  {entry.stack && (
                    <pre className="text-red-300 text-xs whitespace-pre-wrap bg-gray-900 rounded p-2 max-h-32 overflow-auto">
                      {entry.stack}
                    </pre>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  )
}
