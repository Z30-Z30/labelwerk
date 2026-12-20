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
}

export interface PrinterState {
  connected: boolean
  device: USBDevice | null
  status: 'idle' | 'connecting' | 'printing' | 'error'
  error?: string
}

export type ToolType = 'select' | 'text' | 'barcode' | 'qrcode' | 'image' | 'rect' | 'line'
