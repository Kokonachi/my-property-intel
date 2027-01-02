import { useEffect, useLayoutEffect, useMemo, useRef, useState, useCallback } from 'react'
import { nodataMark, priceTag } from '../lib/pinMark.js'
import { MapContainer, Marker, Circle, Tooltip, useMapEvents, useMap } from 'react-leaflet'
import L from '../lib/leaflet-globals.js'
import { AREAS, REGIONS, yieldBand, BANDS, TYPE_LABEL, fmtRM, fmtRMk } from '../data/properties.js'
import HouseGlyph from '../components/HouseGlyph.jsx'
import ProjectPhoto from '../components/ProjectPhoto.jsx'
import { Logo } from '../components/ui.jsx'
import { REAL, REAL_META, realAreaStats, yieldOf, rentSampleN, isThinSample, RANK_MIN_SAMPLES } from '../data/real.js'
import ClusterGroup from '../components/ClusterGroup.jsx'
import { resolveMapCollisions, watchMapObstacles } from '../lib/mapCollisions.js'
import DistrictLayer from '../components/DistrictLayer.jsx'
import { REGION_BOUNDS, inRegion, regionName, medianPrice } from '../lib/districts.js'
import Basemap from '../components/Basemap.jsx'
import { useLang, LangToggle } from '../lib/i18n.jsx'
import { AccountButtons, AppNav, NavTabs } from '../components/AppNav.jsx'
import { CATALOG_LAUNCHES, catalogById, catalogBySlug, hasLocation } from '../data/launchCatalog.js'
import { matchesQuery } from '../lib/launchInfo.js'
import { MapLaunchHead, MapLaunchList, MapLaunchPeek } from '../components/MapLaunchList.jsx'
import { MapSearchResults } from '../components/MapSearchResults.jsx'
import { projectHref } from '../lib/launchInfo.js'
import { useKept } from '../lib/nav.js'
import { ownerMonthly } from '../components/CompareTiles.jsx'
import { CandidateMarkers } from '../components/CandidatePins.jsx'
import { LoanSheet, ModeSwitch } from '../components/Beginner.jsx'
import { useMode } from '../lib/mode.js'
import { useLoanAssumptions } from '../lib/loanAssumptions.js'
import { monthlyInstalment } from '../lib/mortgage.js'
import { trustOf, cashOf, yieldBasis, areaStats, TRUST } from '../lib/beginner.js'
import { DISTRICT_ZOOM_MAX, SUB_ZOOM_MAX, DISTRICTS, SUBAREAS } from '../lib/districts.js'
import { houseSvg, isLanded } from '../lib/pinMark.js'

// Mobile chrome sizes (px): top bar (search + legend row), sheet peek heights.
const TOP_PAD = 104
const PEEK_REGION = 144 // simple: title + two big numbers
const PEEK_PRO = 190 // pro: title + line + 2x2 chips
const N_MAPPED = CATALOG_LAUNCHES.filter(hasLocation).length
const query = () => new URLSearchParams(window.location.hash.split('?')[1] || '')
const cashText = n => { const v = Math.round(n); const b = `RM${Math.abs(v).toLocaleString('en-MY')}`; return v > 0 ? `+${b}` : v < 0 ? `−${b}` : b }
const pct0 = v => `${Math.round(v * 100)}%`

/** Pill switch (no checkmark): used for on/off layer options. */
function Switch({ on, onChange, testid }) {
  return (
    <button type="button" role="switch" aria-checked={on} data-testid={testid} onClick={() => onChange(!on)}
      className={`relative shrink-0 w-10 h-6 rounded-full transition ${on ? 'bg-slate-900' : 'bg-slate-300'}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-[18px]' : 'left-0.5'}`} />
    </button>
  )
}

const ALL = REAL
const onMapOk = p => p.lat != null && p.lng != null
const pct = v => (v == null ? '—' : `${v.toFixed(1)}%`)
const bandColor = v => (v == null ? '#94a3b8' : yieldBand(v).color)
const PRICE_RANGES = [
  { id: 'all', zh: '全部价格', en: 'Any price', min: 0, max: Infinity },
  { id: 'lt500', zh: '< RM500k', en: '< RM500k', min: 0, max: 500000 },
  { id: '500-1m', zh: 'RM500k–1M', en: 'RM500k–1M', min: 500000, max: 1000000 },
  { id: 'gt1m', zh: '> RM1m', en: '> RM1m', min: 1000000, max: Infinity },
]
const SORTS = [
  { id: 'tx', zh: '成交最多', en: 'Most sales' },
  { id: 'yd', zh: '回报率 高→低', en: 'Yield: high → low' }, { id: 'ya', zh: '回报率 低→高', en: 'Yield: low → high' }, { id: 'pa', zh: '价格 低→高', en: 'Price: low → high' }, { id: 'psf', zh: '每平方尺 低→高', en: 'PSF: low → high' },
]
function noYieldText(p, rentMode, t) {
  if (rentMode === 'short') {
    if (p.str && p.str.status !== 'ok') return t('短租样本不足，无法计算回报', 'Not enough short-term listings — yield cannot be calculated')
    return t('未纳入本轮短租试做', 'Not in this short-term pilot')
  }
  return t('暂无出租广告，无法计算回报', 'No rent listings — yield cannot be calculated')
}

function KlHaloLabel({ enabled }) {
  const map = useMap()
  const [on, setOn] = useState(false)
  useEffect(() => {
    const upd = () => {
      const z = map.getZoom()
      setOn(!!enabled && z >= 10.8 && z < 14.25)
    }
    upd()
    map.on('zoomend', upd)
    map.on('moveend', upd)
    return () => { map.off('zoomend', upd); map.off('moveend', upd) }
  }, [map, enabled])
  if (!on) return null
  const icon = L.divIcon({
    className: 'city-halo-label',
    html: '<span>Kuala Lumpur</span>',
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  })
  // West of the KLCC cluster so the 8 / 4.1% bubble no longer covers the city name.
  return <Marker position={[3.148, 101.668]} icon={icon} interactive={false} keyboard={false} zIndexOffset={2500} />
}

function rentAdLabel(n, t) {
  const c = n ?? 0
  return t(`${c} 则出租广告`, c === 1 ? '1 rent ad' : `${c} rent ads`)
}
function saleLabel(n, t) {
  const c = n ?? 0
  return t(`${c} 宗成交`, c === 1 ? '1 sale' : `${c} sales`)
}

/**
 * Collisions on the yield map: greedy by priority (new-launch pins first, then higher-confidence,
 * then clusters with more projects, then higher yield). A price tag or cluster that cannot keep its
 * label without covering another marker's number or a launch pin collapses to a small dot, and
 * becomes a label again when zooming in separates them.
 */
const CONF_RANK = { high: 3, mid: 2, low: 1 }
const PROJECT_BY_ID = new Map(REAL.map(p => [p.id, p]))
function mapPriority(it) {
  const y = parseFloat(it.text) || 0
  if (it.cluster) return 500 + Math.min(it.n, 99) * 2 + y / 10
  const p = PROJECT_BY_ID.get(it.pid)
  const conf = p ? (CONF_RANK[trustOf(p).level] || 1) : 1
  return conf * 1000 + y
}

function CollisionResolver() {
  const map = useMap()
  useLayoutEffect(() => {
    let raf = 0
    const run = () => {
      resolveMapCollisions(map, { priority: mapPriority })
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => resolveMapCollisions(map, { priority: mapPriority }))
    }
    run()
    const pane = map.getPane('markerPane')
    const mo = pane ? new MutationObserver(run) : null
    mo?.observe(pane, { childList: true, subtree: true })
    // React can re-apply a marker's className after a re-render, stripping collide-dot without adding nodes
    const ca = pane ? new MutationObserver(ms => {
      if (ms.some(m => !m.target.dataset.colSig || m.target.dataset.colSig !== m.target.className)) run()
    }) : null
    ca?.observe(pane, { attributes: true, attributeFilter: ['class'], subtree: true })
    const stopObstacles = watchMapObstacles(run)
    map.on('moveend zoomend resize viewreset animationend', run)
    return () => { cancelAnimationFrame(raf); mo?.disconnect(); ca?.disconnect(); stopObstacles(); map.off('moveend zoomend resize viewreset animationend', run) }
  })
  return null
}
function pillIcon(p, y, active, pro) {
  if (!pro && p.price > 0) {
    return L.divIcon({ className: 'ab-pill rf-tag' + (active ? ' active' : ''), html: priceTag(p, fmtRMk(p.price)), iconSize: [0, 0], iconAnchor: [0, 0] })
  }
  if (y == null) {
    return L.divIcon({
      className: 'ab-pill nodata' + (active ? ' active' : ''),
      html: `<div data-pid="${p.id}" title="No yield">${nodataMark(p)}</div>`,
      iconSize: [0, 0], iconAnchor: [0, 0],
    })
  }
  return L.divIcon({
    className: 'ab-pill rf-tag' + (active ? ' active' : ''),
    html: `<div data-pid="${p.id}" style="--c:${bandColor(y)}">${isLanded(p) ? `<i class="hm">${houseSvg('#fff')}</i>` : ''}${y.toFixed(1)}%</div>`,
    iconSize: [0, 0], iconAnchor: [0, 0],
  })
}

