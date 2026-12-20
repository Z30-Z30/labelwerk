import { useEffect, useMemo, useState } from 'react'
import { X, Search, Home, Cpu, ToggleRight, RefreshCw, Tag, ArrowLeft, AlertTriangle } from 'lucide-react'
import type { LabelSize, Template } from '../../types'
import { loadHaInventory, HaError, type HaDevice, type HaInventory, type HaLooseEntity, type HaProblem } from '../../lib/homeassistant/api'
import {
  buildDeviceLabel, qrContent, qrTooFine, subjectFields, subjectTitle,
  type FieldKey, type LabelSubject, type QrMode,
} from '../../lib/homeassistant/label'
import { renderTemplatePreview } from '../../lib/templates/apply'
import { useTranslation } from '../../hooks/useTranslation'

interface Props {
  /** The label the device label is made for (the one open in the editor) */
  labelSize: LabelSize
  onCreate: (template: Template) => void
  onClose: () => void
}

type Row =
  | { kind: 'device'; key: string; device: HaDevice; haystack: string }
  | { kind: 'entity'; key: string; entity: HaLooseEntity; haystack: string }

const MAX_ROWS = 120
/** Fields ticked by default; on narrow tape only the essentials, so the code stays readable */
const DEFAULT_FIELDS: FieldKey[] = ['name', 'ip', 'mac', 'hostname', 'entity', 'model', 'area', 'serial']
const NARROW_FIELDS: FieldKey[] = ['name', 'ip', 'mac']

type State =
  | { status: 'loading' }
  | { status: 'ready'; inventory: HaInventory }
  | { status: 'problem'; problem: HaProblem }

