import { useState, useCallback, useEffect, useRef, lazy, Suspense } from 'react'
import * as fabric from 'fabric'
import { Printer, LayoutTemplate, Save, Moon, Sun, Settings, Layers, SlidersHorizontal, Wrench, Tag, X as XIcon } from 'lucide-react'
import { loadSettings, type AppSettings } from './lib/settings'
import { useDarkMode } from './hooks/useDarkMode'
import type { LabelSize, Template } from './types'
import { DEFAULT_LABEL_SIZE, LABEL_SIZES, DEFAULT_PRINTER, DISPLAY_SCALE, type PrinterModel } from './lib/printer/labels'
import { saveTemplate, generateId } from './lib/templates/store'
import { usePrinter } from './hooks/usePrinter'
import { useHistory } from './hooks/useHistory'
import { logger } from './lib/logger'
import { createCodeImage } from './lib/canvas/objects'
import { useTranslation } from './hooks/useTranslation'
import { LabelCanvas } from './components/Editor/LabelCanvas'
import { Toolbar } from './components/Editor/Toolbar'
import { PropertiesPanel } from './components/Editor/PropertiesPanel'
import { LayerPanel } from './components/Editor/LayerPanel'
import { MobileLayerList } from './components/Editor/MobileLayerList'
import { LabelSizeSelector } from './components/Editor/LabelSizeSelector'
import { PrinterStatus } from './components/Printer/PrinterStatus'
import type { CodeEditInfo, CodeConfig } from './components/Editor/CodeDialog'

// Dialogs are loaded on demand — they (and the barcode / scanner libraries
// behind them) are not needed to show the editor.
const CodeDialog = lazy(() => import('./components/Editor/CodeDialog').then(m => ({ default: m.CodeDialog })))
const PrintDialog = lazy(() => import('./components/Printer/PrintDialog').then(m => ({ default: m.PrintDialog })))
const SettingsDialog = lazy(() => import('./components/SettingsDialog').then(m => ({ default: m.SettingsDialog })))
const TemplateGallery = lazy(() => import('./components/Templates/TemplateGallery').then(m => ({ default: m.TemplateGallery })))

type PrintMode = 'webusb' | 'system' | 'network'
type MobilePanel = 'none' | 'tools' | 'layers' | 'properties' | 'label'

const PASTE_OFFSET = 15

