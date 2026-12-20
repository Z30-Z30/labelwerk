import { useState } from 'react'
import type { LabelSize, Template } from '../../types'
import { loadTemplates, deleteTemplate } from '../../lib/templates/store'
import { DEFAULT_TEMPLATES, TEMPLATE_CATEGORIES } from '../../lib/templates/defaults'
import { labelMatchesMedia, resolveLabelSize, type LoadedMedia } from '../../lib/printer/labels'
import { describeMedia, isNoMedia } from '../../lib/printer/describeMedia'
import { fitTemplateToLabel, labelSizeText } from '../../lib/templates/fit'
import { TemplateCard } from './TemplateCard'
import { X, Search, Home, ChevronRight, Tag } from 'lucide-react'
import { useTranslation } from '../../hooks/useTranslation'

// Mounted only while open, so the list is read fresh each time.
interface Props {
  onClose: () => void
  onLoadTemplate: (template: Template) => void
  /** The roll in the connected printer, if known */
  media?: LoadedMedia | null
  /** Open the picker for a device label from Home Assistant */
  onOpenHomeAssistant?: () => void
  /** The label selected in the editor */
  labelSize?: LabelSize | null
}

type Sorting = 'topic' | 'width'
interface View { sort: Sorting; fit: boolean }

const VIEW_KEY = 'ptouch-templates-view'

function loadView(): View {
  try {
    const stored = JSON.parse(localStorage.getItem(VIEW_KEY) ?? '{}') as Partial<View>
    return { sort: stored.sort === 'width' ? 'width' : 'topic', fit: stored.fit === true }
  } catch {
    return { sort: 'topic', fit: false }
  }
}

export function TemplateGallery({ onClose, onLoadTemplate, media = null, onOpenHomeAssistant, labelSize = null }: Props) {
  const { t } = useTranslation()
  const [userTemplates, setUserTemplates] = useState<Template[]>(loadTemplates)
  const [query, setQuery] = useState('')
  const [onlyMatching, setOnlyMatching] = useState(false)
  const [width, setWidth] = useState<number | null>(null)
  const [view, setView] = useState<View>(loadView)

  const changeView = (change: Partial<View>) => {
    const next = { ...view, ...change }
    setView(next)
    try { localStorage.setItem(VIEW_KEY, JSON.stringify(next)) } catch { /* private mode: the choice lasts until the page closes */ }
  }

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

  const widthOf = (template: Template) => resolveLabelSize(template.labelSizeId)?.widthMm ?? null

  const needle = query.trim().toLowerCase()
  const visible = (template: Template) =>
    (!needle || template.name.toLowerCase().includes(needle))
    && (!onlyMatching || fitsRoll(template))
    && (width === null || widthOf(template) === width)

  const all = [
    ...userTemplates.map(template => ({ template, own: true })),
    ...TEMPLATE_CATEGORIES.flatMap(category =>
      DEFAULT_TEMPLATES.filter(tpl => tpl.category === category).map(template => ({ template, own: false }))),
  ]
  const widths = [...new Set(all.map(item => widthOf(item.template)).filter(w => w !== null))].sort((a, b) => a - b)
  const shown = all.filter(item => visible(item.template))

  const sections = (view.sort === 'width'
    ? [
      ...widths.map(w => ({ key: `w${w}`, title: `${w} mm`, items: shown.filter(item => widthOf(item.template) === w) })),
      { key: 'unknown', title: t('templates.unknownLabel'), items: shown.filter(item => widthOf(item.template) === null) },
    ]
    : [
      { key: 'my', title: t('templates.my'), items: shown.filter(item => item.own) },
      ...TEMPLATE_CATEGORIES.map(category => ({
        key: category,
        title: t(`templates.cat.${category}`),
        items: shown.filter(item => !item.own && item.template.category === category),
      })),
    ]
  ).filter(section => section.items.length > 0)

  // With "fit to my roll" on, every template is shown and loaded on the label selected in the editor
  const fitTo = view.fit ? labelSize : null
  const filtered = needle !== '' || onlyMatching || width !== null

  const handleLoad = async (template: Template) => {
    onLoadTemplate(fitTo ? await fitTemplateToLabel(template, fitTo) : template)
  }

  const chip = (active: boolean) =>
    `shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-full border text-xs whitespace-nowrap transition-colors ${active
      ? 'border-blue-600 bg-blue-600 text-white'
      : 'border-gray-300 bg-white text-gray-700 hover:border-blue-300'}`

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
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 px-5 py-3 border-b border-gray-200">
          <div className="relative flex-1 min-w-32">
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
          <select
            value={view.sort}
            onChange={e => changeView({ sort: e.target.value as Sorting })}
            aria-label={t('templates.sort')}
            className="shrink-0 border border-gray-300 rounded-lg px-2 py-1.5 text-sm bg-white"
          >
            <option value="topic">{t('templates.sortTopic')}</option>
            <option value="width">{t('templates.sortWidth')}</option>
          </select>
          {roll && (
            <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none">
              <input type="checkbox" checked={onlyMatching} onChange={e => setOnlyMatching(e.target.checked)} className="rounded" />
              {t('templates.onlyMatching', { media: describeMedia(roll, t) })}
            </label>
          )}

          {/* Roll width */}
          <div
            role="group"
            aria-label={t('templates.widthFilter')}
            className="basis-full flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] -mx-1 px-1"
          >
            <button onClick={() => setWidth(null)} aria-pressed={width === null} className={chip(width === null)}>
              {t('templates.widthAll')}
            </button>
            {widths.map(w => (
              <button
                key={w}
                onClick={() => setWidth(width === w ? null : w)}
                aria-pressed={width === w}
                title={labelSize?.widthMm === w ? t('templates.widthCurrent') : undefined}
                className={chip(width === w)}
              >
                {labelSize?.widthMm === w && <Tag size={11} aria-label={t('templates.widthCurrent')} />}
                {w} mm
              </button>
            ))}
          </div>

          {labelSize && (
            <label className="basis-full flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none" title={t('templates.fitHint')}>
              <input type="checkbox" checked={view.fit} onChange={e => changeView({ fit: e.target.checked })} className="rounded shrink-0" />
              <span>
                {t('templates.fit', {
                  label: labelSize.id.startsWith('custom-')
                    ? labelSizeText(labelSize, t('printDialog.continuous'))
                    : `${labelSize.name}, ${labelSizeText(labelSize, t('printDialog.continuous'))}`,
                })}
              </span>
            </label>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {onOpenHomeAssistant && !filtered && (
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
                {section.title} <span className="font-normal text-gray-400">· {section.items.length}</span>
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {section.items.map(({ template, own }) => (
                  <TemplateCard
                    key={template.id}
                    template={template}
                    onLoad={handleLoad}
                    onDelete={own ? handleDelete : undefined}
                    matchesRoll={fitsRoll(template)}
                    fitTo={fitTo}
                  />
                ))}
              </div>
            </section>
          ))}

          {sections.length === 0 && (
            <p className="text-sm text-gray-500 text-center py-10 m-0">{t('templates.noResults')}</p>
          )}
          {userTemplates.length === 0 && !filtered && (
            <p className="text-xs text-gray-400 text-center m-0">{t('templates.noOwn')}</p>
          )}
        </div>
      </div>
    </div>
  )
}
