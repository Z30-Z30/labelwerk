/**
 * System Print — uses CUPS/OS print dialog via window.print()
 *
 * Works in ALL browsers (Safari, Firefox, Brave, Chrome, etc.)
 * Requires the Brother printer driver to be installed via CUPS/system.
 *
 * Flow:
 * 1. Render the label canvas at print resolution (300 DPI)
 * 2. Open a new window with just the label image
 * 3. Set exact physical dimensions via CSS (@page + mm units)
 * 4. Call window.print() → OS print dialog → CUPS → printer
 */

import type { Canvas } from 'fabric'
import { logger } from '../logger'
import { DISPLAY_SCALE } from './labels'

export function systemPrint(
  fabricCanvas: Canvas,
  labelWidthMm: number,
  labelLengthMm: number,
) {
  logger.info('print', `System-Druck gestartet: ${labelWidthMm}x${labelLengthMm}mm`)

  // Deselect to avoid printing selection handles
  const activeObj = fabricCanvas.getActiveObject()
  fabricCanvas.discardActiveObject()
  fabricCanvas.renderAll()

  // Export canvas at high resolution
  const multiplier = 1 / DISPLAY_SCALE // 2x = 300dpi
  const dataUrl = fabricCanvas.toDataURL({
    format: 'png',
    multiplier,
    quality: 1,
  })

  // Restore selection
  if (activeObj) {
    fabricCanvas.setActiveObject(activeObj)
    fabricCanvas.renderAll()
  }

  // Open print window with exact label dimensions
  const printWindow = window.open('', '_blank', 'width=600,height=400')
  if (!printWindow) {
    logger.error('print', 'Pop-up-Fenster blockiert')
    alert('Bitte Pop-ups erlauben für den Systemdruck.')
    return
  }

  // The label is displayed in the editor as:
  //   width (horizontal) = label LENGTH
  //   height (vertical) = label WIDTH
  // For printing, we keep this orientation — the printer driver handles rotation
  const pageWidthMm = labelLengthMm
  const pageHeightMm = labelWidthMm

  printWindow.document.write(`<!DOCTYPE html>
<html>
<head>
  <title>P-Touch Label</title>
  <style>
    @page {
      size: ${pageWidthMm}mm ${pageHeightMm}mm;
      margin: 0;
    }
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    body {
      width: ${pageWidthMm}mm;
      height: ${pageHeightMm}mm;
      overflow: hidden;
    }
    img {
      width: ${pageWidthMm}mm;
      height: ${pageHeightMm}mm;
      display: block;
      object-fit: fill;
    }
    @media screen {
      body {
        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 100vh;
        background: #f0f0f0;
        width: auto;
        height: auto;
      }
      img {
        border: 1px solid #ccc;
        box-shadow: 0 2px 8px rgba(0,0,0,0.15);
        max-width: 90vw;
        max-height: 80vh;
        width: auto;
        height: auto;
        object-fit: contain;
      }
      .hint {
        position: fixed;
        bottom: 20px;
        left: 50%;
        transform: translateX(-50%);
        background: #333;
        color: white;
        padding: 8px 16px;
        border-radius: 8px;
        font: 14px system-ui;
      }
    }
    @media print {
      .hint { display: none; }
    }
  </style>
</head>
<body>
  <img src="${dataUrl}" alt="Label" />
  <div class="hint">Ctrl+P / Cmd+P zum Drucken — dann Fenster schliessen</div>
  <script>
    window.onafterprint = () => window.close();
    setTimeout(() => window.print(), 500);
  </script>
</body>
</html>`)
  printWindow.document.close()
}
