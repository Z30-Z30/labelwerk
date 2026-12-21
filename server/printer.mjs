/**
 * Print bridge: lets the app print on a Brother QL that this server can reach.
 * The app's print mode "through the server" uses it.
 *
 * Three ways to reach a printer:
 *   1. /dev/usb/lpN — the Linux kernel's printer driver (usblp). Writing the
 *      raster data to that file prints it.
 *   2. The raw USB bus (/dev/bus/usb) through libusb, via usbprint.py — for
 *      hosts without usblp.
 *   3. The network: models with LAN or Wi-Fi take the same raster data on TCP
 *      port 9100 ("tcp://192.168.1.50"). Nothing has to be plugged in or
 *      passed into the container for that.
 *
 * The printer's own settings (auto power-off) need its answers as well; that
 * conversation always goes through usbprint.py and is USB only. The same goes
 * for the label API (server/api.mjs), which asks a USB printer for its roll
 * and waits for it to say how a print went.
 */
import fsp from 'node:fs/promises'
import path from 'node:path'
import net from 'node:net'
import dns from 'node:dns/promises'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const LP_DIR = '/dev/usb'
const USB_HELPER = path.join(path.dirname(fileURLToPath(import.meta.url)), 'usbprint.py')

async function readSysfs(lp, file) {
  try {
    return (await fsp.readFile(`/sys/class/usbmisc/${lp}/device/../${file}`, 'utf8')).trim()
  } catch {
    return null
  }
}

async function kernelPrinters() {
  let names
  try {
    names = (await fsp.readdir(LP_DIR)).filter(name => /^lp\d+$/.test(name)).sort()
  } catch {
    return []
  }
  return Promise.all(names.map(async (lp) => {
    const [product, vendorId, productId] = await Promise.all([
      readSysfs(lp, 'product'), readSysfs(lp, 'idVendor'), readSysfs(lp, 'idProduct'),
    ])
    return {
      path: `${LP_DIR}/${lp}`,
      name: product ?? lp,
      model: product ?? undefined,
      vendorId: vendorId ? parseInt(vendorId, 16) : undefined,
      productId: productId ? parseInt(productId, 16) : undefined,
    }
  }))
}

/** Run the USB helper; resolves with its output, rejects with its error text */
function usbHelper(args, input, timeoutMs = 60_000) {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', [USB_HELPER, ...args], { stdio: ['pipe', 'pipe', 'pipe'] })
    let out = ''
    let err = ''
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs)
    // The helper says what went wrong in its last line
    child.stdout.on('data', chunk => { out += chunk })
    child.stderr.on('data', chunk => { err += chunk })
    child.on('error', error => { clearTimeout(timer); reject(error) }) // python3 not installed
    child.on('close', (exitCode) => {
      clearTimeout(timer)
      if (exitCode === 0) resolve(out.trim())
      else reject(new Error(err.trim().split('\n').pop() || 'USB access failed'))
    })
    child.stdin.on('error', () => { /* the helper exited early; its exit code tells why */ })
    child.stdin.end(input ?? '')
  })
}

