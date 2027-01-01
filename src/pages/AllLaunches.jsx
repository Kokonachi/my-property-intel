import { useMemo, useState } from 'react'
import { AppNav } from '../components/AppNav.jsx'
import { useLang } from '../lib/i18n.jsx'
import DATA from '../data/all_launches.json' with { type: 'json' }
import { isAffordable } from '../data/launchCatalog.js'

// Government affordable-housing schemes (PPAM, Rumah Selangorku, Rumah Idaman, RUMAWIP / Madani)
// sell only to eligible buyers. Flagged by scheme name (priced up to RM500k), or a top price of RM300k
// on 2-bed-plus units. This is a heuristic, so each flagged row says so rather than claiming it.
const ALL = DATA.projects.map(p => ({ ...p, affordable: isAffordable(p) }))
const PAGE = 30
const TYPE_ZH = { 'Condominium or apartment': '公寓', 'Serviced residence': '服务式公寓', 'Serviced suite': '服务式套房', 'SoHo': 'SoHo', 'Mixed development': '综合发展' }
const typeZh = s => s.split(', ').map(x => TYPE_ZH[x] || x).join('、')
const N_AFF = ALL.filter(p => p.affordable).length

const short = v => {
  if (v == null) return null
  if (v >= 1e6) return `RM${(v / 1e6).toFixed(v >= 1e7 ? 1 : 2).replace(/\.?0+$/, '')}m`
  return `RM${Math.round(v / 1e3)}k`
}

const PRICE = [
  { id: 'any', zh: '不限', en: 'Any', max: Infinity },
  { id: '500', zh: 'RM50 万以内', en: 'Under RM500k', max: 500000 },
  { id: '800', zh: 'RM80 万以内', en: 'Under RM800k', max: 800000 },
  { id: '1200', zh: 'RM120 万以内', en: 'Under RM1.2m', max: 1200000 },
]
const READY = [
  { id: 'any', zh: '不限', en: 'Any', test: () => true },
  { id: 'soon', zh: '2027 年前', en: 'By 2027', test: y => y != null && y <= 2027 },
  { id: 'mid', zh: '2028–2029', en: '2028–2029', test: y => y === 2028 || y === 2029 },
  { id: 'late', zh: '2030 年后', en: '2030 or later', test: y => y != null && y >= 2030 },
]
const SORTS = [
  { id: 'price', zh: '起价从低到高', en: 'Lowest starting price' },
  { id: 'left', zh: '剩余单位最多', en: 'Most units left' },
  { id: 'ready', zh: '最早交房', en: 'Ready soonest' },
  { id: 'name', zh: '名称', en: 'Name' },
]

function Chip({ on, onClick, children, testid }) {
  return (
    <button type="button" onClick={onClick} data-testid={testid}
      className={`h-8 shrink-0 rounded-full px-3 text-[13px] font-medium transition-colors ${on ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:ring-slate-300'}`}>
      {children}
    </button>
  )
}