function isTypingTarget(target: EventTarget | null): boolean {
  const tag = (target as HTMLElement | null)?.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

export default function App() {
  const { t } = useTranslation()
  const [canvas, setCanvas] = useState<fabric.Canvas | null>(null)
  const [labelSize, setLabelSize] = useState<LabelSize>(DEFAULT_LABEL_SIZE)
  const [printerModel, setPrinterModel] = useState<PrinterModel>(DEFAULT_PRINTER)
  const darkMode = useDarkMode()
  const { dark, toggle: toggleDark } = darkMode
  const [canvasBgColor, setCanvasBgColor] = useState('#ffffff')
  const [printMode, setPrintMode] = useState<PrintMode>(() => {
    const stored = localStorage.getItem('ptouch-print-mode')
    if (stored === 'system') return 'system'
    if (stored === 'network') return 'network'
    // Default to system if WebUSB is not supported
    if (typeof navigator !== 'undefined' && !('usb' in navigator)) return 'system'
    return 'webusb'
  })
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

  const printer = usePrinter(setPrinterModel)
  const { undo, redo } = useHistory(canvas)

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
  }, [canvas])

  const handleBgColorChange = useCallback((color: string) => {
    setCanvasBgColor(color)
    if (canvas) {
      canvas.set({ backgroundColor: color })
      canvas.renderAll()
    }
  }, [canvas])

  const handleSaveTemplate = () => {
    if (!canvas) return
    const name = prompt(t('templates.saveName'))
    if (!name) return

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
    alert(t('templates.saved'))
  }

  const handleLoadTemplate = async (template: Template) => {
    if (!canvas) return

    const size = LABEL_SIZES.find(s => s.id === template.labelSizeId)
    if (size) setLabelSize(size)

    try {
      await canvas.loadFromJSON(JSON.parse(template.canvasJSON))
      canvas.renderAll()
    } catch (err) {
      logger.error('template', 'Vorlage konnte nicht geladen werden', err)
    }

    setShowTemplates(false)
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
        canvas.centerObject(img)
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
    <button onClick={() => toggleMobilePanel(panel)} className={`flex-1 flex flex-col items-center gap-0.5 py-2 ${mobilePanel === panel ? 'text-blue-500' : 'text-gray-400'}`}>
      {icon}
      <span className="text-[10px]">{label}</span>
    </button>
  )

  return (
    <div className="h-dvh flex flex-col bg-gray-50 dark:bg-gray-900 dark:text-gray-100">
      {/* ═══ DESKTOP HEADER (hidden on mobile) ═══ */}
      <header className="hidden lg:flex items-center justify-between px-4 py-2 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 shadow-sm">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-bold text-blue-600 dark:text-blue-400 m-0">P-Touch Editor</h1>
          <PrinterStatus
            connected={printer.connected}
            status={printer.status}
            detectedModel={printer.detectedModel?.name}
            printMode={printMode}
            onClick={() => setShowSettings(true)}
          />
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowSettings(true)} className="p-2 rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700" title={t('app.settings')}><Settings size={16} /></button>
          <button onClick={toggleDark} className="p-2 rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700" title={dark ? t('app.lightMode') : t('app.darkMode')}>{dark ? <Sun size={16} /> : <Moon size={16} />}</button>
          <button onClick={() => setShowTemplates(true)} className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700"><LayoutTemplate size={16} /> {t('app.templates')}</button>
          <button onClick={handleSaveTemplate} className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700"><Save size={16} /> {t('app.save')}</button>
          <button onClick={() => setShowPrint(true)} className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"><Printer size={16} /> {t('app.print')}</button>
        </div>
      </header>

      {/* ═══ DESKTOP-ONLY: Label selector + Toolbar ═══ */}
      <div className="hidden lg:block">
        <LabelSizeSelector selected={labelSize} onChange={handleLabelSizeChange} printer={printerModel} onPrinterChange={setPrinterModel} bgColor={canvasBgColor} onBgColorChange={handleBgColorChange} />
        <Toolbar canvas={canvas} onUndo={undo} onRedo={redo} onOpenCodeDialog={openNewCodeDialog} onInsertCode={handleInsertCode} />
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
        />
        <PropertiesPanel canvas={canvas} selectedObject={selectedObject} />
      </div>

      {/* ═══ MOBILE BOTTOM AREA (hidden on desktop) ═══ */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-20">
        {/* Slide-up panel */}
        {mobilePanel !== 'none' && (
          <div className="bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 max-h-[50vh] overflow-y-auto shadow-2xl rounded-t-xl">
            {/* Panel header with close */}
            <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100 dark:border-gray-700 sticky top-0 bg-white dark:bg-gray-800 z-10">
              <span className="text-xs font-bold text-gray-500 uppercase">
                {mobilePanel === 'tools' && 'Werkzeuge'}
                {mobilePanel === 'layers' && t('layers.title')}
                {mobilePanel === 'properties' && t('props.title')}
                {mobilePanel === 'label' && t('label.label')}
              </span>
              <button onClick={() => setMobilePanel('none')} className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700">
                <XIcon size={16} />
              </button>
            </div>

            {/* Tools panel */}
            {mobilePanel === 'tools' && (
              <div className="p-2">
                <Toolbar canvas={canvas} onUndo={undo} onRedo={redo} onOpenCodeDialog={openNewCodeDialog} onInsertCode={handleInsertCode} />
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
              <div className="[&>*]:!flex [&>*]:!flex-wrap">
                <LabelSizeSelector selected={labelSize} onChange={handleLabelSizeChange} printer={printerModel} onPrinterChange={setPrinterModel} bgColor={canvasBgColor} onBgColorChange={handleBgColorChange} />
              </div>
            )}
          </div>
        )}

        {/* Bottom navigation bar */}
        <div className="flex items-center border-t border-gray-300 dark:border-gray-600 safe-area-bottom" style={{ backgroundColor: dark ? '#1e293b' : '#ffffff' }}>
          {mobileTab('tools', <Wrench size={18} />, 'Werkzeuge')}
          {mobileTab('layers', <Layers size={18} />, t('layers.title'))}
          {mobileTab('properties', <SlidersHorizontal size={18} />, t('props.title'))}
          {mobileTab('label', <Tag size={18} />, t('label.label'))}
          <button onClick={() => setShowPrint(true)} className="flex-1 flex flex-col items-center gap-0.5 py-2 text-blue-500">
            <Printer size={18} />
            <span className="text-[10px] font-bold">{t('app.print')}</span>
          </button>
          <button onClick={() => setShowSettings(true)} className="flex-1 flex flex-col items-center gap-0.5 py-2 text-gray-400">
            <Settings size={18} />
            <span className="text-[10px]">{t('app.settings')}</span>
          </button>
        </div>
      </div>

      {/* Modals */}
      <Suspense fallback={null}>
        {showTemplates && (
          <TemplateGallery
            onClose={() => setShowTemplates(false)}
            onLoadTemplate={handleLoadTemplate}
          />
        )}
        {showPrint && (
          <PrintDialog
            onClose={() => setShowPrint(false)}
            canvas={canvas}
            labelSize={labelSize}
            currentLengthMm={currentLengthMm}
            connected={printer.connected}
            device={printer.device}
            onPrint={printer.print}
            printMode={printMode}
            detectedModel={printer.detectedModel?.name}
            onOpenSettings={() => { setShowPrint(false); setShowSettings(true) }}
          />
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
          />
        )}
      </Suspense>
    </div>
  )
}
