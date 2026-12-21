/**
 * Brother QL raster protocol
 * References: Brother's raster command references (QL-500 … QL-700, QL-800
 * series, QL-1100 series) and the open-source project brother_ql.
 *
 * - A raster line has as many bits as the print head has pins: 720 (90 bytes)
 *   or, on the wide models, 1296 (162 bytes)
 * - A raster line starts at the right-margin side of the head, so narrow
 *   rolls occupy the first bits of each line
 * - Die-cut media = 0x0B, continuous = 0x0A
 * - Which commands a job contains depends on the model (see models.ts): the
 *   QL-700, for one, takes no mode switch (1B 69 61) and no compression
 *   command (4D)
 */

import type { Canvas } from 'fabric'
import type { PrintGeometry } from './labels'
import type { PrinterModel } from './models'

interface RasterOptions {
  printer: PrinterModel
  labelWidthMm: number
  /** Length the roll reports for die-cut labels in mm, null for continuous tape */
  labelLengthMm: number | null
  rasterLines: number
  feedMarginDots: number
}

/** One bit per dot; with a red plane the job is printed in black and red */
export interface RasterPlanes {
  black: Uint8Array
  red?: Uint8Array
}

/**
 * Export the Fabric.js canvas for printing.
 *
 * Editor canvas: width = label length, height = roll width.
 * Printer raster: each line runs across the roll, lines follow the length.
 *
 * The canvas shows the whole label. Only the print area is sent: the printer
 * cannot reach the outer 1.5 mm of the roll, nor the first and last 3 mm of a
 * die-cut label, so those strips are cropped rather than squeezed — what is
 * drawn at a position on screen is printed at that position on the label.
 */
export function exportCanvasForPrint(fabricCanvas: Canvas, geometry: PrintGeometry): ImageData {
  // Deselect all objects to avoid printing selection handles
  const activeObj = fabricCanvas.getActiveObject()
  fabricCanvas.discardActiveObject()
  fabricCanvas.renderAll()

  // Read source pixels directly from the Fabric lower canvas.
  // Its backing store may be scaled by devicePixelRatio; sampling by ratio
  // below makes that irrelevant.
  const srcEl = fabricCanvas.lowerCanvasEl
  const srcCtx = srcEl.getContext('2d')!
  const srcW = srcEl.width
  const srcH = srcEl.height
  const srcPixels = new Uint32Array(srcCtx.getImageData(0, 0, srcW, srcH).data.buffer)

  // Restore selection after reading pixels
  if (activeObj) {
    fabricCanvas.setActiveObject(activeObj)
    fabricCanvas.renderAll()
  }

  const { tapeDots, firstPin, areaPins, widthOffsetDots, labelLengthDots, lengthOffsetDots, rasterLines } = geometry

  // Destination: one raster line per row, as wide as the print head; white
  const dstW = geometry.headPins
  const dst = new Uint8ClampedArray(dstW * rasterLines * 4)
  const dstPixels = new Uint32Array(dst.buffer)
  dstPixels.fill(0xffffffff)

  // Across the roll: raster bit → canvas row (nearest neighbour, taken at the
  // dot's centre). Multiplying before dividing keeps the result exact when the
  // canvas has as many pixels as the label has dots; dividing first would now
  // and then land one pixel short and print a row twice.
  const srcRowOffset = new Int32Array(areaPins)
  for (let i = 0; i < areaPins; i++) {
    const sy = Math.min(Math.floor(((widthOffsetDots + i + 0.5) * srcH) / tapeDots), srcH - 1)
    srcRowOffset[i] = sy * srcW
  }

  // Along the label: raster line → canvas column. Lines beyond the designed
  // length (padding up to the printer's minimum length) stay white.
  const contentLines = Math.min(rasterLines, labelLengthDots - lengthOffsetDots)
  for (let line = 0; line < contentLines; line++) {
    const sx = Math.min(Math.floor(((lengthOffsetDots + line + 0.5) * srcW) / labelLengthDots), srcW - 1)
    const dstRow = line * dstW + firstPin
    for (let i = 0; i < areaPins; i++) {
      dstPixels[dstRow + i] = srcPixels[srcRowOffset[i] + sx]
    }
  }

  return new ImageData(dst, dstW, rasterLines)
}

/**
 * Convert RGBA ImageData to one bit per dot.
 *
 * With `twoColor` clearly red dots go to a plane of their own (black/red
 * rolls); everything else that is dark is black.
 */
