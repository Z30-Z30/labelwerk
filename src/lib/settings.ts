export interface AppSettings {
  language: string
  autoSave: boolean
  autoSaveInterval: number
  showRulers: boolean
  snapToObjects: boolean
  defaultFontFamily: string
  defaultFontSize: number
  defaultBarColor: string
  defaultBgColor: string
  printMargin: number
  printCopies: number
  highQualityPrint: boolean
  canvasZoom: number
  gridSize: number
  undoSteps: number
}

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'de',
  autoSave: true,
  autoSaveInterval: 30,
  showRulers: true,
  snapToObjects: true,
  defaultFontFamily: 'Arial',
  defaultFontSize: 20,
  defaultBarColor: '#000000',
  defaultBgColor: '#ffffff',
  printMargin: 0,
  printCopies: 1,
  highQualityPrint: false,
  canvasZoom: 100,
  gridSize: 20,
  undoSteps: 50,
}

const STORAGE_KEY = 'ptouch-settings'

export function loadSettings(): AppSettings {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    return stored ? { ...DEFAULT_SETTINGS, ...JSON.parse(stored) } : DEFAULT_SETTINGS
  } catch { return DEFAULT_SETTINGS }
}

export function saveSettings(settings: AppSettings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
}
