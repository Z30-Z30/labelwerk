/**
 * Labels without the editor: draws a label from a short description (a
 * heading, text, a QR code, a barcode, a picture) and turns it into a print
 * job. The API (server/api.mjs) and the MCP server (server/mcp.mjs) use it.
 *
 * The label is put together as an SVG at the printer's resolution (300 dpi),
 * drawn by resvg (WebAssembly, the same on every processor) and then handed to
 * the very code the editor prints with (server/core/, built from src/).
 *
 * The drawing is as large as the editor's canvas for that label:
 * width = length of the label, height = width of the roll.
 */
import fsp from 'node:fs/promises'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const CORE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'core')
const DOTS_PER_MM = 300 / 25.4
const dots = mm => Math.round(mm * DOTS_PER_MM)
const toMm = value => Math.round((value / DOTS_PER_MM) * 10) / 10

// Proportions of the font (Inter), as parts of the font size
const CAP_HEIGHT = 0.74
const DESCENDER = 0.24
const LINE_HEIGHT = 1.2
// Lines under a heading are smaller than the heading
const TEXT_UNDER_TITLE = 0.72

const GAP = dots(2)
const DEFAULT_MARGIN_MM = 1.5
// Where the length follows the content (continuous rolls without "lengthMm")
const AUTO_FONT_SIZE = dots(12)
const AUTO_CODE_SIZE = dots(40)
const AUTO_BARCODE_HEIGHT = dots(12)
const AUTO_MAX_LENGTH_MM = 300

const MAX_LINES = 30
const MAX_TEXT = 2000
const MAX_CODE_TEXT = 3000
const MAX_IMAGE_BYTES = 8 * 1024 * 1024

export const BARCODE_TYPES = ['code128', 'ean13', 'ean8', 'upca', 'code39', 'interleaved2of5', 'itf14']

/** An error the caller gets to see, with the HTTP status that fits */
export function problem(status, code, message, extra = {}) {
  return Object.assign(new Error(message), { status, code, ...extra })
}

// ── The shared core (catalogue, raster code, renderer, fonts) ──

/** The characters a font file has a shape for (its "cmap" table, formats 4 and 12) */
function charactersOf(font, into) {
  const tables = font.readUInt16BE(4)
  let cmap = -1
  for (let i = 0; i < tables; i++) {
    if (font.readUInt32BE(12 + i * 16) === 0x636d6170) cmap = font.readUInt32BE(12 + i * 16 + 8)
  }
  if (cmap < 0) return
  const subtables = font.readUInt16BE(cmap + 2)
  for (let i = 0; i < subtables; i++) {
    const at = cmap + font.readUInt32BE(cmap + 4 + i * 8 + 4)
    const format = font.readUInt16BE(at)
    if (format === 4) {
      const segments = font.readUInt16BE(at + 6) / 2
      for (let s = 0; s < segments; s++) {
        const end = font.readUInt16BE(at + 14 + s * 2)
        const start = font.readUInt16BE(at + 16 + segments * 2 + s * 2)
        for (let code = start; code <= end && code < 0xffff; code++) into.add(code)
      }
    } else if (format === 12) {
      const groups = font.readUInt32BE(at + 12)
      for (let g = 0; g < groups; g++) {
        const start = font.readUInt32BE(at + 16 + g * 12)
        const end = font.readUInt32BE(at + 20 + g * 12)
        for (let code = start; code <= end; code++) into.add(code)
      }
    }
  }
}

// The label font: Inter, regular and bold, one file each (made by the build)
async function loadFonts() {
  const fontBuffers = await Promise.all(['Regular', 'Bold'].map(weight => fsp.readFile(path.join(CORE_DIR, 'fonts', `Inter-${weight}.ttf`))))
  // What both weights can write. Anything else would come out as an empty box.
  const [regular, bold] = fontBuffers.map((font) => {
    const characters = new Set()
    charactersOf(font, characters)
    return characters
  })
  return {
    options: { fontBuffers, defaultFontFamily: 'Inter', sansSerifFamily: 'Inter' },
    characters: new Set([...regular].filter(code => bold.has(code))),
  }
}

let loading = null

/** The catalogue, the raster code and the renderer; loaded when first needed */
export function loadCore() {
  loading ??= (async () => {
    let core
    try {
      core = await import('./core/core.mjs')
    } catch (error) {
      if (error?.code !== 'ERR_MODULE_NOT_FOUND') throw error
      throw problem(501, 'api-not-built', 'The label API is not part of this installation: server/core is missing (run "npm run build")')
    }
    await core.initWasm(await fsp.readFile(path.join(CORE_DIR, 'resvg.wasm')))
    return { ...core, fonts: await loadFonts() }
  })()
  loading.catch(() => { loading = null })
  return loading
}

