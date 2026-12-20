import type { LabelSize } from '../../types'

// ── Constants ──
export const DPI = 300
export const MM_PER_INCH = 25.4

export function mmToPx(mm: number): number {
  return Math.round((mm / MM_PER_INCH) * DPI)
}

export function pxToMm(px: number): number {
  return (px / DPI) * MM_PER_INCH
}

export const DISPLAY_SCALE = 0.5

// ── Printer Models ──
export interface PrinterModel {
  id: string
  name: string
  maxWidthMm: number
  bytesPerRow: number
  pixelsPerRow: number
  dpi: number
  hasCutter: boolean
  supportsCompression: boolean
  supportsTwoColor: boolean
  usbProductIds: number[]
}

export const PRINTER_MODELS: PrinterModel[] = [
  // Standard Width (62mm)
  { id: 'ql-500',    name: 'QL-500',    maxWidthMm: 62,  bytesPerRow: 90,  pixelsPerRow: 720,  dpi: 300, hasCutter: false, supportsCompression: false, supportsTwoColor: false, usbProductIds: [0x2015] },
  { id: 'ql-550',    name: 'QL-550',    maxWidthMm: 62,  bytesPerRow: 90,  pixelsPerRow: 720,  dpi: 300, hasCutter: true,  supportsCompression: false, supportsTwoColor: false, usbProductIds: [0x2016] },
  { id: 'ql-560',    name: 'QL-560',    maxWidthMm: 62,  bytesPerRow: 90,  pixelsPerRow: 720,  dpi: 300, hasCutter: true,  supportsCompression: false, supportsTwoColor: false, usbProductIds: [0x2027] },
  { id: 'ql-570',    name: 'QL-570',    maxWidthMm: 62,  bytesPerRow: 90,  pixelsPerRow: 720,  dpi: 300, hasCutter: true,  supportsCompression: false, supportsTwoColor: false, usbProductIds: [0x2028] },
  { id: 'ql-580n',   name: 'QL-580N',   maxWidthMm: 62,  bytesPerRow: 90,  pixelsPerRow: 720,  dpi: 300, hasCutter: true,  supportsCompression: true,  supportsTwoColor: false, usbProductIds: [0x2029] },
  { id: 'ql-600',    name: 'QL-600',    maxWidthMm: 62,  bytesPerRow: 90,  pixelsPerRow: 720,  dpi: 300, hasCutter: true,  supportsCompression: false, supportsTwoColor: false, usbProductIds: [0x20C0] },
  { id: 'ql-650td',  name: 'QL-650TD',  maxWidthMm: 62,  bytesPerRow: 90,  pixelsPerRow: 720,  dpi: 300, hasCutter: true,  supportsCompression: true,  supportsTwoColor: false, usbProductIds: [0x201B] },
  { id: 'ql-700',    name: 'QL-700',    maxWidthMm: 62,  bytesPerRow: 90,  pixelsPerRow: 720,  dpi: 300, hasCutter: true,  supportsCompression: false, supportsTwoColor: false, usbProductIds: [0x2042, 0x2049] },
  { id: 'ql-710w',   name: 'QL-710W',   maxWidthMm: 62,  bytesPerRow: 90,  pixelsPerRow: 720,  dpi: 300, hasCutter: true,  supportsCompression: true,  supportsTwoColor: false, usbProductIds: [0x2043] },
  { id: 'ql-720nw',  name: 'QL-720NW',  maxWidthMm: 62,  bytesPerRow: 90,  pixelsPerRow: 720,  dpi: 300, hasCutter: true,  supportsCompression: true,  supportsTwoColor: false, usbProductIds: [0x2044, 0x204D] },
  { id: 'ql-800',    name: 'QL-800',    maxWidthMm: 62,  bytesPerRow: 90,  pixelsPerRow: 720,  dpi: 300, hasCutter: true,  supportsCompression: false, supportsTwoColor: true,  usbProductIds: [0x209B] },
  { id: 'ql-810w',   name: 'QL-810W',   maxWidthMm: 62,  bytesPerRow: 90,  pixelsPerRow: 720,  dpi: 300, hasCutter: true,  supportsCompression: true,  supportsTwoColor: true,  usbProductIds: [0x209C] },
  { id: 'ql-820nwb', name: 'QL-820NWB', maxWidthMm: 62,  bytesPerRow: 90,  pixelsPerRow: 720,  dpi: 300, hasCutter: true,  supportsCompression: true,  supportsTwoColor: true,  usbProductIds: [0x209D] },
  // Wide Format (102-104mm)
  { id: 'ql-1050',    name: 'QL-1050',    maxWidthMm: 102, bytesPerRow: 162, pixelsPerRow: 1296, dpi: 300, hasCutter: true, supportsCompression: true, supportsTwoColor: false, usbProductIds: [0x2020] },
  { id: 'ql-1060n',   name: 'QL-1060N',   maxWidthMm: 102, bytesPerRow: 162, pixelsPerRow: 1296, dpi: 300, hasCutter: true, supportsCompression: true, supportsTwoColor: false, usbProductIds: [0x202A] },
  { id: 'ql-1100',    name: 'QL-1100',    maxWidthMm: 103, bytesPerRow: 162, pixelsPerRow: 1296, dpi: 300, hasCutter: true, supportsCompression: true, supportsTwoColor: false, usbProductIds: [0x20A7, 0x20A9] },
  { id: 'ql-1110nwb', name: 'QL-1110NWB', maxWidthMm: 103, bytesPerRow: 162, pixelsPerRow: 1296, dpi: 300, hasCutter: true, supportsCompression: true, supportsTwoColor: false, usbProductIds: [0x20A8, 0x20AA] },
  { id: 'ql-1115nwb', name: 'QL-1115NWB', maxWidthMm: 103, bytesPerRow: 162, pixelsPerRow: 1296, dpi: 300, hasCutter: true, supportsCompression: true, supportsTwoColor: false, usbProductIds: [0x20AB, 0x20AC] },
]

