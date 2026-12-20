import { useState, useEffect } from 'react'
import type { Template } from '../../types'
import { loadTemplates, deleteTemplate } from '../../lib/templates/store'
import { DEFAULT_TEMPLATES } from '../../lib/templates/defaults'
import { TemplateCard } from './TemplateCard'
import { X } from 'lucide-react'
import { useTranslation } from '../../hooks/useTranslation'

interface Props {
  open: boolean
  onClose: () => void
  onLoadTemplate: (template: Template) => void
}

export function TemplateGallery({ open, onClose, onLoadTemplate }: Props) {
  const { t } = useTranslation()
  const [userTemplates, setUserTemplates] = useState<Template[]>([])

  useEffect(() => {
    if (open) {
      setUserTemplates(loadTemplates())
    }
  }, [open])

  const handleDelete = (id: string) => {
    deleteTemplate(id)
    setUserTemplates(loadTemplates())
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[80vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">{t('templates.title')}</h2>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100">
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Default templates */}
          <div>
            <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wide mb-3">
              {t('templates.default')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {DEFAULT_TEMPLATES.map(t => (
                <TemplateCard
                  key={t.id}
                  template={t}
                  onLoad={onLoadTemplate}
                  isDefault
                />
              ))}
            </div>
          </div>

          {/* User templates */}
          {userTemplates.length > 0 && (
            <div>
              <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wide mb-3">
                {t('templates.my')}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {userTemplates.map(t => (
                  <TemplateCard
                    key={t.id}
                    template={t}
                    onLoad={onLoadTemplate}
                    onDelete={handleDelete}
                  />
                ))}
              </div>
            </div>
          )}

          {userTemplates.length === 0 && (
            <p className="text-sm text-gray-400 text-center py-4">
              {t('templates.noOwn')}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
