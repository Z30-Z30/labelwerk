/**
 * Putting a template onto another label than the one it was drawn for:
 * everything is scaled by one factor, so proportions stay as designed.
 */
import * as fabric from 'fabric'
import type { LabelSize, Template, TemplateCode } from '../../types'
import { DISPLAY_SCALE, resolveLabelSize } from '../printer/labels'
import { px } from './dsl'
import { logger } from '../logger'

type Obj = Record<string, unknown>

/** Room the layouts keep clear along the sides of a roll and at the ends of a die-cut label */
const SIDE = px(2)
const END = px(3.5)
/** Where the content of an endless label starts */
const ENDLESS_START = px(3)
/** Two printer dots: thinner lines may not print at all */
const MIN_LINE = 2 * DISPLAY_SCALE

const ROUND_LABELS = new Set(['dk-11207', 'dk-11218', 'dk-11219'])

interface Box { x0: number; x1: number; y0: number; y1: number }

const num = (value: unknown, fallback = 0) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback)
const round = (value: number) => Math.round(value * 10) / 10

/** How far the content of an endless label reaches along the roll */
async function contentExtent(objects: Obj[], codes: TemplateCode[]): Promise<{ start: number; end: number }> {
  let start = Infinity
  let end = -Infinity
  const include = (left: number, right: number) => {
    start = Math.min(start, left)
    end = Math.max(end, right)
  }
  for (const code of codes) include(code.left, code.left + code.maxWidth)
  if (objects.length > 0) {
    const live = await fabric.util.enlivenObjects<fabric.FabricObject>(objects)
    for (const obj of live) {
      const bounds = obj.getBoundingRect()
      include(bounds.left, bounds.left + bounds.width)
    }
  }
  if (start === Infinity) return { start: ENDLESS_START, end: ENDLESS_START + px(40) }
  return { start: Math.max(0, start), end }
}

/** The part of a label a layout may use, in canvas units (x along the roll, y across it) */
function usableBox(size: LabelSize, extent: { start: number; end: number } | null, insideCircle: boolean): Box {
  const across = size.widthPx * DISPLAY_SCALE
  if (size.heightMm === null) {
    const from = extent ?? { start: ENDLESS_START, end: Infinity }
    return { x0: from.start, x1: from.end, y0: SIDE, y1: across - SIDE }
  }
  const along = size.heightPx * DISPLAY_SCALE
  if (insideCircle) {
    // A rectangular layout on a round label: stay inside the circle
    const half = Math.min(across, along) / 2 / Math.SQRT2
    return { x0: along / 2 - half, x1: along / 2 + half, y0: across / 2 - half, y1: across / 2 + half }
  }
  return { x0: END, x1: along - END, y0: SIDE, y1: across - SIDE }
}

function moveObject(obj: Obj, scale: number, dx: number, dy: number): Obj {
  const moved: Obj = { ...obj, left: round(num(obj.left) * scale + dx), top: round(num(obj.top) * scale + dy) }
  const type = String(obj.type ?? '').toLowerCase().replace('-', '')
  const line = (value: unknown) => (num(value) > 0 ? Math.max(MIN_LINE, round(num(value) * scale)) : value)

  if (type === 'textbox' || type === 'itext' || type === 'text') {
    // The font size itself changes, so the properties panel shows the real size
    moved.fontSize = Math.max(1, round(num(obj.fontSize, 20) * scale))
    if (typeof obj.width === 'number') moved.width = round(obj.width * scale)
  } else if (type === 'rect' || type === 'triangle') {
    moved.width = Math.max(MIN_LINE, round(num(obj.width) * scale))
    moved.height = Math.max(MIN_LINE, round(num(obj.height) * scale))
    if (typeof obj.rx === 'number') moved.rx = round(obj.rx * scale)
    if (typeof obj.ry === 'number') moved.ry = round(obj.ry * scale)
    moved.strokeWidth = line(obj.strokeWidth)
  } else if (type === 'circle') {
    moved.radius = round(num(obj.radius) * scale)
    moved.strokeWidth = line(obj.strokeWidth)
  } else {
    // Pictures, paths, groups: scaled as a whole
    moved.scaleX = num(obj.scaleX, 1) * scale
    moved.scaleY = num(obj.scaleY, 1) * scale
  }
  return moved
}

async function fit(template: Template, target: LabelSize): Promise<Template> {
  const source = resolveLabelSize(template.labelSizeId)
  if (!source || source.id === target.id) return template

  const relabelled = { ...template, id: `${template.id}@${target.id}`, labelSizeId: target.id }
  // Same roll width, both endless (paper and film rolls, for example): nothing to scale
  if (source.heightMm === null && target.heightMm === null && source.widthMm === target.widthMm) return relabelled

  const content = JSON.parse(template.canvasJSON) as Obj
  const objects = Array.isArray(content.objects) ? content.objects as Obj[] : []
  const codes = template.codes ?? []

  const extent = source.heightMm === null ? await contentExtent(objects, codes) : null
  const from = usableBox(source, extent, false)
  const to = usableBox(target, null, ROUND_LABELS.has(target.id) && !ROUND_LABELS.has(source.id))

  const acrossScale = (to.y1 - to.y0) / (from.y1 - from.y0)
  const alongScale = (to.x1 - to.x0) / (from.x1 - from.x0)
  const scale = Math.min(acrossScale, alongScale) // an endless target has no limit along the roll
  if (!Number.isFinite(scale) || scale <= 0) return template

  const dy = (to.y0 + to.y1) / 2 - scale * (from.y0 + from.y1) / 2
  const dx = Number.isFinite(to.x1)
    ? (to.x0 + to.x1) / 2 - scale * (from.x0 + from.x1) / 2
    : to.x0 - scale * from.x0

  return {
    ...relabelled,
    canvasJSON: JSON.stringify({ ...content, objects: objects.map(obj => moveObject(obj, scale, dx, dy)) }),
    codes: template.codes?.map(code => ({
      ...code,
      left: round(code.left * scale + dx),
      top: round(code.top * scale + dy),
      maxWidth: round(code.maxWidth * scale),
      maxHeight: round(code.maxHeight * scale),
    })),
  }
}

const fitted = new Map<string, Promise<Template>>()

/**
 * The template, laid out for `target`. Scaled by one factor until it fits
 * across the roll (and, on a die-cut label, along it), then centred.
 * A template that is already made for `target` comes back unchanged.
 */
export function fitTemplateToLabel(template: Template, target: LabelSize): Promise<Template> {
  if (template.labelSizeId === target.id) return Promise.resolve(template)
  const key = `${template.id}:${template.updatedAt}:${target.id}`
  const cached = fitted.get(key)
  if (cached) return cached
  const result = fit(template, target).catch(err => {
    logger.warn('template', `Vorlage "${template.name}" konnte nicht auf ${target.id} umgerechnet werden`, err)
    fitted.delete(key)
    return template
  })
  fitted.set(key, result)
  return result
}

/** "62 × 100 mm", "29 × endless" */
export function labelSizeText(size: LabelSize, continuous: string): string {
  return size.heightMm === null ? `${size.widthMm} mm × ${continuous}` : `${size.widthMm} × ${size.heightMm} mm`
}