// ── Rolls and models, as the API names them ──

/**
 * The id of a roll in the API: its DK number, or its size where it has none.
 * (The editor's own ids cannot be used: four of them are the number of
 * another roll and have to stay that way for saved labels.)
 */
function rollId(label) {
  if (/^DK-/i.test(label.name)) return label.name.toLowerCase()
  return label.heightMm === null ? `${label.widthMm}` : `${label.widthMm}x${label.heightMm}`
}

export function describeRoll(core, label) {
  const dieCut = core.isDieCutLabel(label)
  return {
    id: rollId(label),
    name: label.name,
    kind: dieCut ? 'die-cut' : 'continuous',
    widthMm: label.widthMm,
    lengthMm: dieCut ? label.heightMm : null,
    blackAndRed: core.isTwoColorLabel(label),
  }
}

export function describeModel(model) {
  return {
    id: model.id,
    name: model.name,
    maxRollWidthMm: model.maxWidthMm,
    blackAndRed: model.twoColor,
    connections: model.connections,
    testedOnHardware: model.tested,
  }
}

/** The roll a request names: by its id ("dk-22205") or, for a custom length of tape, by its width ("62") */
export function findRoll(core, wanted) {
  const name = String(wanted).trim().toLowerCase()
  const known = core.LABEL_SIZES.find(label => rollId(label) === name || label.name.toLowerCase() === name)
  if (known) return known
  throw problem(400, 'unknown-roll', `Unknown roll "${wanted}". The rolls are listed under /api/v1/rolls`)
}

export function findModel(core, wanted) {
  const name = String(wanted).trim().toLowerCase()
  const model = core.PRINTER_MODELS.find(candidate => candidate.id === name || candidate.name.toLowerCase() === name)
  if (model) return model
  throw problem(400, 'unknown-model', `Unknown printer model "${wanted}". The models are listed under /api/v1/models`)
}

// ── The request ──

const str = description => ({ type: 'string', description })

/** What a label can consist of, as JSON Schema: served by the API and used for the MCP tools */
export const LABEL_PROPERTIES = {
  title: str('Heading, printed bold. Lines are separated by line breaks (\\n); text is not wrapped by itself.'),
  text: str('Text under the heading, or the only text. Lines are separated by line breaks (\\n); text is not wrapped by itself.'),
  qr: str('Content of a QR code (a link, Wi-Fi access, any text). It is placed left of the text.'),
  barcode: str('Content of a barcode, printed below everything else.'),
  barcodeType: { type: 'string', enum: BARCODE_TYPES, description: 'Kind of barcode. Default: code128.' },
  image: str('A picture as base64 or as a data: URI (PNG, JPEG, GIF, WebP or SVG). It takes the place of the QR code, left of the text.'),
  dither: { type: 'boolean', description: 'Print the picture with a dot pattern for shades of grey (for photos). Default: false, which suits logos and line art.' },
  roll: str('The roll in the printer, e.g. "dk-22205" (see the list of rolls). Default "auto": a USB printer is asked which roll it holds. A network printer cannot be asked, so name the roll.'),
  lengthMm: { type: 'number', minimum: 10, maximum: 1000, description: 'Length of the label in mm, on continuous rolls only. Default: as long as the content needs. Die-cut labels have a fixed size.' },
  direction: { type: 'string', enum: ['auto', 'along', 'across'], description: 'along: the text runs along the tape, the way the label leaves the printer. across: the text runs across the tape, which makes short labels on a wide roll. Default "auto": along, except on die-cut labels that are wider than long.' },
  align: { type: 'string', enum: ['left', 'center', 'right'], description: 'Alignment of the text. Default: center, or left next to a QR code or picture.' },
  bold: { type: 'boolean', description: 'Print the text bold as well (the heading always is). Default: false.' },
  fontSizeMm: { type: 'number', minimum: 1, maximum: 100, description: 'Font size of the heading in mm (text under a heading is a little smaller). Default: as large as fits, on a label of free length at most 12 mm. Text never runs over the edge: it is made smaller if needed.' },
  codeSizeMm: { type: 'number', minimum: 5, maximum: 104, description: 'Edge length of the QR code or height of the picture in mm. Default: as large as fits.' },
  marginMm: { type: 'number', minimum: 0, maximum: 20, description: 'Free border inside the printable area in mm. Default: 1.5.' },
}

