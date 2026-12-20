import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { patchFabricBackground } from './lib/canvas/backgroundPatch'
import { loadBundledFonts, preloadSystemFonts } from './lib/fonts'
import { initLocale } from './lib/i18n'
import App from './App.tsx'

patchFabricBackground()
loadBundledFonts()
preloadSystemFonts()
// The language first, so the app does not flash up in German and then switch
void initLocale().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})

// Keep the app available without a connection. Browsers only allow this on
// https:// (or localhost), and it is pointless during development.
// Not inside Home Assistant: there the address changes with every sign-in,
// and Home Assistant's own app keeps the page.
const insideHomeAssistant = window.location.pathname.includes('/api/hassio_ingress/')
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext && !insideHomeAssistant) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => { /* the app works without it */ })
  })
}
