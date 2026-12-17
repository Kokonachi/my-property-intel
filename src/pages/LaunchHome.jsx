import { useState } from 'react'
import { useLang } from '../lib/i18n.jsx'
import { LAUNCHES } from '../data/launches.js'
import { REAL } from '../data/real.js'
import { fmtRM } from '../data/properties.js'
import { useLoanAssumptions } from '../lib/loanAssumptions.js'
import { rankedLaunches, scoreBand, entryCostOf, areaCompletedStats } from '../lib/launchScore.js'
import { AppNav } from '../components/AppNav.jsx'
import { LoanPctControl } from '../components/LtvVerdict.jsx'
import { FirstBuyerNote, GoalPrompt, RentPrompt, LoansControl } from '../components/HolderSheet.jsx'
import { useHolder, GOALS } from '../lib/holderProfile.js'
import { CompareTiles, EntryFacts, BuyVsRent } from '../components/CompareTiles.jsx'
import { CompareTable } from '../components/CompareTable.jsx'

function ScoreMark({ score }) {
  const { t } = useLang()
  const b = scoreBand(score)
  return (
    <div className="shrink-0 text-right" data-testid="score-mark">
      <div className="text-[22px] font-semibold tabular-nums leading-none tracking-tight" style={{ color: b.color }}>
        {score == null ? '—' : score.toFixed(1)}
      </div>
      <div className="text-[10px] font-medium text-slate-500 mt-0.5">{t(b.zh, b.en)}</div>
    </div>
  )
}

