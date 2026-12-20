import { useState, useRef, useEffect, type ReactNode } from 'react'
import { useTranslation } from '../../hooks/useTranslation'

interface ToolOption {
  id: string
  label: string
  icon: ReactNode
  action: () => void
}

interface Props {
  options: ToolOption[]
  activeId?: string
}

export function ToolGroup({ options, activeId }: Props) {
  const { t } = useTranslation()
  const [lastUsed, setLastUsed] = useState(options[0]?.id)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  // Close dropdown on outside click
  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  const current = options.find(o => o.id === lastUsed) ?? options[0]
  if (!current) return null

  const handleMainClick = () => {
    current.action()
    setLastUsed(current.id)
  }

  const handleOptionClick = (opt: ToolOption) => {
    opt.action()
    setLastUsed(opt.id)
    setOpen(false)
  }

  const isActive = activeId === current.id

  return (
    <div ref={ref} className="relative">
      <div className="flex">
        {/* Main button */}
        <button
          onClick={handleMainClick}
          className={`flex items-center gap-1.5 pl-3 pr-1 py-2 rounded-l-lg text-sm font-medium transition-colors hover:bg-blue-50 hover:text-blue-700 ${
            isActive ? 'bg-blue-100 text-blue-700' : 'text-gray-700'
          }`}
          title={current.label}
        >
          {current.icon}
          <span>{current.label}</span>
        </button>

        {/* Dropdown triangle */}
        {options.length > 1 && (
          <button
            onClick={() => setOpen(!open)}
            className={`px-1 py-2 rounded-r-lg text-sm transition-colors hover:bg-blue-50 hover:text-blue-700 ${
              isActive ? 'bg-blue-100 text-blue-700' : 'text-gray-700'
            }`}
            title={t('tool.moreTools')}
          >
            <svg width="8" height="6" viewBox="0 0 8 6" className="fill-current opacity-60">
              <path d="M0 0 L8 0 L4 6 Z" />
            </svg>
          </button>
        )}
      </div>

      {/* Dropdown. Small screens: a sheet above the bottom bar (the tools panel would clip a menu) */}
      {open && (
        <div className="absolute top-full left-0 mt-1 max-lg:fixed max-lg:top-auto max-lg:left-2 max-lg:right-2 max-lg:bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] bg-white border border-gray-200 rounded-lg shadow-lg z-50 min-w-48 py-1">
          {options.map(opt => (
            <button
              key={opt.id}
              onClick={() => handleOptionClick(opt)}
              className={`flex items-center gap-2 w-full px-3 py-3 lg:py-2 text-sm text-left hover:bg-blue-50 transition-colors ${
                opt.id === lastUsed ? 'text-blue-700 bg-blue-50/50' : 'text-gray-700'
              }`}
            >
              {opt.icon}
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