async function usbPrinters() {
  try {
    const list = JSON.parse(await usbHelper(['list']))
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

async function plugged(env) {
  // An explicit device (or, for testing, a plain file) takes precedence
  if (env.PRINTER_DEVICE) {
    try {
      await fsp.access(env.PRINTER_DEVICE)
      return [{ path: env.PRINTER_DEVICE, name: path.basename(env.PRINTER_DEVICE) }]
    } catch {
      return []
    }
  }
  const viaKernel = await kernelPrinters()
  // The same printer would show up both ways — the kernel device is the simpler one
  return viaKernel.length > 0 ? viaKernel : usbPrinters()
}

// ── Printers in the network ──

const RAW_PORT = 9100 // "raw" / JetDirect printing, what Brother's network models listen on

/** "tcp://host[:port]" (the "tcp://" is optional) → { host, port }, or null */
export function parseNetworkAddress(text) {
  const value = String(text ?? '').trim()
  if (!value || /[\s/?#@]/.test(value.replace(/^tcp:\/\//i, ''))) return null
  let url
  try {
    url = new URL(`tcp://${value.replace(/^tcp:\/\//i, '')}`)
  } catch {
    return null
  }
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase()
  const port = url.port ? Number(url.port) : RAW_PORT
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) return null
  return { host, port }
}

function networkPath({ host, port }) {
  return `tcp://${host.includes(':') ? `[${host}]` : host}${port === RAW_PORT ? '' : `:${port}`}`
}

/**
 * NETWORK_PRINTERS lists the network printers of this installation, separated
 * by commas: "192.168.1.50", "Office=192.168.1.50", "Store=ql820.lan:9100".
 */
export function configuredNetworkPrinters(env = process.env) {
  const printers = []
  for (const entry of String(env.NETWORK_PRINTERS ?? '').split(/[,;\n]/)) {
    const [, name, address] = /^\s*(?:([^=]*)=)?\s*(.*?)\s*$/.exec(entry)
    const target = parseNetworkAddress(address)
    if (!target) {
      if (address) console.warn(`[printer] NETWORK_PRINTERS: "${entry.trim()}" is not a printer address`)
      continue
    }
    const pathOfPrinter = networkPath(target)
    if (printers.some(printer => printer.path === pathOfPrinter)) continue
    printers.push({ path: pathOfPrinter, name: name?.trim() || target.host, kind: 'network', ...target })
  }
  return printers
}

// An address that only arrives with a request is used if it lies in a private
// network and means the raw printing port — the server must not become a way
// to send data to arbitrary machines. Anything else has to be listed in
// NETWORK_PRINTERS by whoever runs the server.
const PRIVATE_NETWORKS = new net.BlockList()
PRIVATE_NETWORKS.addSubnet('10.0.0.0', 8)
PRIVATE_NETWORKS.addSubnet('172.16.0.0', 12)
PRIVATE_NETWORKS.addSubnet('192.168.0.0', 16)
PRIVATE_NETWORKS.addSubnet('169.254.0.0', 16)
PRIVATE_NETWORKS.addSubnet('fc00::', 7, 'ipv6')
PRIVATE_NETWORKS.addSubnet('fe80::', 10, 'ipv6')

/** The network printer a request names: a listed one, or an address in the local network */
async function networkPrinter(wanted, env) {
  const target = parseNetworkAddress(wanted)
  if (!target) {
    throw Object.assign(new Error(`Not a printer address: ${wanted}`), { status: 400, code: 'bad-address' })
  }
  const listed = configuredNetworkPrinters(env).find(printer => printer.path === networkPath(target))
  if (listed) return listed

  const refuse = () => Object.assign(
    new Error(`${networkPath(target)} is not a printer in the local network on port ${RAW_PORT}. Other printers have to be listed in NETWORK_PRINTERS.`),
    { status: 403, code: 'not-local' },
  )
  if (env.NETWORK_PRINTERS_ONLY === 'true' || target.port !== RAW_PORT) throw refuse()
  let resolved
  try {
    resolved = await dns.lookup(target.host)
  } catch {
    throw Object.assign(new Error(`The name ${target.host} is not known in the network`), { status: 503, code: 'network-unreachable' })
  }
  if (!PRIVATE_NETWORKS.check(resolved.address, resolved.family === 6 ? 'ipv6' : 'ipv4')) throw refuse()
  // Connect to the address that was checked, not to whatever the name means a moment later
  return { path: networkPath(target), name: target.host, kind: 'network', ...target, address: resolved.address }
}

/** Opens a connection to a network printer; retries for a moment while it is busy with another job */
async function connectToPrinter(printer, patienceMs) {
  const deadline = Date.now() + patienceMs
  for (;;) {
    try {
      return await new Promise((resolve, reject) => {
        const socket = net.connect({ host: printer.address ?? printer.host, port: printer.port })
        socket.setTimeout(8000, () => socket.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })))
        socket.once('error', reject)
        socket.once('connect', () => { socket.removeListener('error', reject); resolve(socket) })
      })
    } catch (error) {
      if (error.code !== 'ECONNREFUSED' || Date.now() + 1000 > deadline) {
        throw Object.assign(
          new Error(`The printer at ${printer.host}:${printer.port} does not answer (${error.code ?? error.message}). Is it switched on and in the network?`),
          { status: 503, code: 'network-unreachable' },
        )
      }
      await new Promise(resolve => setTimeout(resolve, 1000))
    }
  }
}