export const TARGET_PROPERTIES = {
  printer: str('Which printer: an id from the list of printers. Default "auto": the first printer the server finds.'),
  model: str('Printer model, e.g. "ql-820nwb". Only needed for network printers: a USB printer reports its model.'),
}

const CONTENT_KEYS = ['title', 'text', 'qr', 'barcode', 'image']

function stringField(input, key, max) {
  const value = input[key]
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') throw problem(400, 'bad-request', `"${key}" must be a string`)
  if (value.length > max) throw problem(400, 'bad-request', `"${key}" is too long (at most ${max} characters)`)
  return value
}

function numberField(input, key) {
  const value = input[key]
  if (value === undefined || value === null) return null
  const { minimum, maximum } = LABEL_PROPERTIES[key]
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum) {
    throw problem(400, 'bad-request', `"${key}" must be a number from ${minimum} to ${maximum}`)
  }
  return value
}

function choiceField(input, key, fallback) {
  const value = input[key]
  if (value === undefined || value === null) return fallback
  if (!LABEL_PROPERTIES[key].enum.includes(value)) {
    throw problem(400, 'bad-request', `"${key}" must be one of: ${LABEL_PROPERTIES[key].enum.join(', ')}`)
  }
  return value
}

function flagField(input, key) {
  const value = input[key]
  if (value === undefined || value === null) return false
  if (typeof value !== 'boolean') throw problem(400, 'bad-request', `"${key}" must be true or false`)
  return value
}

function lines(value) {
  // Composed characters (one code for "é", not "e" plus an accent): the font files are split by script
  const list = value.normalize('NFC').replace(/\r\n?/g, '\n').replace(/\t/g, ' ').split('\n').map(line => line.trimEnd())
  while (list.length && !list[0].trim()) list.shift()
  while (list.length && !list[list.length - 1].trim()) list.pop()
  return list
}

/** Check a request and fill in what it leaves open */
export function readLabelRequest(input, allowed = [...Object.keys(LABEL_PROPERTIES), ...Object.keys(TARGET_PROPERTIES)]) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw problem(400, 'bad-request', 'The request must be a JSON object')
  }
  const unknown = Object.keys(input).filter(key => !allowed.includes(key))
  if (unknown.length) {
    throw problem(400, 'bad-request', `Unknown field${unknown.length > 1 ? 's' : ''}: ${unknown.join(', ')}. Known: ${allowed.join(', ')}`)
  }

  const title = lines(stringField(input, 'title', MAX_TEXT))
  const body = lines(stringField(input, 'text', MAX_TEXT))
  if (title.length + body.length > MAX_LINES) throw problem(400, 'bad-request', `Too many lines (at most ${MAX_LINES})`)
  const request = {
    title,
    text: body,
    qr: stringField(input, 'qr', MAX_CODE_TEXT),
    barcode: stringField(input, 'barcode', 200).trim(),
    barcodeType: choiceField(input, 'barcodeType', 'code128'),
    image: readImage(stringField(input, 'image', MAX_IMAGE_BYTES * 1.4)),
    dither: flagField(input, 'dither'),
    roll: stringField(input, 'roll', 40).trim() || 'auto',
    lengthMm: numberField(input, 'lengthMm'),
    direction: choiceField(input, 'direction', 'auto'),
    align: choiceField(input, 'align', null),
    bold: flagField(input, 'bold'),
    fontSizeMm: numberField(input, 'fontSizeMm'),
    codeSizeMm: numberField(input, 'codeSizeMm'),
    marginMm: numberField(input, 'marginMm') ?? DEFAULT_MARGIN_MM,
    printer: stringField(input, 'printer', 200).trim() || 'auto',
    model: stringField(input, 'model', 40).trim() || null,
  }
  if (request.qr && request.image) throw problem(400, 'bad-request', 'A label takes a QR code or a picture, not both')
  if (!request.title.length && !request.text.length && !request.qr && !request.barcode && !request.image) {
    throw problem(400, 'bad-request', `The label is empty: give at least one of ${CONTENT_KEYS.join(', ')}`)
  }
  return request
}

// ── Pictures ──

function jpegSize(data) {
  let offset = 2
  while (offset + 9 < data.length && data[offset] === 0xff) {
    const marker = data[offset + 1]
    // Start of frame, except the tables that share the number range
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { width: data.readUInt16BE(offset + 7), height: data.readUInt16BE(offset + 5) }
    }
    offset += 2 + data.readUInt16BE(offset + 2)
  }
  return null
}

