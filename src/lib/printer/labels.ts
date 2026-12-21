import type { LabelSize } from '../../types'
import { type PrinterModel } from './models'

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

// ── Printer models ──
export {
  PRINTER_MODELS, DEFAULT_PRINTER, findPrinterByProductId, type PrinterModel,
} from './models'

// ── Label Sizes ──
// Heights: null = continuous/endless roll

// The ids are what saved labels and templates refer to. Four of them date from
// before the roll numbers were corrected and no longer match the name shown
// (id "dk-11240" is the roll DK-11234, and so on) — they must stay as they are.
export const LABEL_SIZES: LabelSize[] = [
  // ── Endlos-Rollen (Standard 62mm) ──
  { id: 'dk-22205', name: 'DK-22205', widthMm: 62,  heightMm: null, widthPx: mmToPx(62),  heightPx: mmToPx(100), description: 'Endlosrolle 62mm (Papier weiss)' },
  { id: 'dk-22210', name: 'DK-22210', widthMm: 29,  heightMm: null, widthPx: mmToPx(29),  heightPx: mmToPx(80),  description: 'Endlosrolle 29mm (Papier weiss)' },
  { id: 'dk-22211', name: 'DK-22211', widthMm: 29,  heightMm: null, widthPx: mmToPx(29),  heightPx: mmToPx(80),  description: 'Endlosrolle 29mm (Folie weiss)' },
  { id: 'dk-22212', name: 'DK-22212', widthMm: 62,  heightMm: null, widthPx: mmToPx(62),  heightPx: mmToPx(100), description: 'Endlosrolle 62mm (Folie weiss)' },
  { id: 'dk-22214', name: 'DK-22214', widthMm: 12,  heightMm: null, widthPx: mmToPx(12),  heightPx: mmToPx(60),  description: 'Endlosrolle 12mm (Folie weiss)' },
  { id: 'dk-22223', name: 'DK-22223', widthMm: 50,  heightMm: null, widthPx: mmToPx(50),  heightPx: mmToPx(80),  description: 'Endlosrolle 50mm (Papier weiss)' },
  { id: 'dk-22225', name: 'DK-22225', widthMm: 38,  heightMm: null, widthPx: mmToPx(38),  heightPx: mmToPx(80),  description: 'Endlosrolle 38mm (Papier weiss)' },
  { id: 'dk-22251', name: 'DK-22251', widthMm: 62,  heightMm: null, widthPx: mmToPx(62),  heightPx: mmToPx(100), description: 'Endlosrolle 62mm (Papier weiss, Druck schwarz/rot)' },
  { id: 'dk-44205', name: 'DK-44205', widthMm: 62,  heightMm: null, widthPx: mmToPx(62),  heightPx: mmToPx(100), description: 'Endlosrolle 62mm (ablösbar)' },
  { id: 'dk-44605', name: 'DK-44605', widthMm: 62,  heightMm: null, widthPx: mmToPx(62),  heightPx: mmToPx(100), description: 'Endlosrolle 62mm (Papier gelb, ablösbar)' },

  // ── Endlos-Rollen (Breitformat 102-104mm) ──
  { id: 'dk-22243', name: 'DK-22243', widthMm: 102, heightMm: null, widthPx: mmToPx(102), heightPx: mmToPx(120), description: 'Endlosrolle 102mm (Papier weiss)' },
  { id: 'dk-22246', name: 'DK-22246', widthMm: 104, heightMm: null, widthPx: mmToPx(104), heightPx: mmToPx(120), description: 'Endlosrolle 103mm (Papier weiss)' },

  // ── Gestanzte Etiketten (Standard) ──
  { id: 'dk-11201', name: 'DK-11201', widthMm: 29,  heightMm: 90,  widthPx: mmToPx(29),  heightPx: mmToPx(90),  description: 'Adress-Etiketten 29x90mm' },
  { id: 'dk-11202', name: 'DK-11202', widthMm: 62,  heightMm: 100, widthPx: mmToPx(62),  heightPx: mmToPx(100), description: 'Versand-Etiketten 62x100mm' },
  { id: 'dk-11203', name: 'DK-11203', widthMm: 17,  heightMm: 87,  widthPx: mmToPx(17),  heightPx: mmToPx(87),  description: 'Ordner-Etiketten 17x87mm' },
  { id: 'dk-11204', name: 'DK-11204', widthMm: 17,  heightMm: 54,  widthPx: mmToPx(17),  heightPx: mmToPx(54),  description: 'Mehrzweck-Etiketten 17x54mm' },
  { id: 'dk-11207', name: 'DK-11207', widthMm: 58,  heightMm: 58,  widthPx: mmToPx(58),  heightPx: mmToPx(58),  description: 'CD/DVD-Etiketten 58mm (rund)' },
  { id: 'dk-11208', name: 'DK-11208', widthMm: 38,  heightMm: 90,  widthPx: mmToPx(38),  heightPx: mmToPx(90),  description: 'Adress-Etiketten 38x90mm (gross)' },
  { id: 'dk-11209', name: 'DK-11209', widthMm: 62,  heightMm: 29,  widthPx: mmToPx(62),  heightPx: mmToPx(29),  description: 'Adress-Etiketten 62x29mm (klein)' },
  { id: 'dk-11218', name: 'DK-11218', widthMm: 24,  heightMm: 24,  widthPx: mmToPx(24),  heightPx: mmToPx(24),  description: 'Runde Etiketten 24mm' },
  { id: 'dk-11219', name: 'DK-11219', widthMm: 12,  heightMm: 12,  widthPx: mmToPx(12),  heightPx: mmToPx(12),  description: 'Runde Etiketten 12mm' },
  { id: 'dk-11220', name: 'DK-11220', widthMm: 39,  heightMm: 48,  widthPx: mmToPx(39),  heightPx: mmToPx(48),  description: 'Mehrzweck-Etiketten 39x48mm' },
  { id: 'dk-11221', name: 'DK-11221', widthMm: 23,  heightMm: 23,  widthPx: mmToPx(23),  heightPx: mmToPx(23),  description: 'Quadrat-Etiketten 23x23mm' },
  { id: 'dk-11240', name: 'DK-11234', widthMm: 60,  heightMm: 86,  widthPx: mmToPx(60),  heightPx: mmToPx(86),  description: 'Namensschilder 60x86mm' },
  { id: 'dk-11241', name: '52 x 29 mm', widthMm: 52,  heightMm: 29,  widthPx: mmToPx(52),  heightPx: mmToPx(29),  description: 'Etiketten 52x29mm' },
  { id: 'dk-3235',  name: 'DK-3235',  widthMm: 54,  heightMm: 29,  widthPx: mmToPx(54),  heightPx: mmToPx(29),  description: 'Etiketten 54x29mm (ablösbar)' },
  { id: 'dk-29x42', name: '29 x 42 mm', widthMm: 29,  heightMm: 42,  widthPx: mmToPx(29),  heightPx: mmToPx(42),  description: 'Etiketten 29x42mm' },

  // ── Gestanzte Etiketten (Breitformat) ──
  { id: 'dk-11234', name: 'DK-11240', widthMm: 102, heightMm: 51,  widthPx: mmToPx(102), heightPx: mmToPx(51),  description: 'Barcode-Etiketten 102x51mm' },
  { id: 'dk-1241',  name: 'DK-11241', widthMm: 102, heightMm: 152, widthPx: mmToPx(102), heightPx: mmToPx(152), description: 'Versand-Etiketten 102x152mm (4x6")' },
  { id: 'dk-11247', name: 'DK-11247', widthMm: 104, heightMm: 164, widthPx: mmToPx(104), heightPx: mmToPx(164), description: 'Versand-Etiketten 103x164mm (gross)' },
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

/** A label with freely chosen dimensions (cut from an endless roll). */
export function createCustomLabel(widthMm: number, lengthMm: number | null): LabelSize {
  return {
    id: `custom-${widthMm}x${lengthMm ?? 'endlos'}`,
    name: 'Eigenes Format',
    widthMm,
    heightMm: lengthMm,
    widthPx: mmToPx(widthMm),
    heightPx: mmToPx(lengthMm ?? 80),
    description: `${widthMm}mm${lengthMm ? ` x ${lengthMm}mm` : ' endlos'} (benutzerdefiniert)`,
  }
}

/** Find a label by its id — catalogue labels as well as custom sizes ("custom-62x50", "custom-62xendlos"). */
export function resolveLabelSize(id: string): LabelSize | undefined {
  const known = LABEL_SIZES.find(l => l.id === id)
  if (known) return known
  const custom = /^custom-(\d+(?:\.\d+)?)x(endlos|\d+(?:\.\d+)?)$/.exec(id)
  if (!custom) return undefined
  return createCustomLabel(Number(custom[1]), custom[2] === 'endlos' ? null : Number(custom[2]))
}

// ── Print geometry ──
// From Brother's raster command references (QL-500 … QL-700: sections 3.2.2 and
// 3.2.5; QL-1100 series for the wide rolls), 300 dpi. The pin numbers are those
// of the 720-pin head; the 1296-pin head of the wide models adds a fixed number
// of pins to every right margin (PrinterModel.extraRightMarginPins).

/** Pins of the print head: [tape width, print area width, pins for right margin] */
type WidthGeometry = readonly [tapeDots: number, areaDots: number, rightMarginPins: number]

const CONTINUOUS_GEOMETRY: Record<number, WidthGeometry> = {
  12: [142, 106, 29],
  29: [342, 306, 6],
  38: [449, 413, 12],
  50: [590, 554, 12],
  54: [636, 590, 0],
  62: [732, 696, 12],
  102: [1200, 1164, 12],
  104: [1224, 1200, 12],
}

/**
 * Die-cut labels, keyed "width x length" in mm: width geometry, then label
 * length and print area length in dots. A last number is the length the roll
 * reports where that differs from its nominal size.
 */
const DIE_CUT_GEOMETRY: Record<string, readonly [...WidthGeometry, lengthDots: number, areaLengthDots: number, mediaLengthMm?: number]> = {
  '17x54': [201, 165, 0, 636, 566],
  '17x87': [201, 165, 0, 1026, 956],
  '23x23': [272, 202, 42, 272, 202],
  '29x42': [342, 306, 6, 495, 425],
  '29x90': [342, 306, 6, 1061, 991],
  '38x90': [449, 413, 12, 1061, 991],
  '39x48': [461, 425, 6, 565, 495],
  '52x29': [614, 578, 0, 341, 271],
  '54x29': [630, 598, 60, 341, 271],
  '60x86': [708, 672, 18, 1024, 954, 87],
  '62x29': [732, 696, 12, 341, 271],
  '62x100': [732, 696, 12, 1179, 1109],
  '102x51': [1200, 1164, 12, 596, 526],
  '102x152': [1200, 1164, 12, 1804, 1660, 153],
  '104x164': [1224, 1200, 12, 1941, 1822],
  '12x12': [142, 94, 113, 142, 94],
  '24x24': [284, 236, 42, 284, 236],
  '58x58': [688, 618, 51, 688, 618],
}

const CONTINUOUS_FEED_MARGIN = 35 // 3 mm, the minimum the printer allows

/** Rolls printed in black and red; only the two-colour models take them */
const TWO_COLOR_LABELS = new Set(['dk-22251'])

export function isTwoColorLabel(label: LabelSize): boolean {
  return TWO_COLOR_LABELS.has(label.id)
}

/**
 * A custom size is cut from an endless roll, so the printer has to be told
 * "continuous tape" — only Brother's pre-cut DK labels are die-cut media.
 */
export function isDieCutLabel(label: LabelSize): boolean {
  return label.heightMm !== null && !label.id.startsWith('custom-')
}

/** Length of a die-cut label as its roll reports it, in mm; 0 for continuous tape */
export function mediaLengthMm(label: LabelSize): number {
  if (!isDieCutLabel(label)) return 0
  return DIE_CUT_GEOMETRY[`${label.widthMm}x${label.heightMm}`]?.[5] ?? label.heightMm!
}

export interface PrintGeometry {
  dieCut: boolean
  /** Pins of the printer's head = pixels of one raster line */
  headPins: number
  /** Width of the roll in dots; the editor canvas spans this whole width */
  tapeDots: number
  /** First raster bit of the print area (raster lines start at the right margin) */
  firstPin: number
  /** Number of printable pins */
  areaPins: number
  /** Distance from the tape edge to the print area, in dots */
  widthOffsetDots: number
  /** Length of the label as designed in the editor, in dots */
  labelLengthDots: number
  /** Unprintable strip at the start of a die-cut label, in dots */
  lengthOffsetDots: number
  /** Number of raster lines to send */
  rasterLines: number
  /** Feed margin for the "set margin" command */
  feedMarginDots: number
}

export function getPrintGeometry(label: LabelSize, lengthMm: number, printer: PrinterModel): PrintGeometry {
  const dieCut = isDieCutLabel(label)
  const known = dieCut ? DIE_CUT_GEOMETRY[`${label.widthMm}x${label.heightMm}`] : undefined
  const [tapeDots, areaDots, labelMarginPins] = known
    ?? CONTINUOUS_GEOMETRY[label.widthMm]
    ?? [mmToPx(label.widthMm), Math.max(8, mmToPx(label.widthMm) - 36), 12]
  const headPins = printer.bytesPerRow * 8
  const rightMarginPins = labelMarginPins + printer.extraRightMarginPins
  const areaPins = Math.max(0, Math.min(areaDots, headPins - rightMarginPins))
  const widthOffsetDots = Math.round((tapeDots - areaDots) / 2)

  if (dieCut) {
    // The printer keeps a fixed strip free at both ends of a die-cut label;
    // only the print area in between is sent.
    const labelLengthDots = known ? known[3] : mmToPx(lengthMm)
    const rasterLines = known ? known[4] : Math.max(1, labelLengthDots - 70)
    return {
      dieCut, headPins, tapeDots, firstPin: rightMarginPins, areaPins, widthOffsetDots,
      labelLengthDots,
      lengthOffsetDots: Math.round((labelLengthDots - rasterLines) / 2),
      rasterLines,
      // Brother: margin 0 for die-cut labels, except 35 dots for the 12 mm round label
      feedMarginDots: label.widthMm === 12 && label.heightMm === 12 ? CONTINUOUS_FEED_MARGIN : 0,
    }
  }

  const labelLengthDots = mmToPx(lengthMm)
  return {
    dieCut, headPins, tapeDots, firstPin: rightMarginPins, areaPins, widthOffsetDots,
    labelLengthDots,
    lengthOffsetDots: 0,
    // Shorter than the printer's minimum is padded with white
    rasterLines: Math.max(printer.minLengthDots, labelLengthDots),
    feedMarginDots: CONTINUOUS_FEED_MARGIN,
  }
}

/** What the printer reports about the loaded roll */
export interface LoadedMedia {
  widthMm: number
  lengthMm: number // 0 for continuous tape
  type: 'die-cut' | 'continuous' | 'unknown'
}

/** Does the selected label fit the roll in the printer? The printer refuses the job if not. */
export function labelMatchesMedia(label: LabelSize, media: LoadedMedia): boolean {
  if (media.type === 'unknown') return false
  if (label.widthMm !== media.widthMm) return false
  if (!isDieCutLabel(label)) return media.type === 'continuous'
  return media.type === 'die-cut' && mediaLengthMm(label) === media.lengthMm
}

/** The catalogue label that corresponds to the loaded roll, if there is one */
export function findLabelForMedia(media: LoadedMedia): LabelSize | undefined {
  return LABEL_SIZES.find(label => labelMatchesMedia(label, media))
}

/** Can this printer print on that roll at all? */
export function printerTakesLabel(printer: PrinterModel, label: LabelSize): boolean {
  return label.widthMm <= printer.maxWidthMm && (printer.twoColor || !isTwoColorLabel(label))
}

// Filter labels compatible with a printer
export function getLabelsForPrinter(printer: PrinterModel): LabelSize[] {
  return LABEL_SIZES.filter(label => printerTakesLabel(printer, label))
}
