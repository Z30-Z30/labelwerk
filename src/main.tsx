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
initLocale()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
