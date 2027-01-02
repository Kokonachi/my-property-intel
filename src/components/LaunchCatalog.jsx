import { useEffect, useMemo, useRef, useState } from 'react'
import { useLang } from '../lib/i18n.jsx'
import { track } from '../lib/analytics.js'
import { isAffordable, matchesQuery, detailHref, hasLoanPrice, launchPlace, projectHref } from '../lib/launchInfo.js'
import { fmtRM, fmtRMk as short } from '../lib/money.js'
import { useKept } from '../lib/nav.js'
import { useLoanAssumptions } from '../lib/loanAssumptions.js'
import { monthlyInstalment } from '../lib/mortgage.js'
import { hasLocation, CATALOG_LAUNCHES } from '../data/launchCatalog.js'
import DATA from '../data/all_launches.json' with { type: 'json' }
import { NEW_LAUNCHES } from '../data/launchCatalog.js'

// The scheme flag is a heuristic, so each flagged row says eligibility rules apply rather than claiming more.
const ALL = NEW_LAUNCHES.map(p => ({ ...p, affordable: isAffordable(p) }))
export const CATALOG_COUNT = ALL.length
const N_KL = ALL.filter(p => p.state === 'kl').length
const PAGE = 30
const N_MAPPED = CATALOG_LAUNCHES.filter(hasLocation).length
const TYPE_ZH = { 'Condominium or apartment': '公寓', 'Serviced residence': '服务式公寓', 'Serviced suite': '服务式套房', 'SoHo': 'SoHo', 'Mixed development': '综合发展' }
export const typeZh = s => s.split(', ').map(x => TYPE_ZH[x] || x).join('、')

const PRICE = [
  { id: 'any', zh: '价格不限', en: 'Any price', max: Infinity },
  { id: '500', zh: 'RM50 万以内', en: 'Under RM500k', max: 500000 },
  { id: '800', zh: 'RM80 万以内', en: 'Under RM800k', max: 800000 },
  { id: '1200', zh: 'RM120 万以内', en: 'Under RM1.2m', max: 1200000 },
]
const READY = [
  { id: 'any', zh: '年份不限', en: 'Any year', test: () => true },
  { id: 'soon', zh: '2027 年或更早', en: '2027 or earlier', test: y => y != null && y <= 2027 },
  { id: 'mid', zh: '2028–2029', en: '2028–2029', test: y => y === 2028 || y === 2029 },
  { id: 'late', zh: '2030 年或更晚', en: '2030 or later', test: y => y != null && y >= 2030 },
]
const SORTS = [
  { id: 'price', zh: '起价从低到高', en: 'Lowest starting price' },
  { id: 'left', zh: '剩余单位最多', en: 'Most units left' },
  { id: 'ready', zh: '最早交房', en: 'Ready soonest' },
  { id: 'name', zh: '名称', en: 'Name' },
]

function Chip({ on, onClick, children, testid }) {
  return (
    <button type="button" onClick={onClick} data-testid={testid} aria-pressed={on}
      className={`h-11 sm:h-9 shrink-0 rounded-full px-3 text-[13px] font-medium transition-colors ${on ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:ring-slate-300'}`}>
      {children}
    </button>
  )
}

/** Type, bedrooms and tenure, as short facts. */
export function LaunchFacts({ p, className = '' }) {
  const { t } = useLang()
  const tenure = p.tenure === 'freehold' ? t('永久地契', 'Freehold') : p.tenure === 'leasehold' ? (p.lease_years ? t(`${p.lease_years} 年地契`, `${p.lease_years}-yr lease`) : t('租赁地契', 'Leasehold')) : null
  const beds = p.beds_min == null ? null : p.beds_min === p.beds_max ? t(`${p.beds_min} 房`, `${p.beds_min} bed`) : t(`${p.beds_min}–${p.beds_max} 房`, `${p.beds_min}–${p.beds_max} bed`)
  return (
    <div className={`flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-slate-600 ${className}`}>
      <span>{t(typeZh(p.type), p.type)}</span>
      {beds && <span>{beds}</span>}
      {tenure && <span>{tenure}</span>}
      {isAffordable(p) && <span className="font-medium text-amber-700">{t('可负担房屋：需符合购买资格', 'Affordable scheme: eligibility rules apply')}</span>}
    </div>
  )
}

