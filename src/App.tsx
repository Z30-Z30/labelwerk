import { useState, useCallback, useEffect, useRef } from 'react'
import * as fabric from 'fabric'
import { Printer, LayoutTemplate, Save, Moon, Sun, Settings, Layers, SlidersHorizontal, Wrench, Tag, X as XIcon } from 'lucide-react'
import { SettingsDialog, loadSettings, saveSettings, type AppSettings } from './components/SettingsDialog'
import { useDarkMode } from './hooks/useDarkMode'
import type { LabelSize, Template } from './types'
import { DEFAULT_LABEL_SIZE, LABEL_SIZES, DEFAULT_PRINTER, type PrinterModel } from './lib/printer/labels'
import { saveTemplate, generateId } from './lib/templates/store'
import { usePrinter } from './hooks/usePrinter'
import { useHistory } from './hooks/useHistory'
import { logger } from './lib/logger'
import { useTranslation } from './hooks/useTranslation'
import { LabelCanvas } from './components/Editor/LabelCanvas'
import { Toolbar } from './components/Editor/Toolbar'
import { PropertiesPanel } from './components/Editor/PropertiesPanel'
import { LayerPanel } from './components/Editor/LayerPanel'
import { MobileLayerList } from './components/Editor/MobileLayerList'
import { LabelSizeSelector } from './components/Editor/LabelSizeSelector'
import { TemplateGallery } from './components/Templates/TemplateGallery'
import { PrinterStatus } from './components/Printer/PrinterStatus'
import { PrintDialog } from './components/Printer/PrintDialog'
import { CodeDialog, type CodeEditInfo, type CodeConfig } from './components/Editor/CodeDialog'
import bwipjs from 'bwip-js'
import { DISPLAY_SCALE } from './lib/printer/labels'

type CodeObject = fabric.FabricObject & {
  barcodeType?: string
  barcodeData?: string
  barcodeLabel?: string
  barcodeFieldValues?: Record<string, string>
}

