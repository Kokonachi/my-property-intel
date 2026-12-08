import { useMemo } from 'react'
import { useLang, LangToggle } from '../lib/i18n.jsx'
import { REAL } from '../data/real.js'
import { yieldBand } from '../data/properties.js'
import { DISTRICTS, DISTRICT_NAMES, inRegion } from '../lib/districts.js'
import { areaStats, TRUST } from '../lib/beginner.js'
import { useLoanAssumptions } from '../lib/loanAssumptions.js'
import { useHolder } from '../lib/holderProfile.js'
import { useMode } from '../lib/mode.js'
import { TabBar, LoanSheet, LoansChoice, ModeSwitch } from '../components/Beginner.jsx'
import { useState } from 'react'

const onMap = p => p.lat != null && p.lng != null
const pct0 = v => `${Math.round(v * 100)}%`

/** Opening option B: one big card per district (name, big average yield, share of projects that earn monthly). */
export default function DistrictCards() {
  const { t, L } = useLang()
  const { loan } = useLoanAssumptions()
  const { holder } = useHolder()
  const { pro } = useMode()
  const [loanOpen, setLoanOpen] = useState(false)
  const cards = useMemo(() => DISTRICTS.map(d => {
    const sel = { level: 'district', key: d.name }
    return { d, st: areaStats(REAL.filter(p => onMap(p) && inRegion(p, sel)), loan) }
  }).sort((a, b) => (b.st.n >= 3) - (a.st.n >= 3) || (b.st.earnShare ?? -1) - (a.st.earnShare ?? -1) || (b.st.avg ?? 0) - (a.st.avg ?? 0)), [loan])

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
        <a href="#/map" data-testid="see-all-map" className="flex items-center justify-between rounded-2xl bg-slate-900 text-white px-4 h-14">
          <span className="text-[16px] font-semibold">{t('看全部地图', 'See the whole map')}</span>
          <span aria-hidden="true" className="text-[20px]">→</span>
        </a>
        {cards.map(({ d, st }) => {
          const name = L(DISTRICT_NAMES[d.name])
          const ok = st.n >= 3
          return (
            <a key={d.name} href={`#/map?d=${encodeURIComponent(d.name)}`} data-testid={`dcard-${d.name}`}
              className="block rounded-2xl bg-white ring-1 ring-slate-200/80 px-4 py-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[17px] font-bold text-slate-900 truncate">{name}</div>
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
        </>}
      </main>
      <TabBar active="map" onLoan={() => setLoanOpen(true)} />
      {loanOpen && <LoanSheet onClose={() => setLoanOpen(false)} />}
    </div>
  )
}