function Row({ p }) {
  const { t } = useLang()
  const sold = p.units_total && p.units_left != null ? Math.round((1 - p.units_left / p.units_total) * 100) : null
  const price = p.price_min == null ? t('未公布价格', 'Price not published') : !hasLoanPrice(p) ? t('价格待核实', 'Price unconfirmed') : p.price_max && p.price_max !== p.price_min ? `${short(p.price_min)} – ${short(p.price_max)}` : t(`${short(p.price_min)} 起`, `From ${short(p.price_min)}`)
  const { loan } = useLoanAssumptions()
  const inst = hasLoanPrice(p) ? monthlyInstalment(p.price_min * loan.ltv / 100, loan.rate, loan.years) : null
  return (
    <li data-testid={`all-row-${p.slug}`}>
      <a href={projectHref(p)} className="block rounded-2xl bg-white px-4 py-3.5 ring-1 ring-slate-200/80 transition-shadow hover:ring-slate-400">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-[16px] font-semibold leading-snug text-slate-900">{p.name}</h3>
            <div className="mt-0.5 text-[13px] text-slate-500">{launchPlace(p, t)}</div>
          </div>
          <div className="shrink-0 text-right">
            <div className="text-[15px] font-semibold tabular-nums text-slate-900">{price}</div>
            {p.stage === 'upcoming'
              ? <div className="mt-0.5 text-[12px] font-medium text-blue-700">{t('即将开卖', 'Not on sale yet')}</div>
              : p.ready_year ? <div className="mt-0.5 text-[12px] text-slate-500">{t(`${p.ready_year} 年交房`, `Ready ${p.ready_year}`)}</div> : null}
          </div>
        </div>
        <div className="mt-2 flex items-end justify-between gap-3">
          <LaunchFacts p={p} />
          <span className="shrink-0 text-right text-[13px] tabular-nums text-slate-600">{inst ? <>{t('月供', 'Instalment')} <b className="font-semibold text-slate-900">{fmtRM(inst)}</b></> : null}<span className="ml-1.5 font-semibold text-blue-700" aria-hidden="true">→</span></span>
        </div>
        {sold != null && p.stage !== 'upcoming' && (
          <div className="mt-2.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-slate-700" style={{ width: `${sold}%` }} />
            </div>
            <div className="mt-1 flex justify-between text-[12px] tabular-nums text-slate-500">
              <span>{t(`已售 ${sold}%`, `${sold}% sold`)}</span>
              <span>{t(`剩 ${p.units_left.toLocaleString()} / ${p.units_total.toLocaleString()} 个单位`, `${p.units_left.toLocaleString()} of ${p.units_total.toLocaleString()} units left`)}</span>
            </div>
          </div>
        )}
      </a>
    </li>
  )
}

const START = { state: 'all', q: '', price: 'any', ready: 'any', upcoming: true, sort: 'price' }

/** Search and filter state for the New page: `detailIds` are the fully analysed launches that match, `rows` the rest. */
export function useCatalog() {
  const [f, setF] = useKept('launch-filter', START)
  const set = patch => setF(x => ({ ...x, ...patch }))
  const { rows, schemes, detailIds } = useMemo(() => {
    const pmax = PRICE.find(x => x.id === f.price).max
    const rtest = READY.find(x => x.id === f.ready).test
    const hit = ALL.filter(p =>
      (f.state === 'all' || p.state === f.state) &&
      matchesQuery(p, f.q) &&
      (pmax === Infinity || (hasLoanPrice(p) && p.price_min <= pmax)) &&
      (f.ready === 'any' || rtest(p.ready_year)) &&
      (f.upcoming || p.stage !== 'upcoming'))
    const nz = (v, big) => (v == null ? big : v)
    const by = {
      price: (a, b) => (hasLoanPrice(a) ? a.price_min : 1e12) - (hasLoanPrice(b) ? b.price_min : 1e12),
      left: (a, b) => nz(b.units_left, -1) - nz(a.units_left, -1),
      ready: (a, b) => nz(a.ready_year, 9999) - nz(b.ready_year, 9999),
      name: (a, b) => a.name.localeCompare(b.name),
    }[f.sort]
    const rest = hit.filter(p => !detailHref(p)).sort(by)
    // Affordable schemes sell only to eligible buyers, so they are listed apart instead of leading the price sort.
    return { rows: rest.filter(p => !p.affordable), schemes: rest.filter(p => p.affordable), detailIds: new Set(hit.filter(detailHref).map(p => p.detail_id)) }
  }, [f])
  const total = rows.length + schemes.length + detailIds.size
  const searching = f.q.trim() !== ''
  // Counts searches and whether they found anything. The words typed are not sent.
  useEffect(() => {
    if (!searching) return
    const timer = setTimeout(() => track('launch_search', { results: total }), 1200)
    return () => clearTimeout(timer)
  }, [f.q])
  const extra = (f.price !== 'any') + (f.ready !== 'any') + !f.upcoming
  return { f, set, clear: () => setF(x => ({ ...START, sort: x.sort })), rows, schemes, detailIds, total, extra, active: searching || f.state !== 'all' || extra > 0 }
}

