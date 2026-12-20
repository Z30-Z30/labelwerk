import { useCallback, useEffect, useRef, useState } from 'react'
import type * as fabric from 'fabric'
import type { LabelSize, Project } from '../types'
import { createProject, describeContent } from '../lib/projects/describe'
import {
  deleteProject, getProject, listProjects, loadSession, putProject, saveSession,
} from '../lib/projects/store'
import { generateId } from '../lib/templates/store'
import { logger } from '../lib/logger'
import { t } from '../lib/i18n'

/** How long after the last change the label is saved */
const SAVE_DELAY_MS = 700

export interface ProjectTab {
  id: string
  name: string
}

interface Options {
  canvas: fabric.Canvas | null
  /** Label size currently shown in the editor */
  labelSize: LabelSize
  /** Put a project on the canvas (label size, content, background) */
  showProject: (project: Project) => Promise<void>
  /** Per-document undo history (see useHistory) */
  openDocument: (leaving: string | null, entering: string, load: () => Promise<void>) => Promise<void>
  forgetDocument: (id: string) => void
}

/**
 * Labels as projects: several can be open as tabs, each one is saved
 * automatically while it is edited, and all of them can be found again later.
 *
 * There is one canvas. The project of the active tab lives on it; the others
 * wait in memory (and in the database) until their tab is selected.
 */
