export interface SavedCode {
  id: string
  name: string
  type: string
  typeLabel: string
  data: string
  scale: number
  ecLevel?: string
  fieldValues?: Record<string, string>
  createdAt: number
}

const SAVED_KEY = 'ptouch-saved-codes'
const RECENT_KEY = 'ptouch-recent-codes'
const MAX_RECENT = 4

export function loadSavedCodes(): SavedCode[] {
  try {
    return JSON.parse(localStorage.getItem(SAVED_KEY) ?? '[]')
  } catch { return [] }
}

export function saveCode(code: SavedCode): void {
  const codes = loadSavedCodes()
  const idx = codes.findIndex(c => c.id === code.id)
  if (idx >= 0) codes[idx] = code
  else codes.unshift(code)
  localStorage.setItem(SAVED_KEY, JSON.stringify(codes))
}

export function deleteSavedCode(id: string): void {
  const codes = loadSavedCodes().filter(c => c.id !== id)
  localStorage.setItem(SAVED_KEY, JSON.stringify(codes))
}

export function loadRecentCodes(): SavedCode[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
  } catch { return [] }
}

export function addRecentCode(code: SavedCode): void {
  let recent = loadRecentCodes().filter(c => c.id !== code.id)
  recent.unshift(code)
  if (recent.length > MAX_RECENT) recent = recent.slice(0, MAX_RECENT)
  localStorage.setItem(RECENT_KEY, JSON.stringify(recent))
}

export function generateCodeId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}

export function exportCodes(): string {
  const data = {
    version: 1,
    exportedAt: new Date().toISOString(),
    codes: loadSavedCodes(),
  }
  return JSON.stringify(data, null, 2)
}

export function importCodes(json: string, merge: boolean = true): number {
  const data = JSON.parse(json)
  const imported: SavedCode[] = Array.isArray(data) ? data : data.codes ?? []
  if (!imported.length) return 0

  if (merge) {
    const existing = loadSavedCodes()
    const existingIds = new Set(existing.map(c => c.id))
    const newCodes = imported.filter(c => !existingIds.has(c.id))
    const merged = [...newCodes, ...existing]
    localStorage.setItem(SAVED_KEY, JSON.stringify(merged))
    return newCodes.length
  } else {
    localStorage.setItem(SAVED_KEY, JSON.stringify(imported))
    return imported.length
  }
}
