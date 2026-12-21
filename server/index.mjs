/**
 * Labelwerk as one small server (no dependencies, Node 22+):
 *
 *   - serves the built app (dist/)
 *   - /api/ha/…   devices and entities from Home Assistant, for device labels
 *   - /print, /printer-settings …
 *                 print bridge for a printer plugged into this machine,
 *                 or passed on to another installation that has the printer
 *   - /api/v1/…, /mcp
 *                 lets other software print labels (server/api.mjs)
 *
 * Configuration (environment):
 *   PORT            port to listen on (default 8080)
 *   HA_URL          e.g. http://homeassistant.local:8123
 *   HA_TOKEN        long-lived access token of a Home Assistant user
 *                   (neither is needed as a Home Assistant app: the Supervisor gives access)
 *   HA_PUBLIC_URL   optional: address of Home Assistant as phones reach it, for links in QR codes
 *   PRINTER_DEVICE  optional: printer device, default: first /dev/usb/lp*, else the USB bus
 *   NETWORK_PRINTERS optional: printers with LAN or Wi-Fi, separated by commas, each
 *                   "address" or "Name=address", e.g. "Office=192.168.1.50"
 *   NETWORK_PRINTERS_ONLY "true": print on no other network address than those
 *   PRINT_SERVER    optional: address of another installation that has the printer;
 *                   print jobs are passed on to it
 *   INGRESS         "true" inside Home Assistant: only the Supervisor may connect …
 *   DIRECT_ACCESS   … unless this is "true" as well
 *   API_TOKEN       optional: the label API (/api/v1, /mcp) then only answers
 *                   requests that carry this token
 */
import http from 'node:http'
import fsp from 'node:fs/promises'
import path from 'node:path'
import zlib from 'node:zlib'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { haConnection, fetchRegistries, buildDeviceList } from './homeassistant.mjs'
import { listPrinters, printRaw, printerSettings, checkPrinter, configuredNetworkPrinters, AUTO_POWER_OFF_MINUTES } from './printer.mjs'
import { isApiPath, handleApi, apiProtected } from './api.mjs'

const gzip = promisify(zlib.gzip)
const PORT = Number(process.env.PORT ?? 8080)
const DIST = path.resolve(process.env.DIST_DIR ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist'))
const MAX_PRINT_BYTES = 20 * 1024 * 1024
const HA_CACHE_MS = 30_000
const PRINT_SERVER = process.env.PRINT_SERVER?.trim().replace(/\/+$/, '') || null
// Inside Home Assistant the Supervisor checks the sign-in and passes requests on
// (ingress). Everybody else would get in without one, so they are turned away.
const INGRESS_ONLY = process.env.INGRESS === 'true' && process.env.DIRECT_ACCESS !== 'true'
const SUPERVISOR = new Set(['172.30.32.2', '127.0.0.1', '::1'])
// What goes to the installation with the printer, if that is another one
const PRINTER_ROUTES = new Set(['GET /status', 'GET /devices', 'GET /printer-check', 'POST /print', 'GET /printer-settings', 'POST /printer-settings'])

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.map': 'application/json; charset=utf-8',
}
const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.json', '.webmanifest', '.svg', '.map', '.wasm'])

function sendJson(res, status, body) {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
  })
  res.end(payload)
}

async function readBody(req, limit) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) throw Object.assign(new Error('Request too large'), { status: 413 })
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

// ── Home Assistant ──

let haCache = null // { at, data }

async function homeAssistantDevices() {
  const connection = haConnection()
  if (!connection) {
    throw Object.assign(new Error('Home Assistant is not set up (set HA_URL and HA_TOKEN)'), { status: 501 })
  }
  if (haCache && Date.now() - haCache.at < HA_CACHE_MS) return haCache.data
  const raw = await fetchRegistries(connection)
  const publicUrl = process.env.HA_PUBLIC_URL?.trim() || null
  const data = buildDeviceList(raw, publicUrl ?? raw.config?.external_url ?? raw.config?.internal_url ?? connection.baseUrl)
  haCache = { at: Date.now(), data }
  return data
}