function svgSize(source) {
  const tag = /<svg\b[^>]*>/i.exec(source)?.[0] ?? ''
  const viewBox = /\bviewBox\s*=\s*["']\s*[-\d.e]+[\s,]+[-\d.e]+[\s,]+([\d.e]+)[\s,]+([\d.e]+)/i.exec(tag)
  if (viewBox) return { width: Number(viewBox[1]), height: Number(viewBox[2]) }
  const width = /\bwidth\s*=\s*["']([\d.]+)/i.exec(tag)
  const height = /\bheight\s*=\s*["']([\d.]+)/i.exec(tag)
  return width && height ? { width: Number(width[1]), height: Number(height[1]) } : null
}

/** A picture from the request: its bytes, what it is, and its proportions */
function readImage(value) {
  if (!value) return null
  const encoded = value.replace(/^data:[^,]*,/, '').replace(/\s+/g, '')
  if (!/^[A-Za-z0-9+/_-]+=*$/.test(encoded)) throw problem(400, 'bad-image', '"image" must be base64 or a data: URI with base64')
  const data = Buffer.from(encoded, 'base64')
  if (data.length === 0 || data.length > MAX_IMAGE_BYTES) throw problem(400, 'bad-image', `The picture must be at most ${MAX_IMAGE_BYTES / 1024 / 1024} MB`)

  let type = null
  let size = null
  if (data.length > 24 && data.readUInt32BE(0) === 0x89504e47) {
    type = 'image/png'
    size = { width: data.readUInt32BE(16), height: data.readUInt32BE(20) }
  } else if (data[0] === 0xff && data[1] === 0xd8) {
    type = 'image/jpeg'
    size = jpegSize(data)
  } else if (data.subarray(0, 4).toString('latin1') === 'GIF8') {
    type = 'image/gif'
    size = { width: data.readUInt16LE(6), height: data.readUInt16LE(8) }
  } else if (data.subarray(0, 4).toString('latin1') === 'RIFF' && data.subarray(8, 12).toString('latin1') === 'WEBP') {
    type = 'image/webp'
  } else if (/<svg\b/i.test(data.subarray(0, 4096).toString('utf8'))) {
    type = 'image/svg+xml'
    size = svgSize(data.subarray(0, 4096).toString('utf8'))
  }
  if (!type) throw problem(400, 'bad-image', 'The picture is not a PNG, JPEG, GIF, WebP or SVG file')
  const aspect = size && size.width > 0 && size.height > 0 ? size.width / size.height : 1
  return { href: `data:${type};base64,${data.toString('base64')}`, aspect }
}

// ── Building blocks of the drawing ──

const escapeXml = value => value.replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c])

function svgBox(svg) {
  const box = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg)
  if (!box) throw new Error('Unexpected barcode drawing')
  return { width: Number(box[1]), height: Number(box[2]) }
}

/** Put a drawing of the barcode library at a place of the label, one unit of it being `scale` dots */
function placeCode(svg, x, y, scale) {
  const { width, height } = svgBox(svg)
  return svg.replace(/^<svg [^>]*>/, `<svg x="${x}" y="${y}" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges">`)
}

