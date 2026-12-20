/**
 * Helpers shared by everything that looks at objects on the label canvas.
 * The custom properties themselves are declared in ./backgroundPatch.
 */
import * as fabric from 'fabric'
import { DISPLAY_SCALE } from '../printer/labels'
import { renderCodeToDataUrl } from '../barcode'

export function isTextObject(obj: fabric.FabricObject): obj is fabric.IText {
  return obj instanceof fabric.IText // Textbox extends IText
}

export function isCodeObject(obj: fabric.FabricObject): boolean {
  return obj.barcodeType !== undefined || obj.barcodeData !== undefined
}

/**
 * Did the user lock this element? A text that is being typed into is also
 * immovable for the moment (Fabric sets the same flags) — that does not count.
 */
export function isLockedObject(obj: fabric.FabricObject): boolean {
  if (isTextObject(obj) && obj.isEditing) return false
  return obj.lockMovementX === true && obj.lockMovementY === true && obj.hasControls === false
}

/** Short human-readable name of an object (layer list, log). */
export function getObjectLabel(obj: fabric.FabricObject, maxTextLength = 20): string {
  if (isTextObject(obj)) {
    const text = obj.text ?? ''
    return `T: ${text.slice(0, maxTextLength)}${text.length > maxTextLength ? '...' : ''}`
  }
  if (obj.barcodeLabel) return obj.barcodeLabel
  if (obj.barcodeType === 'qrcode') return 'QR-Code'
  if (obj.barcodeType) return 'Barcode'
  if (obj instanceof fabric.Rect) return 'Rechteck'
  if (obj instanceof fabric.Circle) return 'Kreis'
  if (obj instanceof fabric.Line) return 'Linie'
  if (obj instanceof fabric.Path) return 'Pfad'
  if (obj instanceof fabric.FabricImage) return 'Bild'
  return obj.type ?? 'Objekt'
}

// Stable React keys for canvas objects (they have no id of their own).
const objectKeys = new WeakMap<object, number>()
let nextObjectKey = 1

export function objectKey(obj: object): number {
  let key = objectKeys.get(obj)
  if (key === undefined) {
    key = nextObjectKey++
    objectKeys.set(obj, key)
  }
  return key
}

export interface CodeImageConfig {
  type: string
  label?: string
  data: string
  scale: number
  ecLevel?: string
  barColor?: string
  bgColor?: string
  fieldValues?: Record<string, string>
}

/**
 * Render a barcode / 2D code and wrap it in a Fabric image that carries
 * everything needed to edit it again later.
 */
export async function createCodeImage(config: CodeImageConfig): Promise<fabric.FabricImage> {
  const dataUrl = await renderCodeToDataUrl(config)
  const img = await fabric.FabricImage.fromURL(dataUrl)
  img.set({
    left: 0,
    top: 0,
    scaleX: DISPLAY_SCALE,
    scaleY: DISPLAY_SCALE,
    barcodeType: config.type,
    barcodeData: config.data,
    barcodeLabel: config.label,
    barcodeScale: config.scale,
    barcodeEcLevel: config.ecLevel,
    barcodeBarColor: config.barColor,
    barcodeBgColor: config.bgColor,
    barcodeFieldValues: config.fieldValues,
  })
  return img
}

const NEW_OBJECT_MARGIN = 8

/**
 * Position a new object: centred on the label, but never hanging over the
 * left or top edge. (An empty endless label is only as long as its minimum
 * length, so a centred object can be wider than the label; the label then
 * grows to the right to fit it.)
 */
export function placeNewObject(canvas: fabric.Canvas, obj: fabric.FabricObject): void {
  canvas.centerObject(obj)
  obj.setCoords()
  const bounds = obj.getBoundingRect()
  if (bounds.left < NEW_OBJECT_MARGIN) obj.set('left', obj.left + NEW_OBJECT_MARGIN - bounds.left)
  if (bounds.top < 0) obj.set('top', obj.top - bounds.top)
  obj.setCoords()
}

/** Add an object the user just created: placed on the label and selected. */
export function addNewObject(canvas: fabric.Canvas, obj: fabric.FabricObject): void {
  placeNewObject(canvas, obj)
  canvas.add(obj)
  obj.setCoords()
  canvas.setActiveObject(obj)
  canvas.renderAll()
}

/** Add a text field that is ready to be typed into: the placeholder is selected. */
export function addTextbox(canvas: fabric.Canvas): fabric.Textbox {
  const text = new fabric.Textbox('Text', { left: 0, top: 0, width: 150, fontSize: 20, fontFamily: 'Arial', fill: '#000000' })
  addNewObject(canvas, text)
  text.enterEditing()
  text.selectAll()
  canvas.renderAll()
  return text
}