export function CatalogSearch({ c }) {
  const { t } = useLang()
  const { f, set, extra } = c
  const [open, setOpen] = useState(false)
  const group = (label, children) => (
    <div>
      <div className="mb-1.5 text-[12px] font-medium text-slate-500">{label}</div>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  )
  return (
    <section className="space-y-2.5 rounded-2xl bg-white p-3 ring-1 ring-slate-200/80" aria-label={t('搜索新楼盘', 'Search new launches')} data-testid="catalog-search">
      <input type="search" value={f.q} onChange={e => set({ q: e.target.value })}
        aria-label={t('搜索楼盘名或地区', 'Search a project or area')}
        placeholder={t('搜索楼盘名或地区，例如蕉赖', 'Search a project or area, e.g. Cheras')}
        className="h-11 w-full rounded-xl bg-slate-50 px-3 text-[16px] sm:text-[14px] ring-1 ring-slate-200 placeholder:text-slate-500" data-testid="all-search" />
      <div className="flex flex-wrap items-center gap-1.5">
        <Chip on={f.state === 'all'} onClick={() => set({ state: 'all' })}>{t('全部', 'All')}</Chip>
        <Chip on={f.state === 'kl'} onClick={() => set({ state: 'kl' })} testid="state-kl">{t('吉隆坡', 'KL')}</Chip>
        <Chip on={f.state === 'sel'} onClick={() => set({ state: 'sel' })}>{t('雪兰莪', 'Selangor')}</Chip>
        <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} data-testid="more-filters"
          className="ml-auto h-11 sm:h-9 shrink-0 px-1 text-[13px] font-semibold text-blue-700">
          {t('价格和交房', 'Price & ready year')}{extra ? ` (${extra})` : ''} {open ? '▴' : '▾'}
        </button>
      </div>
      {open && (
        <div className="space-y-3 border-t border-slate-100 pt-3" data-testid="filter-panel">
          {group(t('起价', 'Starting price'), PRICE.map(x => <Chip key={x.id} on={f.price === x.id} onClick={() => set({ price: x.id })} testid={`price-${x.id}`}>{t(x.zh, x.en)}</Chip>))}
          {group(t('交房年份', 'Ready year'), READY.map(x => <Chip key={x.id} on={f.ready === x.id} onClick={() => set({ ready: x.id })}>{t(x.zh, x.en)}</Chip>))}
          {group(t('也显示', 'Also show'), <>
            <Chip on={f.upcoming} onClick={() => set({ upcoming: !f.upcoming })}>{t('未开卖的', 'Not on sale yet')}</Chip>
          </>)}
        </div>
      )}
      <div className="flex items-center justify-between gap-3 text-[13px] text-slate-600">
        <span data-testid="all-count" aria-live="polite">
          {c.active
            ? t(`找到 ${c.total} 个新盘`, `${c.total} ${c.total === 1 ? 'launch' : 'launches'} found`)
            : t(`共 ${ALL.length} 个：吉隆坡 ${N_KL} · 雪兰莪 ${ALL.length - N_KL}`, `KL ${N_KL} · Selangor ${ALL.length - N_KL}`)}
        </span>
        {c.active
          ? <button type="button" onClick={c.clear} className="-my-3 py-3 font-semibold text-blue-700" data-testid="clear-filters">{t('清除', 'Clear')}</button>
          : <a href="#/map?launches=1" data-testid="all-to-map" className="-my-3 shrink-0 whitespace-nowrap py-3 font-semibold text-blue-700">{t(`地图上看 ${N_MAPPED} 个 →`, `See ${N_MAPPED} on the map →`)}</a>}
      </div>
    </section>
  )
}

