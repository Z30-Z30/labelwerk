import { useState } from 'react'
import { X, Save } from 'lucide-react'
import { useTranslation } from '../../hooks/useTranslation'

interface Props {
  onClose: () => void
  onSave: (name: string) => void
}

/** Asks for the name under which the current label is saved as a template. */
export function SaveTemplateDialog({ onClose, onSave }: Props) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const trimmed = name.trim()

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <form
        className="bg-white rounded-xl shadow-xl w-full max-w-sm"
        onSubmit={e => { e.preventDefault(); if (trimmed) onSave(trimmed) }}
        onKeyDown={e => { if (e.key === 'Escape') onClose() }}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">{t('templates.saveTitle')}</h2>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100" aria-label={t('general.cancel')}>
            <X size={20} />
          </button>
        </div>
        <div className="p-5 space-y-2">
          <label htmlFor="template-name" className="block text-sm font-medium text-gray-700">{t('templates.saveName')}</label>
          <input
            id="template-name"
            autoFocus
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder={t('templates.namePlaceholder')}
            maxLength={60}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
          />
          <p className="text-xs text-gray-500">{t('templates.saveHint')}</p>
        </div>
        <div className="flex justify-end gap-2 px-5 py-4 border-t border-gray-200">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 hover:bg-gray-50">
            {t('general.cancel')}
          </button>
          <button type="submit" disabled={!trimmed} className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed">
            <Save size={16} /> {t('app.save')}
          </button>
        </div>
      </form>
    </div>
  )
}
