/**
 * Structured field definitions for barcode types that have
 * specific data format requirements.
 *
 * Each field definition describes one input field.
 * The `assemble` function combines field values into the final data string.
 */

export interface CodeField {
  key: string
  label: string
  placeholder?: string
  hint?: string
  required?: boolean
  type?: 'text' | 'number' | 'select'
  options?: { value: string; label: string }[]
  maxLength?: number
  pattern?: string // regex hint for display
  defaultValue?: string
}

export interface StructuredCodeDef {
  fields: CodeField[]
  assemble: (values: Record<string, string>) => string
  disassemble?: (data: string) => Record<string, string>
}

// ── Swiss QR Code ──
const SWISS_QR: StructuredCodeDef = {
  fields: [
    { key: 'iban', label: 'IBAN', placeholder: 'CH4431999123000889012', required: true, hint: 'Schweizer IBAN (21 Zeichen)', maxLength: 21, defaultValue: 'CH4431999123000889012' },
    { key: 'creditorName', label: 'Empfänger Name', placeholder: 'Max Muster AG', required: true, defaultValue: 'Max Muster AG' },
    { key: 'creditorStreet', label: 'Empfänger Strasse', placeholder: 'Musterstrasse 1', required: true, defaultValue: 'Musterstrasse 1' },
    { key: 'creditorZip', label: 'PLZ', placeholder: '8000', required: true, maxLength: 5, defaultValue: '8000' },
    { key: 'creditorCity', label: 'Ort', placeholder: 'Zürich', required: true, defaultValue: 'Zürich' },
    { key: 'creditorCountry', label: 'Land', placeholder: 'CH', required: true, maxLength: 2, defaultValue: 'CH' },
    { key: 'amount', label: 'Betrag', placeholder: '1949.75', hint: 'Leer lassen für offenen Betrag', defaultValue: '1949.75' },
    { key: 'currency', label: 'Währung', type: 'select', options: [{ value: 'CHF', label: 'CHF' }, { value: 'EUR', label: 'EUR' }], defaultValue: 'CHF' },
    { key: 'debtorName', label: 'Zahler Name', placeholder: 'Pia Muster', hint: 'Optional' },
    { key: 'debtorStreet', label: 'Zahler Strasse', placeholder: 'Musterstrasse 1' },
    { key: 'debtorZip', label: 'Zahler PLZ', placeholder: '3000' },
    { key: 'debtorCity', label: 'Zahler Ort', placeholder: 'Bern' },
    { key: 'debtorCountry', label: 'Zahler Land', placeholder: 'CH', maxLength: 2, defaultValue: 'CH' },
    { key: 'refType', label: 'Referenztyp', type: 'select', options: [
      { value: 'QRR', label: 'QRR (QR-Referenz)' },
      { value: 'SCOR', label: 'SCOR (Creditor Ref.)' },
      { value: 'NON', label: 'NON (Keine Referenz)' },
    ], defaultValue: 'NON' },
    { key: 'reference', label: 'Referenznummer', placeholder: '210000000003139471430009017', hint: 'Bei QRR: 27-stellig, bei SCOR: max. 25 Zeichen' },
    { key: 'message', label: 'Mitteilung', placeholder: 'Rechnung 2024-001', hint: 'Unstrukturierte Mitteilung (max. 140 Zeichen)', maxLength: 140 },
  ],
  assemble: (v) => {
    // Build debtor section only if name is provided
    const hasDebtor = !!(v.debtorName)
    const lines = [
      'SPC', '0200', '1',
      v.iban || '',
      'S', v.creditorName || '', v.creditorStreet || '', '', v.creditorZip || '', v.creditorCity || '', v.creditorCountry || 'CH',
      '', '', '', '', '', '', '',
      v.amount || '', v.currency || 'CHF',
      hasDebtor ? 'S' : '', hasDebtor ? (v.debtorName || '') : '', hasDebtor ? (v.debtorStreet || '') : '', '', hasDebtor ? (v.debtorZip || '') : '', hasDebtor ? (v.debtorCity || '') : '', hasDebtor ? (v.debtorCountry || 'CH') : '',
      v.refType || 'NON', v.reference || '',
      v.message || '',
      'EPD',
    ]
    return lines.join('\r\n')
  },
}

