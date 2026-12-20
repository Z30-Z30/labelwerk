/**
 * Brother QL-700 Raster Protocol implementation
 * Reference: pklaus/brother_ql + QL-700 Raster Command Reference
 *
 * QL-700 specifics:
 * - DO NOT send mode_setting (1B 69 61) or compression (4D)
 * - Print head = 720 pixels = 90 bytes per raster line
 * - Raster data right-aligned for narrow labels
 * - Die-cut media = 0x0B, continuous = 0x0A
 */

import type { Canvas } from 'fabric'
import { mmToPx } from './labels'

interface RasterOptions {
  labelWidthMm: number
  labelHeightMm: number | null
  printLengthMm: number
}

// QL-700 print head
const DEVICE_PX = 720
const BYTES_PER_ROW = 90 // 720 / 8
const INVALIDATE_BYTES = 200

// Right-margin offset per label width (from brother_ql labels.py)
const OFFSET_R: Record<number, number> = { 62: 12, 29: 6, 17: 0 }

/**
 * Export the Fabric.js canvas for printing.
 *
 * Editor canvas: width = label length (display), height = label width (display)
 * Printer raster: each line across the 720px width, lines along the length
 *
 * We do a pixel-level transpose with bilinear scaling.
 * This avoids Canvas2D transform issues and devicePixelRatio problems.
 */
export function exportCanvasForPrint(
  fabricCanvas: Canvas,
  labelWidthMm: number,
  printLengthPx: number,
): ImageData {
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

  // Destination: 720 x printLengthPx, white
  const dstW = DEVICE_PX
  const dstH = printLengthPx
  const dst = new Uint8ClampedArray(dstW * dstH * 4)
  const dstPixels = new Uint32Array(dst.buffer)
  dstPixels.fill(0xffffffff)

  // Right-alignment offset
  const labelDots = mmToPx(labelWidthMm)
  const offsetR = OFFSET_R[labelWidthMm] ?? 0
  const xStart = DEVICE_PX - labelDots + offsetR
  const xFirst = Math.max(xStart, 0) // labels wider than the print head are clipped
  const xEnd = Math.min(xStart + labelDots, dstW)

  // Transpose with nearest-neighbour scaling: dst(dx, dy) ← src(sy, sx)
  // dx = across label width (0..719), maps to source Y
  // dy = along label length (0..printLengthPx-1), maps to source X
  const srcRowOffset = new Int32Array(Math.max(0, xEnd - xStart))
  for (let dx = xFirst; dx < xEnd; dx++) {
    const sy = Math.min(Math.floor(((dx - xStart) / labelDots) * srcH), srcH - 1)
    srcRowOffset[dx - xStart] = sy * srcW
  }

  for (let dy = 0; dy < dstH; dy++) {
    const sx = Math.min(Math.floor((dy / dstH) * srcW), srcW - 1)
    const dstRow = dy * dstW
    for (let dx = xFirst; dx < xEnd; dx++) {
      dstPixels[dstRow + dx] = srcPixels[srcRowOffset[dx - xStart] + sx]
    }
  }

  return new ImageData(dst, dstW, dstH)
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
 * Generate the complete QL-700 raster command sequence.
 */
export function generateRasterCommands(
  bitmap: Uint8Array,
  options: RasterOptions,
): Uint8Array {
  const { labelWidthMm, labelHeightMm, printLengthMm } = options
  const isContinuous = labelHeightMm === null
  const printLengthPx = mmToPx(printLengthMm)
  const feedMargin = isContinuous ? 35 : 0

  const header = [
    // 2. Initialize: ESC @
    0x1b, 0x40,

    // (QL-700: NO mode_setting, NO compression command)

    // 3. Media & Quality: ESC i z
    0x1b, 0x69, 0x7a,
    isContinuous ? 0xc6 : 0xce, // valid flags
    isContinuous ? 0x0a : 0x0b, // media type
    labelWidthMm & 0xff,
    isContinuous ? 0x00 : (labelHeightMm & 0xff),
    printLengthPx & 0xff,
    (printLengthPx >> 8) & 0xff,
    (printLengthPx >> 16) & 0xff,
    (printLengthPx >> 24) & 0xff,
    0x00, // first page
    0x00, // reserved

    // 4. Auto cut ON
    0x1b, 0x69, 0x4d, 0x40,

    // 5. Cut every 1 label
    0x1b, 0x69, 0x41, 0x01,

    // 6. Expanded mode: cut at end, 300dpi
    0x1b, 0x69, 0x4b, 0x08,

    // 7. Margins
    0x1b, 0x69, 0x64, feedMargin & 0xff, (feedMargin >> 8) & 0xff,
  ]

  // One pre-sized buffer instead of pushing ~100k numbers one by one.
  const ROW_SIZE = 3 + BYTES_PER_ROW
  const commands = new Uint8Array(INVALIDATE_BYTES + header.length + printLengthPx * ROW_SIZE + 1)

  // 1. Invalidate: 200 null bytes (the buffer is zero-initialised)
  let pos = INVALIDATE_BYTES
  commands.set(header, pos)
  pos += header.length

  // 8. Raster data — 90 bytes per row (720px)
  for (let y = 0; y < printLengthPx; y++) {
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
