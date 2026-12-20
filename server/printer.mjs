/**
 * Print bridge: lets the app print on a Brother QL that is plugged into the
 * machine running this server. The app's "Netzwerk" print mode uses it.
 *
 * Two ways to reach the printer, whichever the host offers:
 *   1. /dev/usb/lpN — the Linux kernel's printer driver (usblp). Writing the
 *      raster data to that file prints it.
 *   2. The raw USB bus (/dev/bus/usb) through libusb, via usbprint.py — for
 *      hosts without usblp.
 */
import fsp from 'node:fs/promises'
import path from 'node:path'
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
function usbHelper(args, input) {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', [USB_HELPER, ...args], { stdio: ['pipe', 'pipe', 'pipe'] })
    let out = ''
    let err = ''
    const timer = setTimeout(() => child.kill('SIGKILL'), 60_000)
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

/** The printers this server may print on */
export async function listPrinters(env = process.env) {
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

/**
 * Send a print job. `wanted` is a printer path from `listPrinters` or "auto".
 * Only listed printers are written to — never an arbitrary path from a request.
 */
export async function printRaw(data, wanted = 'auto', env = process.env) {
  const printers = await listPrinters(env)
  if (printers.length === 0) {
    throw Object.assign(new Error('No printer found on the server (is the USB printer switched on and passed into the container?)'), { status: 503, code: 'no-printer' })
  }
  const printer = !wanted || wanted === 'auto' ? printers[0] : printers.find(candidate => candidate.path === wanted)
  if (!printer) {
    throw Object.assign(new Error(`Unknown printer: ${wanted}`), { status: 400, code: 'unknown-printer' })
  }

  if (printer.path.startsWith('usb:')) {
    await usbHelper(['print', printer.path], data)
    return printer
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
  return printer
}
