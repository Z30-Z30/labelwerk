import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import fs from 'fs'
import path from 'path'

const certsDir = path.resolve(__dirname, '.certs')
const hasCerts = fs.existsSync(path.join(certsDir, 'localhost+1.pem'))

// Use --mode https to enable HTTPS, otherwise HTTP
// Usage: npm run dev        → HTTP  (http://localhost:5173)
//        npm run dev:https  → HTTPS (https://localhost:5173)
const useHttps = process.argv.includes('--mode') && process.argv[process.argv.indexOf('--mode') + 1] === 'https'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    https: (useHttps && hasCerts) ? {
      cert: fs.readFileSync(path.join(certsDir, 'localhost+1.pem')),
      key: fs.readFileSync(path.join(certsDir, 'localhost+1-key.pem')),
    } : undefined,
  },
})
