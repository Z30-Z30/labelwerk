/**
 * A label for a Home Assistant device: its name and key facts as text, and a
 * QR code carrying the details (or a link to the device).
 */
import * as fabric from 'fabric'
import type { LabelSize, Template } from '../../types'
import type { HaDevice, HaEntity, HaLooseEntity } from './api'
import { code, templateJSON, text, type Obj } from '../templates/dsl'

/** What the label is for: a device, optionally one of its entities — or an entity without device */
export interface LabelSubject {
  device: HaDevice | null
  entity: HaEntity | HaLooseEntity | null
}

export type FieldKey = 'name' | 'entity' | 'area' | 'model' | 'ip' | 'mac' | 'hostname' | 'serial' | 'firmware' | 'web' | 'link'

export interface LabelField {
  key: FieldKey
  /** Translation key of the full name ("IP-Adresse") */
  labelKey: string
  /** Short form printed on the label ("IP") */
  short: string
  value: string
  /** Links are only useful inside the QR code, not as printed text */
  printable: boolean
}

export type QrMode = 'info' | 'link' | 'web'

export function subjectTitle({ device, entity }: LabelSubject): string {
  return device?.name ?? entity?.name ?? ''
}

/** Everything known about the subject, in the order it matters on a label */
export function subjectFields(subject: LabelSubject): LabelField[] {
  const { device, entity } = subject
  const fields: LabelField[] = []
  const add = (key: FieldKey, short: string, value: string | null | undefined, printable = true) => {
    if (value) fields.push({ key, labelKey: `ha.field.${key}`, short, value, printable })
  }
  add('name', '', subjectTitle(subject))
  add('ip', 'IP', device?.ip.join(', '))
  add('mac', 'MAC', device?.mac.join(', '))
  add('hostname', 'Host', device?.hostname)
  add('entity', '', entity?.entityId)
  add('model', '', [device?.manufacturer, device?.model].filter(Boolean).join(' · '))
  add('area', '', device?.area ?? (entity && 'area' in entity ? entity.area : null))
  add('serial', 'SN', device?.serialNumber)
  add('firmware', 'FW', device?.swVersion)
  add('web', '', device?.configurationUrl, false)
  add('link', '', device?.url, false)
  return fields
}

/** The text a scanner shows: one "Name: value" line per chosen field */
export function qrContent(fields: LabelField[], chosen: ReadonlySet<FieldKey>, mode: QrMode, fieldName: (field: LabelField) => string): string {
  if (mode !== 'info') {
    const target = fields.find(field => field.key === mode)
    if (target) return target.value
  }
  return fields
    .filter(field => chosen.has(field.key))
    .map(field => `${fieldName(field)}: ${field.value}`)
    .join('\n')
}

const ROUND_LABELS = new Set(['dk-11207', 'dk-11218', 'dk-11219'])
const PX_PER_MM = 300 / 25.4 * 0.5
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Bytes a QR code of version 1 … 20 holds at error correction M */
const QR_CAPACITY = [14, 26, 42, 62, 84, 106, 122, 152, 180, 213, 251, 287, 331, 362, 412, 450, 504, 560, 624, 666]
/** Three printer dots at 300 dpi — finer squares tend to merge on thermal paper */
const MIN_MODULE_MM = 0.25

/** Would the label's QR code come out too fine to scan reliably? */
export function qrTooFine(label: Pick<Template, 'codes'>): boolean {
  const qr = label.codes?.[0]
  if (!qr) return false
  const bytes = new TextEncoder().encode(qr.data).length
  const version = QR_CAPACITY.findIndex(capacity => bytes <= capacity) + 1 || QR_CAPACITY.length + 1
  const modules = 17 + 4 * version
  return qr.maxWidth / PX_PER_MM / modules < MIN_MODULE_MM
}

/** Shorten a text until it fits the width (measured, not guessed) */
function fit(content: string, sizeMm: number, bold: boolean, maxWidthMm: number): string {
  const measure = (value: string) => new fabric.FabricText(value, {
    fontSize: sizeMm * PX_PER_MM, fontFamily: 'Arial', fontWeight: bold ? 'bold' : 'normal',
  }).width / PX_PER_MM
  if (measure(content) <= maxWidthMm) return content
  let shortened = content
  while (shortened.length > 1 && measure(`${shortened}…`) > maxWidthMm) {
    shortened = shortened.slice(0, -1).trimEnd()
  }
  return `${shortened}…`
}

/**
 * Lay the label out for the given label size: QR code on the left, name and
 * as many facts as fit on the right. Small or round labels get the code alone.
 */
export function buildDeviceLabel(
  subject: LabelSubject,
  fields: LabelField[],
  chosen: ReadonlySet<FieldKey>,
  qrData: string,
  labelSize: LabelSize,
): Template {
  const width = labelSize.widthMm
  const length = labelSize.heightMm
  const round = ROUND_LABELS.has(labelSize.id)
  const side = round ? width * 0.17 : 2
  const end = length === null ? 2.5 : round ? width * 0.17 : 3.5
  const gap = Math.min(3, width * 0.12)
  const usableHeight = width - 2 * side
  const usableLength = length === null ? Infinity : length - 2 * end
  const MIN_TEXT = 20

  let qr = Math.min(usableHeight, usableLength, 45)
  let textWidth = length === null ? clamp(qr * 1.8, 30, 60) : usableLength - qr - gap
  if (!round && textWidth < MIN_TEXT && usableLength - gap - MIN_TEXT >= 14) {
    // Give up some of the code to make room for text
    qr = usableLength - gap - MIN_TEXT
    textWidth = MIN_TEXT
  }
  const withText = !round && textWidth >= MIN_TEXT

  const objects: Obj[] = []
  const qrX = withText ? end : (length === null ? end : (length - qr) / 2)
  const qrY = (width - qr) / 2

  if (withText) {
    const nameSize = clamp(usableHeight * 0.17, 2.6, 6.5)
    const detailSize = clamp(usableHeight * 0.11, 2, 3.6)
    const nameHeight = nameSize * 1.3
    const lineHeight = detailSize * 1.35
    const details = fields
      .filter(field => field.printable && field.key !== 'name' && chosen.has(field.key))
      .slice(0, Math.max(0, Math.floor((usableHeight - nameHeight) / lineHeight)))
    const textX = end + qr + gap
    let y = side + Math.max(0, (usableHeight - nameHeight - details.length * lineHeight) / 2)

    objects.push(text(textX, y, textWidth, fit(subjectTitle(subject), nameSize, true, textWidth), nameSize, { bold: true }))
    y += nameHeight
    for (const field of details) {
      const line = field.short ? `${field.short} ${field.value}` : field.value
      objects.push(text(textX, y, textWidth, fit(line, detailSize, false, textWidth), detailSize))
      y += lineHeight
    }
  }

  return {
    id: 'home-assistant-device',
    name: subjectTitle(subject),
    labelSizeId: labelSize.id,
    canvasJSON: templateJSON(objects),
    codes: qrData ? [code('qrcode', 'QR-Code', qrData, qrX, qrY, qr, qr)] : [],
    createdAt: 0,
    // Every variant gets its own preview picture
    updatedAt: Date.now(),
  }
}
