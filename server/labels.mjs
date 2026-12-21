/**
 * What other software can ask Labelwerk to do: list the printers and rolls,
 * draw a label from a short description, and print it. The HTTP API
 * (server/api.mjs) and the MCP server (server/mcp.mjs) are two doors to this.
 */
import { listPrinters, findPrinter, printerStatus, printLabels } from './printer.mjs'
import {
  loadCore, problem, readLabelRequest, renderLabel, findRoll, findModel, describeRoll, describeModel,
  LABEL_PROPERTIES, TARGET_PROPERTIES,
} from './render.mjs'

export const MAX_COPIES = 50

const COPIES = { type: 'integer', minimum: 1, maximum: MAX_COPIES, description: 'How many labels to print. Default: 1.' }

/** A label and where it goes, as JSON Schema; with `copies` for printing */
export function labelSchema(forPrint) {
  return {
    type: 'object',
    properties: { ...LABEL_PROPERTIES, ...(forPrint ? { copies: COPIES } : {}), ...TARGET_PROPERTIES },
    additionalProperties: false,
  }
}

export async function version() {
  return (await loadCore()).VERSION
}

const publicPrinter = printer => ({ id: printer.path, name: printer.name })

const mediaName = media => media.type === 'die-cut'
  ? `die-cut labels of ${media.widthMm} × ${media.lengthMm} mm`
  : `a continuous roll of ${media.widthMm} mm`

/** The printers of this server, each with its model and, where it can be asked, the roll it holds */
export async function printersOverview() {
  const core = await loadCore()
  const printers = await listPrinters()
  return Promise.all(printers.map(async (printer) => {
    const model = printer.productId ? core.findPrinterByProductId(printer.productId) : undefined
    const entry = {
      ...publicPrinter(printer),
      connection: printer.kind === 'network' ? 'network' : 'usb',
      model: model?.id ?? null,
    }
    let status
    try {
      ({ status } = await printerStatus(printer.path))
    } catch (error) {
      return { ...entry, ready: false, problems: [error?.message ?? 'The printer does not answer'] }
    }
    if (!status) {
      return { ...entry, note: 'This printer cannot be asked which roll it holds: name "roll" and "model" when printing on it.' }
    }
    const roll = status.media ? core.findLabelForMedia(status.media) : undefined
    return {
      ...entry,
      ready: status.errors.length === 0 && status.media !== null,
      problems: status.errors.map(error => error.message),
      roll: roll ? describeRoll(core, roll) : null,
      ...(status.media && !roll ? { unknownRoll: status.media } : {}),
    }
  }))
}

/** The rolls Labelwerk knows; with a model, only those it takes */
export async function rollList(modelName) {
  const core = await loadCore()
  const model = modelName ? findModel(core, modelName) : null
  return core.LABEL_SIZES
    .filter(label => !model || core.printerTakesLabel(model, label))
    .map(label => describeRoll(core, label))
}

export async function modelList() {
  return (await loadCore()).PRINTER_MODELS.map(describeModel)
}

/**
 * Settle what a request leaves open (which printer, which model, which roll)
 * and draw the label. Before printing, a USB printer is asked whether it is
 * ready and holds the roll the label is made for: it would refuse the job
 * otherwise, with nothing but a red light to show for it.
 */
