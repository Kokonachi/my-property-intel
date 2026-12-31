import { LegalLinks } from '../components/ui.jsx'
import { useState } from 'react'
import { useLang } from '../lib/i18n.jsx'
import { LAUNCHES } from '../data/launches.js'
import { REAL, DATA_UPDATED } from '../data/real.js'
import ALL_LAUNCHES from '../data/all_launches.json' with { type: 'json' }
import MoreLaunches from '../components/MoreLaunches.jsx'
import SubscribeBox from '../components/SubscribeBox.jsx'
const ALL_LAUNCH_COUNT = ALL_LAUNCHES.projects.length
import { fmtRM } from '../data/properties.js'
import { useLoanAssumptions } from '../lib/loanAssumptions.js'
import { rankedLaunches, scoreBand, entryCostOf, areaCompletedStats } from '../lib/launchScore.js'
import { AppNav } from '../components/AppNav.jsx'
import { LoanPctControl } from '../components/LtvVerdict.jsx'
import { FirstBuyerNote, GoalPrompt, RentPrompt, LoansControl } from '../components/HolderSheet.jsx'
import { useHolder, GOALS } from '../lib/holderProfile.js'
import { CompareTiles, EntryFacts, BuyVsRent } from '../components/CompareTiles.jsx'
import { CompareTable } from '../components/CompareTable.jsx'

// Latest real data dates: newest dataset build (KV batch 2) and the iProperty asking-price snapshot used for some KL projects.
const IPROP_DATE = REAL.map(p => p.value_source?.date).filter(Boolean).sort().pop()

