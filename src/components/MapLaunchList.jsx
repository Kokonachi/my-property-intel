import { useEffect, useState } from 'react'
import { useLang } from '../lib/i18n.jsx'
import { hasLocation } from '../data/launchCatalog.js'
import { isAffordable, detailHref, loanHref } from '../lib/launchInfo.js'
import { LaunchFacts } from './LaunchCatalog.jsx'

const short = v => v >= 1e6 ? 'RM' + Number((v / 1e6).toFixed(v >= 1e7 ? 0 : 2)) + 'm' : 'RM' + Math.round(v / 1000) + 'k'

export function launchLocation(p, t) {
  const state = p.state === 'kl' ? t('吉隆坡', 'KL') : t('雪兰莪', 'Selangor')
  return ['selangor', 'kuala lumpur'].includes((p.area || '').toLowerCase()) ? state : p.area + ' · ' + state
}

// Launches without an analysis page lead to the loan calculator with their price filled in, never off the site.
const nextStep = (p, t) => detailHref(p) ? { href: detailHref(p), label: t('查看楼盘 →', 'View project →') }
  : loanHref(p) ? { href: loanHref(p), label: t('算月供 →', 'Monthly payment →') } : null

function PinIcon({ size = 18 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></svg>
}

export function MapLaunchHead({ items, query, onClose }) {
  const { t } = useLang()
  const mapped = items.filter(hasLocation).length
  return (
    <div data-testid="map-launch-head">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <span className="text-[32px] leading-none font-bold tabular-nums text-violet-700" data-testid="map-launch-count">{items.length}</span>
          <h2 className="text-[17px] font-bold text-slate-900">{query ? t('个搜索结果', 'matching launches') : t('个新盘', 'new launches')}</h2>
        </div>
        <button type="button" onClick={onClose} onPointerDown={e => e.stopPropagation()} aria-label={t('返回已建成楼盘', 'Back to completed projects')} data-testid="map-launch-close"
          className="shrink-0 w-8 h-8 rounded-full bg-slate-100 text-slate-700 text-[15px]">✕</button>
      </div>
      <div className="mt-2 flex items-center gap-4 text-[12px] text-slate-600" data-testid="map-launch-locations">
        <span className="inline-flex items-center gap-1"><span className="text-violet-600"><PinIcon size={15} /></span><b className="text-slate-900 tabular-nums">{mapped}</b>{t('个在地图上', 'on map')}</span>
        {items.length > mapped && <span className="inline-flex items-center gap-1"><span className="text-slate-400"><PinIcon size={15} /></span><b className="text-slate-900 tabular-nums">{items.length - mapped}</b>{t('个暂无位置', 'without location')}</span>}
      </div>
    </div>
  )
}

export function MapLaunchList({ items, onSelect }) {
  const { t } = useLang()
  const [limit, setLimit] = useState(30)
  useEffect(() => { setLimit(30) }, [items])
  return (
    <div>
      <ul className="space-y-2" data-testid="map-launch-list">
        {items.slice(0, limit).map(p => {
          const mapped = hasLocation(p)
          const body = (
            <>
              <span className={'w-9 h-9 shrink-0 rounded-xl grid place-items-center ' + (mapped ? 'bg-violet-100 text-violet-700' : 'bg-slate-100 text-slate-400')}><PinIcon /></span>
              <span className="flex-1 min-w-0 text-left">
                <span className="block text-[14px] font-semibold leading-snug text-slate-900">{p.name}</span>
                <span className="block mt-0.5 text-[12px] text-slate-500">{launchLocation(p, t)}{!mapped ? ' · ' + t('暂无位置', 'No location') : ''}</span>
                {isAffordable(p) && <span className="block mt-0.5 text-[11px] font-medium text-amber-700">{t('可负担房屋：需符合购买资格', 'Affordable scheme: eligibility rules apply')}</span>}
              </span>
              <span className="shrink-0 text-right">
                <b className="block text-[14px] tabular-nums text-violet-700">{p.price_min == null ? '—' : short(p.price_min)}</b>
                <span className="block text-[11px] text-slate-500">{p.price_min == null ? t('未公布价格', 'No price') : t('起', 'from')}</span>
                {!mapped && next && <span className="block text-[11px] font-semibold text-violet-700">{next.label}</span>}
              </span>
            </>
          )
          const next = nextStep(p, t)
          const cls = 'w-full flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3 py-2.5'
          return (
            <li key={p.id}>
              {mapped
                ? <button type="button" className={cls + ' hover:border-violet-300'} onClick={() => onSelect(p)} data-testid={'map-launch-' + p.slug}>{body}</button>
                : next
                  ? <a className={cls + ' hover:border-violet-300'} href={next.href} data-testid={'map-launch-' + p.slug}>{body}</a>
                  : <div className={cls} data-testid={'map-launch-' + p.slug}>{body}</div>}
            </li>
          )
        })}
      </ul>
      {!items.length && <p className="py-8 text-center text-sm text-slate-500">{t('没有符合条件的新盘', 'No matching launches')}</p>}
      {items.length > limit && (
        <button type="button" onClick={() => setLimit(n => n + 30)} className="mt-3 h-11 w-full rounded-full bg-violet-50 text-[14px] font-semibold text-violet-700">
          {t('显示更多', 'Show more')}
        </button>
      )}
    </div>
  )
}

export function MapLaunchPeek({ p, onClose }) {
  const { t } = useLang()
  if (!p) return null
  const next = nextStep(p, t)
  return (
    <div className="relative rounded-2xl bg-white p-3.5 pr-10 shadow-[0_8px_28px_rgba(15,23,42,.28)] ring-1 ring-slate-200" data-testid={'candidate-peek-' + p.id}>
      <button onClick={onClose} aria-label={t('返回新盘列表', 'Back to launches')} className="absolute top-2 right-2 w-7 h-7 rounded-full bg-slate-100 text-slate-700 text-sm">✕</button>
      <div className="font-bold text-[15px] leading-tight text-slate-900">{p.name}</div>
      <div className="mt-0.5 text-[12px] text-slate-500">{launchLocation(p, t)}{p.loc_approx ? ' · ' + t('大致位置', 'approximate location') : ''}</div>
      <div className="mt-2 flex items-end justify-between gap-3">
        <div>
          <b className="text-[24px] leading-none tabular-nums text-violet-700">{p.price_min == null ? '—' : short(p.price_min)}</b>
          <span className="ml-1 text-[12px] text-slate-500">{p.price_min == null ? t('未公布价格', 'Price not published') : t('起', 'from')}</span>
          {p.ready_year && <div className="mt-1 text-[12px] text-slate-600">{t(p.ready_year + ' 年交房', 'Ready ' + p.ready_year)}</div>}
        </div>
        {next && <a href={next.href} data-testid="peek-next" className="shrink-0 rounded-full bg-violet-600 px-4 py-2 text-[13px] font-semibold text-white">{next.label}</a>}
      </div>
      <LaunchFacts p={p} className="mt-2" />
    </div>
  )
}
