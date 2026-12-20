import { CheckCircle2, Info, AlertTriangle, X } from 'lucide-react'
import type { Toast, ToastTone } from '../../hooks/useToasts'

const TONE: Record<ToastTone, { icon: typeof Info; className: string }> = {
  success: { icon: CheckCircle2, className: 'text-green-400' },
  info: { icon: Info, className: 'text-blue-400' },
  warning: { icon: AlertTriangle, className: 'text-amber-400' },
}

export function ToastStack({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: number) => void }) {
  if (toasts.length === 0) return null
  return (
    <div className="fixed left-1/2 -translate-x-1/2 bottom-20 lg:bottom-6 z-[70] flex flex-col items-center gap-2 px-3 w-full max-w-md pointer-events-none" role="status" aria-live="polite">
      {toasts.map(toast => {
        const { icon: Icon, className } = TONE[toast.tone ?? 'info']
        return (
          <div key={toast.id} className="pointer-events-auto flex items-center gap-2.5 rounded-xl bg-gray-900 text-white text-sm shadow-lg pl-3 pr-1.5 py-2 max-w-full dark:bg-gray-700 dark:border dark:border-gray-600">
            <Icon size={16} className={`shrink-0 ${className}`} />
            <span className="min-w-0">{toast.message}</span>
            {toast.action && (
              <button
                onClick={() => { toast.action!.onClick(); onDismiss(toast.id) }}
                className="shrink-0 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold"
              >
                {toast.action.label}
              </button>
            )}
            <button onClick={() => onDismiss(toast.id)} className="shrink-0 p-1 rounded-lg text-white/60 hover:text-white hover:bg-white/10" aria-label="Schliessen">
              <X size={14} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