/** A printer as the app gets to see it */
function publicPrinter({ path: printerPath, name, model, vendorId, productId, kind }) {
  return { path: printerPath, name, model, vendorId, productId, kind: kind ?? 'usb' }
}

// ── Printer somewhere else ──

/** Pass a print-bridge request on to the installation that has the printer */
async function forwardToPrintServer(req, res, target) {
  const init = { method: req.method, signal: AbortSignal.timeout(30_000) }
  if (req.method === 'POST') {
    init.body = await readBody(req, MAX_PRINT_BYTES * 1.4)
    init.headers = { 'Content-Type': 'application/json' }
  }
  let response
  try {
    response = await fetch(`${PRINT_SERVER}${target}`, init)
  } catch {
    throw Object.assign(new Error(`The print server ${PRINT_SERVER} cannot be reached`), { status: 502, code: 'print-server' })
  }
  const text = await response.text()
  let body
  try {
    body = JSON.parse(text)
  } catch {
    body = { error: `Unexpected answer from the print server ${PRINT_SERVER} (HTTP ${response.status})` }
  }
  sendJson(res, response.ok || body?.error ? response.status : 502, body)
}

// ── Static files ──

const compressed = new Map() // file path → { stamp, body }: the gzipped content, redone when the file changes

async function serveFile(req, res, filePath, status = 200) {
  const ext = path.extname(filePath)
  const relative = path.relative(DIST, filePath)
  const headers = {
    'Content-Type': TYPES[ext] ?? 'application/octet-stream',
    // Files under assets/ carry a hash in their name and never change;
    // everything else (page, service worker, manifest) must stay fresh
    'Cache-Control': relative.startsWith(`assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache',
  }
  let body = await fsp.readFile(filePath)
  if (COMPRESSIBLE.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '') && body.length > 1024) {
    const { mtimeMs, size } = await fsp.stat(filePath)
    const stamp = `${mtimeMs}:${size}`
    if (compressed.get(filePath)?.stamp !== stamp) compressed.set(filePath, { stamp, body: await gzip(body) })
    body = compressed.get(filePath).body
    headers['Content-Encoding'] = 'gzip'
    headers['Vary'] = 'Accept-Encoding'
  }
  headers['Content-Length'] = body.length
  res.writeHead(status, headers)
  res.end(req.method === 'HEAD' ? undefined : body)
}

async function serveStatic(req, res, pathname) {
  let decoded
  try { decoded = decodeURIComponent(pathname) } catch { decoded = '/' }
  const filePath = path.join(DIST, path.normalize(decoded))
  if (filePath !== DIST && !filePath.startsWith(DIST + path.sep)) {
    res.writeHead(403).end()
    return
  }
  try {
    const stat = await fsp.stat(filePath)
    if (stat.isFile()) return await serveFile(req, res, filePath)
  } catch { /* not a file — fall through */ }

  // A missing file with an extension is a real 404; anything else is the app itself
  if (path.extname(decoded)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Nicht gefunden')
    return
  }
  await serveFile(req, res, path.join(DIST, 'index.html'))
}

// ── Routing ──

async function handle(req, res) {
  const { pathname, search, searchParams } = new URL(req.url ?? '/', 'http://localhost')
  const route = `${req.method} ${pathname}`

  if (route === 'GET /health') return sendJson(res, 200, { ok: true })

  const fromSupervisor = SUPERVISOR.has((req.socket.remoteAddress ?? '').replace(/^::ffff:/, ''))

  // The label API has its own rules for who may use it: with its token it is
  // open to other machines even where the editor is not
  if (isApiPath(pathname)) {
    return handleApi(req, res, { pathname, search, searchParams, fromSupervisor, ingressOnly: INGRESS_ONLY, printServer: PRINT_SERVER })
  }

  if (INGRESS_ONLY && !fromSupervisor) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' })
      .end('Open the editor inside Home Assistant, or switch on "Direct access" in the app\'s configuration.')
    return
  }

  if (PRINT_SERVER && PRINTER_ROUTES.has(route)) return forwardToPrintServer(req, res, pathname + search)

  switch (route) {

    case 'GET /api/ha/status': {
      const connection = haConnection()
      return sendJson(res, 200, { configured: connection !== null, source: connection?.source ?? null })
    }
    case 'GET /api/ha/devices':
      return sendJson(res, 200, await homeAssistantDevices())

    case 'GET /status': {
      const printers = await listPrinters()
      return sendJson(res, 200, { connected: printers.length > 0, printer: printers[0]?.name })
    }
    case 'GET /devices':
      // "network: true" tells the app that this server can print on network printers
      return sendJson(res, 200, { devices: (await listPrinters()).map(publicPrinter), network: true })

    case 'GET /printer-check': {
      const printer = await checkPrinter(searchParams.get('printer') ?? 'auto')
      return sendJson(res, 200, { ok: true, printer: printer.name, path: printer.path })
    }

    case 'POST /print': {
      const body = JSON.parse((await readBody(req, MAX_PRINT_BYTES * 1.4)).toString('utf8'))
      if (typeof body?.data !== 'string' || !body.data) {
        return sendJson(res, 400, { error: 'Field "data" (base64) is missing' })
      }
      const data = Buffer.from(body.data, 'base64')
      // "usbPath" is the field's name since the days of USB-only printing
      const printer = await printRaw(data, typeof body.usbPath === 'string' ? body.usbPath : 'auto')
      console.log(`[print] ${data.length} bytes to ${printer.path}`)
      return sendJson(res, 200, { ok: true, printer: printer.name, bytes: data.length })
    }

    case 'GET /printer-settings': {
      const { printer, autoPowerOff } = await printerSettings(searchParams.get('usbPath') ?? 'auto')
      return sendJson(res, 200, { printer: printer.name, autoPowerOff, autoPowerOffChoices: AUTO_POWER_OFF_MINUTES })
    }
    case 'POST /printer-settings': {
      const body = JSON.parse((await readBody(req, 10_000)).toString('utf8'))
      if (!AUTO_POWER_OFF_MINUTES.includes(body?.autoPowerOff)) {
        return sendJson(res, 400, { error: `Field "autoPowerOff" must be one of ${AUTO_POWER_OFF_MINUTES.join(', ')} (minutes)` })
      }
      const { printer, autoPowerOff } = await printerSettings(typeof body.usbPath === 'string' ? body.usbPath : 'auto', { autoPowerOff: body.autoPowerOff })
      console.log(`[settings] ${printer.path}: auto power-off ${autoPowerOff ? `after ${autoPowerOff} minutes` : 'never'}`)
      return sendJson(res, 200, { ok: true, printer: printer.name, autoPowerOff, autoPowerOffChoices: AUTO_POWER_OFF_MINUTES })
    }
  }

  if (pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'Unknown address' })
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    return
  }
  await serveStatic(req, res, pathname)
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((error) => {
    const status = Number.isInteger(error?.status) ? error.status : error instanceof SyntaxError ? 400 : 502
    console.error(`[error] ${req.method} ${req.url}: ${error?.message ?? error}`)
    if (res.headersSent) res.end()
    // "code" lets the app show the message in the user's language
    else sendJson(res, status, { error: error?.message ?? 'Error', code: typeof error?.code === 'string' ? error.code : undefined })
  })
})

server.listen(PORT, () => {
  const connection = haConnection()
  console.log(`Labelwerk listening on port ${PORT}${INGRESS_ONLY ? ' (through Home Assistant only)' : ''}`)
  console.log(connection
    ? `Home Assistant: ${connection.source === 'supervisor' ? 'through the Supervisor' : connection.baseUrl}`
    : 'Home Assistant: not set up (HA_URL and HA_TOKEN are missing)')
  const networkPrinters = configuredNetworkPrinters()
  console.log(PRINT_SERVER
    ? `Printer: jobs are passed on to ${PRINT_SERVER}`
    : `Printer: plugged into this machine (USB)${networkPrinters.length ? `, or in the network: ${networkPrinters.map(printer => printer.path).join(', ')}` : ''}`)
  console.log(`Label API: /api/v1 and /mcp, ${apiProtected
    ? 'with the API token'
    : INGRESS_ONLY ? 'through Home Assistant only (no API token is set)' : 'open to whoever reaches this server (no API token is set)'}`)
})

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => server.close(() => process.exit(0)))
}
