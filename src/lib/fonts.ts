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

// Load bundled font CSS (one lazily loaded chunk, see ./bundledFonts)
export function loadBundledFonts() {
  import('./bundledFonts')
    .then(() => logger.info('app', `${BUNDLED.length} gebündelte Schriften geladen`))
    .catch(err => logger.warn('app', 'Gebündelte Schriften konnten nicht geladen werden', err))
}

// ── System fonts (queryLocalFonts API) ──
let systemFontsCache: FontInfo[] | null = null
let systemFontsPromise: Promise<FontInfo[]> | null = null

// queryLocalFonts is not yet in TypeScript's DOM lib
type LocalFontsWindow = Window & { queryLocalFonts?: () => Promise<{ family: string }[]> }

export function isLocalFontsSupported(): boolean {
  return 'queryLocalFonts' in window
}

async function querySystemFonts(): Promise<FontInfo[]> {
  if (systemFontsCache) return systemFontsCache
  const queryLocalFonts = (window as LocalFontsWindow).queryLocalFonts
  if (!queryLocalFonts) return []

  try {
    const fonts = await queryLocalFonts.call(window)

    // Deduplicate by family name
    const seen = new Set<string>()
    const bundledNames = new Set(BUNDLED.map(f => f.family))
    const webSafeNames = new Set(WEB_SAFE.map(f => f.family))

    const result: FontInfo[] = []
    for (const f of fonts) {
      const family = f.family
      if (seen.has(family) || bundledNames.has(family) || webSafeNames.has(family)) continue
      seen.add(family)
      result.push({ family, source: 'system', category: 'sans-serif' }) // category unknown for system fonts
    }

    result.sort((a, b) => a.family.localeCompare(b.family))
    systemFontsCache = result
    logger.info('app', `${result.length} System-Schriften erkannt`)
    return result
  } catch (err) {
    // Typically a missing permission / user gesture. Don't cache the failure,
    // so the next attempt (from a click) can still succeed.
    systemFontsPromise = null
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

/**
 * Preload system fonts at startup, but only if the permission was already
 * granted. Calling queryLocalFonts() without a user gesture would otherwise
 * be rejected (and used to block the fonts for the whole session).
 */
export async function preloadSystemFonts(): Promise<void> {
  if (!isLocalFontsSupported() || !navigator.permissions) return
  try {
    const status = await navigator.permissions.query({ name: 'local-fonts' as PermissionName })
    if (status.state === 'granted') await loadSystemFonts()
  } catch {
    // Permission name unknown to this browser — fonts load on first use instead.
  }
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
