import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import fs from 'fs'
import path from 'path'

const certsDir = path.resolve(__dirname, '.certs')
const certFile = path.join(certsDir, 'localhost+1.pem')
const keyFile = path.join(certsDir, 'localhost+1-key.pem')

// Use --mode https to enable HTTPS, otherwise HTTP
// Usage: npm run dev        → HTTP  (http://localhost:5173)
//        npm run dev:https  → HTTPS (https://localhost:5173)
export default defineConfig(({ mode }) => {
  const useHttps = mode === 'https' && fs.existsSync(certFile) && fs.existsSync(keyFile)

  return {
    plugins: [react(), tailwindcss()],
    server: {
      host: true,
      https: useHttps
        ? { cert: fs.readFileSync(certFile), key: fs.readFileSync(keyFile) }
        : undefined,
    },
  }
})
