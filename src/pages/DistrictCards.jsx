import { useMemo } from 'react'
import { useLang, LangToggle } from '../lib/i18n.jsx'
import { REAL } from '../data/real.js'
import { yieldBand } from '../data/properties.js'
import { DISTRICTS, DISTRICT_NAMES, SUBAREAS, inRegion, projectRegion } from '../lib/districts.js'
import { areaStats, TRUST } from '../lib/beginner.js'
import { useLoanAssumptions } from '../lib/loanAssumptions.js'
import { useHolder } from '../lib/holderProfile.js'
import { useMode } from '../lib/mode.js'
import { TabBar, LoanSheet, LoansChoice, ModeSwitch } from '../components/Beginner.jsx'
import { useState } from 'react'

const norm = s => String(s || '').toLowerCase().replace(/\s+/g, '')

/** Live area search for the card screen: district names (zh/en) first, then sub-areas (parliament areas)
 *  and project names, each shown on its parent district card with a small "matched" line. */
function searchDistricts(query) {
  const q = norm(query)
  const hit = {} // district -> { sub: Set, proj: Set, direct: bool }
  const put = (d, kind, label) => {
    if (!d || !DISTRICT_NAMES[d]) return
    const h = hit[d] || (hit[d] = { subs: [], projs: [], direct: false })
    if (kind === 'direct') h.direct = true
    if (kind === 'sub' && label && !h.subs.includes(label)) h.subs.push(label)
    if (kind === 'proj' && label && !h.projs.includes(label)) h.projs.push(label)
  }
  const subByCode = new Map(SUBAREAS.map(a => [a.code, a]))
  for (const d of DISTRICTS) {
    const n = DISTRICT_NAMES[d.name]
    if ([n.zh, n.en, d.name].some(x => norm(x).includes(q))) put(d.name, 'direct')
  }
  for (const a of SUBAREAS) {
    if ([a.name, a.zh].some(x => norm(x).includes(q))) {
      put(a.district, 'sub', { zh: a.zh, en: a.name, code: a.code })
    }
  }
  for (const p of REAL) {
    // also match the project's area name in either language (e.g. 孟沙 / Bangsar), shown by the area's zh/en name
    const areaHit = !norm(p.name).includes(q) && [p.area_en, p.area_zh].some(x => x && norm(x).includes(q))
    if (!norm(p.name).includes(q) && !areaHit) continue
    const r = projectRegion(p)
    const sub = r.sub ? subByCode.get(r.sub) : null
    // a project match points to its sub-area when known, so tapping the card can open on that sub-area
    put(r.district, 'proj', { ...(areaHit ? { zh: p.area_zh || p.area_en || p.name, en: p.area_en || p.name } : { zh: p.name, en: p.name }), sub: sub ? { zh: sub.zh, en: sub.name, code: sub.code } : null })
  }
  return hit
}


const onMap = p => p.lat != null && p.lng != null
const pct0 = v => `${Math.round(v * 100)}%`

