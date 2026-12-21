/**
 * The label API over HTTP, for other software: scripts, Home Assistant
 * automations, shop and inventory systems, AI assistants.
 *
 *   GET  /api/v1            what this is, and what a label can consist of
 *   GET  /api/v1/printers   the printers, with the roll each one holds
 *   GET  /api/v1/rolls      the rolls Labelwerk knows (?model=ql-700: those a model takes)
 *   GET  /api/v1/models     the printer models
 *   POST /api/v1/preview    a label as a picture (PNG), nothing is printed
 *   POST /api/v1/print      print a label
 *   POST /mcp               the same for AI assistants (server/mcp.mjs)
 *
 * Who may use it:
 *   API_TOKEN set    whoever sends it: "Authorization: Bearer <token>" or "X-API-Key: <token>"
 *   API_TOKEN empty  whoever reaches the server, like the editor itself. Inside
 *                    Home Assistant that is nobody but Home Assistant, unless
 *                    "Direct access" is switched on.
 */
import crypto from 'node:crypto'
import { printersOverview, rollList, modelList, previewLabel, printLabel, labelSchema, version } from './labels.mjs'
import { answerMcp } from './mcp.mjs'

const API_TOKEN = process.env.API_TOKEN?.trim() || null
const MAX_BODY_BYTES = 12 * 1024 * 1024
// Tells the installation that passes requests on that this one has the API
const MARK = { 'X-Labelwerk-Api': '1' }

export const apiProtected = API_TOKEN !== null

export function isApiPath(pathname) {
  return pathname === '/api/v1' || pathname.startsWith('/api/v1/') || pathname === '/mcp'
}

const fail = (status, code, message, headers) => Object.assign(new Error(message), { status, code, headers })

function send(res, status, body, headers = {}) {
  const payload = Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body))
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...MARK,
    ...headers,
    'Content-Length': payload.length,
  })
  res.end(payload)
}

async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) throw fail(413, 'too-large', `The request is too large (at most ${MAX_BODY_BYTES / 1024 / 1024} MB)`)
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

async function readJson(req) {
  const body = await readBody(req)
  try {
    return JSON.parse(body.toString('utf8'))
  } catch {
    throw fail(400, 'bad-json', 'The request is not valid JSON')
  }
}

const digest = value => crypto.createHash('sha256').update(String(value)).digest()

function sentToken(req) {
  const bearer = /^Bearer\s+(.+)$/i.exec(req.headers.authorization ?? '')?.[1]
  return bearer ?? req.headers['x-api-key'] ?? null
}

function checkAccess(req, { fromSupervisor, ingressOnly }) {
  // A web page on another site must not be able to print through somebody's
  // browser. Browsers say where a request comes from, and they ask before
  // they send JSON elsewhere; other software sends no "Origin" at all.
  const origin = req.headers.origin
  if (origin) {
    let host = null
    try { host = new URL(origin).host } catch { /* "null" and the like */ }
    if (host === null || (host !== req.headers.host && host !== req.headers['x-forwarded-host'])) {
      throw fail(403, 'cross-origin', 'The API does not take requests from other websites')
    }
  }
  if (req.method === 'POST' && !/^application\/json\b/i.test(req.headers['content-type'] ?? '')) {
    throw fail(415, 'not-json', 'Send the request as JSON, with the header "Content-Type: application/json"')
  }

  if (API_TOKEN) {
    const token = sentToken(req)
    if (token === null || !crypto.timingSafeEqual(digest(token), digest(API_TOKEN))) {
      throw fail(401, 'token', token === null
        ? 'This API needs its token: send the header "Authorization: Bearer <token>"'
        : 'The API token is not the right one', { 'WWW-Authenticate': 'Bearer realm="Labelwerk"' })
    }
  } else if (ingressOnly && !fromSupervisor) {
    throw fail(403, 'token-needed', 'To use the API, set an API token in the configuration of the Labelwerk app in Home Assistant (or switch on "Direct access")')
  }
}

