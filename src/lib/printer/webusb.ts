import { findPrinterByProductId } from './models'

const BROTHER_VENDOR_ID = 0x04f9

/**
 * Open a printer. Pass an already paired device to connect to it directly;
 * without one the browser's device chooser is shown.
 */
export async function connectPrinter(existing?: USBDevice): Promise<USBDevice> {
  const device = existing ?? await navigator.usb.requestDevice({
    filters: [{ vendorId: BROTHER_VENDOR_ID }],
  })

  if (!device.opened) await device.open()

  if (device.configuration === null) {
    await device.selectConfiguration(1)
  }

  await device.claimInterface(0)
  return device
}

export async function disconnectPrinter(device: USBDevice): Promise<void> {
  await device.releaseInterface(0)
  await device.close()
}

export async function sendData(device: USBDevice, data: Uint8Array): Promise<void> {
  const iface = device.configuration!.interfaces[0]
  const alternate = iface.alternates[0]
  const endpoint = alternate.endpoints.find(e => e.direction === 'out')

  if (!endpoint) {
    throw new Error('Kein OUT-Endpoint gefunden')
  }

  // Send in chunks of 16384 bytes
  const chunkSize = 16384
  for (let offset = 0; offset < data.length; offset += chunkSize) {
    await device.transferOut(endpoint.endpointNumber, data.slice(offset, offset + chunkSize))
  }
}

// ── Status ──
// Status packets are always 32 bytes. The printer sends them as a reply to a
// status request, and on its own when printing starts, finishes or fails.

const STATUS_SIZE = 32
const STATUS_REPLY = 0x00
const STATUS_PRINT_DONE = 0x01
const STATUS_ERROR = 0x02

function endpoints(device: USBDevice) {
  const alternate = device.configuration!.interfaces[0].alternates[0]
  const outEp = alternate.endpoints.find(e => e.direction === 'out')
  const inEp = alternate.endpoints.find(e => e.direction === 'in')
  if (!outEp || !inEp) throw new Error('Endpoints nicht gefunden')
  return { outEp, inEp }
}

// WebUSB cannot cancel a read. A read that timed out stays pending and would
// swallow the next packet, so it is kept and handed to the next caller.
const pendingReads = new WeakMap<USBDevice, Promise<Uint8Array>>()

/** Next status packet, or null if the printer sends none within the timeout. */
async function readStatusPacket(device: USBDevice, timeoutMs: number): Promise<Uint8Array | null> {
  let read = pendingReads.get(device)
  if (!read) {
    const { inEp } = endpoints(device)
    read = device.transferIn(inEp.endpointNumber, STATUS_SIZE).then(result => {
      const view = result.data
      return view ? new Uint8Array(view.buffer, view.byteOffset, view.byteLength) : new Uint8Array(0)
    })
    pendingReads.set(device, read)
    // A failed read must not be handed to the next caller
    read.catch(() => { if (pendingReads.get(device) === read) pendingReads.delete(device) })
  }

  let timer: number | undefined
  const timeout = new Promise<null>(resolve => { timer = window.setTimeout(() => resolve(null), timeoutMs) })
  try {
    const packet = await Promise.race([read, timeout])
    if (packet) pendingReads.delete(device)
    return packet
  } finally {
    window.clearTimeout(timer)
  }
}

/**
 * Ask the printer for its status (loaded roll, errors).
 * Must not be called while a label is printing.
 */
export async function requestStatus(device: USBDevice): Promise<PrinterStatusInfo> {
  const { outEp } = endpoints(device)

  // 200 (QL-800 series: 400) x "invalid command" + initialize clear whatever a failed or cut-off
  // job left behind (otherwise the request below could be read as print
  // data), then ESC i S asks for the status.
  const invalidate = findPrinterByProductId(device.productId)?.invalidateBytes ?? 200
  const request = new Uint8Array(invalidate + 5)
  request.set([0x1b, 0x40, 0x1b, 0x69, 0x53], invalidate)
  await device.transferOut(outEp.endpointNumber, request)

  // Skip messages left over from an earlier job until the reply arrives
  for (let i = 0; i < 8; i++) {
    const packet = await readStatusPacket(device, 2000)
    if (!packet) break
    if (packet.length >= STATUS_SIZE && packet[18] === STATUS_REPLY) return parseStatus(packet)
  }
  throw new Error('Der Drucker antwortet nicht auf die Statusabfrage')
}

// ── The setting the printer keeps: auto power-off ──
// Brother's command reference does not list this command; it is the one
// Brother's own settings tool sends ("ESC i U A"). The value counts in steps
// of ten minutes, 0 switches the function off. The reply is a status packet
// of the type F0 with the value in byte 30. Printers of the series "0"
// (status byte 3) get one more byte, 00, as brother_ql-inventree does it.
// The same conversation as in server/usbprint.py; checked on a QL-700.

const STATUS_SETTING = 0xf0
const SERIES_WITH_EXTRA_BYTE = 0x30
const RASTER_MODE = [0x1b, 0x69, 0x61, 0x01]

/** Times the printer may wait before it switches itself off, in minutes (0 = never) */
export const AUTO_POWER_OFF_MINUTES = [0, 10, 20, 30, 40, 50, 60]

