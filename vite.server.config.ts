import { defineConfig, type Plugin } from 'vite'
import fs from 'fs'
import path from 'path'
import zlib from 'zlib'

/**
 * Builds server/core/: what the label API needs from the editor's code and
 * from two libraries, as one file, next to the renderer's WebAssembly file and
 * the fonts. The server loads it when the API is first used.
 */
const out = path.resolve(__dirname, 'server/core')
const modules = path.resolve(__dirname, 'node_modules')

// The font of the API's labels: Inter, regular and bold, each as one whole
// file. (The editor's Inter comes split by script, for browsers to load in
// parts; the renderer on the server cannot put those parts together reliably.)
const FONTS = path.join(modules, 'inter-ui/Inter (web)')
const FONT_WEIGHTS = ['Regular', 'Bold']

/**
 * A WOFF file as the plain font file it wraps: the renderer reads only those.
 * (WOFF 1 is the font's tables, each compressed on its own.)
 */
function woffToSfnt(woff: Buffer): Buffer {
  if (woff.readUInt32BE(0) !== 0x774f4646) throw new Error('Not a WOFF font')
  const count = woff.readUInt16BE(12)
  const tables = Array.from({ length: count }, (_, i) => {
    const entry = 44 + i * 20
    const offset = woff.readUInt32BE(entry + 4)
    const compressedLength = woff.readUInt32BE(entry + 8)
    const packed = woff.subarray(offset, offset + compressedLength)
    return {
      tag: woff.readUInt32BE(entry),
      checksum: woff.readUInt32BE(entry + 16),
      data: compressedLength < woff.readUInt32BE(entry + 12) ? zlib.inflateSync(packed) : packed,
      offset: 0,
    }
  })
  let size = 12 + 16 * count
  for (const table of tables) {
    table.offset = size
    size += (table.data.length + 3) & ~3
  }
  const font = Buffer.alloc(size)
  const power = 2 ** Math.floor(Math.log2(count))
  font.writeUInt32BE(woff.readUInt32BE(4), 0)
  font.writeUInt16BE(count, 4)
  font.writeUInt16BE(power * 16, 6)
  font.writeUInt16BE(Math.log2(power), 8)
  font.writeUInt16BE(count * 16 - power * 16, 10)
  tables.forEach((table, i) => {
    const record = 12 + i * 16
    font.writeUInt32BE(table.tag, record)
    font.writeUInt32BE(table.checksum, record + 4)
    font.writeUInt32BE(table.offset, record + 8)
    font.writeUInt32BE(table.data.length, record + 12)
    table.data.copy(font, table.offset)
  })
  return font
}

function serverAssets(): Plugin {
  return {
    name: 'labelwerk-server-assets',
    closeBundle() {
      fs.copyFileSync(path.join(modules, '@resvg/resvg-wasm/index_bg.wasm'), path.join(out, 'resvg.wasm'))
      fs.mkdirSync(path.join(out, 'fonts'), { recursive: true })
      for (const weight of FONT_WEIGHTS) {
        fs.writeFileSync(path.join(out, 'fonts', `Inter-${weight}.ttf`), woffToSfnt(fs.readFileSync(path.join(FONTS, `Inter-${weight}.woff`))))
      }
      fs.copyFileSync(path.join(modules, 'inter-ui/LICENSE.txt'), path.join(out, 'fonts', 'LICENSE.txt'))
    },
  }
}

export default defineConfig({
  publicDir: false,
  plugins: [serverAssets()],
  define: {
    __APP_VERSION__: JSON.stringify(JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')).version),
  },
  // Everything in one file: the image carries no node_modules
  ssr: { noExternal: true },
  build: {
    ssr: 'server/core.entry.mjs',
    outDir: out,
    emptyOutDir: true,
    target: 'node22',
    minify: false,
    rolldownOptions: { output: { entryFileNames: 'core.mjs', format: 'es' } },
  },
})
