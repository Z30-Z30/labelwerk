import type { TemplateCode } from '../../types'
import { DISPLAY_SCALE } from '../printer/labels'

/**
 * Building blocks for label layouts.
 *
 * Everything is laid out in millimetres on the label as it appears in the
 * editor: x runs along the label's length (the direction the roll feeds),
 * y across the width of the roll. Keep about 3.5 mm clear at both ends of a
 * die-cut label and 2 mm along the sides — the printer cannot print there.
 */

const PX_PER_MM = (300 / 25.4) * DISPLAY_SCALE
export const px = (mm: number) => Math.round(mm * PX_PER_MM * 10) / 10

export type Obj = Record<string, unknown>

export interface TextStyle {
  bold?: boolean
  italic?: boolean
  align?: 'left' | 'center' | 'right'
  white?: boolean
  /** Rotate by 90° (text then runs across the roll); x/y is where its first line starts */
  rotated?: boolean
}

/** Text in a box `width` mm wide; `size` is the font size in mm. */
export function text(x: number, y: number, width: number, content: string, size: number, style: TextStyle = {}): Obj {
  return {
    type: 'Textbox',
    left: px(x),
    top: px(y),
    width: px(width),
    text: content,
    fontSize: px(size),
    fontFamily: 'Arial',
    fontWeight: style.bold ? 'bold' : 'normal',
    fontStyle: style.italic ? 'italic' : 'normal',
    textAlign: style.align ?? 'left',
    fill: style.white ? '#ffffff' : '#000000',
    angle: style.rotated ? 90 : 0,
  }
}

/** Filled black rectangle (also used for lines) */
export function block(x: number, y: number, width: number, height: number, radius = 0): Obj {
  return { type: 'Rect', left: px(x), top: px(y), width: px(width), height: px(height), rx: px(radius), ry: px(radius), fill: '#000000' }
}

/** Outlined rectangle */
export function frame(x: number, y: number, width: number, height: number, stroke = 0.5, radius = 0): Obj {
  return {
    type: 'Rect', left: px(x), top: px(y), width: px(width), height: px(height), rx: px(radius), ry: px(radius),
    fill: 'transparent', stroke: '#000000', strokeWidth: px(stroke),
  }
}

/** Horizontal line */
export function rule(x: number, y: number, length: number, thickness = 0.3): Obj {
  return block(x, y, length, thickness)
}

/** Outlined circle around (cx, cy) */
export function ring(cx: number, cy: number, radius: number, stroke = 0.4): Obj {
  return {
    type: 'Circle', left: px(cx - radius), top: px(cy - radius), radius: px(radius),
    fill: 'transparent', stroke: '#000000', strokeWidth: px(stroke),
  }
}

/** Filled black triangle pointing up (warning sign) */
export function triangle(x: number, y: number, width: number, height: number): Obj {
  return { type: 'Triangle', left: px(x), top: px(y), width: px(width), height: px(height), fill: '#000000' }
}

/** A barcode / 2D code that fills the given box as far as it can */
export function code(
  type: string, label: string, data: string,
  x: number, y: number, maxWidth: number, maxHeight: number,
  align: TemplateCode['align'] = 'center',
): TemplateCode {
  return { type, label, data, left: px(x), top: px(y), maxWidth: px(maxWidth), maxHeight: px(maxHeight), align }
}

/**
 * fabric 7 measures left/top from an object's centre by default, so the
 * origin has to be stated explicitly — without it everything loads off the label.
 */
export function templateJSON(objects: Obj[]): string {
  return JSON.stringify({
    version: '7.2.0',
    objects: objects.map(obj => ({ originX: 'left', originY: 'top', ...obj })),
  })
}
