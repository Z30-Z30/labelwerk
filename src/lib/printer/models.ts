/**
 * The printers Labelwerk can print on, and what each of them needs.
 *
 * All of them speak Brother's QL raster protocol; the differences below decide
 * which commands a print job contains. The values follow Brother's raster
 * command references and the tables of the open-source project brother_ql,
 * whose jobs these printers are known to accept.
 *
 * `tested` is only true for a printer Labelwerk has really printed on. The
 * others get the job their documentation asks for, but nobody has confirmed
 * the result yet.
 */

/** How a printer can be reached */
export type PrinterConnection = 'usb' | 'lan' | 'wifi' | 'bluetooth'

export interface PrinterModel {
  id: string
  name: string
  /** Widest roll the printer takes, as the roll reports its width */
  maxWidthMm: number
  /** Bytes of one raster line: 90 (720-pin head) or 162 (1296-pin head) */
  bytesPerRow: number
  /** Pins the wide head adds to every roll's right margin */
  extraRightMarginPins: number
  /** Shortest label the printer accepts, in dots (300 dpi) */
  minLengthDots: number
  /** Zero bytes that clear whatever an interrupted job left behind */
  invalidateBytes: number
  /** Has several command languages and must be switched to raster first */
  modeSwitch: boolean
  hasCutter: boolean
  /** Takes the "expanded mode" command (cut at end, two colours) */
  expandedMode: boolean
  /** Takes the compression command (Labelwerk switches compression off with it) */
  compression: boolean
  /** Prints black and red on DK-22251 rolls */
  twoColor: boolean
  connections: PrinterConnection[]
  tested: boolean
  usbProductIds: number[]
}

type Overrides = Partial<Omit<PrinterModel, 'id' | 'name' | 'usbProductIds' | 'connections'>>

function model(name: string, usbProductIds: number[], connections: PrinterConnection[], overrides: Overrides = {}): PrinterModel {
  return {
    id: name.toLowerCase(),
    name,
    maxWidthMm: 62,
    bytesPerRow: 90,
    extraRightMarginPins: 0,
    minLengthDots: 150,
    invalidateBytes: 200,
    modeSwitch: true,
    hasCutter: true,
    expandedMode: true,
    compression: true,
    twoColor: false,
    connections,
    tested: false,
    usbProductIds,
    ...overrides,
  }
}

// The first USB-only generation knows nothing but raster
const RASTER_ONLY: Overrides = { modeSwitch: false, compression: false }
// 1296-pin head for rolls up to 102 or 104 mm
const WIDE: Overrides = { maxWidthMm: 102, bytesPerRow: 162, extraRightMarginPins: 44, minLengthDots: 295 }
const WIDE_1100: Overrides = { ...WIDE, maxWidthMm: 104, minLengthDots: 301 }
const TWO_COLOR: Overrides = { twoColor: true, invalidateBytes: 400 }

export const PRINTER_MODELS: PrinterModel[] = [
  // ── Rolls up to 62 mm ──
  model('QL-500', [0x2015], ['usb'], { ...RASTER_ONLY, minLengthDots: 295, hasCutter: false, expandedMode: false }),
  model('QL-550', [0x2016], ['usb'], { ...RASTER_ONLY, minLengthDots: 295 }),
  model('QL-560', [0x2027], ['usb'], { ...RASTER_ONLY, minLengthDots: 295 }),
  model('QL-570', [0x2028], ['usb'], RASTER_ONLY),
  model('QL-580N', [0x2029], ['usb', 'lan']),
  model('QL-600', [0x20C0], ['usb']),
  model('QL-650TD', [0x201B], ['usb'], { minLengthDots: 295 }),
  model('QL-700', [0x2042, 0x2049], ['usb'], { ...RASTER_ONLY, tested: true }),
  model('QL-710W', [0x2043], ['usb', 'wifi']),
  model('QL-720NW', [0x2044, 0x204D], ['usb', 'lan', 'wifi']),
  model('QL-800', [0x209B], ['usb'], { ...TWO_COLOR, compression: false }),
  model('QL-810W', [0x209C], ['usb', 'wifi'], TWO_COLOR),
  model('QL-820NWB', [0x209D], ['usb', 'lan', 'wifi', 'bluetooth'], TWO_COLOR),
  // ── Wide rolls ──
  model('QL-1050', [0x2020], ['usb'], WIDE),
  model('QL-1060N', [0x202A], ['usb', 'lan'], WIDE),
  model('QL-1100', [0x20A7, 0x20A9], ['usb'], WIDE_1100),
  model('QL-1110NWB', [0x20A8, 0x20AA], ['usb', 'lan', 'wifi', 'bluetooth'], WIDE_1100),
  model('QL-1115NWB', [0x20AB, 0x20AC], ['usb', 'lan', 'wifi', 'bluetooth'], WIDE_1100),
]

export const DEFAULT_PRINTER = PRINTER_MODELS.find(p => p.id === 'ql-700')!

export function findPrinterByProductId(productId: number): PrinterModel | undefined {
  return PRINTER_MODELS.find(p => p.usbProductIds.includes(productId))
}

export function findPrinterById(id: string | null | undefined): PrinterModel | undefined {
  return PRINTER_MODELS.find(p => p.id === id)
}

/** Reachable over the network: the server can send jobs straight to the printer's address */
export function hasNetwork(printer: PrinterModel): boolean {
  return printer.connections.includes('lan') || printer.connections.includes('wifi')
}

// ── The model the user (or a connected printer) chose ──

const MODEL_KEY = 'ptouch-printer-model'

export function loadPrinterModel(): PrinterModel {
  try {
    return findPrinterById(localStorage.getItem(MODEL_KEY)) ?? DEFAULT_PRINTER
  } catch {
    return DEFAULT_PRINTER
  }
}

export function savePrinterModel(printer: PrinterModel) {
  try {
    localStorage.setItem(MODEL_KEY, printer.id)
  } catch { /* private mode: the choice lasts until the page is closed */ }
}
