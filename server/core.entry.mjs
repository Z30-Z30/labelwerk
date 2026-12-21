/**
 * What the label API (server/render.mjs) shares with the editor: the roll
 * catalogue, the printer models and the code that turns a picture into a
 * print job, plus the two libraries that draw a label without a browser.
 *
 * "npm run build" bundles this file into server/core/core.mjs
 * (vite.server.config.ts), so the server itself still needs no node_modules.
 */

// The raster code hands its result on as an ImageData, which only browsers have
globalThis.ImageData ??= class ImageData {
  constructor(data, width, height) {
    this.data = data
    this.width = width
    this.height = height
  }
}

export {
  LABEL_SIZES, CUSTOM_LABEL_LIMITS, createCustomLabel, getPrintGeometry,
  isDieCutLabel, isTwoColorLabel, mediaLengthMm, printerTakesLabel, findLabelForMedia, labelMatchesMedia, mmToPx,
} from '../src/lib/printer/labels'
export { PRINTER_MODELS, findPrinterById, findPrinterByProductId } from '../src/lib/printer/models'
export { exportCanvasForPrint, imageToPlanes, generateRasterCommands } from '../src/lib/printer/raster'
export { default as bwipjs } from 'bwip-js'
export { initWasm, Resvg } from '@resvg/resvg-wasm'

/* global __APP_VERSION__ */
export const VERSION = __APP_VERSION__