export function CatalogList({ c }) {
  const { t } = useLang()
  const { rows, schemes, f, set } = c
  const [limit, setLimit] = useKept('launch-limit', PAGE)
  // A new search starts from the top of its list; coming back with Back keeps the longer list.
  const first = useRef(f)
  useEffect(() => { if (first.current !== f) { first.current = f; setLimit(PAGE) } }, [f])
  const [schemesOpen, setSchemesOpen] = useKept('launch-schemes', false)
  const showSchemes = schemesOpen || (!rows.length && !c.detailIds.size)
  if (!c.total) return (
    <div className="rounded-2xl bg-white p-6 text-center ring-1 ring-slate-200/80" data-testid="no-results">
      <p className="text-[14px] text-slate-600">{t('没有符合条件的新盘。换个楼盘名或地区，或放宽价格和交房年份。', 'No launches match. Try another name or area, or a wider price or ready year.')}</p>
      <button type="button" onClick={c.clear} className="mt-3 h-11 rounded-full bg-slate-900 px-5 text-[14px] font-medium text-white">{t('看全部新盘', 'Show all launches')}</button>
    </div>
  )
  if (!rows.length && !schemes.length) return null
  return (
    <section data-testid="catalog">
      {rows.length > 0 && <><div className={`flex items-center justify-between gap-3 px-1 ${c.detailIds.size ? 'pt-3' : ''}`}>
        <h2 className="text-[17px] font-semibold text-slate-900">{c.detailIds.size ? t(`其他新盘 ${rows.length} 个`, `${rows.length} other launches`) : t(`新盘 ${rows.length} 个`, `${rows.length} ${rows.length === 1 ? 'launch' : 'launches'}`)}</h2>
        <label className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[13px] text-slate-600">
          <span className="max-sm:sr-only">{t('排序', 'Sort')}</span>
          <select value={f.sort} onChange={e => set({ sort: e.target.value })} className="h-11 sm:h-9 rounded-lg bg-white px-2 text-[13px] ring-1 ring-slate-200">
            {SORTS.map(s => <option key={s.id} value={s.id}>{t(s.zh, s.en)}</option>)}
          </select>
        </label>
      </div>
      <ul className="mt-2 space-y-2" data-testid="all-list">
        {rows.slice(0, limit).map(p => <Row key={p.slug} p={p} />)}
      </ul>
      {rows.length > limit && (
        <button type="button" onClick={() => setLimit(l => l + PAGE)} className="mt-3 h-11 w-full rounded-full bg-white text-[14px] font-semibold text-slate-900 ring-1 ring-slate-200 hover:ring-slate-300">
          {t(`再显示 ${Math.min(PAGE, rows.length - limit)} 个（还有 ${rows.length - limit} 个）`, `Show ${Math.min(PAGE, rows.length - limit)} more (${rows.length - limit} left)`)}
        </button>
      )}</>}
      {schemes.length > 0 && (
        <div className="mt-4" data-testid="schemes">
          <button type="button" onClick={() => setSchemesOpen(o => !o)} aria-expanded={showSchemes} data-testid="schemes-toggle" className="flex w-full items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3.5 text-left ring-1 ring-slate-200/80">
            <span><span className="block text-[15px] font-semibold text-slate-900">{t(`可负担房屋 ${schemes.length} 个`, `${schemes.length} affordable-scheme ${schemes.length === 1 ? 'launch' : 'launches'}`)}</span>
              <span className="mt-0.5 block text-[12px] leading-snug text-slate-500">{t('只卖给符合资格的人，所以分开列。按计划名称和价格判断，请向开发商核实。', 'Sold only to eligible buyers, so listed apart. Judged from the scheme name and price; check with the developer.')}</span></span>
            <span className="shrink-0 text-slate-500" aria-hidden="true">{showSchemes ? '▴' : '▾'}</span>
          </button>
          {showSchemes && <ul className="mt-2 space-y-2">{schemes.map(p => <Row key={p.slug} p={p} />)}</ul>}
        </div>
      )}
      <p className="mt-4 text-center text-[12px] leading-relaxed text-slate-500" data-testid="catalog-note">
        {t(`数据整理自公开资料，截至 ${DATA.as_of}，仅供参考。价格是开发商标价，买前请向开发商核实。`,
          `Compiled from public information as of ${DATA.as_of}, for reference only. Prices are developer list prices; check with the developer before you buy.`)}
      </p>
    </section>
  )
}