function drawCode(core, options) {
  try {
    return core.bwipjs.toSVG(options)
  } catch (error) {
    const message = String(error?.message ?? error).replace(/^bwipp?\.[\w-]+#?\d*:\s*/i, '')
    throw problem(400, 'bad-code', `The ${options.bcid === 'qrcode' ? 'QR code' : 'barcode'} cannot be made: ${message}`)
  }
}

const textCache = new Map()

/** Width of a line of text at font size 1 */
function lineWidth(core, line, bold) {
  if (!line.trim()) return 0
  const key = `${bold ? 'b' : 'r'}${line}`
  let width = textCache.get(key)
  if (width === undefined) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><text x="0" y="0" font-family="Inter" font-size="100" font-weight="${bold ? 700 : 400}" xml:space="preserve">${escapeXml(line)}</text></svg>`
    const renderer = new core.Resvg(svg, { font: core.fonts.options })
    try {
      const box = renderer.getBBox()
      width = box ? (box.x + box.width) / 100 : 0
      box?.free()
    } finally {
      renderer.free()
    }
    if (textCache.size > 2000) textCache.clear()
    textCache.set(key, width)
  }
  return width
}

/** The text of a label: its lines with their relative size, and how much room they need at font size 1 */
function measureText(core, request) {
  const rows = [
    ...request.title.map(line => ({ line, bold: true, size: 1 })),
    ...request.text.map(line => ({ line, bold: request.bold, size: request.title.length ? TEXT_UNDER_TITLE : 1 })),
  ]
  if (!rows.length) return null

  const missing = new Set()
  for (const { line } of rows) {
    for (const character of line) {
      if (!core.fonts.characters.has(character.codePointAt(0))) missing.add(character)
    }
  }
  if (missing.size) {
    const list = [...missing].slice(0, 12).map(character => `"${character}" (U+${character.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')})`)
    throw problem(400, 'unsupported-characters', `The label font has no shape for ${list.join(', ')}${missing.size > 12 ? ' and others' : ''}. It writes Latin, Greek and Cyrillic script and many signs and arrows; anything else can go on the label as a picture ("image").`)
  }

  let height = CAP_HEIGHT * rows[0].size
  for (const row of rows.slice(1)) height += LINE_HEIGHT * row.size
  height += DESCENDER * rows[rows.length - 1].size
  const width = Math.max(...rows.map(row => lineWidth(core, row.line, row.bold) * row.size))
  return { rows, width: Math.max(width, 0.01), height }
}

/**
 * The barcode for a band of the label: as wide as fits (whole dots per bar,
 * so that it stays sharp) and about as high as wanted.
 */
function buildBarcode(core, request, maxWidth, wantedHeight) {
  const options = (scale, heightMm) => ({
    bcid: request.barcodeType, text: request.barcode, scaleX: scale, scaleY: scale, height: heightMm, includetext: true, textxalign: 'center',
  })
  const probe = svgBox(drawCode(core, options(1, 10)))
  // The library takes the bar height in mm at 72 units per inch; the digits below come on top
  const unitsPerMm = 72 / 25.4
  const extra = probe.height - 10 * unitsPerMm
  // As wide as fits, at most six dots per narrow bar; three (a quarter of a
  // millimetre) where the width is free. The digits grow with the bars and
  // must leave most of the height to them.
  const scale = Math.max(1, Math.min(
    maxWidth === null ? 3 : Math.min(6, Math.floor(maxWidth / probe.width)),
    Math.floor((wantedHeight * 0.3) / Math.max(extra, 1)),
  ))
  const heightMm = Math.max(2, (wantedHeight / scale - extra) / unitsPerMm)
  const svg = drawCode(core, options(scale, heightMm))
  const box = svgBox(svg)
  if (maxWidth !== null && box.width > maxWidth) {
    throw problem(400, 'too-long', 'The barcode does not fit on this label: it is too long for the width there is')
  }
  return { svg, width: box.width, height: box.height }
}

// ── Layout ──

/**
 * Arrange the parts in a box of `boxWidth` × `boxHeight` dots; one of the two
 * may be null, then the box gets as large as the content needs.
 *
 *   ┌──────┬───────────────┐
 *   │ code │ heading       │
 *   │      │ text          │
 *   ├──────┴───────────────┤
 *   │       barcode        │
 *   └──────────────────────┘
 */
function arrange(core, request, boxWidth, boxHeight) {
  const text = measureText(core, request)
  const qr = request.qr ? drawCode(core, { bcid: 'qrcode', text: request.qr, scale: 1, eclevel: 'M' }) : null
  // The barcode library draws every module of a QR code two units wide
  const code = qr ? { aspect: 1, modules: svgBox(qr).width / 2 } : request.image ? { aspect: request.image.aspect } : null
  const upper = Boolean(text || code)
  const wantedFont = request.fontSizeMm === null ? null : dots(request.fontSizeMm)
  const wantedCode = request.codeSizeMm === null ? null : dots(request.codeSizeMm)

  let barcode = null
  let barcodeHeight = 0
  let upperHeight
  let codeWidth = 0
  let codeHeight = 0
  let fontSize = 0

  if (boxHeight !== null) {
    // The height is given: the barcode takes a band at the bottom, or all of it
    barcodeHeight = request.barcode ? Math.min(upper ? dots(14) : dots(25), upper ? Math.round(boxHeight * 0.45) : boxHeight) : 0
    upperHeight = boxHeight - barcodeHeight - (request.barcode && upper ? GAP : 0)
    if (upper && upperHeight < dots(2)) throw problem(400, 'too-small', 'The label is too small for all of this')
    if (code) {
      codeHeight = Math.min(upperHeight, wantedCode ?? (boxWidth === null ? Math.min(upperHeight, AUTO_CODE_SIZE) : upperHeight))
      codeWidth = codeHeight * code.aspect
      const most = boxWidth === null ? Infinity : text ? boxWidth * 0.5 : boxWidth
      if (codeWidth > most) {
        codeWidth = most
        codeHeight = codeWidth / code.aspect
      }
    }
    if (text) {
      fontSize = Math.min(upperHeight / text.height, wantedFont ?? (boxWidth === null ? AUTO_FONT_SIZE : Infinity))
      if (boxWidth !== null) fontSize = Math.min(fontSize, (boxWidth - (code ? codeWidth + GAP : 0)) / text.width)
    }
    if (request.barcode) barcode = buildBarcode(core, request, boxWidth, barcodeHeight)
    if (boxWidth === null) {
      boxWidth = Math.ceil(Math.max((code ? codeWidth : 0) + (code && text ? GAP : 0) + (text ? text.width * fontSize : 0), barcode?.width ?? 0, 1))
    }
  } else {
    // The width is given, the height follows
    if (code) {
      codeWidth = Math.min(boxWidth, wantedCode ?? (text ? Math.min(boxWidth * 0.4, dots(30)) : Math.min(boxWidth, AUTO_CODE_SIZE)))
      codeHeight = codeWidth / code.aspect
    }
    if (text) {
      fontSize = Math.min((boxWidth - (code ? codeWidth + GAP : 0)) / text.width, wantedFont ?? AUTO_FONT_SIZE)
    }
    upperHeight = Math.ceil(Math.max(codeHeight, text ? text.height * fontSize : 0))
    if (request.barcode) {
      barcode = buildBarcode(core, request, boxWidth, AUTO_BARCODE_HEIGHT)
      barcodeHeight = barcode.height
    }
    boxHeight = Math.max(1, upperHeight + (request.barcode && upper ? GAP : 0) + barcodeHeight)
  }
  if (text && fontSize < dots(1)) throw problem(400, 'too-small', 'The text does not fit on this label: it would be smaller than 1 mm. Use fewer or shorter lines, or a longer label')

  const parts = []
  let imageBox = null
  const warnings = []

  if (qr) {
    // Whole dots per module keep the code sharp. Two dots (0.17 mm) are the least a phone can read.
    const dotsPerModule = Math.floor(Math.min(codeWidth, codeHeight) / code.modules)
    if (dotsPerModule < 2) throw problem(400, 'too-small', 'The QR code does not fit on this label: it holds too much for the room there is. Shorten its content or use a larger label')
    if (dotsPerModule === 2) warnings.push('The QR code is very fine (modules of 0.17 mm) and may be hard to scan. Shorten its content or give it more room.')
    const side = code.modules * dotsPerModule
    parts.push(placeCode(qr, Math.round((codeWidth - side) / 2), Math.round((upperHeight - side) / 2), dotsPerModule / 2))
  } else if (request.image) {
    imageBox = { x: 0, y: Math.round((upperHeight - codeHeight) / 2), width: Math.round(codeWidth), height: Math.round(codeHeight) }
    parts.push(`<image x="${imageBox.x}" y="${imageBox.y}" width="${imageBox.width}" height="${imageBox.height}" preserveAspectRatio="xMidYMid meet" href="${request.image.href}"/>`)
  }

  if (text) {
    const left = code ? Math.round(codeWidth) + GAP : 0
    const align = request.align ?? (code ? 'left' : 'center')
    const anchor = { left: 'start', center: 'middle', right: 'end' }[align]
    const x = { left, center: (left + boxWidth) / 2, right: boxWidth }[align]
    let baseline = (upperHeight - text.height * fontSize) / 2 + CAP_HEIGHT * text.rows[0].size * fontSize
    text.rows.forEach((row, i) => {
      if (i > 0) baseline += LINE_HEIGHT * row.size * fontSize
      if (!row.line.trim()) return
      parts.push(`<text x="${x.toFixed(2)}" y="${baseline.toFixed(2)}" font-family="Inter" font-size="${(row.size * fontSize).toFixed(2)}" font-weight="${row.bold ? 700 : 400}" text-anchor="${anchor}" xml:space="preserve">${escapeXml(row.line)}</text>`)
    })
  }

  if (barcode) {
    const y = upper ? boxHeight - barcode.height : Math.round((boxHeight - barcode.height) / 2)
    parts.push(placeCode(barcode.svg, Math.round((boxWidth - barcode.width) / 2), y, 1))
  }

  return { boxWidth, boxHeight, parts, imageBox, warnings, fontSizeMm: text ? toMm(fontSize) : null }
}

// ── From the drawing to the print job ──

/** Shades of grey as a pattern of black dots (Floyd–Steinberg), inside one rectangle of the drawing */
function dither(pixels, width, box) {
  const grey = new Float32Array(box.width * box.height)
  for (let y = 0; y < box.height; y++) {
    for (let x = 0; x < box.width; x++) {
      const i = ((box.y + y) * width + box.x + x) * 4
      grey[y * box.width + x] = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2]
    }
  }
  for (let y = 0; y < box.height; y++) {
    for (let x = 0; x < box.width; x++) {
      const at = y * box.width + x
      const value = grey[at] < 128 ? 0 : 255
      const error = grey[at] - value
      if (x + 1 < box.width) grey[at + 1] += error * 7 / 16
      if (y + 1 < box.height) {
        if (x > 0) grey[at + box.width - 1] += error * 3 / 16
        grey[at + box.width] += error * 5 / 16
        if (x + 1 < box.width) grey[at + box.width + 1] += error / 16
      }
      const i = ((box.y + y) * width + box.x + x) * 4
      pixels[i] = pixels[i + 1] = pixels[i + 2] = value
      pixels[i + 3] = 255
    }
  }
}

function png(rgb, width, height) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
    const out = Buffer.alloc(body.length + 8)
    out.writeUInt32BE(data.length, 0)
    body.copy(out, 4)
    out.writeUInt32BE(zlib.crc32(body), body.length + 4)
    return out
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 2, 0, 0, 0], 8) // 8 bits per channel, RGB
  const rows = Buffer.alloc((width * 3 + 1) * height)
  for (let y = 0; y < height; y++) {
    rgb.copy(rows, y * (width * 3 + 1) + 1, y * width * 3, (y + 1) * width * 3)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0)),
  ])
}

