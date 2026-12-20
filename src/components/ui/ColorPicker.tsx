import { useState, useRef, useEffect, useCallback } from 'react'
import { useTranslation } from '../../hooks/useTranslation'

interface Props {
  value: string
  onChange: (color: string) => void
  allowTransparent?: boolean
  onTransparent?: () => void
  isTransparent?: boolean
}

const RECENT_KEY = 'ptouch-recent-colors'
const MAX_RECENT = 10

function loadRecentColors(): string[] {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') } catch { return [] }
}

function addRecentColor(color: string) {
  if (!color || color === 'transparent' || color === '') return
  let recent = loadRecentColors().filter(c => c !== color)
  recent.unshift(color)
  if (recent.length > MAX_RECENT) recent = recent.slice(0, MAX_RECENT)
  localStorage.setItem(RECENT_KEY, JSON.stringify(recent))
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [parseInt(h.slice(0, 2), 16) || 0, parseInt(h.slice(2, 4), 16) || 0, parseInt(h.slice(4, 6), 16) || 0]
}

function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2
  if (max === min) return [0, 0, Math.round(l * 100)]
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = 0
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6
  else if (max === g) h = ((b - r) / d + 2) / 6
  else h = ((r - g) / d + 4) / 6
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)]
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h /= 360; s /= 100; l /= 100
  if (s === 0) { const v = Math.round(l * 255); return [v, v, v] }
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1; if (t > 1) t -= 1
    if (t < 1/6) return p + (q - p) * 6 * t; if (t < 1/2) return q
    if (t < 2/3) return p + (q - p) * (2/3 - t) * 6; return p
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q
  return [Math.round(hue2rgb(p, q, h + 1/3) * 255), Math.round(hue2rgb(p, q, h) * 255), Math.round(hue2rgb(p, q, h - 1/3) * 255)]
}

function rgbToCmyk(r: number, g: number, b: number): [number, number, number, number] {
  r /= 255; g /= 255; b /= 255
  const k = 1 - Math.max(r, g, b)
  if (k === 1) return [0, 0, 0, 100]
  return [Math.round((1 - r - k) / (1 - k) * 100), Math.round((1 - g - k) / (1 - k) * 100), Math.round((1 - b - k) / (1 - k) * 100), Math.round(k * 100)]
}

function cmykToRgb(c: number, m: number, y: number, k: number): [number, number, number] {
  c /= 100; m /= 100; y /= 100; k /= 100
  return [Math.round(255 * (1 - c) * (1 - k)), Math.round(255 * (1 - m) * (1 - k)), Math.round(255 * (1 - y) * (1 - k))]
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min
  const s = max === 0 ? 0 : d / max, v = max
  let h = 0
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6
    else if (max === g) h = ((b - r) / d + 2) / 6
    else h = ((r - g) / d + 4) / 6
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(v * 100)]
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  h /= 360; s /= 100; v /= 100
  const i = Math.floor(h * 6), f = h * 6 - i
  const p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s)
  let r = 0, g = 0, b = 0
  switch (i % 6) {
    case 0: r = v; g = t; b = p; break; case 1: r = q; g = v; b = p; break
    case 2: r = p; g = v; b = t; break; case 3: r = p; g = q; b = v; break
    case 4: r = t; g = p; b = v; break; case 5: r = v; g = p; b = q; break
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)]
}

// Saturation/Value picker canvas
function SvPicker({ hue, sat, val, onChange }: { hue: number; sat: number; val: number; onChange: (s: number, v: number) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const dragging = useRef(false)
  const W = 200, H = 120

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx) return
    // White to hue gradient (horizontal)
    const hGrad = ctx.createLinearGradient(0, 0, W, 0)
    const [hr, hg, hb] = hsvToRgb(hue, 100, 100)
    hGrad.addColorStop(0, '#fff')
    hGrad.addColorStop(1, `rgb(${hr},${hg},${hb})`)
    ctx.fillStyle = hGrad
    ctx.fillRect(0, 0, W, H)
    // Black gradient (vertical)
    const vGrad = ctx.createLinearGradient(0, 0, 0, H)
    vGrad.addColorStop(0, 'rgba(0,0,0,0)')
    vGrad.addColorStop(1, '#000')
    ctx.fillStyle = vGrad
    ctx.fillRect(0, 0, W, H)
    // Indicator
    const x = (sat / 100) * W, y = (1 - val / 100) * H
    ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2)
    ctx.strokeStyle = val > 50 ? '#000' : '#fff'; ctx.lineWidth = 1.5; ctx.stroke()
  }, [hue, sat, val])

  const pick = (e: React.MouseEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect()
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))
    onChange(Math.round(x * 100), Math.round((1 - y) * 100))
  }

  return (
    <canvas
      ref={canvasRef} width={W} height={H}
      className="w-full rounded cursor-crosshair"
      style={{ height: H / 2 }}
      onMouseDown={e => { dragging.current = true; pick(e) }}
      onMouseMove={e => { if (dragging.current) pick(e) }}
      onMouseUp={() => dragging.current = false}
      onMouseLeave={() => dragging.current = false}
    />
  )
}

