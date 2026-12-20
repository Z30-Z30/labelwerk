export interface LabelSize {
  id: string
  name: string
  widthMm: number
  heightMm: number | null // null = continuous
  widthPx: number
  heightPx: number
  description: string
}

export interface Template {
  id: string
  name: string
  labelSizeId: string
  canvasJSON: string
  createdAt: number
  updatedAt: number
  thumbnail?: string
  /** Group in the gallery (built-in templates) */
  category?: string
  /**
   * Barcodes / 2D codes of a built-in template. They are rendered when the
   * template is used, so they stay editable like any code added by hand.
   */
  codes?: TemplateCode[]
}

/**
 * A label someone is working on. Every label is a project: it is saved
 * automatically, can be open as a tab and is listed under "Meine Etiketten".
 */
export interface Project {
  id: string
  /** Given by the user (`named`), otherwise taken from the label's most prominent text */
  name: string
  named: boolean
  labelSizeId: string
  /** The canvas as fabric JSON, background included */
  canvasJSON: string
  /** Number of elements on the label; empty labels are not kept */
  elementCount: number
  /** All texts and code contents of the label, lower case — for the search */
  searchText: string
  createdAt: number
  updatedAt: number
  /** When it was last printed, and how many labels in total */
  printedAt?: number
  printCount?: number
}

/** A code placed into a box on the label (display pixels); it is scaled to the largest crisp size that fits. */
export interface TemplateCode {
  type: string
  label: string
  data: string
  ecLevel?: string
  left: number
  top: number
  maxWidth: number
  maxHeight: number
  align?: 'left' | 'center' | 'right'
}

export interface PrinterState {
  connected: boolean
  device: USBDevice | null
  status: 'idle' | 'connecting' | 'printing' | 'error'
  error?: string
}

export type ToolType = 'select' | 'text' | 'barcode' | 'qrcode' | 'image' | 'rect' | 'line'
