/**
 * Where projects (labels being worked on) are kept: IndexedDB, because a
 * label with pictures quickly outgrows localStorage. Which projects are open
 * as tabs is a small list in localStorage.
 */
import type { Project } from '../../types'
import { logger } from '../logger'

const DB_NAME = 'ptouch-editor'
const STORE = 'projects'
const SESSION_KEY = 'ptouch-open-projects'

// Used when the browser offers no database (some private modes): the app
// keeps working, the labels just do not survive a reload.
const memory = new Map<string, Project>()
let useMemory = typeof indexedDB === 'undefined'

let database: Promise<IDBDatabase> | null = null

function openDatabase(): Promise<IDBDatabase> {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, { keyPath: 'id' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB konnte nicht geöffnet werden'))
    request.onblocked = () => reject(new Error('IndexedDB ist blockiert'))
  })
  return database
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>, inMemory: () => T): Promise<T> {
  if (useMemory) return inMemory()
  try {
    const db = await openDatabase()
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode)
      const request = action(transaction.objectStore(STORE))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onerror = () => reject(transaction.error ?? request.error)
      transaction.onabort = () => reject(transaction.error ?? new Error('Speichern abgebrochen'))
    })
  } catch (err) {
    if (database && !(await database.catch(() => null))) {
      // The database cannot be opened at all — fall back for this session
      logger.warn('app', 'Kein dauerhafter Speicher verfügbar, Etiketten bleiben nur bis zum Neuladen erhalten', err)
      useMemory = true
      return inMemory()
    }
    throw err
  }
}

/** All saved projects, most recently changed first */
export async function listProjects(): Promise<Project[]> {
  const all = await run<Project[]>('readonly', store => store.getAll(), () => [...memory.values()])
  return all.sort((a, b) => b.updatedAt - a.updatedAt)
}

export function getProject(id: string): Promise<Project | undefined> {
  return run<Project | undefined>('readonly', store => store.get(id), () => memory.get(id))
}

export async function putProject(project: Project): Promise<void> {
  await run<IDBValidKey>('readwrite', store => store.put(project), () => { memory.set(project.id, project); return project.id })
}

export async function deleteProject(id: string): Promise<void> {
  await run<undefined>('readwrite', store => store.delete(id), () => { memory.delete(id); return undefined })
}

export interface ProjectSession {
  openIds: string[]
  activeId: string | null
}

/** The tabs that were open last time */
export function loadSession(): ProjectSession {
  try {
    const parsed = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as Partial<ProjectSession> | null
    const openIds = Array.isArray(parsed?.openIds) ? parsed.openIds.filter((id): id is string => typeof id === 'string') : []
    return { openIds, activeId: typeof parsed?.activeId === 'string' ? parsed.activeId : null }
  } catch {
    return { openIds: [], activeId: null }
  }
}

export function saveSession(session: ProjectSession): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  } catch {
    // Not being able to remember the open tabs is not worth an error
  }
}
