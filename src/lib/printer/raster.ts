/**
 * Brother QL raster protocol (720-pin models: QL-500 … QL-820NWB)
 * Reference: Brother "Raster Command Reference QL-500/550/560/570/580N/650TD/700"
 * and pklaus/brother_ql.
 *
 * - The QL-700 takes no mode switch (1B 69 61) and no compression command (4D)
 * - Print head = 720 pins = 90 bytes per raster line
 * - A raster line starts at the right-margin side of the head, so narrow
 *   rolls occupy the first bits of each line
 * - Die-cut media = 0x0B, continuous = 0x0A
 */

import type { Canvas } from 'fabric'
import type { PrintGeometry } from './labels'

interface RasterOptions {
  labelWidthMm: number
  /** Label length in mm for die-cut labels, null for continuous tape */
  labelLengthMm: number | null
  rasterLines: number
  feedMarginDots: number
}

// 720-pin print head
const DEVICE_PX = 720
const BYTES_PER_ROW = 90 // 720 / 8
const INVALIDATE_BYTES = 200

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

  // Destination: 720 x rasterLines, white
  const dstW = DEVICE_PX
  const dst = new Uint8ClampedArray(dstW * rasterLines * 4)
  const dstPixels = new Uint32Array(dst.buffer)
  dstPixels.fill(0xffffffff)

  // Across the roll: raster bit → canvas row (nearest neighbour)
  const srcRowOffset = new Int32Array(areaPins)
  for (let i = 0; i < areaPins; i++) {
    const sy = Math.min(Math.floor(((widthOffsetDots + i) / tapeDots) * srcH), srcH - 1)
    srcRowOffset[i] = sy * srcW
  }

  // Along the label: raster line → canvas column. Lines beyond the designed
  // length (padding up to the printer's minimum length) stay white.
  const contentLines = Math.min(rasterLines, labelLengthDots - lengthOffsetDots)
  for (let line = 0; line < contentLines; line++) {
    const sx = Math.min(Math.floor(((lengthOffsetDots + line) / labelLengthDots) * srcW), srcW - 1)
    const dstRow = line * dstW + firstPin
    for (let i = 0; i < areaPins; i++) {
      dstPixels[dstRow + i] = srcPixels[srcRowOffset[i] + sx]
    }
  }

  return new ImageData(dst, dstW, rasterLines)
}

/**
 * Convert RGBA ImageData to 1-bit monochrome bitmap.
 */
export function imageToMonochrome(
  imageData: ImageData,
  threshold: number = 128,
): Uint8Array {
  const { width, height, data } = imageData
  const bytesPerRow = Math.ceil(width / 8)
  const bitmap = new Uint8Array(bytesPerRow * height)

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4
      const r = data[idx]
      const g = data[idx + 1]
      const b = data[idx + 2]
      const a = data[idx + 3]
      const gray = 0.299 * r + 0.587 * g + 0.114 * b

      if (gray < threshold && a > 128) {
        const byteIdx = y * bytesPerRow + Math.floor(x / 8)
        const bitIdx = 7 - (x % 8)
        bitmap[byteIdx] |= 1 << bitIdx
      }
    }
  }

  return bitmap
}

/**
 * Generate the complete raster command sequence for one label.
 */
export function generateRasterCommands(
  bitmap: Uint8Array,
  options: RasterOptions,
): Uint8Array {
  const { labelWidthMm, labelLengthMm, rasterLines, feedMarginDots } = options
  const isContinuous = labelLengthMm === null

  const header = [
    // 2. Initialize: ESC @
    0x1b, 0x40,

    // (QL-700: NO mode_setting, NO compression command)

    // 3. Print information: ESC i z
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

    // 4. Auto cut ON
    0x1b, 0x69, 0x4d, 0x40,

    // 5. Cut every 1 label
    0x1b, 0x69, 0x41, 0x01,

    // 6. Expanded mode: cut at end, 300dpi
    0x1b, 0x69, 0x4b, 0x08,

    // 7. Margins
    0x1b, 0x69, 0x64, feedMarginDots & 0xff, (feedMarginDots >> 8) & 0xff,
  ]

  // One pre-sized buffer instead of pushing ~100k numbers one by one.
  const ROW_SIZE = 3 + BYTES_PER_ROW
  const commands = new Uint8Array(INVALIDATE_BYTES + header.length + rasterLines * ROW_SIZE + 1)

  // 1. Invalidate: 200 null bytes (the buffer is zero-initialised)
  let pos = INVALIDATE_BYTES
  commands.set(header, pos)
  pos += header.length

  // 8. Raster data — 90 bytes per row (720 pins)
  for (let y = 0; y < rasterLines; y++) {
    commands[pos] = 0x67
    commands[pos + 1] = 0x00
    commands[pos + 2] = BYTES_PER_ROW
    commands.set(bitmap.subarray(y * BYTES_PER_ROW, (y + 1) * BYTES_PER_ROW), pos + 3)
    pos += ROW_SIZE
  }

  // 9. Print last page
  commands[pos] = 0x1a

  return commands
}
