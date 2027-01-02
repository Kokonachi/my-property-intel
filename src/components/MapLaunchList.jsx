import { useEffect, useRef } from 'react'
import { useLang } from '../lib/i18n.jsx'
import { hasLocation } from '../data/launchCatalog.js'
import { launchById } from '../data/launches.js'
import { isAffordable, hasLoanPrice, launchPlace, projectHref } from '../lib/launchInfo.js'
import { fmtRM, fmtRMk } from '../lib/money.js'
import { entryCost, monthlyInstalment } from '../lib/mortgage.js'
import { launchScore, entryCostOf } from '../lib/launchScore.js'
import { useLoanAssumptions } from '../lib/loanAssumptions.js'
import { useHolder } from '../lib/holderProfile.js'
import { useMode } from '../lib/mode.js'
import { useKept } from '../lib/nav.js'
import { ownerMonthly } from './CompareTiles.jsx'
import { Term } from './Term.jsx'
import { LaunchFacts } from './LaunchCatalog.jsx'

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
        {items.length > mapped && <span className="inline-flex items-center gap-1"><span className="text-slate-500"><PinIcon size={15} /></span><b className="text-slate-900 tabular-nums">{items.length - mapped}</b>{t('个暂无位置', 'without location')}</span>}
      </div>
    </div>
  )
}

export function MapLaunchList({ items, onSelect }) {
  const { t } = useLang()
  const { loan } = useLoanAssumptions()
  const [limit, setLimit] = useKept('map-launch-limit', 30)
  const first = useRef(items)
  useEffect(() => { if (first.current !== items) { first.current = items; setLimit(30) } }, [items])
  return (
    <div>
      <ul className="space-y-2" data-testid="map-launch-list">
        {items.slice(0, limit).map(p => {
          const mapped = hasLocation(p)
          const body = (
            <>
              <span className={'w-9 h-9 shrink-0 rounded-xl grid place-items-center ' + (mapped ? 'bg-violet-100 text-violet-700' : 'bg-slate-100 text-slate-500')}><PinIcon /></span>
              <span className="flex-1 min-w-0 text-left">
                <span className="block text-[14px] font-semibold leading-snug text-slate-900">{p.name}</span>
                <span className="block mt-0.5 text-[12px] text-slate-500">{launchPlace(p, t)}{!mapped ? ' · ' + t('暂无位置', 'No location') : ''}</span>
                {isAffordable(p) && <span className="block mt-0.5 text-[12px] font-medium text-amber-700">{t('可负担房屋：需符合购买资格', 'Affordable scheme: eligibility rules apply')}</span>}
              </span>
              <span className="shrink-0 text-right">
                <b className="block text-[14px] tabular-nums text-violet-700">{hasLoanPrice(p) ? t(`${fmtRMk(p.price_min)} 起`, `From ${fmtRMk(p.price_min)}`) : p.price_min == null ? t('未公布价格', 'No price') : t('价格待核实', 'Price unconfirmed')}</b>
                {hasLoanPrice(p) && <span className="block text-[12px] tabular-nums text-slate-600">{t('月供', 'Instalment')} {fmtRM(monthlyInstalment(p.price_min * loan.ltv / 100, loan.rate, loan.years))}</span>}
              </span>
            </>
          )
          const cls = 'w-full flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 hover:border-violet-300'
          return (
            <li key={p.id}>
              {mapped
                ? <button type="button" className={cls} onClick={() => onSelect(p)} data-testid={'map-launch-' + p.slug}>{body}</button>
                : <a className={cls} href={projectHref(p)} data-testid={'map-launch-' + p.slug}>{body}</a>}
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

/** The card for a launch picked on the map. Cash to enter, instalment and the cost of living there come first;
 *  rent and yield only for people who chose Pro. */
export function MapLaunchPeek({ p, onClose }) {
  const { t } = useLang()
  const { loan } = useLoanAssumptions()
  const { firstHome } = useHolder()
  const { pro } = useMode()
  if (!p) return null
  const full = p.detail_id ? launchById(p.detail_id) : null
  const s = full ? launchScore(full, loan) : null
  const price = s?.price || (hasLoanPrice(p) ? p.price_min : null)
  const inst = s?.v?.inst ?? (price ? monthlyInstalment(price * loan.ltv / 100, loan.rate, loan.years) : null)
  const entry = s ? entryCostOf(s, firstHome) : price ? entryCost({ price, down: price * (1 - loan.ltv / 100), size: null, firstHome }) : null
  const own = ownerMonthly(s?.v)
  const num = (k, label, value) => value != null && (
    <div className="min-w-0"><div className="text-[12px] text-slate-600">{k ? <Term k={k}>{label}</Term> : label}</div><div className="mt-0.5 text-[16px] font-semibold leading-tight tabular-nums text-slate-900">{fmtRM(value)}</div></div>
  )
  return (
    <div className="relative rounded-2xl bg-white p-3.5 shadow-[0_8px_28px_rgba(15,23,42,.28)] ring-1 ring-slate-200" data-testid={'candidate-peek-' + p.id}>
      <button type="button" onClick={onClose} aria-label={t('返回新盘列表', 'Back to launches')} className="absolute top-2 right-2 grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-700 text-sm">✕</button>
      <div className="pr-10 font-bold text-[16px] leading-tight text-slate-900">{p.name}</div>
      <div className="mt-0.5 pr-10 text-[12px] text-slate-600">{launchPlace(p, t)}{p.loc_approx ? ' · ' + t('大致位置', 'approximate location') : ''}{p.ready_year ? ' · ' + t(`${p.ready_year} 年交房`, `Ready ${p.ready_year}`) : ''}</div>
      {price ? (
        <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5" data-testid="launch-peek-numbers">
          {num(null, s?.typ?.size ? t(`起价 · ${s.typ.size.toLocaleString()} sqft`, `From · ${s.typ.size.toLocaleString()} sqft`) : t('起价', 'Price from'), price)}
          {num('entry', t('入场现金', 'Cash to enter'), entry?.total)}
          {num('inst', t('月供', 'Instalment'), inst)}
          {num('own', t('自住每月支出', 'Monthly cost to own'), own?.total)}
        </div>
      ) : <p className="mt-3 text-[14px] text-slate-700">{p.price_min == null ? t('未公布价格', 'Price not published') : t('价格待核实', 'Price unconfirmed')}</p>}
      {pro && s?.v && (
        <p className="mt-2.5 border-t border-slate-100 pt-2 text-[12px] leading-snug tabular-nums text-slate-600" data-testid="launch-peek-pro">
          {t(`出租后每月${s.v.cash >= 0 ? '剩' : '补'} ${fmtRM(Math.abs(s.v.cash))} · 毛回报 ${s.yields.gross.toFixed(2)}% · 净回报 ${s.yields.net.toFixed(2)}%`,
            `If let: ${fmtRM(Math.abs(s.v.cash))} a month ${s.v.cash >= 0 ? 'left' : 'short'} · gross ${s.yields.gross.toFixed(2)}% · net ${s.yields.net.toFixed(2)}%`)}
        </p>
      )}
      <div className="mt-3 flex items-end justify-between gap-3">
        <LaunchFacts p={p} />
        <a href={projectHref(p)} data-testid="peek-next" className="inline-flex h-11 shrink-0 items-center rounded-full bg-violet-600 px-4 text-[14px] font-semibold text-white">{t('看楼盘 →', 'Open →')}</a>
      </div>
      {price && !s && <p className="mt-2 text-[12px] text-slate-500">{t('入场现金没算装修。', 'Cash to enter excludes renovation.')}</p>}
    </div>
  )
}
