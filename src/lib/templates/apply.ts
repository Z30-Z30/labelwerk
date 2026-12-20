/**
 * Turning a template into canvas content — for the editor and for the
 * preview pictures in the gallery.
 */
import * as fabric from 'fabric'
import type { Template, TemplateCode } from '../../types'
import { DISPLAY_SCALE, DEFAULT_LABEL_SIZE, resolveLabelSize } from '../printer/labels'
import { createCodeImage } from '../canvas/objects'
import { logger } from '../logger'

/** Room after the last element of an endless label (same as in the editor) */
const ENDLESS_PADDING_PX = 30 * DISPLAY_SCALE
const ENDLESS_MIN_LENGTH_PX = 120

/**
 * Render a template's code at the largest whole-number module size that fits
 * its box. Whole numbers keep every bar and module on the printer's dot grid.
 */
async function createFittedCode(code: TemplateCode): Promise<fabric.FabricImage> {
  const config = { type: code.type, label: code.label, data: code.data, ecLevel: code.ecLevel, scale: 2 }
  let img = await createCodeImage(config)
  const unitWidth = img.width / config.scale
  const unitHeight = img.height / config.scale
  const best = Math.max(1, Math.floor(Math.min(
    code.maxWidth / DISPLAY_SCALE / unitWidth,
    code.maxHeight / DISPLAY_SCALE / unitHeight,
  )))
  if (best !== config.scale) img = await createCodeImage({ ...config, scale: best })

  const width = img.getScaledWidth()
  const height = img.getScaledHeight()
  const freeX = Math.max(0, code.maxWidth - width)
  const offsetX = code.align === 'left' ? 0 : code.align === 'right' ? freeX : freeX / 2
  img.set({
    originX: 'left',
    originY: 'top',
    left: code.left + offsetX,
    top: code.top + Math.max(0, code.maxHeight - height) / 2,
  })
  return img
}

/** The complete canvas content of a template, codes included, ready for `loadFromJSON`. */
export async function buildTemplateContent(template: Pick<Template, 'name' | 'canvasJSON' | 'codes'>): Promise<Record<string, unknown>> {
  const content = JSON.parse(template.canvasJSON) as Record<string, unknown>
  // Loading replaces the canvas background as well; without one the label would be transparent
  if (typeof content.background !== 'string' || !content.background) content.background = '#ffffff'
  if (!template.codes?.length) return content

  const images = await Promise.all(template.codes.map(code =>
    createFittedCode(code).catch(err => {
      logger.warn('template', `Code der Vorlage "${template.name}" konnte nicht erzeugt werden`, err)
      return null
    }),
  ))
  const objects = Array.isArray(content.objects) ? content.objects : []
  content.objects = [...objects, ...images.filter(img => img !== null).map(img => img.toObject())]
  return content
}

const previews = new Map<string, Promise<string>>()

/** A picture of the template on its label (PNG data URL). Rendered once per template version. */
export function renderTemplatePreview(template: Pick<Template, 'id' | 'name' | 'updatedAt' | 'labelSizeId' | 'canvasJSON' | 'codes'>): Promise<string> {
  const key = `${template.id}:${template.updatedAt}`
  const cached = previews.get(key)
  if (cached) return cached

  const rendering = (async () => {
    const size = resolveLabelSize(template.labelSizeId) ?? DEFAULT_LABEL_SIZE
    const height = Math.round(size.widthPx * DISPLAY_SCALE)
    const width = Math.round(size.heightPx * DISPLAY_SCALE)
    const canvas = new fabric.StaticCanvas(undefined, { width, height, backgroundColor: '#ffffff', renderOnAddRemove: false })
    try {
      await canvas.loadFromJSON(await buildTemplateContent(template))
      if (size.heightMm === null) {
        // Endless label: as long as its content
        const right = Math.max(0, ...canvas.getObjects().map(obj => {
          const bounds = obj.getBoundingRect()
          return bounds.left + bounds.width
        }))
        canvas.setDimensions({ width: Math.max(ENDLESS_MIN_LENGTH_PX, Math.ceil(right + ENDLESS_PADDING_PX)), height })
      }
      canvas.renderAll()
      return canvas.toDataURL({ format: 'png', multiplier: 1 })
    } finally {
      void canvas.dispose()
    }
  })()

  // Pictures of earlier versions of the same label are not needed any more
  for (const other of previews.keys()) {
    if (other.startsWith(`${template.id}:`)) previews.delete(other)
  }
  previews.set(key, rendering)
  rendering.catch(() => previews.delete(key)) // allow a retry
  return rendering
}