function Row({ p }) {
  const { t } = useLang()
  const sold = p.units_total && p.units_left != null ? Math.round((1 - p.units_left / p.units_total) * 100) : null
  const state = p.state === 'kl' ? t('吉隆坡', 'KL') : t('雪兰莪', 'Selangor')
  const tenure = p.tenure === 'freehold' ? t('永久地契', 'Freehold') : p.tenure === 'leasehold' ? (p.lease_years ? t(`${p.lease_years} 年地契`, `${p.lease_years}-yr lease`) : t('租赁地契', 'Leasehold')) : null
  const beds = p.beds_min == null ? null : p.beds_min === p.beds_max ? t(`${p.beds_min} 房`, `${p.beds_min} bed`) : t(`${p.beds_min}–${p.beds_max} 房`, `${p.beds_min}–${p.beds_max} bed`)
  const price = p.price_min == null ? t('未公布价格', 'Price not published') : p.price_max && p.price_max !== p.price_min ? `${short(p.price_min)} – ${short(p.price_max)}` : t(`${short(p.price_min)} 起`, `From ${short(p.price_min)}`)
  const href = p.detail_id ? `#/launch/${p.detail_id}` : p.source_url
  const external = !p.detail_id
  return (
    <li className="rounded-2xl bg-white ring-1 ring-slate-200/80 px-4 py-3.5" data-testid={`all-row-${p.slug}`}>
      <a href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className="group block">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold leading-snug text-slate-900 group-hover:underline decoration-slate-300">{p.name}</h2>
            <div className="mt-0.5 text-[13px] text-slate-500">{['selangor', 'kuala lumpur'].includes(p.area.toLowerCase()) ? state : `${p.area} · ${state}`}</div>
          </div>
          <div className="shrink-0 text-right">
            <div className="text-[15px] font-semibold tabular-nums text-slate-900">{price}</div>
            {p.stage === 'upcoming'
              ? <div className="mt-0.5 text-[12px] font-medium text-blue-700">{t('即将开卖', 'Not on sale yet')}</div>
              : p.ready_year ? <div className="mt-0.5 text-[12px] text-slate-500">{t(`${p.ready_year} 年交房`, `Ready ${p.ready_year}`)}</div> : null}
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-slate-600">
          <span>{t(typeZh(p.type), p.type)}</span>
          {beds && <span>{beds}</span>}
          {tenure && <span>{tenure}</span>}
          {p.affordable && <span className="font-medium text-amber-700">{t('可负担房屋：需符合购买资格', 'Affordable scheme: eligibility rules apply')}</span>}
          {p.detail_id && <span className="font-semibold text-blue-700">{t('有详细分析 →', 'Full analysis →')}</span>}
        </div>
        {sold != null && p.stage !== 'upcoming' && (
          <div className="mt-2.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-slate-700" style={{ width: `${sold}%` }} />
            </div>
            <div className="mt-1 flex justify-between text-[11px] tabular-nums text-slate-500">
              <span>{t(`已售 ${sold}%`, `${sold}% sold`)}</span>
              <span>{t(`剩 ${p.units_left.toLocaleString()} / ${p.units_total.toLocaleString()} 个单位`, `${p.units_left.toLocaleString()} of ${p.units_total.toLocaleString()} units left`)}</span>
            </div>
          </div>
        )}
      </a>
    </li>
  )
}