/**
 * The label as it will come out of the printer, as a PNG: every dot the
 * printer sets, read back from the print data, on the whole label. The strips
 * the printer cannot reach are shown in light grey. `turned`: the text runs
 * across the tape, so the picture is turned for it to read upright.
 */
function preview(planes, geometry, width, height, turned) {
  const rgb = Buffer.alloc(width * height * 3, 0xe4)
  const at3 = turned ? (x, y) => (x * height + (height - 1 - y)) * 3 : (x, y) => (y * width + x) * 3
  const bytesPerRow = geometry.headPins / 8
  const contentLines = Math.min(geometry.rasterLines, geometry.labelLengthDots - geometry.lengthOffsetDots)
  for (let line = 0; line < contentLines; line++) {
    const x = geometry.lengthOffsetDots + line
    if (x >= width) break
    for (let pin = 0; pin < geometry.areaPins; pin++) {
      const y = geometry.widthOffsetDots + pin
      if (y >= height) break
      const bit = geometry.firstPin + pin
      const at = line * bytesPerRow + (bit >> 3)
      const mask = 0x80 >> (bit & 7)
      const i = at3(x, y)
      if (planes.red && planes.red[at] & mask) {
        rgb[i] = 0xd0
        rgb[i + 1] = rgb[i + 2] = 0x20
      } else {
        rgb[i] = rgb[i + 1] = rgb[i + 2] = planes.black[at] & mask ? 0 : 0xff
      }
    }
  }
  return turned ? png(rgb, height, width) : png(rgb, width, height)
}

