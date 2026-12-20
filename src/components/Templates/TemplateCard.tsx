import { useEffect, useState } from 'react'
import { Trash2, CheckCircle2, Scaling } from 'lucide-react'
import type { LabelSize, Template } from '../../types'
import { resolveLabelSize } from '../../lib/printer/labels'
import { renderTemplatePreview } from '../../lib/templates/apply'
import { fitTemplateToLabel, labelSizeText } from '../../lib/templates/fit'
import { useTranslation } from '../../hooks/useTranslation'

interface Props {
  template: Template
  onLoad: (template: Template) => void
  onDelete?: (id: string) => void
  /** The template's label is the roll that is in the printer */
  matchesRoll?: boolean
  /** Show the template laid out for this label instead of its own */
  fitTo?: LabelSize | null
}

/** One template: a picture of the label, its name and the label it is made for. Click to use it. */
export function TemplateCard({ template, onLoad, onDelete, matchesRoll, fitTo = null }: Props) {
  const { t } = useTranslation()
  const size = resolveLabelSize(template.labelSizeId)
  const [preview, setPreview] = useState<{ key: string; url: string } | null>(null)
  const fitted = fitTo !== null && size !== undefined && fitTo.id !== size.id
  const previewKey = `${template.id}:${template.updatedAt}:${fitTo?.id ?? ''}`

  useEffect(() => {
    let cancelled = false
    const key = `${template.id}:${template.updatedAt}:${fitTo?.id ?? ''}`
    Promise.resolve(fitTo ? fitTemplateToLabel(template, fitTo) : template)
      .then(renderTemplatePreview)
      .then(url => { if (!cancelled) setPreview({ key, url }) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [template, fitTo])

  const continuous = t('printDialog.continuous')
  const shown = fitted ? fitTo : size
  const named = (label: LabelSize) =>
    label.id.startsWith('custom-') ? labelSizeText(label, continuous) : `${label.name} · ${labelSizeText(label, continuous)}`

  return (
    <div className="group relative border border-gray-200 rounded-lg bg-white hover:border-blue-300 hover:shadow-sm transition-all">
      <button onClick={() => onLoad(template)} className="block w-full text-left rounded-lg" title={t('templates.load')}>
        <div className="h-28 flex items-center justify-center rounded-t-lg bg-gray-100 dark:bg-gray-700 p-3">
          {preview?.key === previewKey
            ? <img src={preview.url} alt="" className="max-w-full max-h-full border border-gray-300 bg-white shadow-sm" />
            : <div className="w-24 h-10 rounded bg-gray-200 animate-pulse" />}
        </div>
        <div className="px-3 py-2">
          <h4 className="text-sm font-medium text-gray-900 truncate m-0">{template.name}</h4>
          <p className="text-xs text-gray-500 mt-0.5 mb-0 flex items-center gap-1.5">
            {fitted && size && (
              <span className="shrink-0 text-blue-600" title={t('templates.fittedFrom', { size: named(size) })}>
                <Scaling size={12} />
              </span>
            )}
            <span className="truncate">{shown ? named(shown) : t('templates.unknownLabel')}</span>
            {matchesRoll && (
              <span className="shrink-0 flex items-center gap-0.5 text-green-700" title={t('label.rollMatches')}>
                <CheckCircle2 size={12} />
              </span>
            )}
          </p>
        </div>
      </button>
      {onDelete && (
        <button
          onClick={() => onDelete(template.id)}
          className="absolute top-1.5 right-1.5 p-1.5 rounded-md bg-white/90 border border-gray-200 text-gray-500 hover:text-red-600 hover:border-red-200 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
          title={t('templates.delete')}
          aria-label={t('templates.delete')}
        >
          <Trash2 size={14} />
        </button>
      )}
    </div>
  )
}