function MapEvents({ onMove, onClick, onFocus, start, near }) {
  const map = useMapEvents({ moveend: () => onMove(map.getBounds(), map.getZoom()), click: () => onClick() })
  useEffect(() => {
    // Fixed zoom (not fit-all-points): a full-KV fit zooms out past Putrajaya and
    // plants the KLCC cluster on the large “Kuala Lumpur” label. 11.75 + this centre
    // keeps Subang/KL inside the pane with a little edge margin.
    // Region-trial: open on the whole KL + Selangor view (district polygons); zoom in for pins.
    const isM = map.getContainer().clientWidth < 768
    // #/map?d=<district> (from the opening card screen): open on that district, its area card showing.
    const dk = new URLSearchParams((window.location.hash.split('?')[1]) || '').get('d')
    const dist = dk ? DISTRICTS.find(d => d.name === dk) : null
    // #/map?s=<sub-area code>&d=<district> (card matched a sub-area): open on that sub-area with pins.
    const sk = new URLSearchParams((window.location.hash.split('?')[1]) || '').get('s')
    const sub = sk ? SUBAREAS.find(a => a.code === sk) : null
    const subParent = sub ? (dist ? dist.name : sub.district) : null
    if (start) {
      map.setView([start.lat, start.lng], start.z, { animate: false })
    } else if (near?.length) {
      map.fitBounds(L.latLngBounds(near), { animate: false, maxZoom: 15, paddingTopLeft: [16, isM ? TOP_PAD : 16], paddingBottomRight: [16, isM ? PEEK_REGION + 8 : 16] })
      if (near.length > 1 && map.getZoom() < SUB_ZOOM_MAX) map.setZoom(SUB_ZOOM_MAX, { animate: false })
    } else if (sub && subParent) {
      map.fitBounds(L.latLngBounds(sub.latlngs.flat(2)), { animate: false, paddingTopLeft: [16, isM ? TOP_PAD : 16], paddingBottomRight: [16, isM ? PEEK_PRO + 8 : 16] })
      if (map.getZoom() < SUB_ZOOM_MAX) map.setZoom(SUB_ZOOM_MAX, { animate: false })
      onFocus?.({ level: 'district', key: subParent })
    } else if (dist) {
      map.fitBounds(L.latLngBounds(dist.latlngs.flat(2)), { animate: false, paddingTopLeft: [16, isM ? TOP_PAD : 16], paddingBottomRight: [16, isM ? PEEK_PRO + 8 : 16] })
      if (map.getZoom() < DISTRICT_ZOOM_MAX + 0.25) map.setZoom(DISTRICT_ZOOM_MAX + 0.25, { animate: false })
      onFocus?.({ level: 'district', key: dist.name })
    } else {
      map.fitBounds(REGION_BOUNDS, { animate: false, paddingTopLeft: [8, isM ? TOP_PAD : 16], paddingBottomRight: [8, isM ? PEEK_REGION + 8 : 16] })
    }
    onMove(map.getBounds(), map.getZoom())
    window.__map = map
  }, [])
  return null
}

function SampleBadge({ p }) {
  const { t } = useLang()
  if (!isThinSample(p) || p.gross == null) return null
  const n = rentSampleN(p)
  return (
    <span className="mt-1 inline-flex items-center rounded-md bg-amber-50 px-1.5 py-0.5 text-[12px] font-medium text-amber-800 ring-1 ring-amber-200" data-testid="sample-badge">
      {t(`仅 ${n} 则出租广告 · 未排名`, n === 1 ? 'Only 1 rent ad · not ranked' : `Only ${n} rent ads · not ranked`)}
    </span>
  )
}

