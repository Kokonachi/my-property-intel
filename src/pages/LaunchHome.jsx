import { LegalLinks } from '../components/ui.jsx'
import { useState } from 'react'
import { useKept } from '../lib/nav.js'
import { useLang } from '../lib/i18n.jsx'
import { LAUNCHES } from '../data/launches.js'
import { REAL, DATA_UPDATED } from '../data/real.js'
import { useCatalog, CatalogSearch, CatalogList } from '../components/LaunchCatalog.jsx'
import SubscribeBox from '../components/SubscribeBox.jsx'
import { NOTIFICATIONS_READY } from '../lib/features.js'
import { fmtRM } from '../data/properties.js'
import { useLoanAssumptions } from '../lib/loanAssumptions.js'
import { rankedLaunches, entryCostOf, areaCompletedStats } from '../lib/launchScore.js'
import { AppNav } from '../components/AppNav.jsx'
import { LoanPctControl } from '../components/LtvVerdict.jsx'
import { FirstBuyerNote, RentPrompt, LoansControl } from '../components/HolderSheet.jsx'
import { useHolder } from '../lib/holderProfile.js'
import { EntryFacts, BuyVsRent } from '../components/CompareTiles.jsx'
import { CompareTable } from '../components/CompareTable.jsx'

// Latest real data dates: newest dataset build (KV batch 2) and the iProperty asking-price snapshot used for some KL projects.
const IPROP_DATE = REAL.map(p => p.value_source?.date).filter(Boolean).sort().pop()

/** "x% above completed projects nearby" — the first thing a buyer should know about a new-launch price. */
function PremiumTag({ psf, area }) {
  const { t } = useLang()
  if (!psf || !area?.medianPsf) return null
  const d = (psf / area.medianPsf - 1) * 100
  const up = d >= 0
  const near = Math.abs(d) < 2 // rounds to 0% or 1%: too close to call either way
  return (
    <span
      className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[12px] font-medium ring-1 ${near ? 'bg-slate-100 text-slate-700 ring-slate-200' : up ? 'bg-amber-50 text-amber-800 ring-amber-200' : 'bg-emerald-50 text-emerald-800 ring-emerald-200'}`}
      data-testid="premium-tag"
      title={t(`表价每平方尺 RM${Math.round(psf)}；同区已建成楼盘成交中位 RM${area.medianPsf}（${area.n} 个楼盘）`, `List RM${Math.round(psf)} psf; completed projects nearby transact at a median RM${area.medianPsf} psf (${area.n} projects)`)}
    >
      {near ? t('和同区二手差不多', 'About the same as resale nearby') : up
        ? t(`比同区二手贵 ${Math.round(d)}%`, `${Math.round(d)}% above resale nearby`)
        : t(`比同区二手便宜 ${Math.round(-d)}%`, `${Math.round(-d)}% below resale nearby`)}
    </span>
  )
}

function RankCard({ p, s }) {
  const { t } = useLang()
  const { holder, firstHome } = useHolder()
  const photo = p.render?.src || p.render?.card || p.render?.pin
  const entry = entryCostOf(s, firstHome)
  const inst = s.v?.inst
  const area = s.area

  return (
    <article className="group overflow-hidden rounded-[1.35rem] bg-white ring-1 ring-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,.04)] hover:ring-slate-300 hover:shadow-[0_10px_30px_rgba(15,23,42,.10)] transition" data-testid={`score-card-${p.id}`}>
      <a href={`#/launch/${p.id}`} className="block">
        <div className="relative aspect-[16/10] sm:aspect-[2/1] overflow-hidden bg-slate-900">
          {photo ? (
            <img src={photo} alt="" className="w-full h-full object-cover transition duration-500 ease-out group-hover:scale-[1.03]" />
          ) : (
            <div className="w-full h-full grid place-items-center text-[13px] text-slate-500">{t('暂无效果图', 'No render yet')}</div>
          )}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-slate-950/80 via-slate-950/25 to-transparent" />
          <span className="pointer-events-none absolute top-3 left-3 rounded-md bg-white text-slate-900 text-[12px] font-semibold tracking-wide px-2 py-1">{t('新盘', 'NEW')}</span>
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
        {entry ? <EntryFacts entry={entry} inst={inst} className="px-1" /> : null}
        <a href={`#/launch/${p.id}`} className="block">
          <BuyVsRent v={s.v} currentRent={holder.currentRent} compact />
        </a>
      </div>
    </article>
  )
}

