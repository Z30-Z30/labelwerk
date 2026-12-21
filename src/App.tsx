import { useState, useCallback, useEffect, useRef, lazy, Suspense } from 'react'
import * as fabric from 'fabric'
import { Printer, LayoutTemplate, Save, Moon, Sun, Settings, Layers, SlidersHorizontal, Wrench, Tag, Type, QrCode, X as XIcon } from 'lucide-react'
import { loadSettings, type AppSettings } from './lib/settings'
import { useDarkMode } from './hooks/useDarkMode'
import type { LabelSize, Project, Template } from './types'
import {
  DEFAULT_LABEL_SIZE, DISPLAY_SCALE,
  labelMatchesMedia, findLabelForMedia, resolveLabelSize, type PrinterModel, type LoadedMedia,
} from './lib/printer/labels'
import { loadPrinterModel, savePrinterModel, findPrinterByProductId } from './lib/printer/models'
import { discoverDevices, getUsbPath, isNetworkPrinter } from './lib/printer/networkPrint'
import { describeMedia, isNoMedia } from './lib/printer/describeMedia'
import { saveTemplate, generateId } from './lib/templates/store'
import { buildTemplateContent } from './lib/templates/apply'
import { usePrinter } from './hooks/usePrinter'
import { useHistory } from './hooks/useHistory'
import { useProjects } from './hooks/useProjects'
import { useToasts } from './hooks/useToasts'
import { useCanvasRefresh, OBJECT_LIST_EVENTS } from './hooks/useCanvasRefresh'
import { logger } from './lib/logger'
import { createCodeImage, placeNewObject, addTextbox } from './lib/canvas/objects'
import { useTranslation } from './hooks/useTranslation'
import { LabelCanvas } from './components/Editor/LabelCanvas'
import { Toolbar } from './components/Editor/Toolbar'
import { PropertiesPanel } from './components/Editor/PropertiesPanel'
import { LayerPanel } from './components/Editor/LayerPanel'
import { MobileLayerList } from './components/Editor/MobileLayerList'
import { LabelSizeSelector } from './components/Editor/LabelSizeSelector'
import { PrinterStatus } from './components/Printer/PrinterStatus'
import { ToastStack } from './components/ui/Toasts'
import { SaveTemplateDialog } from './components/Templates/SaveTemplateDialog'
import { ProjectTabs } from './components/Projects/ProjectTabs'
import { Logo } from './components/Logo'
import type { CodeEditInfo, CodeConfig } from './components/Editor/CodeDialog'

// Dialogs are loaded on demand — they (and the barcode / scanner libraries
// behind them) are not needed to show the editor.
const CodeDialog = lazy(() => import('./components/Editor/CodeDialog').then(m => ({ default: m.CodeDialog })))
const PrintDialog = lazy(() => import('./components/Printer/PrintDialog').then(m => ({ default: m.PrintDialog })))
const SettingsDialog = lazy(() => import('./components/SettingsDialog').then(m => ({ default: m.SettingsDialog })))
const ProjectBrowser = lazy(() => import('./components/Projects/ProjectBrowser').then(m => ({ default: m.ProjectBrowser })))
const DeviceLabelDialog = lazy(() => import('./components/HomeAssistant/DeviceLabelDialog').then(m => ({ default: m.DeviceLabelDialog })))
const TemplateGallery = lazy(() => import('./components/Templates/TemplateGallery').then(m => ({ default: m.TemplateGallery })))

type PrintMode = 'webusb' | 'system' | 'network'
type MobilePanel = 'none' | 'tools' | 'layers' | 'properties' | 'label'

const PASTE_OFFSET = 15

const quickStartBtn = 'flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-sm font-medium text-gray-700 shadow-sm hover:border-blue-300 hover:text-blue-700 hover:bg-blue-50'