export const DEFAULT_PRINTER = PRINTER_MODELS.find(p => p.id === 'ql-700')!

export function findPrinterByProductId(productId: number): PrinterModel | undefined {
  return PRINTER_MODELS.find(p => p.usbProductIds.includes(productId))
}

// ── Label Sizes ──
// Heights: null = continuous/endless roll

export const LABEL_SIZES: LabelSize[] = [
  // ── Endlos-Rollen (Standard 62mm) ──
  { id: 'dk-22205', name: 'DK-22205', widthMm: 62,  heightMm: null, widthPx: mmToPx(62),  heightPx: mmToPx(100), description: 'Endlosrolle 62mm (Papier weiss)' },
  { id: 'dk-22210', name: 'DK-22210', widthMm: 29,  heightMm: null, widthPx: mmToPx(29),  heightPx: mmToPx(80),  description: 'Endlosrolle 29mm (Papier weiss)' },
  { id: 'dk-22211', name: 'DK-22211', widthMm: 29,  heightMm: null, widthPx: mmToPx(29),  heightPx: mmToPx(80),  description: 'Endlosrolle 29mm (Folie weiss)' },
  { id: 'dk-22212', name: 'DK-22212', widthMm: 62,  heightMm: null, widthPx: mmToPx(62),  heightPx: mmToPx(100), description: 'Endlosrolle 62mm (Folie weiss)' },
  { id: 'dk-22214', name: 'DK-22214', widthMm: 12,  heightMm: null, widthPx: mmToPx(12),  heightPx: mmToPx(60),  description: 'Endlosrolle 12mm (Folie weiss)' },
  { id: 'dk-22223', name: 'DK-22223', widthMm: 50,  heightMm: null, widthPx: mmToPx(50),  heightPx: mmToPx(80),  description: 'Endlosrolle 50mm (Papier weiss)' },
  { id: 'dk-22225', name: 'DK-22225', widthMm: 38,  heightMm: null, widthPx: mmToPx(38),  heightPx: mmToPx(80),  description: 'Endlosrolle 38mm (Papier weiss)' },
  { id: 'dk-22251', name: 'DK-22251', widthMm: 62,  heightMm: null, widthPx: mmToPx(62),  heightPx: mmToPx(100), description: 'Endlosrolle 62mm (Papier weiss, 2-farbig)' },
  { id: 'dk-44205', name: 'DK-44205', widthMm: 62,  heightMm: null, widthPx: mmToPx(62),  heightPx: mmToPx(100), description: 'Endlosrolle 62mm (ablösbar)' },
  { id: 'dk-44605', name: 'DK-44605', widthMm: 62,  heightMm: null, widthPx: mmToPx(62),  heightPx: mmToPx(100), description: 'Endlosrolle 62mm (Papier gelb, ablösbar)' },

  // ── Endlos-Rollen (Breitformat 102-104mm) ──
  { id: 'dk-22243', name: 'DK-22243', widthMm: 102, heightMm: null, widthPx: mmToPx(102), heightPx: mmToPx(120), description: 'Endlosrolle 102mm (Papier weiss)' },
  { id: 'dk-22246', name: 'DK-22246', widthMm: 104, heightMm: null, widthPx: mmToPx(104), heightPx: mmToPx(120), description: 'Endlosrolle 104mm (Papier weiss)' },

  // ── Gestanzte Etiketten (Standard) ──
  { id: 'dk-11201', name: 'DK-11201', widthMm: 29,  heightMm: 90,  widthPx: mmToPx(29),  heightPx: mmToPx(90),  description: 'Adress-Etiketten 29x90mm' },
  { id: 'dk-11202', name: 'DK-11202', widthMm: 62,  heightMm: 100, widthPx: mmToPx(62),  heightPx: mmToPx(100), description: 'Versand-Etiketten 62x100mm' },
  { id: 'dk-11203', name: 'DK-11203', widthMm: 17,  heightMm: 87,  widthPx: mmToPx(17),  heightPx: mmToPx(87),  description: 'Ordner-Etiketten 17x87mm' },
  { id: 'dk-11204', name: 'DK-11204', widthMm: 17,  heightMm: 54,  widthPx: mmToPx(17),  heightPx: mmToPx(54),  description: 'Mehrzweck-Etiketten 17x54mm' },
  { id: 'dk-11207', name: 'DK-11207', widthMm: 29,  heightMm: 62,  widthPx: mmToPx(29),  heightPx: mmToPx(62),  description: 'CD/DVD-Etiketten 58mm (rund)' },
  { id: 'dk-11208', name: 'DK-11208', widthMm: 38,  heightMm: 90,  widthPx: mmToPx(38),  heightPx: mmToPx(90),  description: 'Adress-Etiketten 38x90mm (gross)' },
  { id: 'dk-11209', name: 'DK-11209', widthMm: 29,  heightMm: 62,  widthPx: mmToPx(29),  heightPx: mmToPx(62),  description: 'Adress-Etiketten 29x62mm (klein)' },
  { id: 'dk-11218', name: 'DK-11218', widthMm: 24,  heightMm: 24,  widthPx: mmToPx(24),  heightPx: mmToPx(24),  description: 'Runde Etiketten 24mm' },
  { id: 'dk-11219', name: 'DK-11219', widthMm: 12,  heightMm: 12,  widthPx: mmToPx(12),  heightPx: mmToPx(12),  description: 'Runde Etiketten 12mm' },
  { id: 'dk-11220', name: 'DK-11220', widthMm: 39,  heightMm: 48,  widthPx: mmToPx(39),  heightPx: mmToPx(48),  description: 'Mehrzweck-Etiketten 39x48mm' },
  { id: 'dk-11221', name: 'DK-11221', widthMm: 23,  heightMm: 23,  widthPx: mmToPx(23),  heightPx: mmToPx(23),  description: 'Quadrat-Etiketten 23x23mm' },
  { id: 'dk-11240', name: 'DK-11240', widthMm: 60,  heightMm: 86,  widthPx: mmToPx(60),  heightPx: mmToPx(86),  description: 'Barcode-Etiketten 60x86mm' },
  { id: 'dk-11241', name: 'DK-11241', widthMm: 52,  heightMm: 29,  widthPx: mmToPx(52),  heightPx: mmToPx(29),  description: 'Namensschilder 52x29mm' },

  // ── Gestanzte Etiketten (Breitformat) ──
  { id: 'dk-11234', name: 'DK-11234', widthMm: 102, heightMm: 51,  widthPx: mmToPx(102), heightPx: mmToPx(51),  description: 'Namensschilder 102x51mm' },
  { id: 'dk-1241',  name: 'DK-1241',  widthMm: 102, heightMm: 152, widthPx: mmToPx(102), heightPx: mmToPx(152), description: 'Versand-Etiketten 102x152mm (4x6")' },
  { id: 'dk-11247', name: 'DK-11247', widthMm: 104, heightMm: 164, widthPx: mmToPx(104), heightPx: mmToPx(164), description: 'Versand-Etiketten 104x164mm (gross)' },
]

export const DEFAULT_LABEL_SIZE = LABEL_SIZES.find(l => l.id === 'dk-11201')!

// ── Custom label constraints ──
export const CUSTOM_LABEL_LIMITS = {
  minWidthMm: 12,
  maxWidthStandard: 62,
  maxWidthWide: 104,
  minLengthMm: 10,
  maxLengthMm: 1000,
}

// ── Printer-specific dot widths (for raster alignment) ──
export const PRINT_WIDTH_DOTS: Record<number, number> = {
  12: 142, 17: 201, 23: 272, 24: 284,
  29: 342, 38: 449, 39: 461, 50: 590,
  52: 614, 54: 636, 58: 688, 60: 708,
  62: 732, 102: 1200, 103: 1224, 104: 1224,
}

export function getPrintWidthDots(widthMm: number): number {
  return PRINT_WIDTH_DOTS[widthMm] ?? mmToPx(widthMm)
}

// Filter labels compatible with a printer
export function getLabelsForPrinter(printer: PrinterModel): LabelSize[] {
  return LABEL_SIZES.filter(l => l.widthMm <= printer.maxWidthMm)
}