export function useProjects({ canvas, labelSize, showProject, openDocument, forgetDocument }: Options) {
  const [tabs, setTabs] = useState<ProjectTab[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [unsaved, setUnsaved] = useState(false)

  /** Open projects, as last saved or loaded */
  const docs = useRef(new Map<string, Project>())
  /** Ids that exist in the database */
  const stored = useRef(new Set<string>())
  const activeRef = useRef<string | null>(null)
  const tabsRef = useRef<ProjectTab[]>([])
  const labelSizeRef = useRef(labelSize)
  const saveTimer = useRef<number | undefined>(undefined)
  /** True while another project is being put on the canvas */
  const switching = useRef(false)
  const ready = useRef(false)

  useEffect(() => { labelSizeRef.current = labelSize }, [labelSize])

  const updateTabs = useCallback((next: ProjectTab[]) => {
    tabsRef.current = next
    setTabs(next)
  }, [])

  const rememberSession = useCallback(() => {
    if (ready.current) saveSession({ openIds: tabsRef.current.map(tab => tab.id), activeId: activeRef.current })
  }, [])

  const setTabName = useCallback((id: string, name: string) => {
    if (tabsRef.current.some(tab => tab.id === id && tab.name !== name)) {
      updateTabs(tabsRef.current.map(tab => (tab.id === id ? { ...tab, name } : tab)))
    }
  }, [updateTabs])

  /** Write a project to the database. Labels that are and always were empty are not kept. */
  const persist = useCallback(async (project: Project) => {
    if (project.elementCount === 0 && !stored.current.has(project.id)) return
    stored.current.add(project.id)
    try {
      await putProject(project)
    } catch (err) {
      logger.error('app', `Etikett "${project.name}" konnte nicht gespeichert werden`, err)
    }
  }, [])

  /** The active project as it is on the canvas right now, or null if nothing changed */
  const capture = useCallback((): Project | null => {
    const id = activeRef.current
    const doc = id ? docs.current.get(id) : undefined
    if (!canvas || !doc || switching.current) return null

    const objects = canvas.getObjects().filter(obj => !obj._tempDot)
    const canvasJSON = JSON.stringify(canvas.toJSON())
    const labelSizeId = labelSizeRef.current.id
    const { title, searchText } = describeContent(objects)
    const name = doc.named ? doc.name : (title ?? t('projects.untitled'))
    if (canvasJSON === doc.canvasJSON && labelSizeId === doc.labelSizeId && name === doc.name) return null

    return { ...doc, name, labelSizeId, canvasJSON, elementCount: objects.length, searchText, updatedAt: Date.now() }
  }, [canvas])

  /** Save the active project now, if it changed */
  const saveNow = useCallback(async () => {
    window.clearTimeout(saveTimer.current)
    saveTimer.current = undefined
    const changed = capture()
    if (changed) {
      docs.current.set(changed.id, changed)
      setTabName(changed.id, changed.name)
      await persist(changed)
    }
    setUnsaved(false)
  }, [capture, persist, setTabName])

  /** Something about the active project changed: save it shortly */
  const touch = useCallback(() => {
    if (!ready.current || switching.current) return
    setUnsaved(true)
    window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => { void saveNow() }, SAVE_DELAY_MS)
  }, [saveNow])

  /** Put a project on the canvas and make its tab the active one */
  const activate = useCallback(async (project: Project) => {
    if (!canvas) return
    switching.current = true
    try {
      await openDocument(activeRef.current, project.id, () => showProject(project))
    } finally {
      switching.current = false
    }
    // Keep it the way the canvas writes it, so "did it change?" compares like with like
    const objects = canvas.getObjects()
    const described = describeContent(objects)
    const shown: Project = {
      ...project,
      name: project.named ? project.name : (described.title ?? t('projects.untitled')),
      canvasJSON: JSON.stringify(canvas.toJSON()),
      elementCount: objects.length,
      searchText: described.searchText,
    }
    docs.current.set(shown.id, shown)
    activeRef.current = shown.id
    setActiveId(shown.id)
    setTabName(shown.id, shown.name)
    rememberSession()
    // New content (a template, a copy) is kept from the start
    if (!stored.current.has(shown.id)) void persist(shown)
  }, [canvas, openDocument, showProject, setTabName, rememberSession, persist])

  /** Add a tab for the project and show it */
  const openInTab = useCallback(async (project: Project) => {
    docs.current.set(project.id, project)
    if (!tabsRef.current.some(tab => tab.id === project.id)) {
      updateTabs([...tabsRef.current, { id: project.id, name: project.name }])
    }
    await activate(project)
  }, [activate, updateTabs])

  // ── Start: reopen the tabs of the last visit ──
  useEffect(() => {
    if (!canvas) return
    let cancelled = false
    void (async () => {
      const session = loadSession()
      const found = await Promise.all(session.openIds.map(id => getProject(id).catch(() => undefined)))
      if (cancelled) return
      const projects = found.filter((project): project is Project => project !== undefined)
      docs.current = new Map(projects.map(project => [project.id, project]))
      stored.current = new Set(projects.map(project => project.id))
      activeRef.current = null
      if (projects.length === 0) {
        projects.push(createProject(t('projects.untitled'), labelSizeRef.current.id))
        docs.current.set(projects[0].id, projects[0])
      }
      updateTabs(projects.map(project => ({ id: project.id, name: project.name })))
      await activate(projects.find(project => project.id === session.activeId) ?? projects[0])
      if (cancelled) return
      ready.current = true
      rememberSession()
    })()
    return () => {
      cancelled = true
      ready.current = false
    }
  }, [canvas, activate, updateTabs, rememberSession])

  // ── Save while editing ──
  useEffect(() => {
    if (!canvas) return
    const onChange = (e?: { target?: fabric.FabricObject }) => {
      if (!e?.target?._tempDot) touch()
    }
    canvas.on('object:added', onChange)
    canvas.on('object:removed', onChange)
    canvas.on('object:modified', onChange)
    canvas.on('text:changed', onChange)
    return () => {
      canvas.off('object:added', onChange)
      canvas.off('object:removed', onChange)
      canvas.off('object:modified', onChange)
      canvas.off('text:changed', onChange)
    }
  }, [canvas, touch])

  // ── Do not lose the last changes when the page is left ──
  useEffect(() => {
    const flush = () => {
      if (document.visibilityState === 'hidden') void saveNow()
    }
    const leave = () => { void saveNow() }
    document.addEventListener('visibilitychange', flush)
    window.addEventListener('pagehide', leave)
    return () => {
      document.removeEventListener('visibilitychange', flush)
      window.removeEventListener('pagehide', leave)
      window.clearTimeout(saveTimer.current)
    }
  }, [saveNow])

  // ── Actions ──

  const selectTab = useCallback(async (id: string) => {
    const project = docs.current.get(id)
    if (!project || id === activeRef.current || switching.current) return
    canvas?.discardActiveObject() // ends text editing, so the text is saved
    await saveNow()
    await activate(project)
  }, [canvas, saveNow, activate])

  /** A new tab — empty, or with the given content (template) */
  const newProject = useCallback(async (content?: { labelSizeId: string; canvasJSON: string }) => {
    if (switching.current) return
    canvas?.discardActiveObject()
    await saveNow()
    const project = createProject(
      t('projects.untitled'),
      content?.labelSizeId ?? labelSizeRef.current.id,
      content?.canvasJSON,
    )
    await openInTab(project)
  }, [canvas, saveNow, openInTab])

  /** Open a saved project (from "Meine Etiketten"); switches to its tab if it is open already */
  const openProject = useCallback(async (project: Project) => {
    if (switching.current) return
    if (docs.current.has(project.id)) {
      await selectTab(project.id)
      return
    }
    canvas?.discardActiveObject()
    await saveNow()
    stored.current.add(project.id)
    await openInTab(project)
  }, [canvas, saveNow, selectTab, openInTab])

  /**
   * Close a tab. The label stays saved (unless it is empty) and can be opened
   * again; returns it for a "reopen" offer.
   */
  const closeTab = useCallback(async (id: string): Promise<Project | null> => {
    if (switching.current) return null
    const wasActive = id === activeRef.current
    if (wasActive) {
      canvas?.discardActiveObject()
      await saveNow()
    }
    const project = docs.current.get(id) ?? null
    const index = tabsRef.current.findIndex(tab => tab.id === id)
    const remaining = tabsRef.current.filter(tab => tab.id !== id)

    if (project?.elementCount === 0 && stored.current.has(id)) {
      // Emptied labels are not worth keeping
      stored.current.delete(id)
      void deleteProject(id).catch(() => {})
    }

    if (wasActive) {
      const neighbour = remaining[Math.min(index, remaining.length - 1)]
      const next = neighbour
        ? docs.current.get(neighbour.id)!
        : createProject(t('projects.untitled'), labelSizeRef.current.id)
      if (!neighbour) {
        docs.current.set(next.id, next)
        remaining.push({ id: next.id, name: next.name })
      }
      updateTabs(remaining)
      await activate(next)
    } else {
      updateTabs(remaining)
    }
    docs.current.delete(id)
    forgetDocument(id)
    rememberSession()
    return project && project.elementCount > 0 ? project : null
  }, [canvas, saveNow, activate, updateTabs, forgetDocument, rememberSession])

  /** Give a project a name; an empty name returns to the automatic one */
  const renameProject = useCallback(async (id: string, rawName: string) => {
    const name = rawName.trim()
    if (id === activeRef.current) await saveNow()
    const project = docs.current.get(id) ?? await getProject(id)
    if (!project) return
    const renamed: Project = name
      ? { ...project, name, named: true }
      : { ...project, named: false }
    if (docs.current.has(id)) {
      docs.current.set(id, renamed)
      setTabName(id, renamed.name)
    }
    await persist(renamed)
    // The automatic name is worked out from the content on the next save
    if (!name && id === activeRef.current) await saveNow()
  }, [saveNow, persist, setTabName])

  /** A copy of a saved project, opened in a new tab */
  const duplicateProject = useCallback(async (project: Project) => {
    if (switching.current) return
    canvas?.discardActiveObject()
    await saveNow()
    const source = docs.current.get(project.id) ?? project
    const now = Date.now()
    const copy: Project = {
      ...source,
      id: generateId(),
      name: t('projects.copyName', { name: source.name }),
      named: true,
      createdAt: now,
      updatedAt: now,
      printedAt: undefined,
      printCount: undefined,
    }
    await openInTab(copy)
  }, [canvas, saveNow, openInTab])

  /** Delete a saved project for good (closing its tab). Returns it so the deletion can be undone. */
  const removeProject = useCallback(async (id: string): Promise<Project | null> => {
    if (id === activeRef.current) await saveNow()
    const project = docs.current.get(id) ?? await getProject(id) ?? null
    if (docs.current.has(id)) await closeTab(id)
    stored.current.delete(id)
    await deleteProject(id)
    return project
  }, [saveNow, closeTab])

  /** Bring back a project deleted with `removeProject` */
  const restoreProject = useCallback(async (project: Project) => {
    stored.current.add(project.id)
    await putProject(project)
  }, [])

  /** The active project was printed */
  const markPrinted = useCallback(async (copies: number) => {
    await saveNow()
    const id = activeRef.current
    const project = id ? docs.current.get(id) : undefined
    if (!project) return
    const printed: Project = { ...project, printedAt: Date.now(), printCount: (project.printCount ?? 0) + copies }
    docs.current.set(printed.id, printed)
    await persist(printed)
  }, [saveNow, persist])

  /** Every saved project, most recently changed first */
  const listAll = useCallback(async () => {
    await saveNow()
    return listProjects()
  }, [saveNow])

  return {
    tabs, activeId, unsaved,
    selectTab, newProject, openProject, closeTab,
    renameProject, duplicateProject, removeProject, restoreProject,
    markPrinted, listAll, touch,
  }
}
