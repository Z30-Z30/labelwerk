import { useEffect, useRef, useState } from 'react'
import { Plus, X, FolderOpen, Check, Loader2, Settings } from 'lucide-react'
import type { ProjectTab } from '../../hooks/useProjects'
import { useTranslation } from '../../hooks/useTranslation'
import { Logo } from '../Logo'

interface Props {
  tabs: ProjectTab[]
  activeId: string | null
  /** Changes are waiting to be saved */
  unsaved: boolean
  onSelect: (id: string) => void
  onClose: (id: string) => void
  onNew: () => void
  onRename: (id: string, name: string) => void
  onOpenBrowser: () => void
  /** Small screens have no header: the settings are reached from here */
  onOpenSettings: () => void
}

/** The open labels as tabs, with "all labels" on the left and "new" after the last tab. */
export function ProjectTabs({ tabs, activeId, unsaved, onSelect, onClose, onNew, onRename, onOpenBrowser, onOpenSettings }: Props) {
  const { t } = useTranslation()
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null)
  const activeTabRef = useRef<HTMLDivElement>(null)

  // Keep the active tab in view when there are more tabs than fit
  useEffect(() => {
    activeTabRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activeId, tabs.length])

  const commitRename = () => {
    if (renaming) onRename(renaming.id, renaming.name)
    setRenaming(null)
  }

  return (
    <div className="flex items-end gap-1 pl-2 pr-3 pt-1.5 bg-gray-100 border-b border-gray-200 text-sm">
      {/* Small screens have no header: the mark sits here */}
      <Logo size={24} className="lg:hidden shrink-0 mb-2 mr-0.5" />
      <button
        onClick={onOpenBrowser}
        className="shrink-0 flex items-center gap-1.5 mb-1 px-2.5 py-1.5 rounded-lg text-gray-700 font-medium hover:bg-gray-50"
        title={t('projects.browseHint')}
      >
        <FolderOpen size={16} />
        <span className="hidden sm:inline">{t('projects.title')}</span>
      </button>
      <div className="shrink-0 self-stretch w-px my-1.5 mr-1 bg-gray-300" />

      <div className="flex items-end gap-0.5 min-w-0 pb-px -mb-px overflow-x-auto overflow-y-hidden max-lg:[scrollbar-width:none]" role="tablist">
        {tabs.map(tab => {
          const active = tab.id === activeId
          const editing = renaming?.id === tab.id
          return (
            <div
              key={tab.id}
              ref={active ? activeTabRef : undefined}
              role="tab"
              aria-selected={active}
              tabIndex={0}
              onClick={() => { if (!editing) onSelect(tab.id) }}
              onKeyDown={e => { if (e.key === 'Enter' && !editing) onSelect(tab.id) }}
              onDoubleClick={() => setRenaming({ id: tab.id, name: tab.name })}
              onAuxClick={e => { if (e.button === 1) { e.preventDefault(); onClose(tab.id) } }}
              title={editing ? undefined : `${tab.name}\n${t('projects.renameHint')}`}
              className={`group shrink-0 flex items-center gap-1 max-w-52 pl-3 pr-1 py-1.5 rounded-t-lg border border-b-0 cursor-pointer select-none ${
                active
                  ? 'bg-white border-gray-200 text-gray-900 font-medium -mb-px pb-[7px]'
                  : 'border-transparent text-gray-600 hover:bg-gray-50'
              }`}
            >
              {editing ? (
                <input
                  autoFocus
                  value={renaming.name}
                  onChange={e => setRenaming({ id: tab.id, name: e.target.value })}
                  onFocus={e => e.target.select()}
                  onBlur={commitRename}
                  onKeyDown={e => {
                    e.stopPropagation()
                    if (e.key === 'Enter') commitRename()
                    if (e.key === 'Escape') setRenaming(null)
                  }}
                  onClick={e => e.stopPropagation()}
                  onDoubleClick={e => e.stopPropagation()}
                  maxLength={60}
                  placeholder={t('projects.autoName')}
                  aria-label={t('projects.rename')}
                  className="w-36 px-1 py-0 text-sm border border-blue-400 rounded"
                />
              ) : (
                <span className="truncate">{tab.name}</span>
              )}
              <button
                onClick={e => { e.stopPropagation(); onClose(tab.id) }}
                onDoubleClick={e => e.stopPropagation()}
                className={`shrink-0 p-0.5 rounded text-gray-400 hover:text-gray-700 hover:bg-gray-100 ${active ? '' : 'lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100'}`}
                title={t('projects.close')}
                aria-label={`${t('projects.close')}: ${tab.name}`}
              >
                <X size={14} />
              </button>
            </div>
          )
        })}
      </div>

      <button
        onClick={onNew}
        className="shrink-0 mb-1 p-1.5 rounded-lg text-gray-600 hover:bg-gray-50 hover:text-blue-700"
        title={t('projects.new')}
        aria-label={t('projects.new')}
      >
        <Plus size={16} />
      </button>

      <div className="hidden md:flex shrink-0 items-center gap-1 ml-auto mb-1.5 pl-3 text-xs text-gray-500" title={t('projects.autoSaveHint')}>
        {unsaved
          ? <><Loader2 size={12} className="animate-spin" /> {t('projects.saving')}</>
          : <><Check size={12} className="text-green-600" /> {t('projects.saved')}</>}
      </div>

      <button
        onClick={onOpenSettings}
        className="lg:hidden shrink-0 ml-auto md:ml-2 mb-1 p-1.5 rounded-lg text-gray-600 hover:bg-gray-50"
        title={t('app.settings')}
        aria-label={t('app.settings')}
      >
        <Settings size={18} />
      </button>
    </div>
  )
}