/** Pass an API request on to the installation that has the printer */
async function forward(req, res, printServer, target) {
  const headers = {}
  for (const name of ['content-type', 'accept', 'authorization', 'x-api-key']) {
    if (req.headers[name]) headers[name] = req.headers[name]
  }
  const init = { method: req.method, headers, signal: AbortSignal.timeout(300_000) }
  if (req.method === 'POST') init.body = await readBody(req)
  let response
  try {
    response = await fetch(`${printServer}${target}`, init)
  } catch {
    throw fail(502, 'print-server', `The print server ${printServer} cannot be reached`)
  }
  if (!response.headers.has('x-labelwerk-api')) {
    throw fail(502, 'print-server', `The print server ${printServer} has no label API: it needs Labelwerk 0.4.0 or newer`)
  }
  const passed = {}
  for (const name of ['Content-Type', 'WWW-Authenticate', 'Allow', 'X-Labelwerk-Label']) {
    if (response.headers.has(name)) passed[name] = response.headers.get(name)
  }
  send(res, response.status, Buffer.from(await response.arrayBuffer()), passed)
}

async function mcp(req, res) {
  if (req.method !== 'POST') {
    // No stream to listen on and no session to end: this server only answers
    res.writeHead(405, { Allow: 'POST', ...MARK }).end()
    return
  }
  const message = await readJson(req)
  const answer = Array.isArray(message)
    ? (await Promise.all(message.map(answerMcp))).filter(Boolean)
    : await answerMcp(message)
  if (answer === null || (Array.isArray(answer) && answer.length === 0)) {
    res.writeHead(202, MARK).end()
    return
  }
  send(res, 200, answer)
}

async function about() {
  return {
    name: 'Labelwerk',
    version: await version(),
    api: 'v1',
    tokenNeeded: apiProtected,
    endpoints: {
      'GET /api/v1/printers': 'The printers, with the roll each one holds',
      'GET /api/v1/rolls': 'The rolls Labelwerk knows; ?model=ql-700 for those a model takes',
      'GET /api/v1/models': 'The printer models',
      'POST /api/v1/preview': 'A label as a PNG picture; nothing is printed. With ?format=json: JSON with the picture as base64',
      'POST /api/v1/print': 'Print a label',
      'POST /mcp': 'The same as tools for AI assistants (Model Context Protocol, Streamable HTTP)',
    },
    label: labelSchema(true),
  }
}

async function route(req, res, pathname, searchParams) {
  const known = {
    '/api/v1': 'GET', '/api/v1/printers': 'GET', '/api/v1/rolls': 'GET', '/api/v1/models': 'GET',
    '/api/v1/preview': 'POST', '/api/v1/print': 'POST',
  }
  const place = pathname.replace(/\/$/, '')
  if (!known[place]) throw fail(404, 'not-found', 'Unknown address. GET /api/v1 lists what there is.')
  if (req.method !== known[place]) throw fail(405, 'method', `Use ${known[place]} for ${place}`, { Allow: known[place] })

  switch (place) {
    case '/api/v1':
      return send(res, 200, await about())
    case '/api/v1/printers':
      return send(res, 200, { printers: await printersOverview() })
    case '/api/v1/rolls':
      return send(res, 200, { rolls: await rollList(searchParams.get('model')) })
    case '/api/v1/models':
      return send(res, 200, { models: await modelList() })
    case '/api/v1/preview': {
      const { png, label, printer } = await previewLabel(await readJson(req))
      if (searchParams.get('format') === 'json') {
        return send(res, 200, { label, printer, image: png.toString('base64') })
      }
      return send(res, 200, png, { 'Content-Type': 'image/png', 'X-Labelwerk-Label': JSON.stringify(label) })
    }
    case '/api/v1/print':
      return send(res, 200, await printLabel(await readJson(req)))
  }
}

/**
 * Answer a request to the API or the MCP server.
 * `context`: { pathname, search, searchParams, fromSupervisor, ingressOnly, printServer }
 */
export async function handleApi(req, res, context) {
  try {
    checkAccess(req, context)
    if (context.printServer) return await forward(req, res, context.printServer, context.pathname + context.search)
    if (context.pathname === '/mcp') return await mcp(req, res)
    return await route(req, res, context.pathname, context.searchParams)
  } catch (error) {
    const status = Number.isInteger(error?.status) ? error.status : 500
    if (status >= 500) console.error(`[api] ${req.method} ${context.pathname}: ${error?.message ?? error}`)
    if (res.headersSent) return res.end()
    send(res, status, {
      error: error?.message ?? 'Error',
      code: typeof error?.code === 'string' ? error.code : 'error',
      ...(error?.problems ? { problems: error.problems } : {}),
      ...(Number.isInteger(error?.printed) ? { printed: error.printed } : {}),
    }, error?.headers)
  }
}