function draw(core, svg) {
  const renderer = new core.Resvg(svg, { font: core.fonts.options, fitTo: { mode: 'original' } })
  try {
    const image = renderer.render()
    try {
      return Buffer.from(image.pixels)
    } finally {
      image.free()
    }
  } finally {
    renderer.free()
  }
}

/**
 * Draw the label of a request for one roll and one printer model.
 * Returns the print job, the preview and what was decided along the way.
 */
export async function renderLabel(request, roll, model) {
  const core = await loadCore()
  if (!core.printerTakesLabel(model, roll)) {
    throw problem(400, 'roll-not-for-model', `The ${model.name} does not take the roll ${roll.name}${core.isTwoColorLabel(roll) ? ' (black and red)' : ` (${roll.widthMm} mm wide)`}`)
  }
  const dieCut = core.isDieCutLabel(roll)
  if (dieCut && request.lengthMm !== null) {
    throw problem(400, 'bad-request', `"lengthMm" is for continuous rolls only; ${roll.name} is a die-cut label of ${roll.widthMm} × ${roll.heightMm} mm`)
  }
  const portrait = request.direction === 'across' || (request.direction === 'auto' && dieCut && roll.heightMm < roll.widthMm)
  const margin = dots(request.marginMm)

  // Across the roll everything is known from the start; along it, a
  // continuous label gets its length from the request or from the content
  const base = core.getPrintGeometry(roll, dieCut ? roll.heightMm : 100, model)
  const acrossRoom = base.areaPins - 2 * margin
  let alongRoom = dieCut
    ? base.rasterLines - 2 * margin
    : request.lengthMm === null ? null : dots(request.lengthMm) - 2 * margin
  if (acrossRoom < dots(3) || (alongRoom !== null && alongRoom < dots(3))) {
    throw problem(400, 'too-small', 'The margin leaves no room on this label')
  }

  let layout = portrait ? arrange(core, request, acrossRoom, alongRoom) : arrange(core, request, alongRoom, acrossRoom)
  if (alongRoom === null) {
    alongRoom = portrait ? layout.boxHeight : layout.boxWidth
    const longest = dots(AUTO_MAX_LENGTH_MM) - 2 * margin
    const shortest = dots(core.CUSTOM_LABEL_LIMITS.minLengthMm) - 2 * margin
    if (alongRoom > longest || alongRoom < shortest) {
      // Too long for a label of free length: fit it into the longest one.
      // Too short: lay it out again in the shortest, so that it is centred.
      alongRoom = Math.max(shortest, Math.min(longest, alongRoom))
      layout = portrait ? arrange(core, request, acrossRoom, alongRoom) : arrange(core, request, alongRoom, acrossRoom)
    }
  }

  const lengthDots = dieCut ? base.labelLengthDots : alongRoom + 2 * margin
  const lengthMm = dieCut ? roll.heightMm : lengthDots / DOTS_PER_MM
  const geometry = core.getPrintGeometry(roll, lengthMm, model)
  const width = geometry.labelLengthDots
  const height = geometry.tapeDots

  // The box of the layout inside the drawing. Landscape: as it is. Portrait:
  // turned by a quarter, so that the top of the text is at the leading edge.
  const x0 = geometry.lengthOffsetDots + margin
  const y0 = geometry.widthOffsetDots + margin
  const y1 = geometry.widthOffsetDots + geometry.areaPins - margin
  const transform = portrait ? `translate(${x0} ${y1}) rotate(-90)` : `translate(${x0} ${y0})`
  const pixels = draw(core, `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`
    + `<rect width="${width}" height="${height}" fill="white"/><g transform="${transform}">${layout.parts.join('')}</g></svg>`)
  if (request.dither && layout.imageBox) {
    const box = layout.imageBox
    const placed = portrait
      ? { x: x0 + box.y, y: y1 - box.x - box.width, width: box.height, height: box.width }
      : { x: x0 + box.x, y: y0 + box.y, width: box.width, height: box.height }
    const left = Math.max(0, placed.x)
    const top = Math.max(0, placed.y)
    dither(pixels, width, { x: left, y: top, width: Math.min(width, placed.x + placed.width) - left, height: Math.min(height, placed.y + placed.height) - top })
  }

  // From here on it is the editor's own way to the printer
  const canvas = {
    getActiveObject: () => null,
    discardActiveObject() {},
    renderAll() {},
    setActiveObject() {},
    lowerCanvasEl: { width, height, getContext: () => ({ getImageData: () => ({ data: pixels }) }) },
  }
  const twoColor = model.twoColor && core.isTwoColorLabel(roll)
  const planes = core.imageToPlanes(core.exportCanvasForPrint(canvas, geometry), twoColor)
  const job = core.generateRasterCommands(planes, {
    printer: model,
    labelWidthMm: roll.widthMm,
    labelLengthMm: dieCut ? core.mediaLengthMm(roll) : null,
    rasterLines: geometry.rasterLines,
    feedMarginDots: geometry.feedMarginDots,
  })

  return {
    job,
    rasterLines: geometry.rasterLines,
    preview: () => preview(planes, geometry, width, height, portrait),
    info: {
      roll: describeRoll(core, roll),
      model: model.id,
      widthMm: roll.widthMm,
      lengthMm: toMm(lengthDots),
      direction: portrait ? 'across' : 'along',
      fontSizeMm: layout.fontSizeMm,
      ...(layout.warnings.length ? { warnings: layout.warnings } : {}),
    },
  }
}
