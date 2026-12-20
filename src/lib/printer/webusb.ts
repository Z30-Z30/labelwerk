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

/**
 * Request status from the printer (32-byte response).
 * Send ESC i S first, then read the response.
 */
export async function requestStatus(device: USBDevice): Promise<PrinterStatusInfo> {
  const iface = device.configuration!.interfaces[0]
  const alternate = iface.alternates[0]
  const outEp = alternate.endpoints.find(e => e.direction === 'out')
  const inEp = alternate.endpoints.find(e => e.direction === 'in')

  if (!outEp || !inEp) {
    throw new Error('Endpoints nicht gefunden')
  }

  // Send status request command: ESC i S
  await device.transferOut(outEp.endpointNumber, new Uint8Array([0x1b, 0x69, 0x53]))

  // Read 32-byte response
  const result = await device.transferIn(inEp.endpointNumber, 32)
  const data = new Uint8Array(result.data!.buffer)

  return parseStatus(data)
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
  errorMessages: string[]
}

function parseStatus(data: Uint8Array): PrinterStatusInfo {
  const error1 = data[8] ?? 0
  const error2 = data[9] ?? 0
  const mediaWidthMm = data[10] ?? 0
  const mediaTypeRaw = data[11] ?? 0
  const mediaLengthMm = data[17] ?? 0
  const statusType = data[18] ?? 0

  const errors: string[] = []
  if (error1 & 0x01) errors.push('Kein Medium eingelegt')
  if (error1 & 0x02) errors.push('Ende des Mediums')
  if (error1 & 0x04) errors.push('Schneider blockiert')
  if (error2 & 0x04) errors.push('Uebertragungsfehler')
  if (error2 & 0x10) errors.push('Abdeckung offen')
  if (error2 & 0x40) errors.push('Einzugsfehler')
  if (error2 & 0x80) errors.push('Systemfehler')

  return {
    raw: data,
    mediaWidthMm,
    mediaType: mediaTypeRaw === 0x0a ? 'continuous' : mediaTypeRaw === 0x0b ? 'die-cut' : 'unknown',
    mediaLengthMm,
    error1,
    error2,
    statusType,
    hasError: errors.length > 0,
    errorMessages: errors,
  }
}

export function isWebUSBSupported(): boolean {
  return 'usb' in navigator
}

export { BROTHER_VENDOR_ID }
