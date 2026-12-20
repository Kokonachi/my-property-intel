import { Marker, useMap } from 'react-leaflet'
import { useEffect, useState } from 'react'
import L from '../lib/leaflet-globals.js'
import { useLang } from '../lib/i18n.jsx'
import { fmtRM } from '../data/properties.js'
import { STATUS_LABEL, fromPrice, CANDIDATES_META } from '../data/candidates.js'
import { track } from '../lib/analytics.js'

const k = v => (v >= 1e6 ? `RM${(v / 1e6).toFixed(v >= 1e7 ? 0 : 2)}m` : `RM${Math.round(v / 1000)}k`)

function icon(p, active, badge) {
  const price = fromPrice(p)
  return L.divIcon({
    className: 'cand-pill' + (active ? ' active' : ''),
    html: `<div data-cid="${p.id}"><b>${badge}</b>${price ? k(price) : ''}</div>`,
    iconSize: [0, 0], iconAnchor: [0, 0],
  })
}

function groupIcon(n, label, badge) {
  return L.divIcon({
    className: 'cand-pill cand-group',
    html: `<div data-cgroup="${label}"><b>${badge}</b>${n}</div>`,
    iconSize: [0, 0], iconAnchor: [0, 0],
  })
}

/** Zoomed out: one pill per area with its count. From zoom 14: one pill per project. */
export function CandidateMarkers({ items, selectedId, onSelect }) {
  const { lang, t } = useLang()
  const map = useMap()
  const [z, setZ] = useState(() => map.getZoom())
  useEffect(() => { const u = () => setZ(map.getZoom()); map.on('zoomend', u); return () => map.off('zoomend', u) }, [map])
  const badge = lang === 'zh' ? '新' : 'NEW'
  if (z < 14) {
    const groups = new Map()
    for (const p of items) { const g = groups.get(p.area_en) || []; g.push(p); groups.set(p.area_en, g) }
    return [...groups.entries()].map(([area, ps]) => {
      const lat = ps.reduce((s, p) => s + p.lat, 0) / ps.length
      const lng = ps.reduce((s, p) => s + p.lng, 0) / ps.length
      return (
        <Marker key={`g-${area}-${lang}`} position={[lat, lng]} icon={groupIcon(ps.length, area, badge)} zIndexOffset={2600}
          title={t(`${ps[0].area_zh} ${ps.length} 个新盘`, `${ps.length} new launches in ${area}`)}
          eventHandlers={{ click: e => { L.DomEvent.stopPropagation(e); map.fitBounds(L.latLngBounds(ps.map(p => [p.lat, p.lng])).pad(0.3), { maxZoom: 16 }) } }} />
      )
    })
  }
  return items.map(p => (
    <Marker key={`${p.id}-${lang}-${selectedId === p.id}`} position={[p.lat, p.lng]} icon={icon(p, selectedId === p.id, badge)}
      zIndexOffset={selectedId === p.id ? 3900 : 2600}
      eventHandlers={{ click: e => { L.DomEvent.stopPropagation(e); onSelect?.(p.id); track('result_view', { kind: 'candidate', id: p.id }) } }} />
  ))
}

/** Compact facts for a research-list launch, used on the map peek and in the home list. */
export function CandidateFacts({ p, className = '' }) {
  const { t, L: Lx } = useLang()
  const price = fromPrice(p)
  const st = STATUS_LABEL[p.status]
  return (
    <div className={`flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] text-slate-600 ${className}`}>
      {price ? <span><b className="text-slate-900 tabular-nums">{fmtRM(price)}</b> {t('起', 'from')}{p.open_market_from_size ? ` · ${p.open_market_from_size} sqft` : ''}</span> : null}
      {p.entry_psf ? <span className="tabular-nums">RM{p.entry_psf.toLocaleString('en-MY')} psf</span> : null}
      {p.expected_completion_year ? <span>{t(`${p.expected_completion_year} 年交房`, `Ready ${p.expected_completion_year}`)}</span> : null}
      {st ? <span>{Lx(st)}</span> : null}
      {p.indicative_gross_pct != null ? <span>{t('粗估毛回报', 'Rough gross yield')} <b className="text-slate-900 tabular-nums">{p.indicative_gross_pct.toFixed(1)}%</b></span> : null}
      {p.units_left != null && p.total_units ? <span className="tabular-nums">{t(`剩 ${p.units_left}/${p.total_units} 单位`, `${p.units_left}/${p.total_units} units left`)}</span> : null}
    </div>
  )
}

export function SourceLink({ p, className = '' }) {
  const { t } = useLang()
  if (!p.source_url) return null
  let host = ''
  try { host = new URL(p.source_url).hostname.replace(/^www\./, '') } catch { /* ignore */ }
  return (
    <a href={p.source_url} target="_blank" rel="noopener nofollow" className={`text-[12px] font-medium text-blue-700 hover:underline ${className}`}
      onClick={() => track('source_open', { id: p.id })}>
      {t(`来源：${host} →`, `Source: ${host} →`)}
    </a>
  )
}

export function CandidatePeek({ p, onClose }) {
  const { t } = useLang()
  if (!p) return null
  return (
    <div className="relative rounded-2xl bg-white p-3.5 pr-10 shadow-[0_8px_28px_rgba(15,23,42,.28)] ring-1 ring-slate-200" data-testid={`candidate-peek-${p.id}`}>
      <button onClick={onClose} aria-label="close" className="absolute top-2 right-2 w-7 h-7 rounded-full bg-slate-100 text-slate-700 text-sm">✕</button>
      <div className="flex items-center gap-1.5">
        <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">{t('新盘', 'NEW')}</span>
        <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-amber-200">{t('参考数据', 'Reference data')}</span>
      </div>
      <div className="mt-1.5 font-bold text-[15px] leading-tight text-slate-900">{p.name}</div>
      <div className="text-[12px] text-slate-500">{t(`${p.area_zh} · ${p.locality || ''}`, `${p.area_en} · ${p.locality || ''}`)}{p.developer ? ` · ${p.developer_parent || p.developer}` : ''}</div>
      <CandidateFacts p={p} className="mt-2" />
      {p.affordable_scheme ? <p className="mt-1.5 text-[11px] text-slate-500 leading-snug">{p.affordable_scheme}</p> : null}
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <SourceLink p={p} />
        <span className="text-[11px] text-slate-400">{t(`资料截至 ${p.units_left_as_of || CANDIDATES_META.generated_at} · 位置为大致区域`, `As of ${p.units_left_as_of || CANDIDATES_META.generated_at} · approximate location`)}</span>
      </div>
    </div>
  )
}
