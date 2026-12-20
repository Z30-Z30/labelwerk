/**
 * Barcode / 2D code rendering.
 *
 * bwip-js is by far the largest dependency of the app (~2 MB of source),
 * so it is loaded on demand the first time a code is rendered instead of
 * being part of the initial bundle.
 */
import type { RenderOptions } from 'bwip-js'

/** Codes that take a QR-style error correction level. */
export const QR_TYPES: ReadonlySet<string> = new Set([
  'qrcode', 'microqrcode', 'rectangularmicroqrcode', 'swissqrcode', 'gs1qrcode', 'gs1dlqrcode',
])

/** Other 2D symbologies (no bar height, no human-readable text). */
const MATRIX_TYPES: ReadonlySet<string> = new Set([
  'datamatrix', 'datamatrixrectangular', 'gs1datamatrix', 'azteccode', 'azteccodecompact', 'aztecrune',
  'pdf417', 'pdf417compact', 'micropdf417', 'maxicode', 'codeone', 'dotcode', 'hanxin', 'ultracode',
])

export function isQrCode(type: string): boolean {
  return QR_TYPES.has(type)
}

export function is2dCode(type: string): boolean {
  return QR_TYPES.has(type) || MATRIX_TYPES.has(type)
}

export interface CodeRenderSpec {
  type: string
  data: string
  scale: number
  ecLevel?: string
  barColor?: string
  bgColor?: string
  /** Bar height in mm for linear codes (default 12). */
  barHeight?: number
  /** Print the human-readable text below linear codes (default true). */
  includeText?: boolean
}

type BwipOptions = RenderOptions & { eclevel?: string }

function buildOptions(spec: CodeRenderSpec): BwipOptions {
  const opts: BwipOptions = { bcid: spec.type, text: spec.data, scale: spec.scale }
  if (QR_TYPES.has(spec.type)) {
    opts.eclevel = spec.ecLevel ?? 'M'
  } else if (!MATRIX_TYPES.has(spec.type)) {
    opts.height = spec.barHeight ?? 12
    if (spec.includeText ?? true) {
      opts.includetext = true
      opts.textxalign = 'center'
    }
  }
  if (spec.barColor && spec.barColor !== '#000000') opts.barcolor = spec.barColor
  if (spec.bgColor && spec.bgColor !== '#ffffff') opts.backgroundcolor = spec.bgColor
  return opts
}

type BwipModule = Pick<typeof import('bwip-js'), 'toCanvas'>
let bwipPromise: Promise<BwipModule> | null = null

function loadBwip(): Promise<BwipModule> {
  if (bwipPromise) return bwipPromise
  const loading: Promise<BwipModule> = import('bwip-js').catch(err => {
    bwipPromise = null // allow a retry after a failed chunk load
    throw err
  })
  bwipPromise = loading
  return loading
}

/** Render a code onto the given canvas. Rejects if the data is invalid for the type. */
export async function renderCode(target: HTMLCanvasElement, spec: CodeRenderSpec): Promise<void> {
  const bwip = await loadBwip()
  bwip.toCanvas(target, buildOptions(spec))
}

/** Render a code to a PNG data URL. */
export async function renderCodeToDataUrl(spec: CodeRenderSpec): Promise<string> {
  const target = document.createElement('canvas')
  await renderCode(target, spec)
  return target.toDataURL('image/png')
}