function ListingCard({ p, metric, rentMode, active, onHover, onClick, compact, pro }) {
  const { t, L: tl } = useLang()
  const { loan } = useLoanAssumptions()
  const grossY = yieldOf(p, rentMode, 'gross')
  const netY = yieldOf(p, rentMode, 'net')
  const noYield = yieldOf(p, rentMode, metric) == null
  const nRent = p.rent_estimate ? p.rent_estimate.n : p.ask_rent.count
  const priceTxt = p.price ? fmtRMk(p.price) : (p.tx?.price_median ? fmtRMk(p.tx.price_median) : '—')

  if (!pro) {
    const inst = p.price > 0 ? monthlyInstalment(p.price * loan.ltv / 100, loan.rate, loan.years) : null
    return (
      <a href={`#/property/${p.id}`} data-card={p.id}
        onMouseEnter={() => onHover(p.id)} onMouseLeave={() => onHover(null)} onClick={onClick}
        className={`group block min-w-0 rounded-2xl ${active ? 'ring-2 ring-slate-900' : ''}`}>
        {p.photo
          ? <ProjectPhoto p={p} className="aspect-[16/10] rounded-2xl" />
          : <ProjectPhoto p={p} className="h-10 rounded-xl" />}
        <div className="px-0.5 pt-2">
          <div className="flex items-start justify-between gap-2">
            <div className="truncate text-[15px] font-semibold leading-tight text-slate-900">{p.name}</div>
            <div className="shrink-0 text-[15px] font-bold leading-tight tabular-nums text-slate-900">{priceTxt}</div>
          </div>
          <div className="mt-0.5 flex items-baseline justify-between gap-2 text-[12px] text-slate-600">
            <span className="truncate">{tl({ zh: p.area_zh, en: p.area_en })} · {tl(TYPE_LABEL[p.type])}</span>
            {inst && <span className="shrink-0 tabular-nums">{t('月供', 'Instalment')} <b className="font-semibold text-slate-900">{fmtRM(inst)}</b></span>}
          </div>
          {!onMapOk(p) && <div className="text-[12px] text-slate-600">{t('位置待核实，未在地图显示', 'Location unverified, not shown on map')}</div>}
        </div>
      </a>
    )
  }

  if (noYield) {
    return (
      <a href={`#/property/${p.id}`} data-card={p.id}
        onMouseEnter={() => onHover(p.id)} onMouseLeave={() => onHover(null)} onClick={onClick}
        className={`block min-w-0 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 ${active ? 'ring-2 ring-slate-900' : ''}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="font-semibold text-[15px] text-slate-900 leading-tight truncate">{p.name}</div>
            <div className="text-[12px] text-slate-600 truncate mt-0.5">{tl({ zh: p.area_zh, en: p.area_en })} · {tl(TYPE_LABEL[p.type])} · {p.value_source?.type === 'iproperty_asking' ? t('叫价', 'Asking') : t('成交', 'Transacted')} {priceTxt}</div>
          </div>
        </div>
        <div className="text-[12px] text-slate-700 mt-1">{noYieldText(p, rentMode, t)}</div>
        {!onMapOk(p) && <div className="text-[12px] text-slate-600 mt-0.5">📍 {t('位置待核实，未在地图显示', 'Location unverified — not shown on map')}</div>}
      </a>
    )
  }

  if (compact) {
    return (
      <a href={`#/property/${p.id}`} data-card={p.id}
        onMouseEnter={() => onHover(p.id)} onMouseLeave={() => onHover(null)} onClick={onClick}
        className={`group flex gap-3 items-stretch min-w-0 rounded-2xl ${active ? 'ring-2 ring-slate-900' : ''}`}>
        {p.photo
          ? <ProjectPhoto p={p} compact className="w-[112px] h-[112px] shrink-0 rounded-xl" />
          : <ProjectPhoto p={p} compact strip className="w-1.5 self-stretch rounded-full" />}
        <div className="min-w-0 flex-1 py-0.5 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="font-semibold text-[15px] text-slate-900 leading-tight line-clamp-2">{p.name}</div>
              <div className="shrink-0 font-bold text-[15px] tabular-nums" style={{ color: bandColor(grossY) }}>{pct(grossY)}</div>
            </div>
            <div className="text-[12px] text-slate-600 truncate mt-0.5">{tl({ zh: p.area_zh, en: p.area_en })} · {tl(TYPE_LABEL[p.type])}</div>
            <SampleBadge p={p} />
          </div>
          <div>
            <div className="text-[12px] text-slate-700 truncate">{p.value_source?.type !== 'iproperty_asking' && <>{t('成交 ', '')}{p.psf ? t(`每平方尺 RM${Number(p.psf).toLocaleString('en-MY')}`, `RM${Number(p.psf).toLocaleString('en-MY')} psf`) : priceTxt} · </>}{p.rent ? `${t('租', 'rent')} ${fmtRM(p.rent)}${t('/月', '/mo')}` : ''}</div>
            <div className="mt-0.5 text-[12px] font-semibold" style={{ color: bandColor(netY) }}>{pct(netY)} <span className="font-normal text-slate-600">{t('净回报', 'Net yield')}</span></div>
          </div>
        </div>
      </a>
    )
  }

  return (
    <a href={`#/property/${p.id}`} data-card={p.id}
      onMouseEnter={() => onHover(p.id)} onMouseLeave={() => onHover(null)} onClick={onClick}
      className={`group block min-w-0 rounded-2xl ${active ? 'ring-2 ring-slate-900' : ''}`}>
      {p.photo
        ? <ProjectPhoto p={p} className="aspect-[16/10] rounded-2xl" />
        : <ProjectPhoto p={p} className="h-10 rounded-xl" />}
      <div className="pt-2 px-0.5">
        <div className="flex items-start justify-between gap-2">
          <div className="font-semibold text-[15px] text-slate-900 leading-tight truncate">{p.name}</div>
          <div className="shrink-0 font-bold text-sm tabular-nums" style={{ color: bandColor(grossY) }}>{pct(grossY)}</div>
        </div>
        <div className="text-[12px] text-slate-600 truncate">{tl({ zh: p.area_zh, en: p.area_en })} · {tl(TYPE_LABEL[p.type])} · {p.tenure === 'Freehold' ? t('永久地契', 'Freehold') : t('租赁地契', 'Leasehold')}</div>
        <SampleBadge p={p} />
        <div className="text-[12px] text-slate-600 truncate">
          {p.value_source?.type === 'iproperty_asking' ? `${rentAdLabel(nRent, t)} / ${saleLabel(p.tx.count, t)}` : t(`成交每平方尺 RM${p.psf ? Number(p.psf).toLocaleString('en-MY') : '—'} · ${rentAdLabel(nRent, t)} / ${saleLabel(p.tx.count, t)}`, `Transacted RM${p.psf ? Number(p.psf).toLocaleString('en-MY') : '—'} psf · ${rentAdLabel(nRent, t)} / ${saleLabel(p.tx.count, t)}`)}
        </div>
        <div className="text-[14px] text-slate-900 mt-0.5"><b>{priceTxt}</b><span className="text-[12px] text-slate-600">{p.size ? t(` 按 ${Number(p.size).toLocaleString('en-MY')} sqft 估值`, ` value at ${Number(p.size).toLocaleString('en-MY')} sqft`) : t(' 典型单位', ' typical unit')}</span> · {t('租', 'Rent')} <b>{p.rent ? fmtRM(p.rent) : '—'}</b>{t('/月', '/mo')}{p.rent_method === 'area_comps' && <span className="text-[12px] text-amber-800"> · {t('区域估算', 'area est.')}</span>}</div>
        {!onMapOk(p) && <div className="text-[12px] text-slate-600">📍 {t('位置待核实，未在地图显示', 'Location unverified — not shown on map')}</div>}
        <div className="mt-1 text-[12px] font-semibold" style={{ color: bandColor(netY) }}>{pct(netY)} <span className="font-normal text-slate-600">{t('净回报', 'Net yield')}</span></div>
      </div>
    </a>
  )
}

function PeekCard({ p, metric, rentMode, onClose, onLoan, pro = false }) {
  const { t, L: tl } = useLang()
  const { loan } = useLoanAssumptions()
  const noYield = yieldOf(p, rentMode, metric) == null
  const v = noYield ? null : cashOf(p, loan)
  const tr = trustOf(p)
  const price = yieldBasis(p).price
  const own = ownerMonthly(cashOf(p, loan))
  const inst = price > 0 ? monthlyInstalment(price * loan.ltv / 100, loan.rate, loan.years) : null
  return (
    <div className="relative bg-white rounded-2xl shadow-[0_8px_28px_rgba(15,23,42,.28)] overflow-hidden" data-testid="peek-card">
      <button onClick={onClose} aria-label={t('关闭', 'Close')} className="absolute top-2 right-2 z-10 w-9 h-9 rounded-full bg-white/95 shadow text-slate-700 text-sm">✕</button>
      <a href={`#/property/${p.id}`} className="flex w-full">
        {p.photo
          ? <ProjectPhoto p={p} compact className="w-[34%] shrink-0 min-h-[128px]" />
          : <ProjectPhoto p={p} compact strip className="w-1.5 self-stretch" />}
        <div className="p-3 min-w-0 flex-1">
          <div className="font-semibold text-slate-900 text-[15px] leading-tight pr-7 truncate">{p.name}</div>
          {pro && <div className="text-[12px] text-slate-500 truncate">{tl({ zh: p.area_zh, en: p.area_en })} · {tl(TYPE_LABEL[p.type])}</div>}
          {!pro && (inst > 0 ? (
            <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1.5 tabular-nums">
              <div><div className="text-[12px] text-slate-600">{p.value_source?.type === 'iproperty_asking' ? t('叫价', 'Asking price') : t('二手价', 'Resale price')}</div><div className="text-[16px] font-semibold text-slate-900">{fmtRMk(price)}</div></div>
              <div><div className="text-[12px] text-slate-600">{t('月供', 'Instalment')}</div><div className="text-[16px] font-semibold text-slate-900" data-testid="peek-inst">{fmtRM(inst)}</div></div>
              {own && <div className="col-span-2 text-[12px] text-slate-600" data-testid="peek-own">{t('自住每月支出', 'Monthly cost to own')} <b className="font-semibold text-slate-900">{fmtRM(own.total)}</b></div>}
            </div>
          ) : <div className="mt-2 text-[13px] text-slate-600">{t('没有价格资料', 'No price on record')}</div>)}
          {pro && (noYield || !v ? (
            <div className="text-[13px] text-slate-600 mt-2">{noYieldText(p, rentMode, t)}</div>
          ) : (
            <>
              <div className={`mt-1 text-[24px] font-bold tabular-nums leading-tight ${v.cash >= 0 ? 'text-[#176b45]' : 'text-[#9f1239]'}`} data-testid="peek-cash">{cashText(v.cash)}<span className="text-[13px] font-semibold">{t('/月', '/mo')}</span></div>
              {pro && <div className="text-[12px] text-slate-500">{t(`出租后每月 · 贷款 ${loan.ltv}%`, `Each month if let · ${loan.ltv}% loan`)}</div>}
              <div className="mt-1 inline-flex items-center gap-1.5 text-[13px] text-slate-700" data-testid="peek-trust">
                <i className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: TRUST[tr.level].dot }} />{t(TRUST[tr.level].zh, TRUST[tr.level].en)}
              </div>
              {pro && (
                <div className="mt-1 text-[12px] text-slate-600 truncate" data-testid="peek-pro">
                  {t('毛', 'Gross')} <b style={{ color: bandColor(p.gross) }}>{pct(p.gross)}</b> · {t('净', 'Net')} <b>{pct(p.net)}</b>{p.psf ? t(` · 每平方尺 RM${Number(p.psf).toLocaleString('en-MY')}`, ` · RM${Number(p.psf).toLocaleString('en-MY')} psf`) : ''}
                  <div className="truncate">{t(`${tr.nRent} 则出租广告 · ${tr.nTx} 宗成交`, `${tr.nRent} rent ads · ${tr.nTx} sales`)}</div>
                </div>
              )}
            </>
          ))}
          <div className="text-[13px] font-semibold text-blue-700 mt-1">{pro ? t('查看详情 →', 'View details →') : t('看这个楼盘 →', 'Open →')}</div>
        </div>
      </a>
      <button type="button" onClick={onLoan} data-testid="peek-loan" className="flex min-h-11 w-full items-center justify-between border-t border-slate-100 px-3.5 text-[13px] text-slate-700"><span>{t(`按贷款 ${loan.ltv}%、${loan.rate}%、${loan.years} 年算`, `At ${loan.ltv}% loan, ${loan.rate}%, ${loan.years} years`)}</span><span className="font-semibold text-blue-700">{t('改', 'Edit')}</span></button>
    </div>
  )
}

