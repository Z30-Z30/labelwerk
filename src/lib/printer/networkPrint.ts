/**
 * Network Print Bridge Client
 *
 * Sends print data to a local print bridge server via HTTP.
 * Used for Docker, VMs, Unraid where USB is passed through
 * to a bridge server running alongside the web app.
 *
 * Bridge server API:
 * The server is server/index.mjs (with server/printer.mjs).
 *
 *   POST /print   — body: { data: base64, usbPath?: string }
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

export async function networkPrint(data: Uint8Array, url?: string, usbPath?: string): Promise<void> {
  const baseUrl = url ?? getNetworkUrl()
  const path = usbPath ?? getUsbPath()

  const base64 = bytesToBase64(data)

  logger.info('print', `Netzwerk-Druck an ${baseUrl} (${data.length} Bytes, USB: ${path})`)

  const res = await fetch(`${baseUrl}/print`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: base64, usbPath: path }),
    signal: AbortSignal.timeout(30000),
  })

  if (!res.ok) throw new Error(await problem(res))

  logger.info('print', 'Netzwerk-Druckauftrag erfolgreich')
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