// ── GS1-128 ──
const GS1_128: StructuredCodeDef = {
  fields: [
    { key: 'gtin', label: 'GTIN (01)', placeholder: '12345678901231', required: true, hint: '14-stellige Artikelnummer', maxLength: 14 },
    { key: 'batch', label: 'Charge/Lot (10)', placeholder: 'ABC123', hint: 'Chargennummer (optional)' },
    { key: 'expiry', label: 'Verfallsdatum (17)', placeholder: '261231', hint: 'Format: JJMMTT (optional)' },
    { key: 'serial', label: 'Seriennummer (21)', placeholder: 'SN12345', hint: 'Individuelle Seriennummer (optional)' },
    { key: 'quantity', label: 'Menge (37)', placeholder: '100', hint: 'Stückzahl (optional)' },
  ],
  assemble: (v) => {
    let result = ''
    if (v.gtin) result += `(01)${v.gtin}`
    if (v.batch) result += `(10)${v.batch}`
    if (v.expiry) result += `(17)${v.expiry}`
    if (v.serial) result += `(21)${v.serial}`
    if (v.quantity) result += `(37)${v.quantity}`
    return result
  },
  disassemble: (data) => {
    const vals: Record<string, string> = {}
    const re = /\((\d{2,4})\)([^(]*)/g
    let m: RegExpExecArray | null
    while ((m = re.exec(data)) !== null) {
      const ai = m[1], val = m[2]
      if (ai === '01') vals.gtin = val
      else if (ai === '10') vals.batch = val
      else if (ai === '17') vals.expiry = val
      else if (ai === '21') vals.serial = val
      else if (ai === '37') vals.quantity = val
    }
    return vals
  },
}

// ── EAN-13 ──
const EAN13: StructuredCodeDef = {
  fields: [
    { key: 'country', label: 'Ländercode', placeholder: '590', hint: '2-3 Ziffern (z.B. 76=CH, 400-440=DE, 590=PL)', maxLength: 3 },
    { key: 'manufacturer', label: 'Herstellercode', placeholder: '1234', hint: '4-5 Ziffern', maxLength: 5 },
    { key: 'product', label: 'Produktcode', placeholder: '12345', hint: '4-5 Ziffern', maxLength: 5 },
    { key: 'check', label: 'Prüfziffer', placeholder: '7', hint: '1 Ziffer (wird automatisch berechnet wenn leer)', maxLength: 1 },
  ],
  assemble: (v) => {
    const raw = (v.country || '') + (v.manufacturer || '') + (v.product || '') + (v.check || '')
    return raw.replace(/\D/g, '').slice(0, 13)
  },
  disassemble: (data) => {
    const d = data.replace(/\D/g, '').padEnd(13, '0')
    return { country: d.slice(0, 3), manufacturer: d.slice(3, 7), product: d.slice(7, 12), check: d.slice(12, 13) }
  },
}

// ── MaxiCode ──
const MAXICODE: StructuredCodeDef = {
  fields: [
    { key: 'zip', label: 'Postleitzahl', placeholder: '152382802', required: true, hint: 'US ZIP: 5 oder 9 Ziffern' },
    { key: 'country', label: 'Ländercode', placeholder: '840', required: true, hint: '3-stelliger ISO-Ländercode (840=USA)', maxLength: 3 },
    { key: 'service', label: 'Serviceklasse', placeholder: '001', required: true, hint: '3-stelliger UPS-Servicecode', maxLength: 3 },
    { key: 'tracking', label: 'Trackingnummer', placeholder: '1Z12345678', hint: 'Sendungsnummer' },
  ],
  assemble: (v) => {
    return (v.zip || '') + (v.country || '840') + (v.service || '001') + (v.tracking || '')
  },
}

// ── SSCC-18 ──
const SSCC18: StructuredCodeDef = {
  fields: [
    { key: 'extension', label: 'Erweiterungsziffer', placeholder: '1', hint: '1 Ziffer (0-9)', maxLength: 1 },
    { key: 'company', label: 'Firmennummer (GS1)', placeholder: '0614141', required: true, hint: '7-10 Ziffern', maxLength: 10 },
    { key: 'serial', label: 'Seriennummer', placeholder: '1234567', required: true, hint: 'Restliche Ziffern bis 17 Stellen' },
    { key: 'check', label: 'Prüfziffer', placeholder: '7', hint: 'Automatisch wenn leer', maxLength: 1 },
  ],
  assemble: (v) => {
    const raw = (v.extension || '0') + (v.company || '') + (v.serial || '') + (v.check || '')
    return raw.replace(/\D/g, '').slice(0, 18)
  },
  disassemble: (data) => {
    const d = data.replace(/\D/g, '').padEnd(18, '0')
    return { extension: d[0], company: d.slice(1, 8), serial: d.slice(8, 17), check: d[17] }
  },
}

// ── ISBN ──
const ISBN: StructuredCodeDef = {
  fields: [
    { key: 'prefix', label: 'Präfix', type: 'select', options: [{ value: '978', label: '978' }, { value: '979', label: '979' }], defaultValue: '978' },
    { key: 'group', label: 'Sprachgruppe', placeholder: '3', hint: '1-5 Ziffern (z.B. 0/1=EN, 2=FR, 3=DE)', maxLength: 5 },
    { key: 'publisher', label: 'Verlagsnummer', placeholder: '16', hint: '2-7 Ziffern', maxLength: 7 },
    { key: 'title', label: 'Titelnummer', placeholder: '148410', hint: 'Restliche Ziffern', maxLength: 6 },
    { key: 'check', label: 'Prüfziffer', placeholder: '0', hint: 'Automatisch wenn leer', maxLength: 1 },
  ],
  assemble: (v) => {
    return `${v.prefix || '978'}-${v.group || ''}-${v.publisher || ''}-${v.title || ''}-${v.check || ''}`
  },
  disassemble: (data) => {
    const parts = data.replace(/[^0-9-]/g, '').split('-')
    if (parts.length >= 5) return { prefix: parts[0], group: parts[1], publisher: parts[2], title: parts[3], check: parts[4] }
    // No hyphens — split by known prefix
    const d = data.replace(/\D/g, '')
    const prefix = d.startsWith('979') ? '979' : '978'
    const rest = d.slice(3)
    return { prefix, group: rest.slice(0, 1), publisher: rest.slice(1, 3), title: rest.slice(3, 9), check: rest.slice(9, 10) }
  },
}

// Map of code types to their structured definitions
export const STRUCTURED_CODES: Record<string, StructuredCodeDef> = {
  swissqrcode: SWISS_QR,
  'gs1-128': GS1_128,
  gs1datamatrix: GS1_128, // same AI structure
  gs1qrcode: GS1_128,
  ean13: EAN13,
  maxicode: MAXICODE,
  sscc18: SSCC18,
  isbn: ISBN,
}

export function getDefaultValues(def: StructuredCodeDef): Record<string, string> {
  const values: Record<string, string> = {}
  for (const field of def.fields) {
    values[field.key] = field.defaultValue ?? ''
  }
  return values
}
