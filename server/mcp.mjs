/**
 * Labelwerk as an MCP server (Model Context Protocol), so that AI assistants
 * can print labels: the "Streamable HTTP" transport on POST /mcp, without
 * sessions. Every request gets its answer as plain JSON; the server never
 * sends anything on its own, so there is no stream to keep open.
 *
 * Written by hand, since the server has no dependencies: the protocol is
 * JSON-RPC 2.0 with four methods that matter here.
 */
import { printersOverview, rollList, previewLabel, printLabel, labelSchema, version } from './labels.mjs'

// Newest first. A client that asks for one of these gets it; any other gets the newest.
const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']

const INSTRUCTIONS = [
  'Labelwerk prints labels on Brother QL label printers.',
  'list_printers shows the printers and the roll each one holds; print_label prints on that roll unless told otherwise.',
  'Printing uses up labels: print what the user asked for, once. Use preview_label to check a layout or to show it first.',
  'Text is not wrapped by itself: put a line break (\\n) where a new line should start.',
].join(' ')

const TOOLS = [
  {
    name: 'list_printers',
    title: 'List printers',
    description: 'The label printers this server can print on. For each: its id, its model and, for USB printers, whether it is ready and which roll it holds.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async () => asText({ printers: await printersOverview() }),
  },
  {
    name: 'list_label_rolls',
    title: 'List label rolls',
    description: 'The rolls (Brother DK) Labelwerk knows, with their sizes. Only needed to name a roll yourself: by default a label is made for the roll in the printer.',
    inputSchema: {
      type: 'object',
      properties: { model: { type: 'string', description: 'Only the rolls this printer model takes, e.g. "ql-700".' } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async ({ model }) => asText({ rolls: await rollList(typeof model === 'string' ? model : undefined) }),
  },
  {
    name: 'preview_label',
    title: 'Preview a label',
    description: 'Draws a label and returns it as a picture, exactly as it would be printed. Prints nothing.',
    inputSchema: labelSchema(false),
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async (input) => {
      const { png, label, printer } = await previewLabel(input)
      return [{ type: 'image', data: png.toString('base64'), mimeType: 'image/png' }, ...asText({ label, printer })]
    },
  },
  {
    name: 'print_label',
    title: 'Print a label',
    description: 'Draws a label from a heading, text, a QR code, a barcode or a picture and prints it. Give at least one of "title", "text", "qr", "barcode", "image". Everything else has a sensible default: the first printer, the roll it holds, a size that fits.',
    inputSchema: labelSchema(true),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    run: async input => asText(await printLabel(input)),
  },
]

function asText(value) {
  return [{ type: 'text', text: JSON.stringify(value, null, 2) }]
}

const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } })

async function callTool(params) {
  const tool = TOOLS.find(candidate => candidate.name === params?.name)
  if (!tool) throw Object.assign(new Error(`Unknown tool: ${params?.name}`), { rpc: -32602 })
  const input = params.arguments ?? {}
  if (typeof input !== 'object' || Array.isArray(input)) {
    throw Object.assign(new Error('"arguments" must be an object'), { rpc: -32602 })
  }
  try {
    return { content: await tool.run(input) }
  } catch (error) {
    // What went wrong with the label or the printer is for the assistant to read and act on
    return { content: [{ type: 'text', text: error?.message ?? 'Error' }], isError: true }
  }
}

/** The answer to one JSON-RPC message, or null where none is due (notifications) */
export async function answerMcp(message) {
  if (!message || typeof message !== 'object' || Array.isArray(message) || message.jsonrpc !== '2.0') {
    return rpcError(message?.id, -32600, 'Not a JSON-RPC 2.0 message')
  }
  const { id, method, params } = message
  if (typeof method !== 'string') {
    // An answer to something the server asked: it never asks
    return 'result' in message || 'error' in message ? null : rpcError(id, -32600, 'The method is missing')
  }
  if (id === undefined || id === null) return null // a notification

  try {
    switch (method) {
      case 'initialize':
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: PROTOCOL_VERSIONS.includes(params?.protocolVersion) ? params.protocolVersion : PROTOCOL_VERSIONS[0],
            capabilities: { tools: {} },
            serverInfo: { name: 'labelwerk', title: 'Labelwerk', version: await version() },
            instructions: INSTRUCTIONS,
          },
        }
      case 'ping':
        return { jsonrpc: '2.0', id, result: {} }
      case 'tools/list':
        return { jsonrpc: '2.0', id, result: { tools: TOOLS.map(({ run: _run, ...tool }) => tool) } }
      case 'tools/call':
        return { jsonrpc: '2.0', id, result: await callTool(params) }
      default:
        return rpcError(id, -32601, `Unknown method: ${method}`)
    }
  } catch (error) {
    return rpcError(id, Number.isInteger(error?.rpc) ? error.rpc : -32603, error?.message ?? 'Error')
  }
}