export function imageToPlanes(
  imageData: ImageData,
  twoColor: boolean = false,
  threshold: number = 128,
): RasterPlanes {
  const { width, height, data } = imageData
  const bytesPerRow = Math.ceil(width / 8)
  const black = new Uint8Array(bytesPerRow * height)
  const red = twoColor ? new Uint8Array(bytesPerRow * height) : undefined

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4
      const r = data[idx]
      const g = data[idx + 1]
      const b = data[idx + 2]
      if (data[idx + 3] <= 128) continue

      const bit = 1 << (7 - (x % 8))
      const byteIdx = y * bytesPerRow + (x >> 3)
      if (red && r >= 150 && r - Math.max(g, b) >= 80) {
        red[byteIdx] |= bit
      } else if (0.299 * r + 0.587 * g + 0.114 * b < threshold) {
        black[byteIdx] |= bit
      }
    }
  }

  return { black, red }
}

/**
 * Generate the complete raster command sequence for one label.
 */
export function generateRasterCommands(
  planes: RasterPlanes,
  options: RasterOptions,
): Uint8Array {
  const { printer, labelWidthMm, labelLengthMm, rasterLines, feedMarginDots } = options
  const isContinuous = labelLengthMm === null
  const twoColor = planes.red !== undefined
  const bytesPerRow = printer.bytesPerRow

  // Models that know other command languages as well are switched to raster
  // commands: before anything else, so the bytes that follow are not read in
  // another language, and again after "initialize" (as brother_ql does it).
  const rasterMode = printer.modeSwitch ? [0x1b, 0x69, 0x61, 0x01] : []

  const header = [
    // 2. Initialize: ESC @
    0x1b, 0x40,

    // 3. Raster commands
    ...rasterMode,

    // 4. Print information: ESC i z
    // The printer compares kind, width and length with the loaded roll and
    // refuses the job (red LED) if they differ.
    0x1b, 0x69, 0x7a,
    isContinuous ? 0xc6 : 0xce, // valid flags: kind, width, (length,) quality, recover
    isContinuous ? 0x0a : 0x0b, // media type
    labelWidthMm & 0xff,
    isContinuous ? 0x00 : (labelLengthMm & 0xff),
    rasterLines & 0xff,
    (rasterLines >> 8) & 0xff,
    (rasterLines >> 16) & 0xff,
    (rasterLines >> 24) & 0xff,
    0x00, // first page
    0x00, // reserved

    // 5. Auto cut ON, cut every 1 label — printers with a cutter
    ...(printer.hasCutter ? [0x1b, 0x69, 0x4d, 0x40, 0x1b, 0x69, 0x41, 0x01] : []),

    // 6. Expanded mode: cut at end, 300 dpi, bit 0 = black and red
    ...(printer.expandedMode ? [0x1b, 0x69, 0x4b, 0x08 | (twoColor ? 0x01 : 0x00)] : []),

    // 7. Margins
    0x1b, 0x69, 0x64, feedMarginDots & 0xff, (feedMarginDots >> 8) & 0xff,

    // 8. No compression — said explicitly to the models that could expect it
    ...(printer.compression ? [0x4d, 0x00] : []),
  ]

  // One pre-sized buffer instead of pushing ~100k numbers one by one.
  const ROW_SIZE = 3 + bytesPerRow
  const rowsPerLine = twoColor ? 2 : 1
  const commands = new Uint8Array(rasterMode.length + printer.invalidateBytes + header.length + rasterLines * rowsPerLine * ROW_SIZE + 1)
  commands.set(rasterMode, 0)

  // 1. Invalidate: null bytes (the buffer is zero-initialised)
  let pos = rasterMode.length + printer.invalidateBytes
  commands.set(header, pos)
  pos += header.length

  // 9. Raster data, one line per row of pins. Black only: "g 00 n". Black and
  // red: "w 01 n" (black) followed by "w 02 n" (red) for every line.
  const row = (plane: Uint8Array, y: number, command: number, parameter: number) => {
    commands[pos] = command
    commands[pos + 1] = parameter
    commands[pos + 2] = bytesPerRow
    commands.set(plane.subarray(y * bytesPerRow, (y + 1) * bytesPerRow), pos + 3)
    pos += ROW_SIZE
  }
  for (let y = 0; y < rasterLines; y++) {
    if (planes.red) {
      row(planes.black, y, 0x77, 0x01)
      row(planes.red, y, 0x77, 0x02)
    } else {
      row(planes.black, y, 0x67, 0x00)
    }
  }

  // 10. Print last page
  commands[pos] = 0x1a

  return commands
}
