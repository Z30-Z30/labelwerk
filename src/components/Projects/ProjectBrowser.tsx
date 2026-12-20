import { useCallback, useEffect, useState } from 'react'
import { X, Search, Plus, Pencil, Copy, Trash2, Printer } from 'lucide-react'
import type { Project } from '../../types'
import { resolveLabelSize } from '../../lib/printer/labels'
import { renderTemplatePreview } from '../../lib/templates/apply'
import { useTranslation } from '../../hooks/useTranslation'

// Mounted only while open, so the list is read fresh each time.
interface Props {
  /** Every saved label, most recently changed first */
  list: () => Promise<Project[]>
  /** Changes when the saved labels changed from outside (a deletion was undone) */
  revision: number
  /** Ids of the labels that are open as tabs */
  openIds: string[]
  onOpen: (project: Project) => void
  onNew: () => void
  onRename: (id: string, name: string) => Promise<void>
  onDuplicate: (project: Project) => void
  onDelete: (project: Project) => Promise<void>
  onClose: () => void
}

type Filter = 'all' | 'printed'

/** "Meine Etiketten": every label that was ever made here, to find and reopen. */
export function ProjectBrowser({ list, revision, openIds, onOpen, onNew, onRename, onDuplicate, onDelete, onClose }: Props) {
  const { t, locale } = useTranslation()
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')

  const reload = useCallback(() => list().then(setProjects, () => setProjects([])), [list])
  useEffect(() => { void reload() }, [reload, revision])

  const needle = query.trim().toLowerCase()
  const visible = (projects ?? []).filter(project =>
    (filter === 'all' || project.printedAt !== undefined)
    && (!needle || project.name.toLowerCase().includes(needle) || project.searchText.includes(needle)))

  const filterButton = (value: Filter, label: string) => (
    <button
      onClick={() => setFilter(value)}
      aria-pressed={filter === value}
      className={`px-3 py-1.5 text-sm rounded-lg border ${filter === value ? 'bg-blue-50 border-blue-300 text-blue-700 font-medium' : 'border-gray-300 text-gray-700 hover:bg-gray-50'}`}
    >
      {label}
    </button>
  )

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}
      onKeyDown={e => { if (e.key === 'Escape') onClose() }}
    >
      <div className="bg-white rounded-xl shadow-xl w-full max-w-4xl h-[88vh] flex flex-col">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-gray-200">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-gray-900 m-0">{t('projects.title')}</h2>
            <p className="text-xs text-gray-500 m-0 mt-0.5">{t('projects.subtitle')}</p>
          </div>
          <button onClick={onClose} className="shrink-0 p-1 rounded-lg hover:bg-gray-100" aria-label={t('general.close')}>
            <X size={20} />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 px-5 py-3 border-b border-gray-200">
          <div className="relative flex-1 min-w-48">
            <Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <input
              autoFocus={!window.matchMedia('(pointer: coarse)').matches}
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={t('projects.search')}
              className="w-full border border-gray-300 rounded-lg pl-8 pr-3 py-1.5 text-sm"
            />
          </div>
          {filterButton('all', t('projects.filterAll'))}
          {filterButton('printed', t('projects.filterPrinted'))}
          <button onClick={onNew} className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700">
            <Plus size={16} /> {t('projects.new')}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {projects !== null && visible.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {visible.map(project => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  locale={locale}
                  isOpen={openIds.includes(project.id)}
                  onOpen={onOpen}
                  onRename={async name => { await onRename(project.id, name); await reload() }}
                  onDuplicate={onDuplicate}
                  onDelete={async () => { await onDelete(project); await reload() }}
                />
              ))}
            </div>
          )}
          {projects !== null && visible.length === 0 && (
            <p className="text-sm text-gray-500 text-center py-12 m-0 max-w-md mx-auto">
              {projects.length === 0 ? t('projects.empty') : t('projects.noResults')}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

/** "heute, 14:32" / "gestern, 09:10" / "12.03.2026" */
function formatWhen(timestamp: number, locale: string, t: (key: string, params?: Record<string, string | number>) => string): string {
  const date = new Date(timestamp)
  const startOfToday = new Date()
  startOfToday.setHours(0, 0, 0, 0)
  const time = date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
  if (timestamp >= startOfToday.getTime()) return t('projects.today', { time })
  if (timestamp >= startOfToday.getTime() - 86_400_000) return t('projects.yesterday', { time })
  return date.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' })
}

interface CardProps {
  project: Project
  locale: string
  isOpen: boolean
  onOpen: (project: Project) => void
  onRename: (name: string) => Promise<void>
  onDuplicate: (project: Project) => void
  onDelete: () => Promise<void>
}

function ProjectCard({ project, locale, isOpen, onOpen, onRename, onDuplicate, onDelete }: CardProps) {
  const { t } = useTranslation()
  const [preview, setPreview] = useState<{ key: string; url: string } | null>(null)
  const [newName, setNewName] = useState<string | null>(null)
  const previewKey = `${project.id}:${project.updatedAt}`
  const size = resolveLabelSize(project.labelSizeId)

  useEffect(() => {
    let cancelled = false
    renderTemplatePreview(project)
      .then(url => { if (!cancelled) setPreview({ key: `${project.id}:${project.updatedAt}`, url }) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [project])

  const commitRename = () => {
    if (newName !== null && newName.trim() !== project.name) void onRename(newName)
    setNewName(null)
  }

  const action = 'p-1.5 rounded-md bg-white border border-gray-200 text-gray-600 hover:text-blue-700 hover:border-blue-300'

  return (
    <div className="group relative border border-gray-200 rounded-lg bg-white hover:border-blue-300 hover:shadow-sm transition-all">
      <button onClick={() => onOpen(project)} className="block w-full rounded-t-lg" title={t('projects.openHint')}>
        <div className="h-28 flex items-center justify-center rounded-t-lg bg-gray-100 p-3">
          {preview?.key === previewKey
            ? <img src={preview.url} alt="" className="max-w-full max-h-full border border-gray-300 bg-white shadow-sm" />
            : <div className="w-24 h-10 rounded bg-gray-200 animate-pulse" />}
        </div>
      </button>

      {isOpen && (
        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-semibold uppercase tracking-wide">
          {t('projects.isOpen')}
        </span>
      )}

      <div className="absolute top-1.5 right-1.5 flex gap-1 lg:opacity-0 lg:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
        <button onClick={() => setNewName(project.name)} className={action} title={t('projects.rename')} aria-label={t('projects.rename')}><Pencil size={13} /></button>
        <button onClick={() => onDuplicate(project)} className={action} title={t('projects.duplicate')} aria-label={t('projects.duplicate')}><Copy size={13} /></button>
        <button onClick={() => { void onDelete() }} className={`${action} hover:!text-red-600 hover:!border-red-200`} title={t('projects.delete')} aria-label={t('projects.delete')}><Trash2 size={13} /></button>
      </div>

      <div className="px-3 py-2">
        {newName !== null ? (
          <input
            autoFocus
            value={newName}
            onChange={e => setNewName(e.target.value)}
            onFocus={e => e.target.select()}
            onBlur={commitRename}
            onKeyDown={e => {
              e.stopPropagation()
              if (e.key === 'Enter') commitRename()
              if (e.key === 'Escape') setNewName(null)
            }}
            maxLength={60}
            placeholder={t('projects.autoName')}
            aria-label={t('projects.rename')}
            className="w-full px-1.5 py-0.5 text-sm border border-blue-400 rounded"
          />
        ) : (
          <h4 className="text-sm font-medium text-gray-900 truncate m-0" title={project.name}>{project.name}</h4>
        )}
        <p className="text-xs text-gray-500 mt-0.5 mb-0 truncate">
          {size ? `${size.widthMm} × ${size.heightMm ?? t('printDialog.continuous')}${size.heightMm ? ' mm' : ''}` : t('templates.unknownLabel')}
          {' · '}{formatWhen(project.updatedAt, locale, t)}
        </p>
        {project.printedAt !== undefined && (
          <p className="text-xs text-green-700 mt-0.5 mb-0 flex items-center gap-1 truncate">
            <Printer size={11} className="shrink-0" />
            <span className="truncate">{t('projects.printed', { count: project.printCount ?? 1, when: formatWhen(project.printedAt, locale, t) })}</span>
          </p>
        )}
      </div>
    </div>
  )
}