async function sendOverNetwork(printer, data) {
  const socket = await connectToPrinter(printer, 20_000)
  await new Promise((resolve, reject) => {
    let sent = false
    let linger
    const lost = (reason) => Object.assign(
      new Error(`The connection to the printer at ${printer.host}:${printer.port} broke off (${reason})`),
      { status: 502, code: 'network-unreachable' },
    )
    // A printer that is still printing takes the next job slowly, not never
    socket.setTimeout(45_000, () => socket.destroy(lost('timeout')))
    socket.on('data', () => { /* status messages: nobody is waiting for them */ })
    socket.once('error', error => { clearTimeout(linger); if (sent) resolve(); else reject(lost(error.code ?? error.message)) })
    socket.once('close', () => { clearTimeout(linger); if (sent) resolve(); else reject(lost('closed')) })
    socket.end(data, () => {
      // Everything is handed over. Let the printer close the connection in its
      // own time, but do not wait for that forever.
      sent = true
      linger = setTimeout(() => { socket.destroy(); resolve() }, 3000)
    })
  })
}

/** Can the server reach this printer? For the app's "check" button. */
export async function checkPrinter(wanted, env = process.env) {
  const printer = await choosePrinter(wanted, env)
  if (printer.kind === 'network') (await connectToPrinter(printer, 0)).destroy()
  return printer
}

/** The printers this server may print on: plugged in first, then the listed network printers */
export async function listPrinters(env = process.env) {
  return [...await plugged(env), ...configuredNetworkPrinters(env)]
}

/**
 * `wanted` is a printer path from `listPrinters`, "auto", or the address of a
 * network printer ("tcp://…"). Devices of this machine are only ever opened
 * when they are listed — never an arbitrary path from a request.
 */
async function choosePrinter(wanted, env) {
  if (typeof wanted === 'string' && /^tcp:\/\//i.test(wanted)) return networkPrinter(wanted, env)
  const printers = await listPrinters(env)
  if (printers.length === 0) {
    throw Object.assign(new Error('No printer found on the server (is the USB printer switched on and passed into the container?)'), { status: 503, code: 'no-printer' })
  }
  const printer = !wanted || wanted === 'auto'
    ? printers[0]
    : printers.find(candidate => candidate.path === wanted)
      ?? printers.find(candidate => candidate.name.toLowerCase() === String(wanted).toLowerCase())
  if (!printer) {
    throw Object.assign(new Error(`Unknown printer: ${wanted}`), { status: 400, code: 'unknown-printer' })
  }
  return printer
}

// One conversation with the printer at a time: a question for its settings
// in the middle of a print job would end up inside the job.
let queue = Promise.resolve()
function oneAtATime(task) {
  const result = queue.then(task)
  queue = result.catch(() => { /* the caller gets the error */ })
  return result
}

/** Send a print job */
export function printRaw(data, wanted = 'auto', env = process.env) {
  return oneAtATime(async () => {
    const printer = await choosePrinter(wanted, env)
    await sendJob(data, printer)
    return printer
  })
}

/** The printer a request means: see `choosePrinter`; a printer's name does as well */
export function findPrinter(wanted = 'auto', env = process.env) {
  return choosePrinter(wanted, env)
}

// A job that was only handed over (`printRaw`) may still be printing when the
// next request arrives. A question in the middle of it would disturb the
// printer, so questions wait for about as long as that job takes.
let busyUntil = 0
const HANDOVER_BYTES_PER_MS = 50

async function whenQuiet() {
  const wait = busyUntil - Date.now()
  if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait))
}

/** Does the printer answer questions? Only one that is plugged in does (not a file that stands in for one). */
async function answers(printer) {
  if (printer.kind === 'network') return false
  if (printer.path.startsWith('usb:')) return true
  try {
    return (await fsp.stat(printer.path)).isCharacterDevice()
  } catch {
    return false
  }
}