/** "x% above completed projects nearby" — the first thing a buyer should know about a new-launch price. */
function PremiumTag({ psf, area }) {
  const { t } = useLang()
  if (!psf || !area?.medianPsf) return null
  const d = (psf / area.medianPsf - 1) * 100
  const up = d >= 0
  return (
    <span
      className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ${up ? 'bg-amber-50 text-amber-800 ring-amber-200' : 'bg-emerald-50 text-emerald-800 ring-emerald-200'}`}
      data-testid="premium-tag"
      title={t(`表价 RM${Math.round(psf)} psf；同区已建成楼盘成交中位 RM${area.medianPsf} psf（${area.n} 个楼盘）`, `List RM${Math.round(psf)} psf; completed projects nearby transact at a median RM${area.medianPsf} psf (${area.n} projects)`)}
    >
      {up
        ? t(`比同区二手贵 ${Math.round(d)}%`, `${Math.round(d)}% above resale nearby`)
        : t(`比同区二手便宜 ${Math.round(-d)}%`, `${Math.round(-d)}% below resale nearby`)}
    </span>
  )
}

function RankCard({ p, s, goal }) {
  const { t } = useLang()
  const { holder } = useHolder()
  const y = s.yields
  const photo = p.render?.card || p.render?.pin || p.render?.src
  const entry = entryCostOf(s)
  const inst = s.v?.inst
  const home = goal === GOALS.home
  const area = s.area

  return (
    <div className="t-card group flex flex-col gap-2 rounded-2xl bg-white p-2.5 pr-3 ring-1 ring-slate-200/80" data-testid={`score-card-${p.id}`}>
      <a href={`#/launch/${p.id}`} className="flex gap-3">
        <div className="t-photo relative shrink-0 w-24 h-24 sm:w-[104px] sm:h-[104px] rounded-xl overflow-hidden bg-slate-100">
          {photo ? (
            <img src={photo} alt="" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full grid place-items-center text-[11px] text-slate-400 px-2 text-center">{t('暂无效果图', 'No render yet')}</div>
          )}
          <span className="pointer-events-none absolute top-1.5 left-1.5 rounded-md bg-white/95 text-slate-800 text-[9px] font-semibold tracking-wide px-1.5 py-0.5 shadow-sm">{t('新盘', 'NEW')}</span>
        </div>
        <div className="min-w-0 flex-1 flex flex-col justify-center py-0.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="font-semibold text-[15px] text-slate-900 leading-snug truncate">{p.card_name || p.name}</div>
              <div className="mt-0.5 text-[13px] tabular-nums text-slate-700">
                {s.price ? fmtRM(s.price) : t('待报价', 'Ask')}
                {s.typ?.size ? <span className="text-slate-400 font-normal"> · {s.typ.size.toLocaleString()} sqft</span> : null}
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                <PremiumTag psf={s.psf} area={area} />
                {p.expected_completion_year ? <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">{t(`${p.expected_completion_year} 年交房`, `Ready ${p.expected_completion_year}`)}</span> : null}
              </div>
            </div>
            {!home && <ScoreMark score={s.score} />}
          </div>
          {home && entry ? <EntryFacts entry={entry} inst={inst} className="mt-1.5" /> : null}
        </div>
      </a>
      <a href={`#/launch/${p.id}`} className="block">
        {home
          ? <BuyVsRent v={s.v} currentRent={holder.currentRent} compact />
          : (inst != null && (s.v?.rentMo ?? y?.rentMo))
            ? <CompareTiles compact inst={inst} rentMo={s.v?.rentMo ?? y?.rentMo} cash={s.v?.cash} v={s.v} />
            : null}
      </a>
    </div>
  )
}

export default function LaunchHome() {
  const { t } = useLang()
  const { loan } = useLoanAssumptions()
  const { goal, holder } = useHolder()
  const [compareOpen, setCompareOpen] = useState(false)
  const home = goal === GOALS.home
  const rows = rankedLaunches(LAUNCHES, { rate: loan.rate, years: loan.years, ltv: loan.ltv, sortBy: home ? 'entry' : 'score' })
  const areaN = REAL.filter(p => p.area === 'bss').length
  const area = areaCompletedStats('bss')

  return (
    <div className="min-h-full bg-[#f6f7f8] flex flex-col" data-testid="launch-home" data-goal={goal || 'none'}>
      <AppNav active="launches" />

      <main className="flex-1 max-w-xl mx-auto w-full px-3 sm:px-5 py-3 sm:py-5 space-y-2.5">
        <section className="t-enter -mx-3 sm:mx-0 overflow-hidden sm:rounded-[1.5rem] bg-white sm:ring-1 sm:ring-slate-200/80" data-testid="home-hero">
          <div className="grid grid-cols-2 gap-0.5 bg-slate-200">
            {rows.slice(0, 2).map(({ p }) => (
              <a key={p.id} href={`#/launch/${p.id}`} className="t-photo block aspect-[4/5] sm:aspect-[5/4] overflow-hidden bg-slate-200">
                <img src={p.render?.src || p.render?.card} alt={p.card_name || p.name} className="h-full w-full object-cover" />
              </a>
            ))}
          </div>
          <div className="px-4 pt-5 pb-5 sm:px-6 sm:pt-6 sm:pb-6">
            <div className="flex items-start justify-between gap-3">
              <h1 className="text-[30px] sm:text-[38px] font-semibold leading-[1.05] tracking-[-0.03em] text-slate-900">{t('孟沙南新楼盘', 'New launches in Bangsar South')}</h1>
              {home && <FirstBuyerNote compact />}
            </div>
            <p className="mt-2 text-[15px] leading-snug text-slate-600" data-testid="scope-line">
              {t(`收录 ${LAUNCHES.length} 个新盘，拿同区 ${area.n} 个已建成楼盘的二手成交价做对照。`,
                `${LAUNCHES.length} launches, priced against resale at ${area.n} completed projects nearby.`)}
            </p>
            <div className="mt-5 border-t border-slate-200 pt-4">
              <div className="text-[13px] font-medium text-slate-500">{t('同区二手成交中位价', 'Resale median next door')}</div>
              <div className="mt-1 text-[44px] sm:text-[52px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-slate-900">RM{area.medianPsf}<span className="ml-1 text-[18px] font-medium tracking-normal text-slate-500">psf</span></div>
            </div>
            <div className="mt-5 flex flex-col sm:flex-row gap-2">
              {rows.length >= 2 && (
                <button type="button" onClick={() => setCompareOpen(true)} className="t-btn h-12 sm:flex-1 rounded-full bg-slate-900 px-5 text-[15px] font-semibold text-white">
                  {t(`对比这 ${rows.length} 个新盘`, `Compare the ${rows.length} launches`)}
                </button>
              )}
              <a href="#/map" className="t-btn h-12 sm:flex-1 grid place-items-center rounded-full bg-slate-100 px-5 text-[15px] font-semibold text-slate-900">
                {t('在地图上看租金回报', 'See yields on the map')}
              </a>
            </div>
          </div>
        </section>

        <GoalPrompt />

        <section className="rounded-2xl bg-white p-2.5 ring-1 ring-slate-200/80 space-y-2" data-testid="assumptions">
          <LoanPctControl variant="header" className="rounded-xl bg-slate-50 border border-slate-200/80 px-2 py-1" />
          <LoansControl className="px-1" />
          {home && <RentPrompt compact />}
        </section>

        <div className="flex flex-col gap-2.5">
          {rows.map(({ p, s }) => <RankCard key={p.id} p={p} s={s} goal={goal} />)}
        </div>

        {rows.length >= 2 && (
          <button type="button" data-testid="compare-all" onClick={() => setCompareOpen(true)}
            className="t-btn w-full h-12 rounded-full bg-slate-900 text-white text-[15px] font-semibold">
            {t(`对比这 ${rows.length} 个新盘`, `Compare the ${rows.length} launches`)}
          </button>
        )}
        <a href="#/map" className="block text-center text-[13px] font-medium text-slate-600 hover:text-slate-900 py-1" data-testid="to-map">
          {t(`看同区 ${areaN} 个已建成楼盘的租金回报 →`, `See yields at ${areaN} completed projects nearby →`)}
        </a>
        <p className="pt-2 text-center text-[11px] text-slate-500">{t('图片：开发商效果图（riverpark.com.my；The Edge）', 'Images: developer renders (riverpark.com.my; The Edge)')}</p>
      </main>
      {compareOpen && (
        <CompareTable items={rows} onClose={() => setCompareOpen(false)} />
      )}
    </div>
  )
}