function isTypingTarget(target: EventTarget | null): boolean {
  const tag = (target as HTMLElement | null)?.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

export default function App() {
  const { t } = useTranslation()
  const [canvas, setCanvas] = useState<fabric.Canvas | null>(null)
  const [labelSize, setLabelSize] = useState<LabelSize>(DEFAULT_LABEL_SIZE)
  const [printerModel, setPrinterModelState] = useState<PrinterModel>(loadPrinterModel)
  // Remembered: a network printer cannot say which model it is
  const setPrinterModel = useCallback((model: PrinterModel) => {
    setPrinterModelState(model)
    savePrinterModel(model)
  }, [])
  const darkMode = useDarkMode()
  const { dark, toggle: toggleDark } = darkMode
  const [canvasBgColor, setCanvasBgColor] = useState('#ffffff')
  const [printMode, setPrintMode] = useState<PrintMode>(() => {
    const stored = localStorage.getItem('ptouch-print-mode')
    if (stored === 'system') return 'system'
    if (stored === 'network') return 'network'
    // Inside Home Assistant the page may not use USB itself: print through the server
    if (window.location.pathname.includes('/api/hassio_ingress/')) return 'network'
    // Default to system if WebUSB is not supported
    if (typeof navigator !== 'undefined' && !('usb' in navigator)) return 'system'
    return 'webusb'
  })
  // Nothing chosen yet: if the server the app came from has a printer, print through it
  useEffect(() => {
    if (localStorage.getItem('ptouch-print-mode')) return
    let cancelled = false
    fetch('status', { signal: AbortSignal.timeout(5000) })
      .then(response => (response.ok && response.headers.get('content-type')?.includes('json') ? response.json() : null))
      .then((status: { connected?: boolean } | null) => { if (!cancelled && status?.connected) setPrintMode('network') })
      .catch(() => { /* no server behind the app */ })
    return () => { cancelled = true }
  }, [])
  // Printing through the server on a USB printer: that printer says which model it is
  useEffect(() => {
    if (printMode !== 'network') return
    const chosen = getUsbPath()
    if (isNetworkPrinter(chosen)) return
    let cancelled = false
    discoverDevices().then((devices) => {
      if (cancelled) return
      const device = chosen === 'auto' ? devices[0] : devices.find(candidate => candidate.path === chosen)
      const model = device?.productId ? findPrinterByProductId(device.productId) : undefined
      if (model) setPrinterModel(model)
    })
    return () => { cancelled = true }
  }, [printMode, setPrinterModel])
  const [showSettings, setShowSettings] = useState(false)
  const [appSettings, setAppSettings] = useState<AppSettings>(loadSettings)
  const [selectedObject, setSelectedObject] = useState<fabric.FabricObject | null>(null)
  const [showTemplates, setShowTemplates] = useState(false)
  const [showPrint, setShowPrint] = useState(false)
  const [currentLengthMm, setCurrentLengthMm] = useState(DEFAULT_LABEL_SIZE.heightMm ?? 20)
  const [codeEditInfo, setCodeEditInfo] = useState<CodeEditInfo | null>(null)
  const [showCodeDialog, setShowCodeDialog] = useState(false)
  // Once opened, the code dialog stays mounted so it remembers the last code
  const [codeDialogUsed, setCodeDialogUsed] = useState(false)
  const editingObjectRef = useRef<fabric.FabricObject | null>(null)
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>('none')

  const [showSaveTemplate, setShowSaveTemplate] = useState(false)
  const [showProjects, setShowProjects] = useState(false)
  const [showHomeAssistant, setShowHomeAssistant] = useState(false)
  const [projectsRevision, setProjectsRevision] = useState(0)
  const { toasts, show: showToast, dismiss: dismissToast } = useToasts()

  const { undo, redo, canUndo, canRedo, openDocument, forgetDocument } = useHistory(canvas)

  // Put a saved label on the canvas: its label size, its content, its background
  const showProject = useCallback(async (project: Project) => {
    if (!canvas) return
    const content = JSON.parse(project.canvasJSON) as Record<string, unknown>
    const background = typeof content.background === 'string' && content.background ? content.background : '#ffffff'
    content.background = background
    canvas.discardActiveObject()
    setLabelSize(resolveLabelSize(project.labelSizeId) ?? DEFAULT_LABEL_SIZE)
    setCanvasBgColor(background)
    await canvas.loadFromJSON(content)
    canvas.renderAll()
  }, [canvas])

  const projects = useProjects({ canvas, labelSize, showProject, openDocument, forgetDocument })
  const touchProject = projects.touch
  // Re-render when elements are added or removed (empty-label hint)
  useCanvasRefresh(canvas, OBJECT_LIST_EVENTS)
  const labelIsEmpty = !canvas || canvas.getObjects().every(o => o._tempDot)

  // Clipboard ref for copy/paste
  const clipboardRef = useRef<fabric.FabricObject | null>(null)

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Don't intercept when typing in inputs
      if (isTypingTarget(e.target)) return

      const mod = e.metaKey || e.ctrlKey
      const key = e.key.toLowerCase()

      // Ctrl+Z — Undo
      if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault()
        logger.debug('input', 'Rückgängig (Ctrl+Z)')
        undo()
        return
      }
      // Ctrl+Y / Ctrl+Shift+Z — Redo
      if (mod && (key === 'y' || (key === 'z' && e.shiftKey))) {
        e.preventDefault()
        logger.debug('input', 'Wiederherstellen (Ctrl+Y)')
        redo()
        return
      }

      if (!canvas) return

      const addCopy = (cloned: fabric.FabricObject) => {
        cloned.set({
          left: (cloned.left ?? 0) + PASTE_OFFSET,
          top: (cloned.top ?? 0) + PASTE_OFFSET,
        })
        canvas.add(cloned)
        canvas.setActiveObject(cloned)
        canvas.renderAll()
      }

      // Delete / Backspace — Delete selected
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const active = canvas.getActiveObjects()
        if (active.length === 0) return
        e.preventDefault()
        logger.info('canvas', `${active.length} Element(e) gelöscht`)
        active.forEach(obj => canvas.remove(obj))
        canvas.discardActiveObject()
        canvas.renderAll()
        return
      }

      // Ctrl+C — Copy
      if (mod && key === 'c') {
        const active = canvas.getActiveObject()
        if (!active) return
        e.preventDefault()
        logger.debug('input', 'Kopiert (Ctrl+C)')
        active.clone().then(cloned => {
          clipboardRef.current = cloned
        })
        return
      }

      // Ctrl+V — Paste
      if (mod && key === 'v') {
        const source = clipboardRef.current
        if (!source) return
        e.preventDefault()
        logger.debug('input', 'Eingefügt (Ctrl+V)')
        source.clone().then(cloned => {
          addCopy(cloned)
          // Offset the clipboard too, so repeated pastes cascade
          source.set({
            left: (source.left ?? 0) + PASTE_OFFSET,
            top: (source.top ?? 0) + PASTE_OFFSET,
          })
        })
        return
      }

      // Ctrl+X — Cut
      if (mod && key === 'x') {
        const active = canvas.getActiveObject()
        if (!active) return
        e.preventDefault()
        logger.debug('input', 'Ausgeschnitten (Ctrl+X)')
        active.clone().then(cloned => {
          clipboardRef.current = cloned
          canvas.remove(active)
          canvas.discardActiveObject()
          canvas.renderAll()
        })
        return
      }

      // Ctrl+D — Duplicate
      if (mod && key === 'd') {
        const active = canvas.getActiveObject()
        if (!active) return
        e.preventDefault()
        logger.debug('input', 'Dupliziert (Ctrl+D)')
        active.clone().then(addCopy)
        return
      }

      // Ctrl+A — Select all
      if (mod && key === 'a') {
        e.preventDefault()
        const objects = canvas.getObjects().filter(o => o.selectable !== false)
        logger.debug('input', `Alles ausgewählt (${objects.length} Elemente)`)
        canvas.discardActiveObject()
        if (objects.length === 0) return
        const sel = new fabric.ActiveSelection(objects, { canvas })
        canvas.setActiveObject(sel)
        canvas.renderAll()
        return
      }

      // Arrow keys — Nudge selected object
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        const active = canvas.getActiveObject()
        if (!active) return
        e.preventDefault()
        const step = e.shiftKey ? 10 : 1
        switch (e.key) {
          case 'ArrowUp':    active.set('top', (active.top ?? 0) - step); break
          case 'ArrowDown':  active.set('top', (active.top ?? 0) + step); break
          case 'ArrowLeft':  active.set('left', (active.left ?? 0) - step); break
          case 'ArrowRight': active.set('left', (active.left ?? 0) + step); break
        }
        active.setCoords()
        canvas.renderAll()
        return
      }

      // Escape — Deselect
      if (e.key === 'Escape') {
        canvas.discardActiveObject()
        canvas.renderAll()
        return
      }
    }

    // Record a finished nudge (key released) for undo and auto-length
    const keyUpHandler = (e: KeyboardEvent) => {
      if (!canvas || !e.key.startsWith('Arrow') || isTypingTarget(e.target)) return
      const active = canvas.getActiveObject()
      if (active) canvas.fire('object:modified', { target: active })
    }

    window.addEventListener('keydown', handler)
    window.addEventListener('keyup', keyUpHandler)
    return () => {
      window.removeEventListener('keydown', handler)
      window.removeEventListener('keyup', keyUpHandler)
    }
  }, [canvas, undo, redo])

  const openCodeDialog = useCallback((editInfo: CodeEditInfo | null) => {
    setCodeEditInfo(editInfo)
    setCodeDialogUsed(true)
    setShowCodeDialog(true)
  }, [])

  const openNewCodeDialog = useCallback(() => openCodeDialog(null), [openCodeDialog])

  const handleCanvasReady = useCallback((c: fabric.Canvas) => {
    setCanvas(c)

    // Double-click on a code element opens the edit dialog
    c.on('mouse:dblclick', (opt) => {
      const target = opt.target
      if (!target?.barcodeType) return // Not a code element

      editingObjectRef.current = target
      openCodeDialog({
        type: target.barcodeType,
        data: target.barcodeData ?? '',
        scale: target.barcodeScale ?? 2,
        ecLevel: target.barcodeEcLevel,
        label: target.barcodeLabel,
        barColor: target.barcodeBarColor,
        bgColor: target.barcodeBgColor,
        fieldValues: target.barcodeFieldValues,
      })
    })
  }, [openCodeDialog])

  const handleLabelSizeChange = useCallback((size: LabelSize) => {
    if (canvas && canvas.getObjects().length > 0) {
      // Calculate scale factors between old and new label dimensions
      const oldW = canvas.width ?? 1
      const oldH = canvas.height ?? 1
      const newW = Math.round((size.heightPx ?? size.widthPx) * DISPLAY_SCALE) // display length
      const newH = Math.round(size.widthPx * DISPLAY_SCALE) // display width

      const scaleX = newW / oldW
      const scaleY = newH / oldH
      const scale = Math.min(scaleX, scaleY) // uniform scale to fit

      canvas.getObjects().forEach(obj => {
        obj.set({
          left: (obj.left ?? 0) * scaleX,
          top: (obj.top ?? 0) * scaleY,
          scaleX: (obj.scaleX ?? 1) * scale,
          scaleY: (obj.scaleY ?? 1) * scale,
        })
        obj.setCoords()
      })
      canvas.discardActiveObject()
      canvas.renderAll()
    }
    logger.info('canvas', `Etikettgrösse geändert: ${size.name} (${size.widthMm}x${size.heightMm ?? 'endlos'}mm)`)
    setLabelSize(size)
    touchProject()
  }, [canvas, touchProject])

  // The printer told us which roll it has loaded (after connecting, or when it was swapped)
  const handleMediaChanged = (media: LoadedMedia) => {
    if (isNoMedia(media) || labelMatchesMedia(labelSize, media)) return
    const match = findLabelForMedia(media)
    if (!match) return
    const rollText = describeMedia(media, t)
    if (labelIsEmpty) {
      // Nothing designed yet: simply work on what can actually be printed
      handleLabelSizeChange(match)
      showToast(t('toast.rollAdopted', { label: `${match.name} (${rollText})` }), { tone: 'success' })
    } else {
      showToast(t('toast.rollDiffers', { media: rollText }), {
        tone: 'warning',
        action: { label: t('label.useLoadedRoll'), onClick: () => handleLabelSizeChange(match) },
      })
    }
  }

  const printer = usePrinter({ onPrinterDetected: setPrinterModel, onMediaChanged: handleMediaChanged })
  const printerMediaText = printer.media
    ? (isNoMedia(printer.media) ? t('label.noRoll') : describeMedia(printer.media, t))
    : undefined
  const connectPrinter = () => { void printer.connect() }

  const handleBgColorChange = useCallback((color: string) => {
    setCanvasBgColor(color)
    if (canvas) {
      canvas.set({ backgroundColor: color })
      canvas.renderAll()
    }
    touchProject()
  }, [canvas, touchProject])

  const openSaveTemplate = () => {
    if (labelIsEmpty) {
      showToast(t('templates.emptyCanvas'), { tone: 'info' })
      return
    }
    setShowSaveTemplate(true)
  }

  const handleSaveTemplate = (name: string) => {
    if (!canvas) return
    const template: Template = {
      id: generateId(),
      name,
      labelSizeId: labelSize.id,
      canvasJSON: JSON.stringify(canvas.toJSON()),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }
    saveTemplate(template)
    logger.info('template', `Vorlage gespeichert: "${name}"`, { id: template.id, labelSizeId: labelSize.id })
    setShowSaveTemplate(false)
    showToast(t('toast.templateSaved', { name }), { tone: 'success' })
  }

  const handleLoadTemplate = async (template: Template) => {
    if (!canvas) return
    setShowTemplates(false)
    try {
      const content = await buildTemplateContent(template)
      if (labelIsEmpty) {
        // Nothing to lose: the template goes onto the label that is open
        const size = resolveLabelSize(template.labelSizeId)
        if (size) setLabelSize(size)
        await canvas.loadFromJSON(content)
        canvas.renderAll()
        setCanvasBgColor(typeof content.background === 'string' ? content.background : '#ffffff')
        showToast(t('toast.templateLoaded', { name: template.name }), { tone: 'success' })
      } else {
        // The label in work stays as it is; the template gets its own tab
        await projects.newProject({ labelSizeId: template.labelSizeId, canvasJSON: JSON.stringify(content) })
        showToast(t('toast.templateOpenedInTab', { name: template.name }), { tone: 'success' })
      }
      logger.info('template', `Vorlage geladen: "${template.name}"`, { id: template.id, labelSizeId: template.labelSizeId })
    } catch (err) {
      logger.error('template', 'Vorlage konnte nicht geladen werden', err)
      showToast(t('toast.templateFailed'), { tone: 'warning' })
    }
  }

  const handlePrinted = (copies: number) => {
    void projects.markPrinted(copies)
    showToast(copies === 1 ? t('toast.printedOne') : t('toast.printedMany', { count: copies }), { tone: 'success' })
  }

  const handleCloseTab = async (id: string) => {
    const closed = await projects.closeTab(id)
    if (!closed) return
    showToast(t('toast.projectClosed', { name: closed.name }), {
      tone: 'info',
      action: { label: t('toast.reopen'), onClick: () => { void projects.openProject(closed) } },
    })
  }

  const handleDeleteProject = async (project: Project) => {
    const deleted = await projects.removeProject(project.id)
    if (!deleted) return
    logger.info('app', `Etikett gelöscht: "${deleted.name}"`, { id: deleted.id })
    showToast(t('toast.projectDeleted', { name: deleted.name }), {
      tone: 'info',
      action: { label: t('toast.undo'), onClick: () => { void projects.restoreProject(deleted).then(() => setProjectsRevision(n => n + 1)) } },
    })
  }

  const handleInsertCode = useCallback(async (config: CodeConfig, mode: 'replace' | 'new' = 'new') => {
    if (!canvas) return
    logger.info('code', `Code ${mode === 'replace' ? 'ersetzt' : 'eingefügt'}: ${config.type}`, { type: config.type, data: config.data.slice(0, 50), scale: config.scale })

    // Capture the ref BEFORE the first await (closing the dialog clears it)
    const editObj = editingObjectRef.current
    editingObjectRef.current = null

    try {
      const img = await createCodeImage(config)
      if (editObj && mode === 'replace') {
        // Put the new element where the old one was
        img.setPositionByOrigin(editObj.getCenterPoint(), 'center', 'center')
        canvas.remove(editObj)
      } else {
        placeNewObject(canvas, img)
      }
      canvas.add(img)
      img.setCoords()
      canvas.setActiveObject(img)
      canvas.renderAll()
    } catch (err) {
      logger.error('code', 'Code-Generierung fehlgeschlagen', err)
    }
  }, [canvas])

  const handleCloseCodeDialog = useCallback(() => {
    setShowCodeDialog(false)
    setCodeEditInfo(null)
    editingObjectRef.current = null
  }, [])

  const toggleMobilePanel = (p: MobilePanel) => setMobilePanel(prev => prev === p ? 'none' : p)

  const mobileTab = (panel: MobilePanel, icon: React.ReactNode, label: string) => (
    <button onClick={() => toggleMobilePanel(panel)} aria-pressed={mobilePanel === panel} className={`flex-1 min-w-0 flex flex-col items-center gap-0.5 px-0.5 py-2 ${mobilePanel === panel ? 'text-blue-500' : 'text-gray-400'}`}>
      {icon}
      <span className="max-w-full truncate text-[10px]">{label}</span>
    </button>
  )

  return (
    <div className="h-dvh flex flex-col bg-gray-50 dark:bg-gray-900 dark:text-gray-100">
      {/* ═══ DESKTOP HEADER (hidden on mobile) ═══ */}
      <header className="hidden lg:flex items-center justify-between px-4 py-2 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Logo size={28} />
            <h1 className="text-lg font-bold text-blue-600 dark:text-blue-400 m-0">Labelwerk</h1>
          </div>
          <PrinterStatus
            connected={printer.connected}
            status={printer.status}
            error={printer.error}
            detectedModel={printer.detectedModel?.name}
            mediaText={printerMediaText}
            printMode={printMode}
            onConnect={printer.isSupported ? connectPrinter : undefined}
            onOpenSettings={() => setShowSettings(true)}
          />
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowSettings(true)} className="p-2 rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700" title={t('app.settings')} aria-label={t('app.settings')}><Settings size={16} /></button>
          <button onClick={toggleDark} className="p-2 rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700" title={dark ? t('app.lightMode') : t('app.darkMode')}>{dark ? <Sun size={16} /> : <Moon size={16} />}</button>
          <button onClick={() => setShowTemplates(true)} className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700"><LayoutTemplate size={16} /> {t('app.templates')}</button>
          <button onClick={openSaveTemplate} title={t('app.saveAsTemplate')} className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700"><Save size={16} /> {t('app.saveTemplateShort')}</button>
          <button onClick={() => setShowPrint(true)} className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"><Printer size={16} /> {t('app.print')}</button>
        </div>
      </header>

      {/* ═══ Open labels as tabs ═══ */}
      <ProjectTabs
        tabs={projects.tabs}
        activeId={projects.activeId}
        unsaved={projects.unsaved}
        onSelect={id => { void projects.selectTab(id) }}
        onClose={id => { void handleCloseTab(id) }}
        onNew={() => { void projects.newProject() }}
        onRename={(id, name) => { void projects.renameProject(id, name) }}
        onOpenBrowser={() => setShowProjects(true)}
        onOpenSettings={() => setShowSettings(true)}
      />

      {/* ═══ DESKTOP-ONLY: Label selector + Toolbar ═══ */}
      <div className="hidden lg:block">
        <LabelSizeSelector selected={labelSize} onChange={handleLabelSizeChange} printer={printerModel} onPrinterChange={setPrinterModel} bgColor={canvasBgColor} onBgColorChange={handleBgColorChange} media={printMode === 'webusb' ? printer.media : null} printerDetected={printMode === 'webusb' && printer.detectedModel !== null} />
        <Toolbar canvas={canvas} onUndo={undo} onRedo={redo} canUndo={canUndo} canRedo={canRedo} onOpenCodeDialog={openNewCodeDialog} onInsertCode={handleInsertCode} />
      </div>

      {/* ═══ MAIN CONTENT ═══ */}
      <div className="flex flex-1 min-h-0">
        {/* Desktop sidebars */}
        <LayerPanel canvas={canvas} selectedObject={selectedObject} onSelect={setSelectedObject} />
        <LabelCanvas
          labelSize={labelSize}
          onCanvasReady={handleCanvasReady}
          onSelectionChange={setSelectedObject}
          onLengthChange={setCurrentLengthMm}
          emptyState={labelIsEmpty && canvas ? (
            <div className="mt-3 flex flex-col items-center gap-1.5 text-center">
              <p className="text-sm font-medium text-gray-700 m-0">{t('empty.title')}</p>
              <p className="text-xs text-gray-500 m-0">{t('empty.hint')}</p>
              <div className="flex flex-wrap justify-center gap-2 mt-2">
                <button onClick={() => addTextbox(canvas)} className={quickStartBtn}><Type size={15} /> {t('tool.text')}</button>
                <button onClick={openNewCodeDialog} className={quickStartBtn}><QrCode size={15} /> {t('empty.code')}</button>
                <button onClick={() => setShowTemplates(true)} className={quickStartBtn}><LayoutTemplate size={15} /> {t('empty.template')}</button>
              </div>
            </div>
          ) : undefined}
        />
        <PropertiesPanel canvas={canvas} selectedObject={selectedObject} />
      </div>

      {/* ═══ MOBILE BOTTOM AREA (hidden on desktop) ═══ */}
      {/* Part of the page column (not floating): the workspace ends exactly above it,
          so the label stays in view while a panel is open */}
      <div className="lg:hidden relative shrink-0 z-20">
        {/* Slide-up panel */}
        {mobilePanel !== 'none' && (
          <div className="bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 max-h-[45dvh] overflow-y-auto overscroll-contain shadow-[0_-8px_24px_rgba(0,0,0,0.12)] rounded-t-xl">
            {/* Panel header with close */}
            <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100 dark:border-gray-700 sticky top-0 bg-white dark:bg-gray-800 z-10">
              <span className="text-xs font-bold text-gray-500 uppercase">
                {mobilePanel === 'tools' && t('app.tools')}
                {mobilePanel === 'layers' && t('layers.title')}
                {mobilePanel === 'properties' && t('props.title')}
                {mobilePanel === 'label' && t('label.label').replace(':', '')}
              </span>
              <button onClick={() => setMobilePanel('none')} className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700">
                <XIcon size={16} />
              </button>
            </div>

            {/* Tools panel */}
            {mobilePanel === 'tools' && (
              <div className="p-2">
                <Toolbar canvas={canvas} onUndo={undo} onRedo={redo} canUndo={canUndo} canRedo={canRedo} onOpenCodeDialog={openNewCodeDialog} onInsertCode={handleInsertCode} onToolUsed={() => setMobilePanel('none')} />
              </div>
            )}

            {/* Layers panel */}
            {mobilePanel === 'layers' && (
              <div className="p-2">
                <MobileLayerList canvas={canvas} selectedObject={selectedObject} onSelect={setSelectedObject} />
              </div>
            )}

            {/* Properties panel */}
            {mobilePanel === 'properties' && (
              <div className="[&>*]:!block [&>*]:!w-full [&>*]:border-0">
                <PropertiesPanel canvas={canvas} selectedObject={selectedObject} />
              </div>
            )}

            {/* Label settings panel */}
            {mobilePanel === 'label' && (
              <div className="space-y-2">
              <div className="[&>*]:!flex [&>*]:!flex-wrap">
                <LabelSizeSelector selected={labelSize} onChange={handleLabelSizeChange} printer={printerModel} onPrinterChange={setPrinterModel} bgColor={canvasBgColor} onBgColorChange={handleBgColorChange} media={printMode === 'webusb' ? printer.media : null} printerDetected={printMode === 'webusb' && printer.detectedModel !== null} />
              </div>
              {/* The header with this button is hidden on small screens */}
              <button
                onClick={() => { setMobilePanel('none'); setShowTemplates(true) }}
                className="mx-2 mb-2 w-[calc(100%-1rem)] flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700"
              >
                <LayoutTemplate size={16} /> {t('app.templates')}
              </button>
              </div>
            )}
          </div>
        )}

        {/* Bottom navigation bar */}
        <div className="flex items-center border-t border-gray-300 dark:border-gray-600 safe-area-bottom" style={{ backgroundColor: dark ? '#1e293b' : '#ffffff' }}>
          {mobileTab('tools', <Wrench size={20} />, t('app.tools'))}
          {mobileTab('layers', <Layers size={20} />, t('layers.title'))}
          {mobileTab('properties', <SlidersHorizontal size={20} />, t('props.title'))}
          {mobileTab('label', <Tag size={20} />, t('label.label').replace(':', ''))}
          <button onClick={() => { setMobilePanel('none'); setShowPrint(true) }} className="flex-1 min-w-0 flex flex-col items-center gap-0.5 px-0.5 py-2 text-blue-500">
            <Printer size={20} />
            <span className="max-w-full truncate text-[10px] font-bold">{t('app.print')}</span>
          </button>
        </div>
      </div>

      {/* Modals */}
      <Suspense fallback={null}>
        {showTemplates && (
          <TemplateGallery
            onClose={() => setShowTemplates(false)}
            onLoadTemplate={handleLoadTemplate}
            labelSize={labelSize}
            media={printMode === 'webusb' ? printer.media : null}
            onOpenHomeAssistant={() => { setShowTemplates(false); setShowHomeAssistant(true) }}
          />
        )}
        {showHomeAssistant && (
          <DeviceLabelDialog
            labelSize={labelSize}
            onClose={() => setShowHomeAssistant(false)}
            onCreate={template => { setShowHomeAssistant(false); void handleLoadTemplate(template) }}
          />
        )}
        {showProjects && (
          <ProjectBrowser
            list={projects.listAll}
            revision={projectsRevision}
            openIds={projects.tabs.map(tab => tab.id)}
            onOpen={project => { setShowProjects(false); void projects.openProject(project) }}
            onNew={() => { setShowProjects(false); void projects.newProject() }}
            onRename={projects.renameProject}
            onDuplicate={project => { setShowProjects(false); void projects.duplicateProject(project) }}
            onDelete={handleDeleteProject}
            onClose={() => setShowProjects(false)}
          />
        )}
        {showPrint && (
          <PrintDialog
            onClose={() => setShowPrint(false)}
            canvas={canvas}
            labelSize={labelSize}
            currentLengthMm={currentLengthMm}
            connected={printer.connected}
            connecting={printer.status === 'connecting'}
            onConnect={connectPrinter}
            onCheckStatus={printer.checkStatus}
            onPrint={printer.print}
            onPrinted={handlePrinted}
            printMode={printMode}
            printer={printerModel}
            detectedModel={printer.detectedModel?.name}
            onOpenSettings={() => { setShowPrint(false); setShowSettings(true) }}
            onSelectLabel={handleLabelSizeChange}
          />
        )}
        {showSaveTemplate && (
          <SaveTemplateDialog onClose={() => setShowSaveTemplate(false)} onSave={handleSaveTemplate} />
        )}
        {codeDialogUsed && (
          <CodeDialog
            open={showCodeDialog}
            onClose={handleCloseCodeDialog}
            onInsert={handleInsertCode}
            editInfo={codeEditInfo}
          />
        )}
        {showSettings && (
          <SettingsDialog
            onClose={() => setShowSettings(false)}
            settings={appSettings}
            onSettingsChange={setAppSettings}
            printer={printerModel}
            onPrinterChange={setPrinterModel}
            dark={dark}
            darkPreference={darkMode.preference}
            onDarkPreferenceChange={darkMode.setPreference}
            printMode={printMode}
            onPrintModeChange={(m) => { setPrintMode(m); localStorage.setItem('ptouch-print-mode', m) }}
            printerConnected={printer.connected}
            onPrinterConnect={printer.connect}
            isWebUsbSupported={printer.isSupported}
            printerDevice={printer.device}
            printerAutoPowerOff={printer.autoPowerOff}
          />
        )}
      </Suspense>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}