function autoPowerOffCommand(series: number, steps?: number): number[] {
  const extra = series === SERIES_WITH_EXTRA_BYTE ? [0x00] : []
  return steps === undefined
    ? [0x1b, 0x69, 0x55, 0x41, 0x01, ...extra]
    : [0x1b, 0x69, 0x55, 0x41, 0x00, ...extra, steps]
}

/**
 * Minutes without a job after which the printer switches itself off (0 = never).
 * Must not be called while a label is printing.
 */
export async function readAutoPowerOff(device: USBDevice): Promise<number> {
  // The status request clears what an earlier job left behind and tells the series
  const status = await requestStatus(device)
  const { outEp } = endpoints(device)
  await device.transferOut(outEp.endpointNumber, new Uint8Array([...RASTER_MODE, ...autoPowerOffCommand(status.raw[3])]))
  for (let i = 0; i < 8; i++) {
    const packet = await readStatusPacket(device, 3000)
    if (!packet) break
    if (packet.length >= STATUS_SIZE && packet[18] === STATUS_SETTING) return packet[30] * 10
  }
  throw new Error('Der Drucker antwortet nicht auf die Frage nach seinen Einstellungen')
}

/** Store the auto power-off time in the printer; resolves with what the printer reports back. */
export async function writeAutoPowerOff(device: USBDevice, minutes: number): Promise<number> {
  if (!AUTO_POWER_OFF_MINUTES.includes(minutes)) throw new Error('Ungültige Abschaltzeit')
  const status = await requestStatus(device)
  const { outEp } = endpoints(device)
  await device.transferOut(outEp.endpointNumber, new Uint8Array([...RASTER_MODE, ...autoPowerOffCommand(status.raw[3], minutes / 10)]))
  await new Promise(resolve => window.setTimeout(resolve, 400))
  // Believe only what the printer reports back
  const stored = await readAutoPowerOff(device)
  if (stored !== minutes) throw new Error('Der Drucker hat die Einstellung nicht übernommen')
  return stored
}

export type PrintResult =
  | { outcome: 'done' }
  | { outcome: 'error'; status: PrinterStatusInfo }
  | { outcome: 'unknown' } // no confirmation within the timeout

/**
 * Wait until the printer reports that the label just sent is finished, or
 * that it failed. Nothing may be sent to the printer in between.
 */
export async function waitForPrintResult(device: USBDevice, timeoutMs: number): Promise<PrintResult> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    const remaining = deadline - Date.now()
    if (remaining <= 0) return { outcome: 'unknown' }
    const packet = await readStatusPacket(device, remaining)
    if (!packet) return { outcome: 'unknown' }
    if (packet.length < STATUS_SIZE) continue
    if (packet[18] === STATUS_PRINT_DONE) return { outcome: 'done' }
    if (packet[18] === STATUS_ERROR) return { outcome: 'error', status: parseStatus(packet) }
    // anything else is a phase change or notification — keep waiting
  }
}

export interface PrinterStatusInfo {
  raw: Uint8Array
  mediaWidthMm: number
  mediaType: 'die-cut' | 'continuous' | 'unknown'
  mediaLengthMm: number
  error1: number
  error2: number
  statusType: number
  hasError: boolean
  /** The loaded roll is not the one the job was made for */
  wrongMedia: boolean
  errorMessages: string[]
}

// Error bits as documented in Brother's Raster Command Reference, 4.2.1
// (bit 0 of error information 2: see the print information command).
const ERROR_1: [mask: number, message: string][] = [
  [0x01, 'Keine Rolle eingelegt'],
  [0x02, 'Rolle ist aufgebraucht'],
  [0x04, 'Schneider blockiert'],
  [0x10, 'Drucker ist belegt'],
  [0x80, 'Lüfter defekt'],
]
const ERROR_2: [mask: number, message: string][] = [
  [0x01, 'Falsche Rolle: die eingelegte Rolle passt nicht zum gewählten Etikett'],
  [0x04, 'Übertragungsfehler'],
  [0x10, 'Abdeckung offen'],
  [0x40, 'Etikett kann nicht eingezogen werden'],
  [0x80, 'Systemfehler'],
]

function parseStatus(data: Uint8Array): PrinterStatusInfo {
  const error1 = data[8] ?? 0
  const error2 = data[9] ?? 0
  const mediaWidthMm = data[10] ?? 0
  const mediaTypeRaw = data[11] ?? 0
  const mediaLengthMm = data[17] ?? 0
  const statusType = data[18] ?? 0

  const errors = [
    ...ERROR_1.filter(([mask]) => error1 & mask),
    ...ERROR_2.filter(([mask]) => error2 & mask),
  ].map(([, message]) => message)
  const hasError = error1 !== 0 || error2 !== 0 || statusType === STATUS_ERROR
  if (hasError && errors.length === 0) {
    errors.push(`Unbekannter Druckerfehler (Code ${error1.toString(16)}/${error2.toString(16)})`)
  }

  return {
    raw: data,
    mediaWidthMm,
    mediaType: mediaTypeRaw === 0x0a ? 'continuous' : mediaTypeRaw === 0x0b ? 'die-cut' : 'unknown',
    mediaLengthMm,
    error1,
    error2,
    statusType,
    hasError,
    wrongMedia: (error2 & 0x01) !== 0,
    errorMessages: errors,
  }
}

export function isWebUSBSupported(): boolean {
  return 'usb' in navigator
}

export { BROTHER_VENDOR_ID }