/** Pick a Home Assistant device or entity and get a label with its details as a QR code. */
export function DeviceLabelDialog({ labelSize, onCreate, onClose }: Props) {
  const { t } = useTranslation()
  const [state, setState] = useState<State>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [query, setQuery] = useState('')
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [entityId, setEntityId] = useState('')
  const [chosen, setChosen] = useState<Set<FieldKey>>(() => new Set(labelSize.widthMm <= 17 ? NARROW_FIELDS : DEFAULT_FIELDS))
  const [qrMode, setQrMode] = useState<QrMode>('info')
  const [preview, setPreview] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    loadHaInventory().then(
      inventory => { if (!cancelled) setState({ status: 'ready', inventory }) },
      (error: unknown) => {
        if (cancelled) return
        setState({
          status: 'problem',
          problem: error instanceof HaError ? error.problem : { kind: 'failed', message: String(error) },
        })
      },
    )
    return () => { cancelled = true }
  }, [attempt])

  const retry = () => {
    setState({ status: 'loading' })
    setAttempt(n => n + 1)
  }

  const inventory = state.status === 'ready' ? state.inventory : null

  const rows = useMemo<Row[]>(() => {
    if (!inventory) return []
    return [
      ...inventory.devices.map((device): Row => ({
        kind: 'device',
        key: `d:${device.id}`,
        device,
        haystack: [
          device.name, device.manufacturer, device.model, device.area, device.hostname, device.serialNumber,
          ...device.ip, ...device.mac, ...device.entities.flatMap(entity => [entity.entityId, entity.name]),
        ].filter(Boolean).join('\n').toLowerCase(),
      })),
      ...inventory.entities.map((entity): Row => ({
        kind: 'entity',
        key: `e:${entity.entityId}`,
        entity,
        haystack: [entity.entityId, entity.name, entity.area].filter(Boolean).join('\n').toLowerCase(),
      })),
    ]
  }, [inventory])

  const needle = query.trim().toLowerCase()
  const matches = needle ? rows.filter(row => row.haystack.includes(needle)) : rows
  const selected = rows.find(row => row.key === selectedKey) ?? null

  const select = (row: Row) => {
    setSelectedKey(row.key)
    setQrMode('info')
    // Searched for an entity? Then that entity is what the label is about
    const hit = row.kind === 'device' && needle && !row.device.name.toLowerCase().includes(needle)
      ? row.device.entities.find(entity => entity.entityId.toLowerCase().includes(needle) || entity.name.toLowerCase().includes(needle))
      : undefined
    setEntityId(hit?.entityId ?? '')
  }

  const subject = useMemo<LabelSubject | null>(() => {
    if (!selected) return null
    if (selected.kind === 'entity') return { device: null, entity: selected.entity }
    return { device: selected.device, entity: selected.device.entities.find(entity => entity.entityId === entityId) ?? null }
  }, [selected, entityId])

  const fields = useMemo(() => (subject ? subjectFields(subject) : []), [subject])
  const mode: QrMode = fields.some(field => field.key === qrMode) ? qrMode : 'info'

  const template = useMemo(() => {
    if (!subject) return null
    const data = qrContent(fields, chosen, mode, field => t(field.labelKey))
    return buildDeviceLabel(subject, fields, chosen, data, labelSize)
  }, [subject, fields, chosen, mode, labelSize, t])

  useEffect(() => {
    if (!template) return
    let cancelled = false
    renderTemplatePreview(template)
      .then(url => { if (!cancelled) setPreview(url) })
      .catch(() => { if (!cancelled) setPreview(null) })
    return () => { cancelled = true }
  }, [template])

  const toggleField = (key: FieldKey) => {
    setChosen(current => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const radio = (value: QrMode, label: string, hint: string) => (
    <label className="flex items-start gap-2 text-sm text-gray-700 cursor-pointer">
      <input type="radio" name="ha-qr-mode" checked={mode === value} onChange={() => setQrMode(value)} className="mt-1" />
      <span>{label}<span className="block text-xs text-gray-500">{hint}</span></span>
    </label>
  )

  const sizeText = `${labelSize.widthMm} × ${labelSize.heightMm ?? t('printDialog.continuous')}${labelSize.heightMm ? ' mm' : ''}`

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}
      onKeyDown={e => { if (e.key === 'Escape') onClose() }}
    >
      <div className="bg-white rounded-xl shadow-xl w-full max-w-4xl h-[88vh] flex flex-col">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-gray-200">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-gray-900 m-0"><Home size={18} className="text-blue-600" /> {t('ha.title')}</h2>
            <p className="text-xs text-gray-500 m-0 mt-0.5 truncate">
              {inventory?.haName ? t('ha.connectedTo', { name: inventory.haName, count: inventory.devices.length }) : t('ha.subtitle')}
            </p>
          </div>
          <button onClick={onClose} className="shrink-0 p-1 rounded-lg hover:bg-gray-100" aria-label={t('general.close')}><X size={20} /></button>
        </div>

        {state.status === 'loading' && (
          <p className="flex-1 flex items-center justify-center gap-2 text-sm text-gray-500 m-0">
            <RefreshCw size={16} className="animate-spin" /> {t('ha.loading')}
          </p>
        )}

        {state.status === 'problem' && (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 px-6 text-center">
            <Home size={32} className="text-gray-400" />
            <p className="text-sm font-medium text-gray-900 m-0">{t(`ha.problem.${state.problem.kind}.title`)}</p>
            <p className="text-sm text-gray-600 m-0 max-w-md">
              {state.problem.kind === 'failed' ? state.problem.message : t(`ha.problem.${state.problem.kind}.text`)}
            </p>
            <button onClick={retry} className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg border border-gray-300 hover:bg-gray-50">
              <RefreshCw size={14} /> {t('ha.retry')}
            </button>
          </div>
        )}

        {inventory && (
          <div className="flex-1 min-h-0 flex flex-col md:flex-row">
            {/* ── Left: find the device ── */}
            <div className={`md:w-[45%] md:border-r border-gray-200 flex-col min-h-0 ${selected ? 'hidden md:flex' : 'flex flex-1'}`}>
              <div className="relative p-3 border-b border-gray-200">
                <Search size={15} className="absolute left-5.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                <input
                  autoFocus={!window.matchMedia('(pointer: coarse)').matches}
                  type="search"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder={t('ha.search')}
                  className="w-full border border-gray-300 rounded-lg pl-8 pr-3 py-1.5 text-sm"
                />
              </div>
              <ul className="flex-1 overflow-y-auto m-0 p-1.5 list-none">
                {matches.slice(0, MAX_ROWS).map(row => {
                  const active = row.key === selectedKey
                  const title = row.kind === 'device' ? row.device.name : row.entity.name
                  const detail = row.kind === 'device'
                    ? [row.device.area, [row.device.manufacturer, row.device.model].filter(Boolean).join(' '), row.device.ip[0]].filter(Boolean).join(' · ')
                    : row.entity.entityId
                  return (
                    <li key={row.key}>
                      <button
                        onClick={() => select(row)}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left ${active ? 'bg-blue-50 text-blue-700' : 'hover:bg-gray-50'}`}
                      >
                        {row.kind === 'device'
                          ? <Cpu size={16} className="shrink-0 text-gray-400" />
                          : <ToggleRight size={16} className="shrink-0 text-gray-400" />}
                        <span className="min-w-0">
                          <span className="block text-sm font-medium text-gray-900 truncate">{title}</span>
                          <span className="block text-xs text-gray-500 truncate">{detail || t(row.kind === 'device' ? 'ha.device' : 'ha.entity')}</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
                {matches.length === 0 && <li className="px-3 py-8 text-sm text-gray-500 text-center">{t('ha.noResults')}</li>}
                {matches.length > MAX_ROWS && <li className="px-3 py-3 text-xs text-gray-500 text-center">{t('ha.moreResults', { count: matches.length - MAX_ROWS })}</li>}
              </ul>
            </div>

            {/* ── Right: what goes on the label ── */}
            <div className={`md:flex-1 min-h-0 flex-col ${selected ? 'flex flex-1' : 'hidden md:flex'}`}>
              {!subject || !selected ? (
                <p className="flex-1 flex items-center justify-center px-6 text-sm text-gray-500 text-center m-0">{t('ha.pickHint')}</p>
              ) : (
                <>
                  <div className="flex-1 overflow-y-auto p-4 space-y-4">
                    <button onClick={() => setSelectedKey(null)} className="md:hidden flex items-center gap-1 text-sm text-blue-700">
                      <ArrowLeft size={14} /> {t('ha.back')}
                    </button>
                    <h3 className="text-base font-semibold text-gray-900 m-0">{subjectTitle(subject)}</h3>

                    <div className="rounded-lg bg-gray-100 p-3 flex items-center justify-center min-h-28">
                      {preview
                        ? <img src={preview} alt="" className="max-w-full max-h-44 border border-gray-300 bg-white shadow-sm" />
                        : <div className="w-32 h-12 rounded bg-gray-200 animate-pulse" />}
                    </div>

                    {selected.kind === 'device' && selected.device.entities.length > 0 && (
                      <label className="block text-sm text-gray-700">
                        <span className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">{t('ha.entityOptional')}</span>
                        <select value={entityId} onChange={e => setEntityId(e.target.value)} className="w-full border border-gray-300 rounded-lg px-2 py-1.5 text-sm">
                          <option value="">{t('ha.noEntity')}</option>
                          {selected.device.entities.map(entity => (
                            <option key={entity.entityId} value={entity.entityId}>{entity.name} ({entity.entityId})</option>
                          ))}
                        </select>
                      </label>
                    )}

                    <fieldset className="min-w-0 space-y-1.5">
                      <legend className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1 p-0">{t('ha.fields')}</legend>
                      {fields.filter(field => field.printable).map(field => (
                        <label key={field.key} className="flex items-start gap-2 text-sm text-gray-700 cursor-pointer">
                          <input type="checkbox" checked={chosen.has(field.key)} onChange={() => toggleField(field.key)} className="mt-1 rounded" />
                          <span className="min-w-0">
                            <span className="text-gray-500">{t(field.labelKey)}: </span>
                            <span className="break-all">{field.value}</span>
                          </span>
                        </label>
                      ))}
                    </fieldset>

                    <fieldset className="min-w-0 space-y-1.5">
                      <legend className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1 p-0">{t('ha.qrContent')}</legend>
                      {radio('info', t('ha.qr.info'), t('ha.qr.infoHint'))}
                      {fields.some(field => field.key === 'link') && radio('link', t('ha.qr.link'), t('ha.qr.linkHint'))}
                      {fields.some(field => field.key === 'web') && radio('web', t('ha.qr.web'), fields.find(field => field.key === 'web')!.value)}
                    </fieldset>

                    {template && qrTooFine(template) && (
                      <p className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800 m-0">
                        <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                        {t('ha.qrTooFine')}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-gray-200">
                    <span className="flex items-center gap-1.5 text-xs text-gray-500 min-w-0">
                      <Tag size={13} className="shrink-0" />
                      <span className="truncate">{labelSize.name} · {sizeText}</span>
                    </span>
                    <button
                      onClick={() => { if (template) onCreate(template) }}
                      className="shrink-0 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                    >
                      {t('ha.create')}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