/** Opening option B: one big card per district (name, big average yield, share of projects that earn monthly). */
export default function DistrictCards() {
  const { t, L } = useLang()
  const { loan } = useLoanAssumptions()
  const { holder } = useHolder()
  const { pro } = useMode()
  const [loanOpen, setLoanOpen] = useState(false)
  const [query, setQuery] = useState('')
  const q = norm(query)
  const hits = useMemo(() => (q ? searchDistricts(q) : null), [q])
  const target = d => {
    // Matched via a sub-area or a project whose sub-area is known: open the map on that sub-area.
    const h = hits?.[d]
    if (!h || h.direct) return `#/map?d=${encodeURIComponent(d)}`
    // Only a sub-area whose own name matched; a project match opens its district (the card itself is district-level).
    const code = h.subs[0]?.code
    return `#/map?d=${encodeURIComponent(d)}${code ? `&s=${encodeURIComponent(code)}` : ''}`
  }
  const matchLine = d => {
    const h = hits?.[d]
    if (!h || h.direct) return null
    const list = [...h.subs, ...h.projs.map(x => ({ zh: x.zh, en: x.en }))]
    const uniq = [...new Map(list.map(x => [x.zh + '|' + x.en, x])).values()]
    const names = uniq.slice(0, 2).map(x => L(x))
    const more = uniq.length - names.length
    return names.length ? t(`包含 ${names.join('、')}${more > 0 ? ` 等 ${uniq.length} 个` : ''}`, `includes ${names.join(', ')}${more > 0 ? ` +${more}` : ''}`) : null
  }
  const cards = useMemo(() => DISTRICTS.map(d => {
    const sel = { level: 'district', key: d.name }
    return { d, st: areaStats(REAL.filter(p => onMap(p) && inRegion(p, sel)), loan) }
  }).sort((a, b) => (b.st.n >= 3) - (a.st.n >= 3) || (b.st.earnShare ?? -1) - (a.st.earnShare ?? -1) || (b.st.avg ?? 0) - (a.st.avg ?? 0)), [loan])
  const shown = hits ? cards.filter(({ d }) => hits[d.name]) : cards

  return (
    <div className="min-h-full bg-[#f6f7f8] pb-20" data-testid="district-cards">
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur border-b border-slate-200 h-14 px-3 flex items-center gap-2">
        <div className="min-w-0 flex-1 font-bold text-[17px] text-slate-900 truncate">{holder.loansAnswered ? t('选一个地区', 'Pick an area') : t('先回答一个问题', 'One quick question')}</div>
        <ModeSwitch className="!shadow-none" />
        <LangToggle className="!shadow-none" />
      </header>
      <main className="max-w-xl mx-auto px-3 py-3 space-y-2.5">
        {!holder.loansAnswered ? (
          // One question first; the cards appear as soon as it is answered.
          <section className="rounded-2xl bg-white ring-1 ring-slate-200/80 p-4 mt-6" data-testid="loans-question"><LoansChoice /></section>
        ) : <>
        <div className="flex items-center gap-2 rounded-full bg-white ring-1 ring-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,.04)] pl-4 pr-2 h-12" data-testid="area-search-box">
          <svg width="17" height="17" viewBox="0 0 16 16" fill="none" stroke="#0f172a" strokeWidth="2" aria-hidden="true" className="shrink-0"><circle cx="7" cy="7" r="5" /><path d="m11 11 3.5 3.5" /></svg>
          <input value={query} onChange={e => setQuery(e.target.value)} type="search" enterKeyHint="search"
            placeholder={t('搜索地区，例如 Petaling Jaya / 八打灵', 'Search area, e.g. Petaling Jaya')}
            aria-label={t('搜索地区', 'Search area')} data-testid="area-search"
            className="flex-1 min-w-0 bg-transparent text-[14px] outline-none placeholder:text-slate-400 [&::-webkit-search-cancel-button]:hidden" />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label={t('清除', 'Clear')} data-testid="area-search-clear"
              className="shrink-0 w-8 h-8 rounded-full bg-slate-100 text-slate-600 text-[14px]">✕</button>
          )}
        </div>
        <a href="#/map" data-testid="see-all-map" className="flex items-center justify-between rounded-2xl bg-slate-900 text-white px-4 h-14">
          <span className="text-[16px] font-semibold">{t('看全部地图', 'See the whole map')}</span>
          <span aria-hidden="true" className="text-[20px]">→</span>
        </a>
        {shown.map(({ d, st }) => {
          const ml = matchLine(d.name)
          const name = L(DISTRICT_NAMES[d.name])
          const ok = st.n >= 3
          return (
            <a key={d.name} href={target(d.name)} data-testid={`dcard-${d.name}`}
              className="block rounded-2xl bg-white ring-1 ring-slate-200/80 px-4 py-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[17px] font-bold text-slate-900 truncate">{name}</div>
                  {ml && <div className="mt-0.5 text-[12px] text-slate-500 truncate" data-testid="dcard-match">{ml}</div>}
                </div>
                <span aria-hidden="true" className="text-slate-400 text-[18px]">›</span>
              </div>
              {ok ? (
                <div className="mt-1.5 grid grid-cols-2 gap-3">
                  <div>
                    <div className="text-[34px] font-bold leading-none tabular-nums" style={{ color: yieldBand(st.avg).color }}>{st.avg.toFixed(1)}%</div>
                    <div className="mt-1 text-[12px] text-slate-600">{t('平均回报', 'average yield')}</div>
                  </div>
                  <div>
                    <div className="text-[34px] font-bold leading-none tabular-nums text-[#176b45]">{pct0(st.earnShare)}</div>
                    <div className="mt-1 text-[12px] text-slate-600">{t(`楼盘每月能赚钱 · 贷款 ${loan.ltv}%`, `earn monthly · ${loan.ltv}% loan`)}</div>
                  </div>
                </div>
              ) : (
                <div className="mt-1.5 text-[14px] text-slate-500">{t('数据太少，先不算', 'Too little data to show')}</div>
              )}
              {pro && (
                <div className="mt-2 flex items-center gap-1.5 text-[12px] text-slate-600" data-testid="dcard-pro">
                  <i className="w-2 h-2 rounded-full inline-block" style={{ background: TRUST[st.n ? st.level : 'low'].dot }} />
                  {t(`${st.n} 个楼盘有租金数据 / 共 ${st.total} 个`, `${st.n} with rent data / ${st.total} projects`)}
                  {ok ? <span>· {t(`回报 5% 以上 ${pct0(st.ge5Share)}`, `${pct0(st.ge5Share)} yield 5%+`)}</span> : null}
                </div>
              )}
            </a>
          )
        })}
        {q && !shown.length && (
          <div className="rounded-2xl bg-white ring-1 ring-slate-200/80 px-4 py-6 text-center" data-testid="area-search-empty">
            <div className="text-[15px] text-slate-700">{t('没找到这个地区', 'No area found')}</div>
            <button type="button" onClick={() => setQuery('')} className="mt-3 h-10 px-5 rounded-full border border-slate-300 text-[14px] font-medium text-slate-800" data-testid="area-search-empty-clear">{t('清除搜索', 'Clear search')}</button>
          </div>
        )}
        </>}
      </main>
      <TabBar active="map" onLoan={() => setLoanOpen(true)} />
      {loanOpen && <LoanSheet onClose={() => setLoanOpen(false)} />}
    </div>
  )
}
