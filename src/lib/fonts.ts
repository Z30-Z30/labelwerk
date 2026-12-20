/**
 * Font Manager
 *
 * Provides fonts from three sources:
 * 1. Web-safe fonts (always available)
 * 2. Bundled fonts (imported via @fontsource)
 * 3. Local system fonts (via queryLocalFonts API, Chrome 103+)
 */

import { logger } from './logger'
import { t } from './i18n'

export interface FontInfo {
  family: string
  source: 'websafe' | 'bundled' | 'system'
  category: 'sans-serif' | 'serif' | 'monospace' | 'display' | 'handwriting'
}

// ── Web-safe fonts (available everywhere) ──
const WEB_SAFE: FontInfo[] = [
  { family: 'Arial', source: 'websafe', category: 'sans-serif' },
  { family: 'Helvetica', source: 'websafe', category: 'sans-serif' },
  { family: 'Verdana', source: 'websafe', category: 'sans-serif' },
  { family: 'Tahoma', source: 'websafe', category: 'sans-serif' },
  { family: 'Trebuchet MS', source: 'websafe', category: 'sans-serif' },
  { family: 'Times New Roman', source: 'websafe', category: 'serif' },
  { family: 'Georgia', source: 'websafe', category: 'serif' },
  { family: 'Garamond', source: 'websafe', category: 'serif' },
  { family: 'Courier New', source: 'websafe', category: 'monospace' },
  { family: 'Impact', source: 'websafe', category: 'display' },
  { family: 'Comic Sans MS', source: 'websafe', category: 'handwriting' },
]

// ── Bundled fonts (via @fontsource, always loaded) ──
const BUNDLED: FontInfo[] = [
  { family: 'Inter', source: 'bundled', category: 'sans-serif' },
  { family: 'Roboto', source: 'bundled', category: 'sans-serif' },
  { family: 'Open Sans', source: 'bundled', category: 'sans-serif' },
  { family: 'Lato', source: 'bundled', category: 'sans-serif' },
  { family: 'Oswald', source: 'bundled', category: 'sans-serif' },
  { family: 'Playfair Display', source: 'bundled', category: 'serif' },
  { family: 'Merriweather', source: 'bundled', category: 'serif' },
  { family: 'Roboto Mono', source: 'bundled', category: 'monospace' },
  { family: 'Source Code Pro', source: 'bundled', category: 'monospace' },
  { family: 'Dancing Script', source: 'bundled', category: 'handwriting' },
]

// Load bundled font CSS
export function loadBundledFonts() {
  import('@fontsource/inter/400.css')
  import('@fontsource/inter/700.css')
  import('@fontsource/roboto/400.css')
  import('@fontsource/roboto/700.css')
  import('@fontsource/open-sans/400.css')
  import('@fontsource/open-sans/700.css')
  import('@fontsource/lato/400.css')
  import('@fontsource/lato/700.css')
  import('@fontsource/roboto-mono/400.css')
  import('@fontsource/roboto-mono/700.css')
  import('@fontsource/source-code-pro/400.css')
  import('@fontsource/playfair-display/400.css')
  import('@fontsource/playfair-display/700.css')
  import('@fontsource/merriweather/400.css')
  import('@fontsource/merriweather/700.css')
  import('@fontsource/oswald/400.css')
  import('@fontsource/oswald/700.css')
  import('@fontsource/dancing-script/400.css')
  import('@fontsource/dancing-script/700.css')
  logger.info('app', `${BUNDLED.length} gebündelte Schriften geladen`)
}

// ── System fonts (queryLocalFonts API) ──
let systemFontsCache: FontInfo[] | null = null
let systemFontsPromise: Promise<FontInfo[]> | null = null

export function isLocalFontsSupported(): boolean {
  return 'queryLocalFonts' in window
}

async function querySystemFonts(): Promise<FontInfo[]> {
  if (systemFontsCache) return systemFontsCache
  if (!isLocalFontsSupported()) return []

  try {
    // @ts-ignore — queryLocalFonts is not yet in TypeScript's lib
    const fonts: any[] = await window.queryLocalFonts()

    // Deduplicate by family name
    const seen = new Set<string>()
    const bundledNames = new Set(BUNDLED.map(f => f.family))
    const webSafeNames = new Set(WEB_SAFE.map(f => f.family))

    const result: FontInfo[] = []
    for (const f of fonts) {
      const family = f.family as string
      if (seen.has(family) || bundledNames.has(family) || webSafeNames.has(family)) continue
      seen.add(family)
      result.push({ family, source: 'system', category: 'sans-serif' }) // category unknown for system fonts
    }

    result.sort((a, b) => a.family.localeCompare(b.family))
    systemFontsCache = result
    logger.info('app', `${result.length} System-Schriften erkannt`)
    return result
  } catch (err) {
    logger.warn('app', 'System-Schriften konnten nicht geladen werden', err)
    return []
  }
}

export async function loadSystemFonts(): Promise<FontInfo[]> {
  if (!systemFontsPromise) {
    systemFontsPromise = querySystemFonts()
  }
  return systemFontsPromise
}

// ── Combined font list ──
export function getBaseFonts(): FontInfo[] {
  return [...WEB_SAFE, ...BUNDLED]
}

export function getSystemFontsSync(): FontInfo[] {
  return systemFontsCache ?? []
}

export function getAllFontsSync(): FontInfo[] {
  return [...WEB_SAFE, ...BUNDLED, ...(systemFontsCache ?? [])]
}

// Get unique font families as simple string array (for dropdowns)
export function getFontFamilies(): string[] {
  const all = getAllFontsSync()
  return all.map(f => f.family)
}

// Group fonts by source for display
export function getFontsGrouped(): { label: string; fonts: FontInfo[] }[] {
  const groups: { label: string; fonts: FontInfo[] }[] = [
    { label: t('fonts.bundled'), fonts: BUNDLED },
    { label: t('fonts.webSafe'), fonts: WEB_SAFE },
  ]
  const sys = getSystemFontsSync()
  if (sys.length > 0) {
    groups.push({ label: t('fonts.system', { count: sys.length }), fonts: sys })
  }
  return groups
}