async function prepare(request, forPrint) {
  const core = await loadCore()

  // A preview needs no printer if the request says what it would be printed on
  let printer = null
  if (forPrint || request.printer !== 'auto' || request.roll === 'auto' || !request.model) {
    try {
      printer = await findPrinter(request.printer)
    } catch (error) {
      if (!forPrint && error?.code === 'no-printer') {
        throw problem(503, 'no-printer', 'No printer found on the server. For a preview without a printer, name "roll" and "model".')
      }
      throw error
    }
  }

  const reported = printer?.productId ? core.findPrinterByProductId(printer.productId) : undefined
  const model = request.model ? findModel(core, request.model) : reported
  if (!model) {
    throw problem(400, 'model-needed', `The printer "${printer.name}" does not tell which model it is: give "model", e.g. "ql-820nwb" (the models are listed under /api/v1/models)`)
  }
  if (reported && reported.id !== model.id) {
    throw problem(400, 'wrong-model', `The printer "${printer.name}" is a ${reported.name}, not a ${model.name}`)
  }

  let status = null
  if (printer && (forPrint || request.roll === 'auto')) ({ status } = await printerStatus(printer.path))
  const notReady = () => problem(409, 'printer-not-ready', `The printer is not ready: ${status.errors.map(error => error.message).join('; ')}`, { problems: status.errors })
  if (forPrint && status?.errors.length) throw notReady()

  let roll
  if (request.roll !== 'auto') {
    roll = findRoll(core, request.roll)
    if (forPrint && status) {
      if (!status.media) throw problem(409, 'no-roll', 'There is no roll in the printer')
      if (!core.labelMatchesMedia(roll, status.media)) {
        throw problem(409, 'wrong-roll', `The printer holds ${mediaName(status.media)}, not ${roll.name}. Leave "roll" out to print on the roll that is in the printer.`)
      }
    }
  } else {
    if (!status) {
      throw problem(400, 'roll-needed', `The printer "${printer.name}" cannot be asked which roll it holds: give "roll", e.g. "dk-22205" (the rolls are listed under /api/v1/rolls)`)
    }
    if (!status.media) throw status.errors.length ? notReady() : problem(409, 'no-roll', 'There is no roll in the printer')
    roll = core.findLabelForMedia(status.media)
    if (!roll) throw problem(409, 'unknown-roll', `The printer holds ${mediaName(status.media)}, which is not in the list of rolls`)
  }

  return { printer, rendered: await renderLabel(request, roll, model) }
}

/** Draw a label without printing it: `{ png, label, printer }` */
export async function previewLabel(input) {
  const { printer, rendered } = await prepare(readLabelRequest(input), false)
  return { png: rendered.preview(), label: rendered.info, printer: printer ? publicPrinter(printer) : null }
}

/** Draw a label and print it */
export async function printLabel(input) {
  const { copies = 1, ...label } = input && typeof input === 'object' && !Array.isArray(input) ? input : {}
  if (!Number.isInteger(copies) || copies < 1 || copies > MAX_COPIES) {
    throw problem(400, 'bad-request', `"copies" must be a whole number from 1 to ${MAX_COPIES}`)
  }
  // An input that is no object at all gets its message from here
  const request = readLabelRequest(input && typeof input === 'object' && !Array.isArray(input) ? label : input)
  const { printer, rendered } = await prepare(request, true)

  // A QL prints well over 100 mm a second; the rest is for cutting and for a slow start
  const secondsPerCopy = Math.round(15 + rendered.info.lengthMm / 10)
  const result = await printLabels(Buffer.from(rendered.job), printer.path, { copies, secondsPerCopy })
  const where = `${printer.name} (${printer.path})`

  if (result.errors.length) {
    console.error(`[api] ${where}: stopped after ${result.printed} of ${copies}: ${result.errors.map(error => error.code).join(', ')}`)
    throw problem(502, 'print-failed', `The printer stopped: ${result.errors.map(error => error.message).join('; ')}${copies > 1 ? ` (${result.printed} of ${copies} printed)` : ''}`, {
      printed: result.printed, problems: result.errors,
    })
  }
  console.log(`[api] ${where}: ${copies} × ${rendered.info.roll.name}, ${rendered.info.lengthMm} mm${result.confirmed ? '' : ' (not confirmed by the printer)'}`)
  return {
    ok: true,
    // "printed": the printer said so. "sent": it got the label and said nothing.
    outcome: result.confirmed ? 'printed' : 'sent',
    copies,
    printer: publicPrinter(printer),
    label: rendered.info,
    ...(result.confirmed ? {} : {
      note: result.printed === null
        ? 'The label was handed to the printer. This printer does not report whether it printed.'
        : 'The label was handed to the printer, but the printer did not report that it printed.',
    }),
  }
}
