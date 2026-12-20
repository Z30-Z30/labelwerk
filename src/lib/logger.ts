/**
 * Application Logger
 *
 * Captures all application events, errors, warnings and debug info
 * in a structured, filterable, exportable log.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'
export type LogCategory =
  | 'app'        // App lifecycle (init, settings changes)
  | 'canvas'     // Canvas operations (add, remove, modify objects)
  | 'print'      // Print operations (connect, send, status)
  | 'usb'        // USB/WebUSB communication
  | 'template'   // Template save/load
  | 'code'       // Barcode/QR code generation
  | 'export'     // Import/export operations
  | 'input'      // User input events
  | 'ui'         // UI interactions
  | 'system'     // System info (browser, performance)

export interface LogEntry {
  id: number
  timestamp: string
  level: LogLevel
  category: LogCategory
  message: string
  details?: unknown
  stack?: string
}

const MAX_ENTRIES = 2000
let nextId = 1

class Logger {
  private entries: LogEntry[] = []
  private listeners: Set<() => void> = new Set()

  private add(level: LogLevel, category: LogCategory, message: string, details?: unknown) {
    const entry: LogEntry = {
      id: nextId++,
      timestamp: new Date().toISOString(),
      level,
      category,
      message,
      details: details !== undefined ? this.sanitize(details) : undefined,
    }

    // Capture stack for errors
    if (level === 'error') {
      if (details instanceof Error) {
        entry.stack = details.stack
        entry.details = { message: details.message, name: details.name }
      } else {
        entry.stack = new Error().stack?.split('\n').slice(2).join('\n')
      }
    }

    this.entries.push(entry)

    // Trim old entries
    if (this.entries.length > MAX_ENTRIES) {
      this.entries = this.entries.slice(-MAX_ENTRIES)
    }

    // Also log to browser console
    const prefix = `[${category.toUpperCase()}]`
    switch (level) {
      case 'debug': console.debug(prefix, message, details ?? ''); break
      case 'info': console.info(prefix, message, details ?? ''); break
      case 'warn': console.warn(prefix, message, details ?? ''); break
      case 'error': console.error(prefix, message, details ?? ''); break
    }

    // Notify listeners
    this.listeners.forEach(fn => fn())
  }

  private sanitize(obj: unknown): unknown {
    try {
      // Avoid circular refs and huge objects
      const str = JSON.stringify(obj, (_key, value) => {
        if (value instanceof HTMLElement) return `<${value.tagName}>`
        if (value instanceof Error) return { name: value.name, message: value.message }
        if (typeof value === 'function') return '[Function]'
        if (value instanceof Uint8Array) return `Uint8Array(${value.length})`
        return value
      }, 2)
      return str ? JSON.parse(str) : obj
    } catch {
      return String(obj)
    }
  }

  debug(category: LogCategory, message: string, details?: unknown) { this.add('debug', category, message, details) }
  info(category: LogCategory, message: string, details?: unknown) { this.add('info', category, message, details) }
  warn(category: LogCategory, message: string, details?: unknown) { this.add('warn', category, message, details) }
  error(category: LogCategory, message: string, details?: unknown) { this.add('error', category, message, details) }

  getEntries(filter?: { level?: LogLevel; levels?: Set<LogLevel>; category?: LogCategory; categories?: Set<LogCategory>; search?: string }): LogEntry[] {
    let result = this.entries
    if (filter?.levels && filter.levels.size > 0) result = result.filter(e => filter.levels!.has(e.level))
    else if (filter?.level) result = result.filter(e => e.level === filter.level)
    if (filter?.categories && filter.categories.size > 0) result = result.filter(e => filter.categories!.has(e.category))
    else if (filter?.category) result = result.filter(e => e.category === filter.category)
    if (filter?.search) {
      const s = filter.search.toLowerCase()
      result = result.filter(e =>
        e.message.toLowerCase().includes(s) ||
        JSON.stringify(e.details ?? '').toLowerCase().includes(s)
      )
    }
    return result
  }

  getStats(): Record<LogLevel, number> {
    const stats = { debug: 0, info: 0, warn: 0, error: 0 }
    this.entries.forEach(e => stats[e.level]++)
    return stats
  }

  clear() {
    this.entries = []
    this.listeners.forEach(fn => fn())
  }

  export(): string {
    const data = {
      exportedAt: new Date().toISOString(),
      browser: navigator.userAgent,
      url: location.href,
      totalEntries: this.entries.length,
      stats: this.getStats(),
      entries: this.entries,
    }
    return JSON.stringify(data, null, 2)
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  get count() { return this.entries.length }
}

// Singleton
export const logger = new Logger()

// Capture global errors
if (typeof window !== 'undefined') {
  window.addEventListener('error', (e) => {
    logger.error('system', `Unbehandelter Fehler: ${e.message}`, {
      filename: e.filename,
      lineno: e.lineno,
      colno: e.colno,
    })
  })

  window.addEventListener('unhandledrejection', (e) => {
    logger.error('system', `Unbehandeltes Promise: ${e.reason}`, e.reason)
  })

  // Log system info on init
  logger.info('system', 'App gestartet', {
    browser: navigator.userAgent,
    platform: navigator.platform,
    language: navigator.language,
    screen: `${screen.width}x${screen.height}`,
    webusb: 'usb' in navigator,
    timestamp: new Date().toISOString(),
  })
}