export default function App() {
  const { t } = useTranslation()
  const [canvas, setCanvas] = useState<fabric.Canvas | null>(null)
  const [labelSize, setLabelSize] = useState<LabelSize>(DEFAULT_LABEL_SIZE)
  const [printerModel, setPrinterModel] = useState<PrinterModel>(DEFAULT_PRINTER)
  const darkMode = useDarkMode()
  const { dark, toggle: toggleDark } = darkMode
  const [canvasBgColor, setCanvasBgColor] = useState('#ffffff')
  const [printMode, setPrintMode] = useState<'webusb' | 'system' | 'network'>(() => {
    const stored = localStorage.getItem('ptouch-print-mode')
    if (stored === 'system') return 'system'
    if (stored === 'network') return 'network'
    // Default to system if WebUSB is not supported
    if (typeof navigator !== 'undefined' && !('usb' in navigator)) return 'system'
    return 'webusb'
  })
  const [showSettings, setShowSettings] = useState(false)
  const [appSettings, setAppSettings] = useState<AppSettings>(loadSettings())
  const [selectedObject, setSelectedObject] = useState<fabric.FabricObject | null>(null)
  const [showTemplates, setShowTemplates] = useState(false)
  const [showPrint, setShowPrint] = useState(false)
  const [currentLengthMm, setCurrentLengthMm] = useState(DEFAULT_LABEL_SIZE.heightMm ?? 20)
  const [codeEditInfo, setCodeEditInfo] = useState<CodeEditInfo | null>(null)
  const [showCodeDialog, setShowCodeDialog] = useState(false)
  const editingObjectRef = useRef<fabric.FabricObject | null>(null)

  const handlePrinterDetected = useCallback((model: PrinterModel) => {
    setPrinterModel(model)
  }, [])
  const printer = usePrinter(handlePrinterDetected)
  const history = useHistory(canvas)

  // Clipboard ref for copy/paste
  const clipboardRef = useRef<fabric.FabricObject | null>(null)

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Don't intercept when typing in inputs
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return

      const mod = e.metaKey || e.ctrlKey

      // Ctrl+Z — Undo
      if (mod && e.key === 'z' && !e.shiftKey) {
        e.preventDefault()
        logger.debug('input', 'Rückgängig (Ctrl+Z)')
        history.undo()
        return
      }
      // Ctrl+Y / Ctrl+Shift+Z — Redo
      if (mod && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
        e.preventDefault()
        logger.debug('input', 'Wiederherstellen (Ctrl+Y)')
        history.redo()
        return
      }

      if (!canvas) return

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
      if (mod && e.key === 'c') {
        const active = canvas.getActiveObject()
        if (!active) return
        e.preventDefault()
        logger.debug('input', 'Kopiert (Ctrl+C)')
        active.clone().then((cloned: fabric.FabricObject) => {
          clipboardRef.current = cloned
        })
        return
      }

      // Ctrl+V — Paste
      if (mod && e.key === 'v') {
        if (!clipboardRef.current) return
        e.preventDefault()
        logger.debug('input', 'Eingefügt (Ctrl+V)')
        clipboardRef.current.clone().then((cloned: fabric.FabricObject) => {
          cloned.set({
            left: (cloned.left ?? 0) + 15,
            top: (cloned.top ?? 0) + 15,
          })
          canvas.add(cloned)
          canvas.setActiveObject(cloned)
          canvas.renderAll()
          clipboardRef.current!.set({
            left: (clipboardRef.current!.left ?? 0) + 15,
            top: (clipboardRef.current!.top ?? 0) + 15,
          })
        })
        return
      }

      // Ctrl+X — Cut
      if (mod && e.key === 'x') {
        const active = canvas.getActiveObject()
        if (!active) return
        e.preventDefault()
        logger.debug('input', 'Ausgeschnitten (Ctrl+X)')
        active.clone().then((cloned: fabric.FabricObject) => {
          clipboardRef.current = cloned
          canvas.remove(active)
          canvas.discardActiveObject()
          canvas.renderAll()
        })
        return
      }

      // Ctrl+D — Duplicate
      if (mod && e.key === 'd') {
        const active = canvas.getActiveObject()
        if (!active) return
        e.preventDefault()
        logger.debug('input', 'Dupliziert (Ctrl+D)')
        active.clone().then((cloned: fabric.FabricObject) => {
          cloned.set({
            left: (cloned.left ?? 0) + 15,
            top: (cloned.top ?? 0) + 15,
          })
          canvas.add(cloned)
          canvas.setActiveObject(cloned)
          canvas.renderAll()
        })
        return
      }

      // Ctrl+A — Select all
      if (mod && e.key === 'a') {
        e.preventDefault()
        logger.debug('input', `Alles ausgewählt (${canvas.getObjects().length} Elemente)`)
        canvas.discardActiveObject()
        const objects = canvas.getObjects()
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
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [canvas, history])

  const handleCanvasReady = useCallback((c: fabric.Canvas) => {
    setCanvas(c)

    // Double-click on a code element opens the edit dialog
    c.on('mouse:dblclick', (opt) => {
      const target = opt.target as CodeObject | undefined
      if (!target) return
      const barcodeType = target.barcodeType
      if (!barcodeType) return // Not a code element

      editingObjectRef.current = target
      setCodeEditInfo({
        type: barcodeType,
        data: target.barcodeData ?? '',
        scale: 2,
        ecLevel: undefined,
        label: target.barcodeLabel,
        fieldValues: target.barcodeFieldValues,
      })
      setShowCodeDialog(true)
    })
  }, [])

  const handleSelectionChange = useCallback((obj: fabric.FabricObject | null) => {
    setSelectedObject(obj)
  }, [])

  const handleLabelSizeChange = useCallback((size: LabelSize) => {
    if (canvas && canvas.getObjects().length > 0) {
      // Calculate scale factors between old and new label dimensions
      const oldW = canvas.width ?? 1
      const oldH = canvas.height ?? 1
      const newW = Math.round((size.heightPx ?? size.widthPx) * 0.5) // display length
      const newH = Math.round(size.widthPx * 0.5) // display width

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
      const json = JSON.parse(template.canvasJSON)
      await canvas.loadFromJSON(json)
      canvas.renderAll()
    } catch (err) {
      console.error('Template load error:', err)
    }

    setShowTemplates(false)
  }

  const handleInsertCode = useCallback((config: CodeConfig, mode: 'replace' | 'new' = 'new') => {
    if (!canvas) return
    logger.info('code', `Code ${mode === 'replace' ? 'ersetzt' : 'eingefügt'}: ${config.type}`, { type: config.type, data: config.data.slice(0, 50), scale: config.scale })
    try {
      const codeCanvas = document.createElement('canvas')
      const opts: import('bwip-js').RenderOptions & { eclevel?: string } = { bcid: config.type, text: config.data, scale: config.scale }
      const qrTypes = new Set(['qrcode', 'microqrcode', 'rectangularmicroqrcode', 'swissqrcode', 'gs1qrcode'])
      const matrixTypes = new Set(['datamatrix', 'datamatrixrectangular', 'gs1datamatrix', 'azteccode', 'azteccodecompact',
        'pdf417', 'pdf417compact', 'micropdf417', 'maxicode', 'codeone', 'dotcode', 'hanxin', 'ultracode', 'aztecrune', 'rectangularmicroqrcode'])

      if (qrTypes.has(config.type)) opts.eclevel = config.ecLevel ?? 'M'
      else if (!matrixTypes.has(config.type)) { opts.height = 12; opts.includetext = true; opts.textxalign = 'center' }
      if (config.barColor) opts.barcolor = config.barColor
      if (config.bgColor) opts.backgroundcolor = config.bgColor

      bwipjs.toCanvas(codeCanvas, opts)
      const dataUrl = codeCanvas.toDataURL('image/png')

      // Capture ref BEFORE async image load (onClose clears the ref)
      const editObj = editingObjectRef.current
      editingObjectRef.current = null

      const imgEl = new Image()
      imgEl.onload = () => {

        const img = new fabric.FabricImage(imgEl, {
          left: 0,
          top: 0,
          scaleX: DISPLAY_SCALE,
          scaleY: DISPLAY_SCALE,
        })
        const codeImg = img as CodeObject
        codeImg.barcodeData = config.data
        codeImg.barcodeType = config.type
        codeImg.barcodeLabel = config.label

        if (editObj && mode === 'replace') {
          // Get the center of the old element
          const oldCenter = editObj.getCenterPoint()

          // Add new element, then position its center at the old center
          canvas.add(img)
          img.setPositionByOrigin(oldCenter, 'center', 'center')
          img.setCoords()

          canvas.remove(editObj)
          canvas.setActiveObject(img)
          canvas.renderAll()
        } else {
          canvas.add(img)
          canvas.centerObject(img)
          img.setCoords()
          canvas.setActiveObject(img)
          canvas.renderAll()
        }
      }
      imgEl.src = dataUrl
    } catch (err) {
      logger.error('code', 'Code-Generierung fehlgeschlagen', err)
    }
  }, [canvas])

  const handleCloseCodeDialog = useCallback(() => {
    setShowCodeDialog(false)
    setCodeEditInfo(null)
    editingObjectRef.current = null
  }, [])

  const [mobilePanel, setMobilePanel] = useState<'none' | 'tools' | 'layers' | 'properties' | 'label'>('none')
  const toggleMobilePanel = (p: typeof mobilePanel) => setMobilePanel(prev => prev === p ? 'none' : p)

  return (
    <div className="h-dvh flex flex-col bg-gray-50 dark:bg-gray-900 dark:text-gray-100">
      {/* ═══ DESKTOP HEADER (hidden on mobile) ═══ */}
      <header className="hidden lg:flex items-center justify-between px-4 py-2 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 shadow-sm">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-bold text-blue-600 dark:text-blue-400 m-0">P-Touch Editor</h1>
          <PrinterStatus
            connected={printer.connected}
            status={printer.status}
            error={printer.error}
            isSupported={printer.isSupported}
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
        <Toolbar canvas={canvas} onUndo={history.undo} onRedo={history.redo} onOpenCodeDialog={() => { setCodeEditInfo(null); setShowCodeDialog(true) }} onInsertCode={handleInsertCode} />
      </div>

      {/* ═══ MAIN CONTENT ═══ */}
      <div className="flex flex-1 min-h-0">
        {/* Desktop sidebars */}
        <LayerPanel canvas={canvas} selectedObject={selectedObject} onSelect={setSelectedObject} />
        <LabelCanvas
          labelSize={labelSize}
          canvas={canvas}
          onCanvasReady={handleCanvasReady}
          onSelectionChange={handleSelectionChange}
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
                {mobilePanel === 'tools' && t('tool.text').replace(/^.*$/, 'Werkzeuge')}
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
                <Toolbar canvas={canvas} onUndo={history.undo} onRedo={history.redo} onOpenCodeDialog={() => { setCodeEditInfo(null); setShowCodeDialog(true) }} onInsertCode={handleInsertCode} />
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
          <button onClick={() => toggleMobilePanel('tools')} className={`flex-1 flex flex-col items-center gap-0.5 py-2 ${mobilePanel === 'tools' ? 'text-blue-500' : 'text-gray-400'}`}>
            <Wrench size={18} />
            <span className="text-[10px]">Werkzeuge</span>
          </button>
          <button onClick={() => toggleMobilePanel('layers')} className={`flex-1 flex flex-col items-center gap-0.5 py-2 ${mobilePanel === 'layers' ? 'text-blue-500' : 'text-gray-400'}`}>
            <Layers size={18} />
            <span className="text-[10px]">{t('layers.title')}</span>
          </button>
          <button onClick={() => toggleMobilePanel('properties')} className={`flex-1 flex flex-col items-center gap-0.5 py-2 ${mobilePanel === 'properties' ? 'text-blue-500' : 'text-gray-400'}`}>
            <SlidersHorizontal size={18} />
            <span className="text-[10px]">{t('props.title')}</span>
          </button>
          <button onClick={() => toggleMobilePanel('label')} className={`flex-1 flex flex-col items-center gap-0.5 py-2 ${mobilePanel === 'label' ? 'text-blue-500' : 'text-gray-400'}`}>
            <Tag size={18} />
            <span className="text-[10px]">{t('label.label')}</span>
          </button>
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
      <TemplateGallery
        open={showTemplates}
        onClose={() => setShowTemplates(false)}
        onLoadTemplate={handleLoadTemplate}
      />
      <PrintDialog
        open={showPrint}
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
      <CodeDialog
        open={showCodeDialog}
        onClose={handleCloseCodeDialog}
        onInsert={handleInsertCode}
        editInfo={codeEditInfo}
      />
      <SettingsDialog
        open={showSettings}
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
        printerDetectedModel={printer.detectedModel?.name}
        onPrinterConnect={printer.connect}
        onPrinterDisconnect={printer.disconnect}
        isWebUsbSupported={printer.isSupported}
        printerDevice={printer.device}
      />
    </div>
  )
}
