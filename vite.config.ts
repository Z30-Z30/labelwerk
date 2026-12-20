import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import fs from 'fs'
import path from 'path'
import { createHash } from 'crypto'

const certsDir = path.resolve(__dirname, '.certs')
const certFile = path.join(certsDir, 'localhost+1.pem')
const keyFile = path.join(certsDir, 'localhost+1-key.pem')

/** Files from public/ that belong to the app shell */
const SHELL_FILES = ['./', 'index.html', 'favicon.svg', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png']

/**
 * Writes sw.js at build time: a service worker that keeps the whole app
 * (page, scripts, styles — also the parts that are only loaded on demand)
 * in the browser, so it starts and works without a connection.
 */
function offlineSupport(): Plugin {
  return {
    name: 'ptouch-offline-support',
    apply: 'build',
    // After everything is written: only then is the list of files final
    // (Vite drops script chunks that turn out to contain nothing but styles,
    // and the scanner's worker and WebAssembly file are not part of `bundle`)
    writeBundle(options) {
      const out = options.dir ?? path.resolve(__dirname, 'dist')
      const files = fs.readdirSync(path.join(out, 'assets'))
        .filter(file => /\.(js|css|wasm)$/.test(file))
        .sort()
        .map(file => `assets/${file}`)
      const version = createHash('sha256').update(files.join('|')).digest('hex').slice(0, 12)
      const source = fs.readFileSync(path.resolve(__dirname, 'src/sw.template.js'), 'utf8')
        .replace("'__VERSION__'", JSON.stringify(version))
        .replace("'__PRECACHE__'", JSON.stringify([...SHELL_FILES, ...files]))
      fs.writeFileSync(path.join(out, 'sw.js'), source)
    },
  }
}

// Use --mode https to enable HTTPS, otherwise HTTP
// Usage: npm run dev        → HTTP  (http://localhost:5173)
//        npm run dev:https  → HTTPS (https://localhost:5173)
export default defineConfig(({ mode }) => {
  const useHttps = mode === 'https' && fs.existsSync(certFile) && fs.existsSync(keyFile)

  return {
    // Relative paths: the app also works below a sub-path (reverse proxy, Home Assistant ingress)
    base: './',
    define: {
      __APP_VERSION__: JSON.stringify(JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')).version),
    },
    plugins: [react(), tailwindcss(), offlineSupport()],
    server: {
      host: true,
      https: useHttps
        ? { cert: fs.readFileSync(certFile), key: fs.readFileSync(keyFile) }
        : undefined,
      // In development the server part (Home Assistant, print bridge) runs separately: npm run server
      proxy: {
        '/api': { target: `http://localhost:${process.env.SERVER_PORT ?? 8080}`, changeOrigin: true },
      },
    },
  }
})
