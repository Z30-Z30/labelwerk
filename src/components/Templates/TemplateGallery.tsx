import { useState } from 'react'
import type { Template } from '../../types'
import { loadTemplates, deleteTemplate } from '../../lib/templates/store'
import { DEFAULT_TEMPLATES, TEMPLATE_CATEGORIES } from '../../lib/templates/defaults'
import { labelMatchesMedia, resolveLabelSize, type LoadedMedia } from '../../lib/printer/labels'
import { describeMedia, isNoMedia } from '../../lib/printer/describeMedia'
import { TemplateCard } from './TemplateCard'
import { X, Search, Home, ChevronRight } from 'lucide-react'
import { useTranslation } from '../../hooks/useTranslation'

// Mounted only while open, so the list is read fresh each time.
interface Props {
  onClose: () => void
  onLoadTemplate: (template: Template) => void
  /** The roll in the connected printer, if known */
  media?: LoadedMedia | null
  /** Open the picker for a device label from Home Assistant */
  onOpenHomeAssistant?: () => void
}

export function TemplateGallery({ onClose, onLoadTemplate, media = null, onOpenHomeAssistant }: Props) {
  const { t } = useTranslation()
  const [userTemplates, setUserTemplates] = useState<Template[]>(loadTemplates)
  const [query, setQuery] = useState('')
  const [onlyMatching, setOnlyMatching] = useState(false)

  const roll = media && !isNoMedia(media) ? media : null

  const handleDelete = (id: string) => {
    deleteTemplate(id)
    setUserTemplates(loadTemplates())
  }

  const fitsRoll = (template: Template) => {
    if (!roll) return false
    const size = resolveLabelSize(template.labelSizeId)
    return size !== undefined && labelMatchesMedia(size, roll)
  }

  const needle = query.trim().toLowerCase()
  const visible = (template: Template) =>
    (!needle || template.name.toLowerCase().includes(needle))
    && (!onlyMatching || fitsRoll(template))

  const sections = [
    { key: 'my', title: t('templates.my'), templates: userTemplates.filter(visible), own: true },
    ...TEMPLATE_CATEGORIES.map(category => ({
      key: category,
      title: t(`templates.cat.${category}`),
      templates: DEFAULT_TEMPLATES.filter(tpl => tpl.category === category && visible(tpl)),
      own: false,
    })),
  ].filter(section => section.templates.length > 0)

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}
      onKeyDown={e => { if (e.key === 'Escape') onClose() }}
    >
      <div className="bg-white rounded-xl shadow-xl w-full max-w-4xl h-[88vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900 m-0">{t('templates.title')}</h2>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100" aria-label={t('general.cancel')}>
            <X size={20} />
          </button>
        </div>

        {/* Search and filter */}
        <div className="flex flex-wrap items-center gap-3 px-5 py-3 border-b border-gray-200">
          <div className="relative flex-1 min-w-48">
            <Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <input
              autoFocus={!window.matchMedia('(pointer: coarse)').matches}
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={t('templates.search')}
              className="w-full border border-gray-300 rounded-lg pl-8 pr-3 py-1.5 text-sm"
            />
          </div>
          {roll && (
            <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none">
              <input type="checkbox" checked={onlyMatching} onChange={e => setOnlyMatching(e.target.checked)} className="rounded" />
              {t('templates.onlyMatching', { media: describeMedia(roll, t) })}
            </label>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {onOpenHomeAssistant && !needle && !onlyMatching && (
            <button
              onClick={onOpenHomeAssistant}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-lg border border-blue-300 bg-blue-50 text-left hover:shadow-sm transition-all"
            >
              <Home size={22} className="shrink-0 text-blue-600" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-gray-900">{t('ha.title')}</span>
                <span className="block text-xs text-gray-600">{t('ha.cardText')}</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-blue-600" />
            </button>
          )}
          {sections.map(section => (
            <section key={section.key}>
              <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mt-0 mb-3">
                {section.title} <span className="font-normal text-gray-400">· {section.templates.length}</span>
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {section.templates.map(template => (
                  <TemplateCard
                    key={template.id}
                    template={template}
                    onLoad={onLoadTemplate}
                    onDelete={section.own ? handleDelete : undefined}
                    matchesRoll={fitsRoll(template)}
                  />
                ))}
              </div>
            </section>
          ))}

          {sections.length === 0 && (
            <p className="text-sm text-gray-500 text-center py-10 m-0">{t('templates.noResults')}</p>
          )}
          {userTemplates.length === 0 && !needle && !onlyMatching && (
            <p className="text-xs text-gray-400 text-center m-0">{t('templates.noOwn')}</p>
          )}
        </div>
      </div>
    </div>
  )
}