export default function LaunchHome() {
  const { t } = useLang()
  const { loan } = useLoanAssumptions()
  const { holder, firstHome } = useHolder()
  const [settingsOpen, setSettingsOpen] = useKept('home-settings', false)
  const [compareOpen, setCompareOpen] = useState(false)
  const catalog = useCatalog()
  const rows = rankedLaunches(LAUNCHES.filter(p => catalog.detailIds.has(p.id)), { rate: loan.rate, years: loan.years, ltv: loan.ltv, sortBy: 'entry', firstHome })
  const areaN = REAL.filter(p => p.area === 'bss').length
  const area = areaCompletedStats('bss')

  return (
    <div className="min-h-full bg-[#f6f7f8] flex flex-col" data-testid="launch-home">
      <AppNav active="launches" />

      <main className="flex-1 max-w-xl lg:max-w-[64rem] mx-auto w-full px-3 sm:px-5 lg:px-6 py-3 sm:py-5 lg:py-8 space-y-2.5 lg:space-y-0 lg:grid lg:grid-cols-[minmax(0,21.5rem)_minmax(0,1fr)] lg:gap-6 lg:items-start">
        <aside className="space-y-2.5 lg:sticky lg:top-[88px]" data-testid="home-controls">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[24px] sm:text-[28px] font-semibold text-slate-900 leading-[1.1] tracking-[-0.02em]">{t('吉隆坡和雪兰莪新楼盘', 'New launches in KL & Selangor')}</h1>
          </div>
          <FirstBuyerNote compact />
        </div>

        <CatalogSearch c={catalog} />

        <section className="rounded-2xl bg-white ring-1 ring-slate-200/80" data-testid="assumptions">
          <button type="button" onClick={() => setSettingsOpen(o => !o)} aria-expanded={settingsOpen} data-testid="assumptions-toggle"
            className="flex min-h-11 w-full items-center justify-between gap-3 px-3.5 py-2 text-left text-[13px] text-slate-700 lg:hidden">
            <span className="min-w-0 truncate">{t(`贷款 ${loan.ltv}% · 名下 ${holder.loans || 0} 笔房贷`, `${loan.ltv}% loan · ${holder.loans || 0} home loans`)}{holder.currentRent > 0 ? t(` · 现租 ${fmtRM(holder.currentRent)}`, ` · rent ${fmtRM(holder.currentRent)}`) : ''}</span>
            <span className="shrink-0 font-semibold text-blue-700">{settingsOpen ? t('收起', 'Close') : t('改', 'Edit')}</span>
          </button>
          <div className={`space-y-2 p-2.5 max-lg:pt-0 ${settingsOpen ? '' : 'max-lg:hidden'}`}>
            <LoanPctControl variant="header" className="rounded-xl bg-slate-50 border border-slate-200/80 px-2 py-1" />
            <LoansControl className="px-1" />
            <RentPrompt compact />
          </div>
        </section>
        </aside>

        <div className="space-y-2.5" data-testid="home-results">
        {rows.length > 0 && (
          <div className="px-1" data-testid="scope-line">
            <h2 className="text-[17px] font-semibold text-slate-900">{t(`有详细分析的 ${rows.length} 个`, `${rows.length} with full analysis`)}</h2>
          </div>
        )}
        <div className="flex flex-col gap-4">
          {rows.map(({ p, s }) => <RankCard key={p.id} p={p} s={s} />)}
        </div>
        {rows.length > 0 && (
          <p className="px-1 text-[12px] leading-snug text-slate-500" data-testid="scope-note">
            {t(`这几个都在孟沙南，拿同区已建成楼盘做对照：二手成交中位价是每平方尺 RM${area.medianPsf}（${area.n} 个楼盘）。`,
              `All in Bangsar South, checked against completed projects nearby: resale median RM${area.medianPsf} per sqft (${area.n} projects).`)}
          </p>
        )}

        {rows.length >= 2 && (
          <button type="button" data-testid="compare-all" onClick={() => setCompareOpen(true)}
            className="w-full h-11 rounded-full bg-slate-900 text-white text-[14px] font-medium">
            {t(`并排对比这 ${rows.length} 个新盘`, `Compare these ${rows.length} side by side`)}
          </button>
        )}
        <CatalogList c={catalog} />
        {NOTIFICATIONS_READY && <SubscribeBox source="home" />}
        <a href="#/map?q=Bangsar%20South" className="block text-center text-[13px] font-medium text-slate-600 hover:text-slate-900 py-3" data-testid="to-map">
          {t(`看孟沙南 ${areaN} 个已建成楼盘 →`, `See ${areaN} completed Bangsar South projects →`)}
        </a>
        <p className="text-center text-[12px] text-slate-500 pb-1" data-testid="data-updated">
          {t(`数据更新：${DATA_UPDATED} · 部分楼盘用叫价 ${IPROP_DATE}`, `Data updated ${DATA_UPDATED} · asking prices for some projects ${IPROP_DATE}`)}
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
