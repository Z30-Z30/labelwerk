import { Trash2, FileEdit } from 'lucide-react'
import type { Template } from '../../types'
import { LABEL_SIZES } from '../../lib/printer/labels'
import { useTranslation } from '../../hooks/useTranslation'

interface Props {
  template: Template
  onLoad: (template: Template) => void
  onDelete?: (id: string) => void
  isDefault?: boolean
}

export function TemplateCard({ template, onLoad, onDelete, isDefault }: Props) {
  const { t } = useTranslation()
  const size = LABEL_SIZES.find(s => s.id === template.labelSizeId)

  return (
    <div className="border border-gray-200 rounded-lg p-3 hover:border-blue-300 hover:shadow-sm transition-all bg-white">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <h4 className="font-medium text-gray-900 truncate">{template.name}</h4>
          <p className="text-xs text-gray-500 mt-0.5">
            {size?.name ?? 'Unbekannt'} — {size?.description ?? ''}
          </p>
        </div>
      </div>
      <div className="flex gap-2 mt-3">
        <button
          onClick={() => onLoad(template)}
          className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-600 text-white hover:bg-blue-700 transition-colors"
        >
          <FileEdit size={14} /> {t('templates.load')}
        </button>
        {!isDefault && onDelete && (
          <button
            onClick={() => onDelete(template.id)}
            className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-red-200 text-red-600 hover:bg-red-50 transition-colors"
          >
            <Trash2 size={14} /> {t('templates.delete')}
          </button>
        )}
      </div>
    </div>
  )
}
