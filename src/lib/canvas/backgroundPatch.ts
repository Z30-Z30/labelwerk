/**
 * Patches Fabric.js to support custom background rendering:
 * - Individual padding per side (_bgPadTop, _bgPadRight, _bgPadBottom, _bgPadLeft)
 * - Rounded corners (_bgRadius)
 *
 * These custom properties are stored on each FabricObject and
 * rendered as a rounded rectangle behind the object.
 *
 * It also registers the barcode metadata for JSON serialization, so codes
 * stay editable after undo/redo, copy/paste and template save/load.
 */
import * as fabric from 'fabric'

// Extend FabricObject type with our custom properties
declare module 'fabric' {
  interface FabricObject {
    _bgPadTop?: number
    _bgPadRight?: number
    _bgPadBottom?: number
    _bgPadLeft?: number
    _bgRadius?: number

    // Barcode / 2D code metadata (set on the generated image)
    barcodeType?: string
    barcodeData?: string
    barcodeLabel?: string
    barcodeScale?: number
    barcodeEcLevel?: string
    barcodeBarColor?: string
    barcodeBgColor?: string
    barcodeFieldValues?: Record<string, string>

    /** Temporary helper object (e.g. curve point marker) — never saved or logged. */
    _tempDot?: boolean
  }
}

const CUSTOM_PROPS = [
  '_bgPadTop', '_bgPadRight', '_bgPadBottom', '_bgPadLeft', '_bgRadius',
  'barcodeType', 'barcodeData', 'barcodeLabel', 'barcodeScale', 'barcodeEcLevel',
  'barcodeBarColor', 'barcodeBgColor', 'barcodeFieldValues',
]

export function patchFabricBackground() {
  fabric.FabricObject.prototype._renderBackground = function (ctx: CanvasRenderingContext2D) {
    const bg = this.backgroundColor
    if (!bg || bg === 'transparent') {
      return
    }

    const padTop = this._bgPadTop ?? this.padding ?? 0
    const padRight = this._bgPadRight ?? this.padding ?? 0
    const padBottom = this._bgPadBottom ?? this.padding ?? 0
    const padLeft = this._bgPadLeft ?? this.padding ?? 0
    const radius = this._bgRadius ?? 0

    // Object dimensions (unscaled, in object coordinate space)
    const w = this.width ?? 0
    const h = this.height ?? 0

    const x = -w / 2 - padLeft
    const y = -h / 2 - padTop
    const rw = w + padLeft + padRight
    const rh = h + padTop + padBottom

    ctx.save()
    ctx.fillStyle = bg as string

    if (radius > 0) {
      // Clamp radius to half of smallest dimension
      const r = Math.min(radius, rw / 2, rh / 2)
      ctx.beginPath()
      ctx.moveTo(x + r, y)
      ctx.lineTo(x + rw - r, y)
      ctx.quadraticCurveTo(x + rw, y, x + rw, y + r)
      ctx.lineTo(x + rw, y + rh - r)
      ctx.quadraticCurveTo(x + rw, y + rh, x + rw - r, y + rh)
      ctx.lineTo(x + r, y + rh)
      ctx.quadraticCurveTo(x, y + rh, x, y + rh - r)
      ctx.lineTo(x, y + r)
      ctx.quadraticCurveTo(x, y, x + r, y)
      ctx.closePath()
      ctx.fill()
    } else {
      ctx.fillRect(x, y, rw, rh)
    }

    ctx.restore()
  }

  // Register custom properties for JSON serialization
  const origToObject = fabric.FabricObject.prototype.toObject
  fabric.FabricObject.prototype.toObject = function (propertiesToInclude?: string[]) {
    return origToObject.call(this, [...(propertiesToInclude ?? []), ...CUSTOM_PROPS])
  }
}