/**
 * What the printer says about itself: `{ media, errors }` with the roll it
 * holds (`null` without one), or `status: null` for a printer that cannot be
 * asked (network).
 */
export function printerStatus(wanted = 'auto', env = process.env) {
  return oneAtATime(async () => {
    const printer = await choosePrinter(wanted, env)
    if (!await answers(printer)) return { printer, status: null }
    await whenQuiet()
    try {
      return { printer, status: JSON.parse(await usbHelper(['status', printer.path])) }
    } catch (error) {
      throw Object.assign(new Error(error?.message || 'The printer does not answer. Is it switched on?'), { status: 503, code: 'no-answer' })
    }
  })
}

const NETWORK_BATCH_BYTES = 8 * 1024 * 1024

/**
 * Print one label `copies` times and report how it went:
 * `{ printer, printed, confirmed, errors }`. A USB printer says when each
 * label is done or what stopped it. A network printer just gets the data:
 * `confirmed` is false then and `printed` is null.
 */
export function printLabels(data, wanted = 'auto', { copies = 1, secondsPerCopy = 30 } = {}, env = process.env) {
  return oneAtATime(async () => {
    const printer = await choosePrinter(wanted, env)
    if (await answers(printer)) {
      await whenQuiet()
      let answer
      try {
        answer = JSON.parse(await usbHelper(['job', printer.path, String(copies), String(secondsPerCopy)], data, (copies * (secondsPerCopy + 2) + 30) * 1000))
      } catch (error) {
        throw Object.assign(new Error(error?.message || 'The printer does not answer. Is it switched on?'), { status: 502, code: 'print-failed' })
      }
      return { printer, ...answer }
    }
    const perConnection = Math.max(1, Math.floor(NETWORK_BATCH_BYTES / data.length))
    for (let done = 0; done < copies; done += perConnection) {
      const count = Math.min(perConnection, copies - done)
      await sendJob(Buffer.concat(Array.from({ length: count }, () => data)), printer)
    }
    return { printer, printed: null, confirmed: false, errors: [] }
  })
}

/** Times the printer may wait before it switches itself off, in minutes (0 = never) */
export const AUTO_POWER_OFF_MINUTES = [0, 10, 20, 30, 40, 50, 60]

/**
 * The printer's own settings, stored in the printer. Without `change` they are
 * read; with `{ autoPowerOff: minutes }` that is set first.
 */
export function printerSettings(wanted = 'auto', change = null, env = process.env) {
  return oneAtATime(async () => {
    const printer = await choosePrinter(wanted, env)
    if (printer.kind === 'network') {
      throw Object.assign(new Error('The settings stored in the printer can only be read and changed over USB'), { status: 400, code: 'settings-usb-only' })
    }
    const args = change ? ['setting', 'set', printer.path, String(change.autoPowerOff / 10)] : ['setting', 'get', printer.path]
    let answer
    try {
      answer = JSON.parse(await usbHelper(args))
    } catch (error) {
      throw Object.assign(new Error(error?.message || 'The printer did not answer'), { status: 502, code: 'settings' })
    }
    return { printer, autoPowerOff: answer.autoPowerOff }
  })
}

async function sendJob(data, printer) {
  if (printer.kind === 'network') {
    await sendOverNetwork(printer, data)
    return
  }
  busyUntil = Date.now() + Math.min(30_000, 2000 + data.length / HANDOVER_BYTES_PER_MS)
  if (printer.path.startsWith('usb:')) {
    await usbHelper(['print', printer.path], data)
    return
  }
  let handle
  try {
    handle = await fsp.open(printer.path, 'a')
  } catch (error) {
    if (error.code === 'EACCES' || error.code === 'EPERM') {
      throw Object.assign(new Error(`No write access to ${printer.path}. The container needs access to the device (group "lp", or start it as root).`), { status: 500, code: 'no-access' })
    }
    if (error.code === 'ENOENT' || error.code === 'ENODEV' || error.code === 'ENXIO') {
      throw Object.assign(new Error('The printer does not answer. Is it switched on?'), { status: 503, code: 'no-answer' })
    }
    throw error
  }
  try {
    await handle.write(data)
  } finally {
    await handle.close()
  }
}
