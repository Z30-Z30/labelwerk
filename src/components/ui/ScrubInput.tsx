import { useRef, useCallback, useState, type InputHTMLAttributes } from 'react'

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  step?: number
  sensitivity?: number
}

export function ScrubInput({ value, onChange, min, max, step = 1, sensitivity = 2, className, ...rest }: Props) {
  const startXRef = useRef(0)
  const startValRef = useRef(0)
  const draggingRef = useRef(false)
  const movedRef = useRef(false)
  const [editing, setEditing] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const clamp = useCallback((v: number) => {
    let r = Math.round(v / step) * step
    r = Math.round(r * 1000) / 1000
    if (min !== undefined) r = Math.max(min, r)
    if (max !== undefined) r = Math.min(max, r)
    return r
  }, [min, max, step])

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (editing) return // Don't scrub while typing
    e.preventDefault()
    draggingRef.current = true
    movedRef.current = false
    startXRef.current = e.clientX
    startValRef.current = value

    const onMove = (ev: MouseEvent) => {
      if (!draggingRef.current) return
      const dx = ev.clientX - startXRef.current
      if (Math.abs(dx) > 2) movedRef.current = true
      if (!movedRef.current) return
      const steps = Math.round(dx / sensitivity)
      const multiplier = ev.shiftKey ? 10 : 1
      const newVal = clamp(startValRef.current + steps * step * multiplier)
      onChange(newVal)
    }

    const onUp = () => {
      draggingRef.current = false
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
      document.body.style.cursor = ''

      // If we didn't drag, enter edit mode
      if (!movedRef.current) {
        setEditing(true)
        setTimeout(() => inputRef.current?.select(), 0)
      }
    }

    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
    document.body.style.cursor = 'ew-resize'
  }, [value, onChange, sensitivity, step, clamp, editing])

  const handleBlur = useCallback(() => {
    setEditing(false)
  }, [])

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === 'Escape') {
      setEditing(false)
      inputRef.current?.blur()
    }
  }, [])

  const defaultClass = 'w-full border border-gray-300 rounded px-2 py-1 text-sm'

  return (
    <input
      ref={inputRef}
      type={editing ? 'number' : 'text'}
      value={editing ? value : value}
      readOnly={!editing}
      onChange={e => {
        const v = Number(e.target.value)
        if (!isNaN(v)) onChange(clamp(v))
      }}
      onMouseDown={handleMouseDown}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      onDoubleClick={() => { setEditing(true); setTimeout(() => inputRef.current?.select(), 0) }}
      min={min}
      max={max}
      step={step}
      className={`${className ?? defaultClass} ${editing ? 'cursor-text' : 'cursor-ew-resize select-none'}`}
      {...rest}
    />
  )
}