// Hue slider
function HueSlider({ hue, onChange }: { hue: number; onChange: (h: number) => void }) {
  const pick = (e: React.MouseEvent) => {
    const rect = (e.target as HTMLElement).getBoundingClientRect()
    onChange(Math.round(Math.max(0, Math.min(360, ((e.clientX - rect.left) / rect.width) * 360))))
  }
  const dragging = useRef(false)
  return (
    <div
      className="h-3 rounded cursor-pointer relative"
      style={{ background: 'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)' }}
      onMouseDown={e => { dragging.current = true; pick(e) }}
      onMouseMove={e => { if (dragging.current) pick(e) }}
      onMouseUp={() => dragging.current = false}
      onMouseLeave={() => dragging.current = false}
    >
      <div
        className="absolute top-0 w-1.5 h-full bg-white border border-gray-400 rounded-sm -translate-x-1/2"
        style={{ left: `${(hue / 360) * 100}%` }}
      />
    </div>
  )
}

const ni = 'w-11 border border-gray-300 rounded px-1 py-0.5 text-xs text-center'
const niSm = 'w-9 border border-gray-300 rounded px-0.5 py-0.5 text-xs text-center'

export function ColorPicker({ value, onChange, allowTransparent, onTransparent, isTransparent }: Props) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [hex, setHex] = useState(value || '#000000')
  const [recentColors, setRecentColors] = useState<string[]>([])
  const [popupPos, setPopupPos] = useState<{ top?: string; bottom?: string; left?: string; right?: string }>({})
  const popupRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  // Follow the value from outside (e.g. another object was selected)
  const [lastValue, setLastValue] = useState(value)
  if (value !== lastValue) {
    setLastValue(value)
    if (value) setHex(value)
  }

  const [r, g, b] = hexToRgb(hex)
  const [hue, sat, val] = rgbToHsv(r, g, b)
  const [h, s, l] = rgbToHsl(r, g, b)
  const [c, m, y, k] = rgbToCmyk(r, g, b)

  const togglePopup = () => {
    if (open) {
      setOpen(false)
      addRecentColor(hex)
      return
    }
    setRecentColors(loadRecentColors())
    // Calculate best position for popup
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect()
      const popW = 240, popH = 350
      const spaceBelow = window.innerHeight - rect.bottom
      const spaceAbove = rect.top
      const spaceRight = window.innerWidth - rect.left

      setPopupPos({
        ...(spaceBelow >= popH || spaceBelow >= spaceAbove ? { top: '100%' } : { bottom: '100%' }),
        ...(spaceRight >= popW ? { left: '0' } : { right: '0' }),
      })
    }
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      if (popupRef.current && !popupRef.current.contains(e.target as Node)) {
        setOpen(false); addRecentColor(hex)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open, hex])

  const apply = useCallback((newHex: string) => { setHex(newHex); onChange(newHex) }, [onChange])
  const setRgb = (nr: number, ng: number, nb: number) => apply(rgbToHex(nr, ng, nb))
  const setHsl = (nh: number, ns: number, nl: number) => { const [rr, gg, bb] = hslToRgb(nh, ns, nl); apply(rgbToHex(rr, gg, bb)) }
  const setCmyk = (nc: number, nm: number, ny: number, nk: number) => { const [rr, gg, bb] = cmykToRgb(nc, nm, ny, nk); apply(rgbToHex(rr, gg, bb)) }
  const setHsv = (ns: number, nv: number) => { const [rr, gg, bb] = hsvToRgb(hue, ns, nv); apply(rgbToHex(rr, gg, bb)) }
  const setHue = (nh: number) => { const [rr, gg, bb] = hsvToRgb(nh, sat, val); apply(rgbToHex(rr, gg, bb)) }

  return (
    <div className="relative" ref={popupRef}>
      <div className="flex items-center gap-2">
        <button
          ref={triggerRef}
          onClick={togglePopup}
          className="w-10 h-8 rounded border border-gray-300 cursor-pointer shrink-0"
          style={{ backgroundColor: isTransparent ? 'transparent' : hex }}
          title={hex}
        >
          {isTransparent && (
            <svg viewBox="0 0 40 32" className="w-full h-full">
              <line x1="0" y1="32" x2="40" y2="0" stroke="#ef4444" strokeWidth="2" />
            </svg>
          )}
        </button>
        {allowTransparent && onTransparent && (
          <button
            onClick={onTransparent}
            className={`flex-1 px-2 py-1.5 rounded border text-xs ${isTransparent ? 'bg-blue-100 border-blue-300 text-blue-700' : 'border-gray-300 text-gray-600'}`}
          >
            {t('color.transparent')}
          </button>
        )}
      </div>

      {open && (
        <div
          className="absolute mt-1 mb-1 bg-white border border-gray-200 rounded-lg shadow-xl z-50 p-3 w-60"
          style={popupPos}
        >
          {/* SV picker */}
          <SvPicker hue={hue} sat={sat} val={val} onChange={setHsv} />

          {/* Hue slider */}
          <div className="mt-2 mb-3">
            <HueSlider hue={hue} onChange={setHue} />
          </div>

          {/* Preview swatch */}
          <div className="flex items-center gap-2 mb-2">
            <div className="w-8 h-8 rounded border border-gray-300" style={{ backgroundColor: hex }} />
            <input
              type="text" value={hex} maxLength={7}
              onChange={e => { const v = e.target.value; setHex(v); if (/^#[0-9a-fA-F]{6}$/.test(v)) onChange(v) }}
              onBlur={() => { if (/^#[0-9a-fA-F]{6}$/.test(hex)) onChange(hex) }}
              className="flex-1 border border-gray-300 rounded px-2 py-0.5 text-xs font-mono"
            />
          </div>

          {/* Color values */}
          <div className="space-y-1 text-xs">
            <div className="flex items-center gap-1">
              <span className="text-gray-400 w-9">RGB</span>
              <input type="number" min={0} max={255} value={r} onChange={e => setRgb(+e.target.value, g, b)} className={ni} />
              <input type="number" min={0} max={255} value={g} onChange={e => setRgb(r, +e.target.value, b)} className={ni} />
              <input type="number" min={0} max={255} value={b} onChange={e => setRgb(r, g, +e.target.value)} className={ni} />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-gray-400 w-9">HSL</span>
              <input type="number" min={0} max={360} value={h} onChange={e => setHsl(+e.target.value, s, l)} className={ni} />
              <input type="number" min={0} max={100} value={s} onChange={e => setHsl(h, +e.target.value, l)} className={ni} />
              <input type="number" min={0} max={100} value={l} onChange={e => setHsl(h, s, +e.target.value)} className={ni} />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-gray-400 w-9">CMYK</span>
              <input type="number" min={0} max={100} value={c} onChange={e => setCmyk(+e.target.value, m, y, k)} className={niSm} />
              <input type="number" min={0} max={100} value={m} onChange={e => setCmyk(c, +e.target.value, y, k)} className={niSm} />
              <input type="number" min={0} max={100} value={y} onChange={e => setCmyk(c, m, +e.target.value, k)} className={niSm} />
              <input type="number" min={0} max={100} value={k} onChange={e => setCmyk(c, m, y, +e.target.value)} className={niSm} />
            </div>
          </div>

          {/* Recent */}
          {recentColors.length > 0 && (
            <div className="mt-2 pt-2 border-t border-gray-100">
              <span className="text-xs text-gray-400">{t('color.recent')}</span>
              <div className="flex flex-wrap gap-1 mt-1">
                {recentColors.map((col, i) => (
                  <button key={i} onClick={() => apply(col)}
                    className="w-5 h-5 rounded border border-gray-300 hover:scale-110 transition-transform"
                    style={{ backgroundColor: col }} title={col}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
