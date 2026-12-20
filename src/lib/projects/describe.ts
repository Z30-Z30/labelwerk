import type * as fabric from 'fabric'
import type { Project } from '../../types'
import { generateId } from '../templates/store'

const MAX_NAME_LENGTH = 40
const EMPTY_CANVAS = JSON.stringify({ version: '7.2.0', objects: [], background: '#ffffff' })

/** A new, empty project. `canvasJSON` can be given to start from existing content (a template, a copy). */
export function createProject(name: string, labelSizeId: string, canvasJSON: string = EMPTY_CANVAS): Project {
  const now = Date.now()
  return { id: generateId(), name, named: false, labelSizeId, canvasJSON, elementCount: 0, searchText: '', createdAt: now, updatedAt: now }
}

function textOf(obj: fabric.FabricObject): string | null {
  const text = (obj as { text?: unknown }).text
  return typeof text === 'string' && text.trim() ? text : null
}

const hasWord = (text: string) => /\p{L}{3}/u.test(text)

/**
 * What a label is "about", read from its content:
 * - `title`: its most prominent text — the largest one that contains a word
 *   (so a price or a number does not become the name), else the largest text
 * - `searchText`: every text and code content, for finding the label again
 */
export function describeContent(objects: fabric.FabricObject[]): { title: string | null; searchText: string } {
  const texts: { text: string; size: number }[] = []
  const parts: string[] = []
  for (const obj of objects) {
    const text = textOf(obj)
    if (text) {
      const fontSize = (obj as { fontSize?: number }).fontSize ?? 0
      texts.push({ text, size: fontSize * (obj.scaleY ?? 1) })
      parts.push(text)
    }
    if (obj.barcodeData) parts.push(obj.barcodeData)
  }
  texts.sort((a, b) => b.size - a.size)
  const best = texts.find(entry => hasWord(entry.text)) ?? texts[0]
  const firstLine = best?.text.split('\n').map(line => line.trim()).find(Boolean)
  const title = firstLine
    ? (firstLine.length > MAX_NAME_LENGTH ? `${firstLine.slice(0, MAX_NAME_LENGTH - 1).trimEnd()}…` : firstLine)
    : null
  return { title, searchText: parts.join('\n').toLowerCase() }
}
