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

import { mmToPx, DISPLAY_SCALE } from './labels'

interface RasterOptions {
  labelWidthMm: number
  labelHeightMm: number | null
  printLengthMm: number
}

// QL-700 print head
const DEVICE_PX = 720
const BYTES_PER_ROW = 90 // 720 / 8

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
  fabricCanvas: any,
  labelWidthMm: number,
  printLengthPx: number,
): ImageData {
  // Deselect all objects to avoid printing selection handles
  const activeObj = fabricCanvas.getActiveObject?.()
  fabricCanvas.discardActiveObject?.()
  fabricCanvas.renderAll?.()

  // Read source pixels directly from the Fabric lower canvas
  const srcEl = fabricCanvas.lowerCanvasEl as HTMLCanvasElement
  const srcCtx = srcEl.getContext('2d')!
  const srcW = srcEl.width
  const srcH = srcEl.height
  const srcData = srcCtx.getImageData(0, 0, srcW, srcH).data

  // Restore selection after reading pixels
  if (activeObj) {
    fabricCanvas.setActiveObject(activeObj)
    fabricCanvas.renderAll?.()
  }

  // Destination: 720 x printLengthPx
  const dstW = DEVICE_PX
  const dstH = printLengthPx
  const dst = new Uint8ClampedArray(dstW * dstH * 4)
  // Fill white
  for (let i = 0; i < dst.length; i += 4) {
    dst[i] = 255; dst[i + 1] = 255; dst[i + 2] = 255; dst[i + 3] = 255
  }

  // Right-alignment offset
  const labelDots = mmToPx(labelWidthMm)
  const offsetR = OFFSET_R[labelWidthMm] ?? 0
  const xStart = DEVICE_PX - labelDots + offsetR

  // Scaling factors: display pixels → print pixels
  // We need to account for potential devicePixelRatio in the source canvas
  // The editor sets canvas dimensions via Fabric, which may apply DPR internally
  // So we derive the scale from the physical label dimensions:
  const expectedSrcW = Math.round(printLengthPx * DISPLAY_SCALE) // expected display width
  const expectedSrcH = Math.round(labelDots * DISPLAY_SCALE)     // expected display height
  // Use actual source dimensions vs expected to detect DPR scaling
  const dprX = srcW / expectedSrcW
  const dprY = srcH / expectedSrcH

  // Transpose: dst(dx, dy) ← src(sy, sx) with scaling
  // dx = across label width (0..719), maps to source Y
  // dy = along label length (0..printLengthPx-1), maps to source X
  for (let dy = 0; dy < dstH; dy++) {
    // Source X = dy scaled to source width
    const sx = (dy / dstH) * srcW

    for (let dx = xStart; dx < xStart + labelDots && dx < dstW; dx++) {
      // Source Y = (dx - xStart) scaled to source height
      const sy = ((dx - xStart) / labelDots) * srcH

      // Nearest-neighbor sampling
      const srcX = Math.min(Math.floor(sx), srcW - 1)
      const srcY = Math.min(Math.floor(sy), srcH - 1)

      const srcIdx = (srcY * srcW + srcX) * 4
      const dstIdx = (dy * dstW + dx) * 4

      dst[dstIdx]     = srcData[srcIdx]
      dst[dstIdx + 1] = srcData[srcIdx + 1]
      dst[dstIdx + 2] = srcData[srcIdx + 2]
      dst[dstIdx + 3] = srcData[srcIdx + 3]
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

  const commands: number[] = []

  // 1. Invalidate: 200 null bytes
  for (let i = 0; i < 200; i++) commands.push(0x00)

  // 2. Initialize
  commands.push(0x1b, 0x40) // ESC @

  // (QL-700: NO mode_setting, NO compression command)

  // 3. Media & Quality
  commands.push(0x1b, 0x69, 0x7a) // ESC i z
  const validFlags = isContinuous ? 0xc6 : 0xce
  commands.push(validFlags)
  commands.push(isContinuous ? 0x0a : 0x0b) // media type
  commands.push(labelWidthMm & 0xff)
  commands.push(isContinuous ? 0x00 : (labelHeightMm! & 0xff))
  commands.push(printLengthPx & 0xff)
  commands.push((printLengthPx >> 8) & 0xff)
  commands.push((printLengthPx >> 16) & 0xff)
  commands.push((printLengthPx >> 24) & 0xff)
  commands.push(0x00) // first page
  commands.push(0x00) // reserved

  // 4. Auto cut ON
  commands.push(0x1b, 0x69, 0x4d, 0x40)

  // 5. Cut every 1 label
  commands.push(0x1b, 0x69, 0x41, 0x01)

  // 6. Expanded mode: cut at end, 300dpi
  commands.push(0x1b, 0x69, 0x4b, 0x08)

  // 7. Margins
  commands.push(0x1b, 0x69, 0x64, feedMargin & 0xff, (feedMargin >> 8) & 0xff)

  // 8. Raster data — 90 bytes per row (720px)
  for (let y = 0; y < printLengthPx; y++) {
    commands.push(0x67, 0x00, BYTES_PER_ROW)
    for (let b = 0; b < BYTES_PER_ROW; b++) {
      commands.push(bitmap[y * BYTES_PER_ROW + b])
    }
  }

  // 9. Print last page
  commands.push(0x1a)

  return new Uint8Array(commands)
}