function ScoreMark({ score, overlay = false }) {
  const { t } = useLang()
  const b = scoreBand(score)
  if (overlay) return (
    <div className="pointer-events-none absolute top-3 right-3 rounded-xl bg-white px-2.5 py-1.5 text-right shadow-[0_4px_14px_rgba(15,23,42,.25)]" data-testid="score-mark">
      <div className="text-[24px] font-semibold tabular-nums leading-none tracking-tight" style={{ color: b.color }}>
        {score == null ? '—' : score.toFixed(1)}
      </div>
      <div className="text-[11px] font-medium text-slate-500 mt-0.5">{t(b.zh, b.en)}</div>
    </div>
  )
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
  const photo = p.render?.src || p.render?.card || p.render?.pin
  const entry = entryCostOf(s)
  const inst = s.v?.inst
  const home = goal === GOALS.home
  const area = s.area

  return (
    <article className="group overflow-hidden rounded-[1.35rem] bg-white ring-1 ring-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,.04)] hover:ring-slate-300 hover:shadow-[0_10px_30px_rgba(15,23,42,.10)] transition" data-testid={`score-card-${p.id}`}>
      <a href={`#/launch/${p.id}`} className="block">
        <div className="relative aspect-[16/10] sm:aspect-[2/1] overflow-hidden bg-slate-900">
          {photo ? (
            <img src={photo} alt="" className="w-full h-full object-cover transition duration-500 ease-out group-hover:scale-[1.03]" />
          ) : (
            <div className="w-full h-full grid place-items-center text-[13px] text-slate-400">{t('暂无效果图', 'No render yet')}</div>
          )}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-slate-950/80 via-slate-950/25 to-transparent" />
          <span className="pointer-events-none absolute top-3 left-3 rounded-md bg-white text-slate-900 text-[11px] font-semibold tracking-wide px-2 py-1">{t('新盘', 'NEW')}</span>
          {!home && <ScoreMark score={s.score} overlay />}
          <div className="absolute inset-x-0 bottom-0 px-4 pb-3.5 sm:px-5 sm:pb-4 text-white">
            <h2 className="text-[24px] sm:text-[28px] font-semibold leading-[1.1] tracking-[-0.02em]">{p.card_name || p.name}</h2>
            <div className="mt-1 text-[14px] sm:text-[15px] tabular-nums text-white/90">
              {s.price ? fmtRM(s.price) : t('待报价', 'Ask')}
              {s.typ?.size ? <span className="text-white/70"> · {s.typ.size.toLocaleString()} sqft</span> : null}
            </div>
          </div>
        </div>
      </a>
      <div className="px-3 pb-3 pt-3 sm:px-4 sm:pb-4 space-y-2.5">
        <div className="flex flex-wrap gap-1.5 px-1">
          <PremiumTag psf={s.psf} area={area} />
          {p.expected_completion_year ? <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[12px] font-medium text-slate-600">{t(`${p.expected_completion_year} 年交房`, `Ready ${p.expected_completion_year}`)}</span> : null}
        </div>
        {home && entry ? <EntryFacts entry={entry} inst={inst} className="px-1" /> : null}
        <a href={`#/launch/${p.id}`} className="block">
          {home
            ? <BuyVsRent v={s.v} currentRent={holder.currentRent} compact />
            : (inst != null && (s.v?.rentMo ?? y?.rentMo))
              ? <CompareTiles compact big inst={inst} rentMo={s.v?.rentMo ?? y?.rentMo} cash={s.v?.cash} v={s.v} />
              : null}
        </a>
      </div>
    </article>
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

      <main className="flex-1 max-w-xl lg:max-w-[64rem] mx-auto w-full px-3 sm:px-5 lg:px-6 py-3 sm:py-5 lg:py-8 space-y-2.5 lg:space-y-0 lg:grid lg:grid-cols-[minmax(0,21.5rem)_minmax(0,1fr)] lg:gap-6 lg:items-start">
        <aside className="space-y-2.5 lg:sticky lg:top-[88px]" data-testid="home-controls">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[24px] sm:text-[28px] font-semibold text-slate-900 leading-[1.1] tracking-[-0.02em]">{t('孟沙南新楼盘', 'New launches in Bangsar South')}</h1>
            <p className="mt-1.5 text-[13px] text-slate-500 leading-snug" data-testid="scope-line">
              {t(`收录 ${LAUNCHES.length} 个新盘，拿同区已建成楼盘做对照：二手成交中位 RM${area.medianPsf} psf（${area.n} 个楼盘）。`,
                `${LAUNCHES.length} launches, checked against completed projects nearby: resale median RM${area.medianPsf} psf (${area.n} projects).`)}
            </p>
          </div>
          {home && <FirstBuyerNote compact />}
        </div>

        <GoalPrompt />

        <section className="rounded-2xl bg-white p-2.5 ring-1 ring-slate-200/80 space-y-2" data-testid="assumptions">
          <LoanPctControl variant="header" className="rounded-xl bg-slate-50 border border-slate-200/80 px-2 py-1" />
          <LoansControl className="px-1" />
          {home && <RentPrompt compact />}
        </section>
        </aside>

        <div className="space-y-2.5" data-testid="home-results">
        <div className="flex flex-col gap-4">
          {rows.map(({ p, s }) => <RankCard key={p.id} p={p} s={s} goal={goal} />)}
        </div>

        {rows.length >= 2 && (
          <button type="button" data-testid="compare-all" onClick={() => setCompareOpen(true)}
            className="w-full h-11 rounded-full bg-slate-900 text-white text-[14px] font-medium">
            {t(`并排对比这 ${rows.length} 个新盘`, `Compare these ${rows.length} side by side`)}
          </button>
        )}
        <a href="#/all" data-testid="to-all-launches" className="flex items-center justify-between gap-3 rounded-2xl bg-white p-3.5 ring-1 ring-slate-200/80 hover:ring-slate-300 transition">
          <div>
            <div className="text-[14px] font-semibold text-slate-900">{t(`浏览吉隆坡与雪兰莪 ${ALL_LAUNCH_COUNT} 个新楼盘目录`, `Browse ${ALL_LAUNCH_COUNT} KL & Selangor new launches`)}</div>
            <div className="text-[12px] text-slate-500 mt-0.5">{t('按地区、类型、地契与价格筛选搜索', 'Filter and search by area, type, tenure & price')}</div>
          </div>
          <span className="shrink-0 text-[14px] font-semibold text-slate-700">→</span>
        </a>
        <MoreLaunches />
        <SubscribeBox source="home" />
        <a href="#/map" className="block text-center text-[13px] font-medium text-slate-600 hover:text-slate-900 py-1" data-testid="to-map">
          {t(`看同区 ${areaN} 个已建成楼盘的租金回报 →`, `See yields at ${areaN} completed projects nearby →`)}
        </a>
        <p className="text-center text-[11px] text-slate-400 pb-1" data-testid="data-updated">
          {t(`数据更新：${DATA_UPDATED} · 部分楼盘 iProperty 叫价 ${IPROP_DATE}`, `Data updated ${DATA_UPDATED} · iProperty asking prices for some projects ${IPROP_DATE}`)}
        </p>
        </div>
      </main>
      <footer className="py-5 border-t border-slate-200" data-testid="home-footer"><LegalLinks /></footer>
      {compareOpen && (
        <CompareTable items={rows} onClose={() => setCompareOpen(false)} />
      )}
    </div>
  )
}