/** Trulia "What locals say"-style rows: icon, big % pill, plain label, bar. */
function AreaRows({ st, loan }) {
  const { t } = useLang()
  if (!st.n) return <p className="text-[13px] text-slate-500 mb-4" data-testid="area-stats-empty">{t('这里还没有租金数据。', 'No rent data here yet.')}</p>
  const rows = [
    { k: 'earn', v: st.earnShare, color: '#176b45', icon: 'coin', zh: '每月能赚钱的楼盘', en: 'Projects that earn each month' },
    { k: 'ge5', v: st.ge5Share, color: '#15803d', icon: 'up', zh: '回报 5% 以上的楼盘', en: 'Projects yielding 5% or more' },
    { k: 'avg', v: st.avg / 100, txt: `${st.avg.toFixed(1)}%`, bar: Math.min(1, st.avg / 8), color: yieldBand(st.avg).color, icon: 'pct', zh: '平均回报（一年租金 ÷ 房价）', en: 'Average yield (a year of rent ÷ price)' },
    { k: 'trust', v: st.trustShare, color: TRUST[st.level].dot, icon: 'dot', zh: '数据够多的楼盘', en: 'Projects with enough data' },
  ]
  const Icon = ({ k }) => (
    <span className="shrink-0 w-9 h-9 rounded-full bg-slate-100 grid place-items-center text-slate-700">
      {k === 'coin' && <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5v9M9.5 10h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4" /></svg>}
      {k === 'up' && <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m4 16 5-5 4 3 7-7" /><path d="M15 7h5v5" /></svg>}
      {k === 'pct' && <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M5 19 19 5" /><circle cx="7" cy="7" r="2.5" /><circle cx="17" cy="17" r="2.5" /></svg>}
      {k === 'dot' && <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M5 20V10M10 20V4M15 20v-7M20 20v-4" /></svg>}
    </span>
  )
  return (
    <section className="mb-4" data-testid="area-stats">
      <h3 className="text-[15px] font-semibold text-slate-900">{t('这一区的数字', 'This area in numbers')}</h3>
      <div className="mt-1 divide-y divide-slate-100">
        {rows.map(r => (
          <div key={r.k} className="flex items-center gap-3 py-2.5" data-testid={`area-row-${r.k}`}>
            <Icon k={r.icon} />
            <span className="shrink-0 min-w-[62px] h-8 px-2.5 rounded-full grid place-items-center text-white text-[15px] font-bold tabular-nums" style={{ background: r.color }}>{r.txt || pct0(r.v)}</span>
            <div className="min-w-0 flex-1">
              <div className="text-[14px] text-slate-800 leading-tight">{t(r.zh, r.en)}</div>
              <div className="mt-1.5 h-1.5 rounded-full bg-slate-100 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${Math.round((r.bar ?? r.v) * 100)}%`, background: r.color }} /></div>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-1 text-[12px] text-slate-500">{t(`按贷款 ${loan.ltv}%、利率 ${loan.rate}%、${loan.years} 年算。只算有租金数据的 ${st.n} 个楼盘，另 ${st.total - st.n} 个没算。“数据够多”= 至少 4 则出租广告和 5 宗成交。`, `At ${loan.ltv}% loan, ${loan.rate}% rate, ${loan.years} years. Only the ${st.n} projects with rent data count; ${st.total - st.n} others don't. "Enough data" = at least 4 rent ads and 5 sales.`)}</p>
    </section>
  )
}

function BottomSheet({ head, children, snap, setSnap, peekH, locked = false }) {
  const ref = useRef(null)
  const drag = useRef(null)
  const vh = () => (window.visualViewport?.height || window.innerHeight || 800)
  const [H, setH] = useState(vh)
  useEffect(() => { const f = () => setH(vh()); f(); window.addEventListener('resize', f); window.visualViewport?.addEventListener('resize', f); return () => { window.removeEventListener('resize', f); window.visualViewport?.removeEventListener('resize', f) } }, [])
  const pos = { peek: H - peekH, half: Math.round(H * 0.4), full: 112 }
  const [dy, setDy] = useState(null)
  const y = dy ?? pos[snap]
  const start = e => { drag.current = { y0: e.clientY, base: pos[snap], moved: false }; e.currentTarget.setPointerCapture?.(e.pointerId) }
  const move = e => { if (!drag.current) return; const d = e.clientY - drag.current.y0; if (Math.abs(d) > 4) drag.current.moved = true; setDy(Math.max(pos.full, Math.min(pos.peek, drag.current.base + d))) }
  const end = () => {
    if (!drag.current) return
    const cur = dy ?? pos[snap]
    if (!drag.current.moved) setSnap(snap === 'peek' ? 'half' : snap === 'half' ? 'full' : 'peek')
    else setSnap(Object.entries(pos).sort((a, b) => Math.abs(a[1] - cur) - Math.abs(b[1] - cur))[0][0])
    drag.current = null; setDy(null)
  }
  return (
    <div ref={ref} data-map-obstacle data-testid="sheet" data-snap={snap}
      className="md:hidden fixed left-0 right-0 z-[1050] overflow-x-hidden bg-white rounded-t-3xl shadow-[0_-6px_24px_rgba(15,23,42,.18)] flex flex-col"
      style={{ top: y, bottom: 0, transition: dy == null ? 'top .28s cubic-bezier(.2,.8,.2,1)' : 'none' }}>
      {locked ? <div className="h-7" /> : <div className="pt-2 pb-2 touch-none cursor-grab select-none" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} data-testid="sheet-handle">
        <div className="mx-auto w-10 h-1.5 rounded-full bg-slate-300" />
      </div>}
      <div className="px-4 pb-3">{head}</div>
      <div className={`flex-1 min-h-0 px-4 pb-6 ${snap === 'peek' ? 'overflow-hidden' : 'overflow-y-auto'}`}>{children}</div>
    </div>
  )
}

export default function MapPage() {
  const [q, setQ] = useKept('map-q', () => query().get('q') || '')
  const [searching, setSearching] = useState(() => Boolean(query().get('q'))) // phone: results list open under the search box
  const [minYield, setMinYield] = useKept('map-yield', 0)
  const [types, setTypes] = useKept('map-types', [])
  const [tenure, setTenure] = useKept('map-tenure', 'all')
  const [price, setPrice] = useKept('map-price', 'all')
  const [sortPick, setSort] = useKept('map-sort', 'yd')
  const [metric, setMetric] = useState('gross')
  const rentMode = 'long' // STR UI parked; user asked not to launch short-term yield
  const [heat, setHeat] = useState(false)
  const [inView, setInView] = useState(true)
  const [bounds, setBounds] = useState(null)
  const [hover, setHover] = useState(null)
  const [selected, setSelected] = useKept('map-selected', null)
  const [selectedCand, setSelectedCand] = useKept('map-launch', () => catalogBySlug(query().get('id'))?.id || null)
  const [showCand, setShowCand] = useKept('map-launches', () => query().get('launches') === '1')
  const [layersOpen, setLayersOpen] = useState(false)
  const [basemap, setBasemap] = useState('map')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [snap, setSnap] = useKept('map-snap', () => (query().get('launches') === '1' ? 'half' : 'peek'))
  // Where the map was when the visitor left; only set when they come back with Back.
  const [view, setView] = useKept('map-view', null)
  const [start] = useState(() => view || (() => { const p = catalogById(selectedCand); return hasLocation(p) ? { lat: p.lat, lng: p.lng, z: 15 } : null })())
  // Region filter for the list (set by tapping a district / sub-area; cleared by zooming back out to the whole-region view).
  const [region, setRegion] = useKept('map-region', null)
  const [zoom, setZoom] = useState(null)
  const [loanOpen, setLoanOpen] = useState(false)
  const { pro } = useMode()
  const sort = pro && sortPick === 'tx' ? 'yd' : !pro && (sortPick === 'yd' || sortPick === 'ya') ? 'tx' : sortPick
  const sorts = SORTS.filter(s => pro ? s.id !== 'tx' : s.id !== 'yd' && s.id !== 'ya')
  useEffect(() => { if (!pro && !showCand) setSnap('peek') }, [pro])
  const { loan } = useLoanAssumptions()
  const mapRef = useRef(null)
  const onRegionLevel = useCallback(level => { if (level === 'district') setRegion(null) }, [])
  const clearRegion = useCallback(() => {
    setRegion(null)
    // Immediately list the whole region, then fly the map to match (default view ~zoom 8.75).
    setBounds(L.latLngBounds(REGION_BOUNDS))
    const map = mapRef.current
    if (!map?.fitBounds) return
    const isM = map.getContainer().clientWidth < 768
    map.fitBounds(REGION_BOUNDS, { animate: true, paddingTopLeft: [8, isM ? TOP_PAD : 16], paddingBottomRight: [8, isM ? PEEK_REGION + 8 : 16] })
  }, [])
  const { t, L: tl } = useLang()
  const clusterRef = useRef(null)
  const markerRefs = useRef({})
  const isMobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches

  const filtered = useMemo(() => {
    const pr = PRICE_RANGES.find(x => x.id === price)
    const s = q.trim().toLowerCase()
    const list = ALL.filter(p => {
      const y = yieldOf(p, rentMode, metric)
      if (pro && minYield > 0 && (y == null || y < minYield)) return false
      if (types.length && !types.includes(p.type)) return false
      if (tenure !== 'all' && p.tenure !== tenure) return false
      if (price !== 'all' && (p.price == null || p.price < pr.min || p.price >= pr.max)) return false
      if (s && !(p.name.toLowerCase().includes(s) || p.area_en.toLowerCase().includes(s) || p.area_zh.includes(s))) return false
      return true
    })
    // Missing values always sort last, whichever direction (a -1 stand-in put no-yield rows first in "low → high").
    const by = (f, dir) => (a, b) => {
      const x = f(a), y = f(b)
      if (x == null && y == null) return 0
      if (x == null) return 1
      if (y == null) return -1
      return dir * (x - y)
    }
    const yv = p => yieldOf(p, rentMode, metric)
    const cmp = { tx: by(p => (p.value_source?.type === 'iproperty_asking' ? null : p.tx?.count || null), -1), yd: by(yv, -1), ya: by(yv, 1), pa: by(p => p.price, 1), psf: by(p => p.psf, 1) }[sort]
    return list.sort(cmp)
  }, [q, minYield, types, tenure, price, sort, metric, rentMode, pro])

  // A selected region replaces the "in map view" restriction, so panning inside it keeps the same list.
  const listed = useMemo(() => (region ? filtered.filter(p => inRegion(p, region)) : inView && bounds ? filtered.filter(p => onMapOk(p) && bounds.contains([p.lat, p.lng])) : filtered), [filtered, inView, bounds, region])
  const withY = listed.filter(p => yieldOf(p, rentMode, metric) != null)
  const noY = listed.filter(p => yieldOf(p, rentMode, metric) == null)
  // Yield rankings only use projects with enough rent ads; thin ones are listed after, flagged.
  const ranked = withY.filter(p => !isThinSample(p))
  const thinY = withY.filter(p => isThinSample(p))
  const avg = withY.length ? withY.reduce((s, p) => s + yieldOf(p, rentMode, metric), 0) / withY.length : 0
  const sel = selected ? ALL.find(p => p.id === selected) : null
  // Area summary uses every project on the map in the region (or view), whatever the list filters are.
  const areaBase = useMemo(() => ALL.filter(p => onMapOk(p) && (region ? inRegion(p, region) : bounds ? bounds.contains([p.lat, p.lng]) : true)), [region, bounds])
  const st = useMemo(() => areaStats(areaBase, loan), [areaBase, loan])
  const med = useMemo(() => medianPrice(areaBase), [areaBase])
  const peekH = showCand ? 112 : pro ? PEEK_PRO : PEEK_REGION
  const mapLaunches = useMemo(() => {
    return CATALOG_LAUNCHES.filter(p => matchesQuery(p, q))
      .sort((a, b) => Number(hasLocation(b)) - Number(hasLocation(a)) || (a.price_min ?? 1e12) - (b.price_min ?? 1e12))
  }, [q])
  const toggleLaunches = () => {
    setShowCand(!showCand)
    setSelected(null); setSelectedCand(null)
    setSnap(showCand ? 'peek' : 'half')
  }
  const closeLaunches = () => { setShowCand(false); setSelectedCand(null); setSnap('peek') }
  const selectMapLaunch = p => {
    setSelected(null); setSelectedCand(p.id); setSnap('half')
    if (hasLocation(p) && mapRef.current) mapRef.current.setView([p.lat, p.lng], Math.max(mapRef.current.getZoom(), 13), { animate: false })
  }
  const [nearPts] = useState(() => (query().get('q') ? filtered.filter(onMapOk).map(p => [p.lat, p.lng]) : []))
  const resultsOpen = isMobile && searching && q.trim().length > 0
  const pickResult = (kind, p) => {
    const located = p.lat != null && p.lng != null
    if (!located) {
      window.location.hash = kind === 'launch' ? projectHref(p) : `#/property/${p.id}`
      return
    }
    setSearching(false); setQ(p.name); setRegion(null)
    if (kind === 'launch') { setShowCand(true); selectMapLaunch(p); return }
    // A filter chip set earlier must not hide the project someone just picked.
    setMinYield(0); setTypes([]); setTenure('all'); setPrice('all')
    setShowCand(false); setSelectedCand(null); setSnap('peek'); setSelected(p.id)
    mapRef.current?.setView([p.lat, p.lng], Math.max(mapRef.current.getZoom(), 15), { animate: false })
  }
  const launchHead = <MapLaunchHead items={mapLaunches} query={q.trim()} onClose={closeLaunches} />
  const skipFit = useRef(Boolean(start))
  // Put the launch pins in the part of the map that remains visible above the list.
  useEffect(() => {
    // A launch picked from search opens this layer already centred on itself.
    if (!showCand || selectedCand) return
    if (skipFit.current) { skipFit.current = false; return }
    const timer = setTimeout(() => {
      const m = mapRef.current
      if (!m?.getContainer()) return
      const pts = CATALOG_LAUNCHES.filter(hasLocation).map(p => [p.lat, p.lng])
      if (!pts.length) return
      const h = m.getContainer().clientHeight
      m.fitBounds(L.latLngBounds(pts), {
        animate: false,
        paddingTopLeft: [20, isMobile ? 112 : 30],
        paddingBottomRight: [20, isMobile ? Math.max(24, h - Math.round(window.innerHeight * 0.4) + 12) : 30],
      })
    }, 150)
    return () => clearTimeout(timer)
  }, [showCand, isMobile])

  const regionTitle = region ? tl(regionName(region)) : (zoom != null && zoom < DISTRICT_ZOOM_MAX ? t('吉隆坡和雪兰莪', 'KL & Selangor') : t('地图范围内', 'In this map view'))
  const activeId = hover || selected
  const groupNoYield = pro && (sort === 'yd' || sort === 'ya')

  const toggleType = typ => setTypes(ts => (ts.includes(typ) ? ts.filter(x => x !== typ) : [...ts, typ]))
  const reset = () => { setQ(''); setMinYield(0); setTypes([]); setTenure('all'); setPrice('all') }
  const nFilters = (pro && minYield > 0) + (types.length > 0) + (tenure !== 'all') + (price !== 'all')
  const onMove = useCallback((b, z) => { setBounds(b); if (z != null) setZoom(z); const c = b.getCenter(); setView({ lat: c.lat, lng: c.lng, z }) }, [setView])
  useEffect(() => {
    for (const p of ALL) { const m = markerRefs.current[p.id]; if (m) m.options.yieldVal = yieldOf(p, rentMode, metric) ?? undefined }
    clusterRef.current?.refreshClusters()
  }, [metric, rentMode, filtered])
  const chip = (on, tight) => `shrink-0 whitespace-nowrap ${tight ? 'px-3' : 'px-3.5'} py-1.5 rounded-full text-[13px] border transition ${on ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-300 text-slate-700 hover:border-slate-900'}`

  const chips = (
    <>
      <button className={chip(nFilters > 0) + ' inline-flex items-center gap-1.5'} onClick={() => setFiltersOpen(true)} data-testid="filters-btn">
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M2 4h12M4 8h8M6 12h4" /></svg>{t('筛选', 'Filter')}{nFilters ? ` ${nFilters}` : ''}
      </button>
      {[[4, '≥4%'], [5, '≥5%'], [6, '≥6%']].map(([v, l]) => (
        <button key={v} className={chip(minYield === v, true)} onClick={() => setMinYield(m => (m === v ? 0 : v))}>{t('回报', 'Yield')}{l}</button>
      ))}
      {Object.entries(TYPE_LABEL).map(([k, v]) => (
        <button key={k} className={chip(types.includes(k)) + (k === 'Landed' ? ' inline-flex items-center gap-1' : '')} onClick={() => toggleType(k)}>{k === 'Landed' && <HouseGlyph color="currentColor" />}{tl(v)}</button>
      ))}
      <button className={chip(tenure === 'Freehold')} onClick={() => setTenure(tn => (tn === 'Freehold' ? 'all' : 'Freehold'))}>{t('永久地契', 'Freehold')}</button>
    </>
  )

  const searchBar = (
    <div className="flex items-center gap-2 rounded-full bg-white border border-slate-200 shadow-[0_3px_12px_rgba(15,23,42,.12)] pl-4 pr-1.5 py-1.5 w-full">
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#0f172a" strokeWidth="2"><circle cx="7" cy="7" r="5" /><path d="m11 11 3.5 3.5" /></svg>
      <input value={q} onChange={e => { setQ(e.target.value); setSearching(true) }} onFocus={() => setSearching(true)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} enterKeyHint="search" autoComplete="off" autoCorrect="off" placeholder={t('搜索楼盘或地区', 'Search')} aria-label={t('搜索楼盘或地区', 'Search project or area')} className="flex-1 min-w-0 bg-transparent text-[16px] md:text-sm outline-none py-1" data-testid="search" />
      {q && <button type="button" onClick={() => { setQ(''); setSearching(false) }} aria-label={t('清除搜索', 'Clear search')} data-testid="search-clear" className="shrink-0 w-8 h-8 rounded-full text-slate-500 hover:bg-slate-100">✕</button>}
    </div>
  )

  const renderCards = (items, compact) => items.map(p => (
    <ListingCard key={p.id} p={p} metric={metric} rentMode={rentMode} active={hover === p.id} onHover={setHover} onClick={() => {}} compact={compact} pro={pro} />
  ))

  const listBody = (compact) => (
    <>
      <div className={compact ? 'grid grid-cols-1 gap-3' : 'grid grid-cols-1 min-[480px]:grid-cols-2 gap-x-5 gap-y-6 items-start'} data-testid="property-list">
        {renderCards(groupNoYield ? ranked : listed, compact)}
        {!listed.length && <div className="col-span-full py-10 text-center text-sm text-slate-600">{t('没有符合条件的楼盘，试试移动地图或放宽筛选。', 'No matching projects — try moving the map or loosening filters.')}</div>}
      </div>
      {groupNoYield && thinY.length > 0 && (
        <div className="mt-6" data-testid="thin-sample-group">
          <h3 className="text-[13px] font-semibold text-slate-700">{t(`另 ${thinY.length} 个楼盘出租广告少于 ${RANK_MIN_SAMPLES} 则，不参与排名`, `${thinY.length} more projects have fewer than ${RANK_MIN_SAMPLES} rent ads and are not ranked`)}</h3>
          <p className="text-[12px] text-slate-500 mb-2">{t('一两则叫租就能把回报拉高或拉低好几个百分点，只供参考。', 'One or two asking rents can move a yield by several points. Shown for reference only.')}</p>
          <div className={compact ? 'grid grid-cols-1 gap-3' : 'grid grid-cols-1 min-[480px]:grid-cols-2 gap-x-5 gap-y-6 items-start'}>{renderCards(thinY, compact)}</div>
        </div>
      )}
      {groupNoYield && noY.length > 0 && (
        <div className="mt-6" data-testid="no-rent-group">
          <h3 className="text-[13px] font-semibold text-slate-700 mb-2">{t(`另 ${noY.length} 个楼盘暂无租金数据`, `${noY.length} more projects have no rent data`)}</h3>
          <div className="grid grid-cols-1 gap-2">{renderCards(noY, compact)}</div>
        </div>
      )}
    </>
  )

  const metricLabel = metric === 'gross' ? t('毛回报', 'Gross yield') : t('净回报', 'Net yield')

  const mapControls = (
    <>
      <button type="button" data-testid="toggle-candidates" data-map-obstacle="true" onClick={toggleLaunches}
        className={`absolute z-[650] left-3 top-[74px] md:top-auto md:bottom-4 md:left-4 rounded-full px-3 h-9 text-[12px] font-semibold shadow-md border transition ${showCand ? 'bg-violet-600 text-white border-violet-700' : 'bg-white/95 text-slate-800 border-slate-200 hover:bg-slate-50'}`}>
        {showCand ? t('收起新盘', 'Hide launches') : t(`看 ${N_MAPPED} 个新盘`, `Show ${N_MAPPED} launches`)}
      </button>
      <div className={`hidden absolute top-3 left-1/2 ${showCand ? '' : 'md:block'} -translate-x-1/2 z-[650]`}>
        <div className="flex items-center gap-2 bg-white rounded-full shadow-[0_3px_12px_rgba(15,23,42,.18)] px-3.5 py-2 text-[13px] font-medium text-slate-800 whitespace-nowrap">
          <Switch on={inView} onChange={setInView} testid="inview-switch-desktop" />
          {t('只列地图范围内的', 'List only what the map shows')}
        </div>
      </div>
      <div className="absolute right-3 top-3 max-md:top-[60px] z-[660] flex flex-col items-end gap-2">
        <div className={`relative ${pro ? '' : 'hidden'}`}>
          <button data-map-obstacle onClick={() => setLayersOpen(o => !o)} data-testid="layers-btn" aria-expanded={layersOpen}
            aria-label={t('图层', 'Layers')} className={`flex items-center gap-1.5 rounded-full shadow-[0_3px_12px_rgba(15,23,42,.18)] max-md:w-9 max-md:justify-center px-2.5 sm:px-3 h-9 text-[12px] font-semibold max-w-[200px] ${layersOpen ? 'bg-slate-900 text-white' : 'bg-white text-slate-800'}`}>
            <svg width="16" height="16" className="shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 13 9 5 9-5" /></svg>
            <span className="truncate max-md:hidden">{t('图层：', 'Layers: ')}{metricLabel}</span>
          </button>
          {layersOpen && (
            <div data-map-obstacle className="absolute right-0 top-11 w-[236px] bg-white rounded-2xl shadow-[0_10px_30px_rgba(15,23,42,.25)] p-3 space-y-3 text-[13px]" data-testid="layers-panel">
              {[[t('底图', 'Base map'), 'basemap-toggle', [['map', t('地图', 'Map')], ['sat', t('卫星', 'Satellite')]], basemap, setBasemap],
                [t('回报率', 'Yield shown'), 'metric-toggle', [['gross', t('毛回报', 'Gross yield')], ['net', t('净回报', 'Net yield')]], metric, setMetric]].map(([title, tid, opts, val, set]) => (
                <div key={tid}>
                  <div className="text-[12px] text-slate-600 mb-1">{title}</div>
                  <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1" data-testid={tid}>
                    {opts.map(([k, l]) => <button key={k} onClick={() => set(k)} className={`rounded-lg py-1.5 ${val === k ? 'bg-white shadow text-slate-900 font-semibold' : 'text-slate-600'}`}>{l}</button>)}
                  </div>
                </div>
              ))}
              <div className="flex items-center justify-between gap-2" data-testid="heat-toggle">
                <span>{t('区域平均回报圈', 'Area average circles')}</span>
                <Switch on={heat} onChange={setHeat} testid="heat-switch" />
              </div>
              <div className="flex items-center justify-between gap-2" data-testid="search-as-move">
                <span>{t('只列地图范围内的', 'List only what the map shows')}</span>
                <Switch on={inView} onChange={setInView} testid="inview-switch" />
              </div>
            </div>
          )}
        </div>
        <div className="hidden md:flex flex-col bg-white rounded-xl shadow-[0_3px_12px_rgba(15,23,42,.18)] overflow-hidden">
          <button className="w-9 h-9 text-lg hover:bg-slate-100" onClick={() => mapRef.current?.zoomIn()} aria-label="zoom in">+</button>
          <button className="w-9 h-9 text-lg hover:bg-slate-100 border-t border-slate-100" onClick={() => mapRef.current?.zoomOut()} aria-label="zoom out">−</button>
        </div>
      </div>
      <div data-map-obstacle className="absolute left-3 bottom-3 max-md:bottom-auto max-md:top-[118px] z-[640] bg-white/95 rounded-full md:rounded-xl shadow px-3 md:px-2.5 py-1.5 max-md:h-9 flex flex-wrap items-center gap-x-2.5 md:gap-x-2 gap-y-1 text-[12px] text-slate-700 md:text-slate-600 max-w-[calc(100%-1.5rem)] max-md:max-w-[calc(100%-4.5rem)] max-md:flex-nowrap" data-testid="legend" hidden={!pro || showCand || zoom == null || zoom < SUB_ZOOM_MAX}>
        {BANDS.map(b => <span key={b.key} className="flex items-center gap-1"><i className="w-2 h-2 rounded-full inline-block" style={{ background: b.color }} />{b.label}</span>)}
        <span className="max-md:hidden flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-full inline-block bg-white border-2 border-slate-500" />{t('暂无回报', 'No yield')}</span>
        <span className="max-md:hidden flex items-center gap-1" data-testid="legend-landed"><HouseGlyph />{t('有地', 'Landed')}</span>
        <span className="hidden md:inline border-l border-slate-200 pl-2 font-semibold text-slate-700">{metricLabel}</span>
      </div>
    </>
  )

  const map = (
    <MapContainer ref={mapRef} center={REGIONS.kv.center} zoom={11.75} zoomSnap={0.25} zoomDelta={0.5} maxZoom={19} minZoom={5} className="absolute inset-0" zoomControl={false} attributionControl>
      <Basemap kind={basemap} />
      <CollisionResolver />
      <MapEvents onMove={onMove} onFocus={setRegion} start={start} near={nearPts} onClick={() => { setSelected(null); setLayersOpen(false); setSearching(false) }} />
      {heat && AREAS.map(a => {
        const st = realAreaStats(a.id, rentMode); const v = metric === 'gross' ? st.gross : st.net
        if (v == null) return null
        return (
          <Circle key={a.id} center={a.c} radius={2200} pathOptions={{ color: yieldBand(v).color, fillColor: yieldBand(v).color, fillOpacity: 0.2, weight: 1 }}>
            <Tooltip direction="center">{tl(a)}: {t(`${st.count} 个楼盘均值`, `avg of ${st.count} projects`)} {v.toFixed(2)}%</Tooltip>
          </Circle>
        )
      })}
      {basemap === 'map' && <KlHaloLabel enabled />}
      <DistrictLayer prices={!showCand} onSelect={r => { setRegion(r); setSelected(null); setSnap('peek') }} onLevel={onRegionLevel} selected={region} padT={TOP_PAD} padB={peekH + 8} />
      <ClusterGroup key={pro ? 'pro' : 'simple'} ref={clusterRef}>
        {filtered.filter(onMapOk).map(p => (
          <Marker key={p.id} position={[p.lat, p.lng]} icon={pillIcon(p, yieldOf(p, rentMode, metric), activeId === p.id, pro)}
            showPrice={!pro} priceVal={p.price}
            yieldVal={yieldOf(p, rentMode, metric) ?? undefined}
            zIndexOffset={activeId === p.id ? 2000 : Math.round((yieldOf(p, rentMode, metric) ?? 0) * 10)}
            ref={el => { if (el) markerRefs.current[p.id] = el }}
            eventHandlers={{
              click: e => { L.DomEvent.stopPropagation(e); setSelected(p.id); setSelectedCand(null); setSnap('peek') },
              mouseover: () => setHover(p.id), mouseout: () => setHover(null),
            }} />
        ))}
      </ClusterGroup>
      {showCand && <CandidateMarkers items={mapLaunches.filter(hasLocation)} selectedId={selectedCand} onSelect={id => { setSelected(null); setSelectedCand(id); setSnap('half') }} />}
    </MapContainer>
  )

  const countLabel = showCand
    ? t(CATALOG_LAUNCHES.length + ' 个新盘', CATALOG_LAUNCHES.length + ' new launches')
    : inView
    ? t(`地图内 ${listed.length} / 共 ${REAL.length}`, `${listed.length} in map / ${REAL.length} total`)
    : t(`${listed.length} / 共 ${REAL.length} 个楼盘`, `${listed.length} / ${REAL.length} projects`)

  return (
    <div className="h-full flex flex-col bg-white" style={{ '--peek-h': `${(sel || selectedCand) ? PEEK_REGION : peekH}px` }}>
      <AppNav active="map" className="md:hidden shrink-0" />
      <header className="hidden md:flex h-[72px] shrink-0 items-center gap-2 lg:gap-4 px-6 border-b border-slate-200 bg-white z-[1100] relative">
        <Logo />
        <NavTabs active="map" className="shrink-0" />
        <div className="flex-1 min-w-0 max-w-[560px] mx-auto">{searchBar}</div>
        <div className="hidden xl:block text-[12px] text-slate-600 text-right leading-tight">{countLabel}<br />{t('更新', 'Updated')} {REAL_META.generated_at?.slice(0, 10)}</div>
        <ModeSwitch />
        <AccountButtons />
        <LangToggle />
      </header>
      {pro && !showCand && <div className="hidden md:flex items-center gap-2 px-6 py-3 border-b border-slate-100 overflow-x-auto no-scrollbar bg-white">{chips}</div>}

      <div className="flex-1 flex min-h-0 relative">
        <section className="hidden md:block w-[55%] overflow-y-auto px-6 py-5">
          {showCand ? <><div className="mb-4">{launchHead}</div><MapLaunchList items={mapLaunches} onSelect={selectMapLaunch} /></> : <>
          <div className="flex items-end justify-between mb-4">
            <div>
              <h2 className="text-[20px] font-bold text-slate-900">{countLabel}</h2>
              {!pro && <div className="text-[13px] text-slate-600">{med.price ? <>{t('地图范围内二手中位价', 'Median resale price in view')} <b className="text-slate-900">{fmtRMk(med.price)}</b> · </> : null}{t('按成交价或叫价', 'From sale or asking prices')}</div>}
              {pro && <div className="text-[13px] text-slate-600">{metric === 'gross' ? t('平均毛回报', 'Avg gross yield') : t('平均净回报', 'Avg net yield')} <b className="text-slate-900">{avg.toFixed(2)}%</b> · {t('按成交价或叫价，以及叫租计算', 'Based on sale or asking prices, and asking rents')}</div>}
            </div>
            <select value={sort} onChange={e => setSort(e.target.value)} className="rounded-full border border-slate-300 px-3 py-1.5 text-[13px] bg-white" aria-label="sort">
              {sorts.map(s => <option key={s.id} value={s.id}>{tl(s)}</option>)}
            </select>
          </div>
          {listBody(false)}
          <p className="text-[12px] text-slate-600 mt-8">{t('※ 数据整理自公开资料，仅供参考；叫租不等于实际租金；有地住宅租金为区域同类房源估算；净回报的费用为估算假设。不构成投资建议。', '※ Compiled from public information, for reference only; asking rents are not achieved rents; landed rents are area-level estimates; net-yield costs are estimated assumptions. Not investment advice.')} Map © OpenFreeMap / OpenMapTiles / OSM contributors; imagery © Esri.</p>
          </>}
        </section>

        <div className="flex-1 relative md:p-4 md:pl-0">
          <div className="absolute inset-0 md:inset-4 md:left-0 md:rounded-2xl overflow-hidden">
            {map}
            {mapControls}
            {!resultsOpen && (sel || selectedCand) && (
              <div data-map-obstacle className="absolute z-[1060] left-3 right-3 md:left-auto md:right-4 md:w-[380px] bottom-3 max-md:fixed max-md:bottom-[max(12px,env(safe-area-inset-bottom))]">
                {selectedCand ? (
                  <MapLaunchPeek p={catalogById(selectedCand)} onClose={() => setSelectedCand(null)} />
                ) : (
                  <PeekCard p={sel} metric={metric} rentMode={rentMode} onClose={() => setSelected(null)} onLoan={() => setLoanOpen(true)} pro={pro} />
                )}
              </div>
            )}
          </div>

          <div data-map-obstacle className="md:hidden absolute top-0 left-0 right-0 z-[1001] pt-3 px-3 pointer-events-none">
            <div className="flex items-center gap-2 pointer-events-auto">
              <div className="flex-1 min-w-0">{searchBar}</div>
              <ModeSwitch />
            </div>
            {resultsOpen && <div className="pointer-events-auto"><MapSearchResults query={q} onPick={pickResult} /></div>}
          </div>
        </div>

        {isMobile && !resultsOpen && !(sel || selectedCand) && <BottomSheet snap={snap} setSnap={setSnap} peekH={peekH} head={showCand ? launchHead : (
          <div data-testid="region-card" data-mode={pro ? 'pro' : 'simple'}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[19px] font-bold text-slate-900 leading-tight truncate" data-testid="region-title">{regionTitle}</div>
              </div>
              <button type="button" data-testid="map-loan" onPointerDown={e => e.stopPropagation()} onClick={() => setLoanOpen(true)} className="ml-auto shrink-0 h-8 px-3 rounded-full border border-slate-300 bg-white text-[13px] font-semibold text-slate-900 whitespace-nowrap">{t(`贷款 ${loan.ltv}% · 改`, `${loan.ltv}% loan · Edit`)}</button>
              {region && <button type="button" data-testid="region-clear" onClick={clearRegion} aria-label={t('清除区域', 'Clear area')} className="shrink-0 w-8 h-8 rounded-full bg-slate-100 text-slate-700 text-[15px]">✕</button>}
            </div>
            {!pro ? (
              med.price ? (
                <div className="mt-2 grid grid-cols-2 gap-2" data-testid="region-big">
                  <div className="rounded-2xl bg-slate-50 px-3 py-2" data-testid="big-price">
                    <div className="text-[28px] font-bold leading-none tabular-nums text-slate-900">{fmtRMk(med.price)}</div>
                    <div className="mt-1 text-[12px] text-slate-600 leading-tight">{t(`二手中位价 · ${med.n} 个楼盘`, `median resale · ${med.n} projects`)}</div>
                  </div>
                  <div className="rounded-2xl bg-slate-50 px-3 py-2" data-testid="big-inst">
                    <div className="text-[28px] font-bold leading-none tabular-nums text-slate-900">{fmtRM(monthlyInstalment(med.price * loan.ltv / 100, loan.rate, loan.years))}</div>
                    <div className="mt-1 text-[12px] text-slate-600 leading-tight">{t(`这个价的月供 · 贷 ${loan.ltv}%`, `instalment · ${loan.ltv}% loan`)}</div>
                  </div>
                </div>
              ) : <div className="mt-2 text-[14px] text-slate-600" data-testid="region-none">{t(`这里只有 ${med.n} 个楼盘有价格，太少，算不出中位价`, `Only ${med.n} projects here have a price, too few for a median`)}</div>
            ) : (
            <div className="mt-2.5 grid grid-cols-2 gap-2" onPointerDown={e => e.stopPropagation()} data-testid="region-chips">
              {st.n ? (<>
                <button type="button" onClick={() => setSnap('half')} className="min-w-0 h-10 pl-1.5 pr-2 rounded-full border border-slate-200 inline-flex items-center gap-1.5 text-[13px] text-slate-700 whitespace-nowrap" data-testid="chip-earn">
                  <span className="shrink-0 h-7 min-w-7 px-1.5 rounded-full grid place-items-center text-white text-[13px] font-bold" style={{ background: '#176b45' }}>{pct0(st.earnShare)}</span><span className="truncate">{t('每月能赚钱', 'earn monthly')}</span>
                </button>
                <button type="button" onClick={() => setSnap('half')} className="min-w-0 h-10 px-3 rounded-full border border-slate-200 inline-flex items-center gap-1.5 text-[13px] text-slate-700 whitespace-nowrap" data-testid="chip-avg">
                  <span className="truncate">{t('平均回报', 'Avg yield')}</span><b className="text-[16px] tabular-nums" style={{ color: yieldBand(st.avg).color }}>{st.avg.toFixed(1)}%</b>
                </button>
                <button type="button" onClick={() => setSnap('half')} className="min-w-0 h-10 px-3 rounded-full border border-slate-200 inline-flex items-center gap-1.5 text-[13px] text-slate-700 whitespace-nowrap" data-testid="chip-trust">
                  <i className="shrink-0 w-2.5 h-2.5 rounded-full inline-block" style={{ background: TRUST[st.level].dot }} /><span className="truncate">{t(TRUST[st.level].zh, TRUST[st.level].en)}</span>
                </button>
                <button type="button" onClick={() => setSnap('half')} className="min-w-0 min-h-10 px-3 py-1 rounded-full border border-slate-200 inline-flex items-center text-left text-[13px] leading-tight text-slate-700" data-testid="chip-count">
                  <span><span className="whitespace-nowrap">{t(`${st.total} 个楼盘，`, `${st.total} projects, `)}</span><span className="whitespace-nowrap">{t(`${st.n} 个有租金`, `${st.n} with rent`)}</span></span>
                </button>
              </>) : (
                <span className="col-span-2 h-10 px-3 rounded-full border border-slate-200 inline-flex items-center text-[13px] text-slate-500">{t(`${st.total} 个楼盘 · 暂无租金数据`, `${st.total} projects · no rent data yet`)}</span>
              )}
            </div>
            )}
          </div>
        )} locked={!pro && !showCand}>
          {showCand && <MapLaunchList items={mapLaunches} onSelect={selectMapLaunch} />}
          {!showCand && pro && <>
          <AreaRows st={st} loan={loan} />
          {snap !== 'peek' && (
            <div className="relative mb-3 -mx-1">
              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">{chips}</div>
              <div className="chip-fade" />
            </div>
          )}
          <div className="flex items-center justify-between mb-3">
            <div className="text-[15px] font-semibold text-slate-900" data-testid="list-count">{t(`${listed.length} 个楼盘`, `${listed.length} projects`)}</div>
            <select value={sort} onChange={e => setSort(e.target.value)} className="rounded-full border border-slate-300 px-3 py-1.5 text-[13px] bg-white" aria-label="sort">
              {sorts.map(s => <option key={s.id} value={s.id}>{tl(s)}</option>)}
            </select>
          </div>
          {listBody(true)}
          </>}
        </BottomSheet>}
        {loanOpen && <LoanSheet onClose={() => setLoanOpen(false)} />}
      </div>

      {filtersOpen && (
        <div className="fixed inset-0 z-[1300] bg-black/40 flex items-end md:items-center justify-center" onClick={() => setFiltersOpen(false)}>
          <div className="bg-white w-full md:w-[520px] rounded-t-3xl md:rounded-3xl p-5 space-y-5 max-h-[85vh] overflow-y-auto" onClick={e => e.stopPropagation()} data-testid="filters-modal">
            <div className="flex items-center justify-between"><h3 className="font-bold text-lg">{t('筛选', 'Filters')}</h3><button onClick={() => setFiltersOpen(false)} className="w-8 h-8 rounded-full hover:bg-slate-100">✕</button></div>
            {pro && <div>
              <div className="flex justify-between text-sm mb-1"><span>{metric === 'gross' ? t('最低毛回报率', 'Min gross yield') : t('最低净回报率', 'Min net yield')}</span><b>{minYield === 0 ? t('不限', 'Any') : `${minYield.toFixed(1)}%`}</b></div>
              <input type="range" min="0" max="8" step="0.5" value={minYield} onChange={e => setMinYield(+e.target.value)} className="w-full" />
            </div>}
            <div><div className="text-sm mb-2">{t('类型', 'Type')}</div><div className="flex flex-wrap gap-2">{Object.entries(TYPE_LABEL).map(([k, v]) => <button key={k} className={chip(types.includes(k))} onClick={() => toggleType(k)}>{tl(v)}</button>)}</div></div>
            <div><div className="text-sm mb-2">{t('地契', 'Tenure')}</div><div className="flex flex-wrap gap-2">{[['all', t('全部', 'Any')], ['Freehold', t('永久地契', 'Freehold')], ['Leasehold', t('租赁地契', 'Leasehold')]].map(([k, l]) => <button key={k} className={chip(tenure === k)} onClick={() => setTenure(k)}>{l}</button>)}</div></div>
            <div><div className="text-sm mb-2">{t('价格', 'Price')}</div><div className="flex flex-wrap gap-2">{PRICE_RANGES.map(r => <button key={r.id} className={chip(price === r.id)} onClick={() => setPrice(r.id)}>{tl(r)}</button>)}</div></div>
            <div className="flex justify-between pt-2 border-t border-slate-100">
              <button className="underline text-sm" onClick={reset}>{t('清除', 'Clear all')}</button>
              <button className="rounded-xl bg-slate-900 text-white px-5 py-2.5 text-sm font-semibold" onClick={() => setFiltersOpen(false)}>{t(`显示 ${listed.length} 个楼盘`, `Show ${listed.length} projects`)}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
