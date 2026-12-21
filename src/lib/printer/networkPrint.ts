/**
 * Printing through the server
 *
 * Sends print data to the server the app came from (or another one) via HTTP.
 * The server passes it on to a printer plugged into its machine (USB) or to a
 * printer in the network (LAN / Wi-Fi) — a browser can do neither by itself
 * from a phone or inside Home Assistant.
 *
 * Server API (server/index.mjs with server/printer.mjs):
 *
 *   POST /print   — body: { data: base64, usbPath?: string }; "usbPath" names the
 *                   printer: "auto", a device of the server, or "tcp://address"
 *   GET  /devices — the server's printers: { devices: […], network?: true }
 *   GET  /printer-check?printer=…  — can the server reach that printer?
 *   GET  /status  — returns { connected: boolean, printer?: string }
 *   GET  /health  — returns 200 if server is running
 *   GET  /printer-settings  — settings stored in the printer: { autoPowerOff: minutes }
 *   POST /printer-settings  — body: { autoPowerOff: minutes, usbPath?: string }
 */

import { logger } from '../logger'
import { t } from '../i18n'

const STORAGE_KEY = 'ptouch-network-url'
const USB_PATH_KEY = 'ptouch-usb-path'

/**
 * Served by the container, the print bridge is the server the app came from.
 * During development it is a separate process.
 */
function defaultNetworkUrl(): string {
  if (import.meta.env.DEV) return 'http://localhost:8080'
  return new URL('.', window.location.href).href.replace(/\/$/, '')
}

export function getNetworkUrl(): string {
  return localStorage.getItem(STORAGE_KEY) ?? defaultNetworkUrl()
}

export function setNetworkUrl(url: string) {
  localStorage.setItem(STORAGE_KEY, url)
}

export function getUsbPath(): string {
  return localStorage.getItem(USB_PATH_KEY) ?? 'auto'
}

export function setUsbPath(path: string) {
  localStorage.setItem(USB_PATH_KEY, path)
}

/** A printer the server reaches over the network ("tcp://192.168.1.50") */
export function isNetworkPrinter(path: string): boolean {
  return /^tcp:\/\//i.test(path)
}

/**
 * What someone typed as a printer's address → "tcp://host[:port]", or null if
 * it cannot be one. The server checks it again.
 */
export function networkPrinterPath(input: string): string | null {
  const address = input.trim().replace(/^tcp:\/\//i, '')
  if (!address || /[\s/?#@]/.test(address)) return null
  return `tcp://${address.toLowerCase()}`
}

export async function testConnection(url?: string): Promise<{ ok: boolean; message: string }> {
  const baseUrl = url ?? getNetworkUrl()
  try {
    const res = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(5000) })
    if (res.ok) {
      logger.info('print', `Print-Bridge erreichbar: ${baseUrl}`)
      return { ok: true, message: 'OK' }
    }
    return { ok: false, message: `HTTP ${res.status}` }
  } catch (err) {
    logger.warn('print', `Print-Bridge nicht erreichbar: ${baseUrl}`, err)
    return { ok: false, message: err instanceof Error ? err.message : 'Verbindungsfehler' }
  }
}

/**
 * Base64-encode binary data. Works in chunks: spreading a whole print job
 * (often > 100 KB) into String.fromCharCode() exceeds the argument limit
 * and throws a RangeError.
 */
export function bytesToBase64(data: Uint8Array): string {
  const CHUNK = 0x8000
  let binary = ''
  for (let i = 0; i < data.length; i += CHUNK) {
    binary += String.fromCharCode(...data.subarray(i, i + CHUNK))
  }
  return btoa(binary)
}

// A network printer gets all copies over one connection, as far as that stays
// a reasonable amount of data: it may not take a second connection while it prints.
const MAX_BATCH_BYTES = 4 * 1024 * 1024

async function sendJob(baseUrl: string, path: string, data: Uint8Array): Promise<void> {
  const res = await fetch(`${baseUrl}/print`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: bytesToBase64(data), usbPath: path }),
    signal: AbortSignal.timeout(90000),
  })
  if (!res.ok) throw new Error(await problem(res))
}