export default function AllLaunches() {
  const { t } = useLang()
  const [state, setState] = useState('all')
  const [q, setQ] = useState('')
  const [price, setPrice] = useState('any')
  const [ready, setReady] = useState('any')
  const [showUpcoming, setShowUpcoming] = useState(true)
  const [showAffordable, setShowAffordable] = useState(true)
  const [sort, setSort] = useState('price')
  const [limit, setLimit] = useState(PAGE)

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const pmax = PRICE.find(x => x.id === price).max
    const rtest = READY.find(x => x.id === ready).test
    const r = ALL.filter(p =>
      (state === 'all' || p.state === state) &&
      (!needle || p.name.toLowerCase().includes(needle) || p.area.toLowerCase().includes(needle)) &&
      (pmax === Infinity || (p.price_min != null && p.price_min <= pmax)) &&
      (ready === 'any' || rtest(p.ready_year)) &&
      (showUpcoming || p.stage !== 'upcoming') &&
      (showAffordable || !p.affordable))
    const nz = (v, big) => (v == null ? big : v)
    const by = {
      price: (a, b) => nz(a.price_min, 1e12) - nz(b.price_min, 1e12),
      left: (a, b) => nz(b.units_left, -1) - nz(a.units_left, -1),
      ready: (a, b) => nz(a.ready_year, 9999) - nz(b.ready_year, 9999),
      name: (a, b) => a.name.localeCompare(b.name),
    }[sort]
    return r.sort(by)
  }, [state, q, price, ready, showUpcoming, showAffordable, sort])

  const nKL = ALL.filter(p => p.state === 'kl').length
  const nSel = ALL.length - nKL
  const reset = () => setLimit(PAGE)

  return (
    <div className="min-h-screen bg-[#f6f7f8] flex flex-col">
      <AppNav active="all" />
      <main className="flex-1 w-full max-w-3xl mx-auto px-3 sm:px-5 py-4 sm:py-8">
        <h1 className="text-[24px] sm:text-[28px] font-semibold leading-[1.1] tracking-[-0.02em] text-slate-900">{t('吉隆坡和雪兰莪全部新盘', 'All new launches in KL and Selangor')}</h1>
        <div className="mt-3 flex items-center gap-4 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 px-4 py-3 text-white" data-testid="all-scope">
          <b className="text-[38px] leading-none font-bold tabular-nums" data-testid="all-total">{ALL.length}</b>
          <div className="flex-1 min-w-0 text-[13px] font-medium leading-snug">{t('个新盘', 'new launches')}<div className="mt-0.5 text-[12px] font-normal text-white/90">{t('吉隆坡 ' + nKL + ' · 雪兰莪 ' + nSel, 'KL ' + nKL + ' · Selangor ' + nSel)}</div></div>
          <a href="#/map?launches=1" data-testid="all-to-map" className="shrink-0 inline-flex items-center gap-1 rounded-full bg-white px-3 py-2 text-[13px] font-semibold text-violet-700">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></svg>
            {t('地图', 'Map')}
          </a>
        </div>
        <p className="mt-1.5 text-[11px] text-slate-500">{'PropLaunch · ' + DATA.as_of}</p>

        <section className="mt-4 space-y-2.5 rounded-2xl bg-white p-3 ring-1 ring-slate-200/80" aria-label={t('筛选', 'Filters')}>
          <input type="search" value={q} onChange={e => { setQ(e.target.value); reset() }}
            placeholder={t('搜索楼盘名或地区，例如 Cheras', 'Search a project or area, e.g. Cheras')}
            className="h-10 w-full rounded-xl bg-slate-50 px-3 text-[14px] ring-1 ring-slate-200 placeholder:text-slate-400" data-testid="all-search" />
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            <Chip on={state === 'all'} onClick={() => { setState('all'); reset() }}>{t('全部', 'All')}</Chip>
            <Chip on={state === 'kl'} onClick={() => { setState('kl'); reset() }}>{t('吉隆坡', 'KL')}</Chip>
            <Chip on={state === 'sel'} onClick={() => { setState('sel'); reset() }}>{t('雪兰莪', 'Selangor')}</Chip>
            <span className="mx-1 w-px shrink-0 bg-slate-200" />
            {PRICE.map(x => <Chip key={x.id} on={price === x.id} onClick={() => { setPrice(x.id); reset() }}>{t(x.zh, x.en)}</Chip>)}
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            <span className="self-center shrink-0 pr-1 text-[12px] text-slate-500">{t('交房', 'Ready')}</span>
            {READY.map(x => <Chip key={x.id} on={ready === x.id} onClick={() => { setReady(x.id); reset() }}>{t(x.zh, x.en)}</Chip>)}
            <span className="mx-1 w-px shrink-0 bg-slate-200" />
            <Chip on={showUpcoming} onClick={() => { setShowUpcoming(v => !v); reset() }}>{t('含未开卖', 'Include not on sale')}</Chip>
            <Chip on={showAffordable} onClick={() => { setShowAffordable(v => !v); reset() }} testid="toggle-affordable">{t('含可负担房屋', 'Include affordable schemes')}</Chip>
          </div>
        </section>

        <div className="mt-4 flex items-center justify-between gap-3 px-1">
          <div className="text-[13px] font-medium text-slate-700" data-testid="all-count">{t(`${rows.length} 个项目`, `${rows.length} projects`)}{!showAffordable && <span className="font-normal text-slate-500">{t(`（已隐藏 ${N_AFF} 个可负担房屋）`, ` (${N_AFF} affordable schemes hidden)`)}</span>}</div>
          <label className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[13px] text-slate-600">
            {t('排序', 'Sort')}
            <select value={sort} onChange={e => { setSort(e.target.value); reset() }} className="h-8 rounded-lg bg-white px-2 text-[13px] ring-1 ring-slate-200">
              {SORTS.map(s => <option key={s.id} value={s.id}>{t(s.zh, s.en)}</option>)}
            </select>
          </label>
        </div>

        <ul className="mt-2 space-y-2" data-testid="all-list">
          {rows.slice(0, limit).map(p => <Row key={p.slug} p={p} />)}
        </ul>
        {rows.length === 0 && (
          <p className="mt-6 text-center text-[14px] text-slate-500">{t('没有符合条件的项目，试试放宽价格或交房年份。', 'No projects match. Try a wider price or ready year.')}</p>
        )}
        {rows.length > limit && (
          <button type="button" onClick={() => setLimit(l => l + PAGE)} className="mt-3 h-11 w-full rounded-full bg-white text-[14px] font-semibold text-slate-900 ring-1 ring-slate-200 hover:ring-slate-300">
            {t(`再显示 ${Math.min(PAGE, rows.length - limit)} 个（还有 ${rows.length - limit} 个）`, `Show ${Math.min(PAGE, rows.length - limit)} more (${rows.length - limit} left)`)}
          </button>
        )}
        <p className="mt-6 text-center text-[11px] leading-relaxed text-slate-500">
          {t('数据来源：PropLaunch 吉隆坡和雪兰莪新盘清单（proplaunch.my）。价格是开发商标价，单位数来自销售许可证。点项目名可打开原始页面核对。',
            'Source: PropLaunch new-launch listings for Kuala Lumpur and Selangor (proplaunch.my). Prices are developer list prices; unit counts come from sales permits. Tap a project to check its source page.')}
        </p>
      </main>
    </div>
  )
}