/** Print `copies` labels through the server */
export async function networkPrint(data: Uint8Array, copies: number = 1, url?: string, usbPath?: string): Promise<void> {
  const baseUrl = url ?? getNetworkUrl()
  const path = usbPath ?? getUsbPath()

  logger.info('print', `Druck über den Server ${baseUrl} (${copies} x ${data.length} Bytes, Drucker: ${path})`)

  const perRequest = isNetworkPrinter(path) ? Math.max(1, Math.min(copies, Math.floor(MAX_BATCH_BYTES / data.length))) : 1
  for (let done = 0; done < copies; done += perRequest) {
    const count = Math.min(perRequest, copies - done)
    let job = data
    if (count > 1) {
      job = new Uint8Array(data.length * count)
      for (let i = 0; i < count; i++) job.set(data, i * data.length)
    }
    await sendJob(baseUrl, path, job)
  }

  logger.info('print', 'Druckauftrag vom Server angenommen')
}

/** Ask the server whether it reaches the printer; throws with the reason if not */
export async function checkPrinter(path: string, url?: string): Promise<string> {
  const baseUrl = url ?? getNetworkUrl()
  const res = await fetch(`${baseUrl}/printer-check?printer=${encodeURIComponent(path)}`, { signal: AbortSignal.timeout(15000) })
  // A server from before network printing answers with the app's page
  if (res.ok && !res.headers.get('content-type')?.includes('json')) throw new Error(t('printer.error.server-too-old'))
  if (!res.ok) throw new Error(await problem(res))
  return ((await res.json()) as { printer?: string }).printer ?? path
}

/** What went wrong, as the server explains it ({ error: "…", code: "…" }) */
async function problem(res: Response): Promise<string> {
  const body = await res.text().catch(() => '')
  let message = body
  try {
    const answer = JSON.parse(body) as { error?: string; code?: string }
    // Known problems in the user's language, anything else as the server words it
    const key = `printer.error.${answer.code}`
    message = answer.code && t(key) !== key ? t(key) : answer.error ?? body
  } catch { /* not JSON: show the text as it is */ }
  return message || `HTTP ${res.status}`
}

/** Settings the printer itself keeps */
export interface PrinterOwnSettings {
  /** Minutes without a job after which the printer switches itself off; 0 = never */
  autoPowerOff: number
  autoPowerOffChoices: number[]
}

export async function readPrinterSettings(url?: string, usbPath?: string): Promise<PrinterOwnSettings> {
  const baseUrl = url ?? getNetworkUrl()
  const res = await fetch(`${baseUrl}/printer-settings?usbPath=${encodeURIComponent(usbPath ?? getUsbPath())}`, { signal: AbortSignal.timeout(15000) })
  if (!res.ok) throw new Error(await problem(res))
  return await res.json() as PrinterOwnSettings
}

export async function writePrinterSettings(autoPowerOff: number, url?: string, usbPath?: string): Promise<PrinterOwnSettings> {
  const baseUrl = url ?? getNetworkUrl()
  const res = await fetch(`${baseUrl}/printer-settings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ autoPowerOff, usbPath: usbPath ?? getUsbPath() }),
    signal: AbortSignal.timeout(15000),
  })
  if (!res.ok) throw new Error(await problem(res))
  logger.info('print', `Abschaltzeit des Druckers: ${autoPowerOff === 0 ? 'nie' : `${autoPowerOff} Minuten`}`)
  return await res.json() as PrinterOwnSettings
}

export interface DiscoveredDevice {
  path: string
  name: string
  vendorId?: number
  productId?: number
  model?: string
  /** How the server reaches it; servers from before network printing do not say */
  kind?: 'usb' | 'network'
}

export async function discoverDevices(url?: string): Promise<DiscoveredDevice[]> {
  const baseUrl = url ?? getNetworkUrl()
  try {
    const res = await fetch(`${baseUrl}/devices`, { signal: AbortSignal.timeout(10000) })
    if (res.ok) {
      const data = await res.json()
      logger.info('print', `${data.devices?.length ?? 0} Drucker gefunden via Bridge`, data)
      return data.devices ?? []
    }
    return []
  } catch (err) {
    logger.warn('print', 'Gerätesuche fehlgeschlagen', err)
    return []
  }
}

export async function getNetworkStatus(url?: string): Promise<{ connected: boolean; printer?: string }> {
  const baseUrl = url ?? getNetworkUrl()
  try {
    const res = await fetch(`${baseUrl}/status`, { signal: AbortSignal.timeout(5000) })
    if (res.ok) return await res.json()
    return { connected: false }
  } catch {
    return { connected: false }
  }
}
