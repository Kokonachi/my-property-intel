// Pilot: dark "investor view" of a new-launch detail page (#/launch/<id>/pro).
// Borrowed from dark glass dashboards: verdict-first title, one next-action card,
// status-coloured bars, number capsules. Glass is used only where content sits
// over the photo and for the floating nav; long content stays on solid cards.
import { useMemo, useState } from 'react'
import { useLang, LangToggle } from '../lib/i18n.jsx'
import { typRentPsf } from '../data/launches.js'
import { typYields, discountToTargetGross } from '../lib/launchYield.js'
import { cashVsRent } from '../lib/mortgage.js'
import { launchScore, scoreBand, entryCostOf } from '../lib/launchScore.js'
import { useLoanAssumptions } from '../lib/loanAssumptions.js'

const POS = '#34d399' // emerald-400: rent covers the instalment
const NEG = '#fb923c' // orange-400: you top up every month
const money = v => (v == null || Number.isNaN(v) ? '—' : `RM${Math.round(Math.abs(v)).toLocaleString('en-MY')}`)
const pct = v => (v == null || Number.isNaN(v) ? '—' : `${v.toFixed(2)}%`)

function room(typ, t) {
  if (typ.beds == null) return ''
  return typ.beds <= 0 ? t('套房', 'Studio') : t(`${typ.beds} 房`, `${typ.beds}-bed`)
}

/** Monthly net cash for each priced typology, at the user's loan assumptions. */
function typRows(p, loan) {
  return p.typologies
    .filter(ty => ty.price_from && ty.size)
    .map(ty => {
      const { psf } = typRentPsf(ty)
      if (!psf) return null
      const rentMo = psf * ty.size
      const v = cashVsRent({ price: ty.price_from, rentMo, ltv: loan.ltv, rate: loan.rate, years: loan.years, maintMo: (p.maint_psf || 0) * ty.size })
      const y = typYields({ size: ty.size, price: ty.price_from, rentPsf: psf, maintPsf: p.maint_psf })
      return v ? { ty, v, y, psf } : null
    })
    .filter(Boolean)
}

function Ring({ value, color, label }) {
  const r = 22
  const c = 2 * Math.PI * r
  const f = Math.max(0, Math.min(1, value ?? 0))
  return (
    <div className="relative shrink-0" style={{ width: 56, height: 56 }}>
      <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden>
        <circle cx="28" cy="28" r={r} fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="5" />
        <circle cx="28" cy="28" r={r} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round"
          strokeDasharray={`${c * f} ${c}`} transform="rotate(-90 28 28)" />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-[13px] font-semibold tabular-nums text-white">{label}</div>
    </div>
  )
}

function Capsule({ label, value, tone }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[.07] ring-1 ring-white/10 px-2.5 py-1 text-[12px] whitespace-nowrap">
      <span className="text-slate-400">{label}</span>
      <span className="font-semibold tabular-nums" style={{ color: tone || '#fff' }}>{value}</span>
    </span>
  )
}

function CashBars({ rows, sel, onSel, t }) {
  const max = Math.max(1, ...rows.map(r => Math.abs(r.v.cash)))
  const H = 150 // px for the full scale, split above/below zero
  const hasPos = rows.some(r => r.v.cash > 0)
  const hasNeg = rows.some(r => r.v.cash < 0)
  const up = hasPos ? (hasNeg ? H * 0.5 : H) : 8
  const down = hasNeg ? (hasPos ? H * 0.5 : H) : 8
  const scale = (hasPos && hasNeg ? H * 0.5 : H) / max
  return (
    <div>
      <div className="flex items-stretch gap-2" role="list">
        {rows.map(r => {
          const h = Math.max(4, Math.abs(r.v.cash) * scale)
          const pos = r.v.cash >= 0
          const active = r.ty.id === sel
          const color = pos ? POS : NEG
          return (
            <button key={r.ty.id} type="button" role="listitem" onClick={() => onSel(r.ty.id)}
              className={`flex-1 min-w-0 flex flex-col items-center rounded-xl pt-1 pb-1.5 transition-colors ${active ? 'bg-white/[.07]' : 'hover:bg-white/[.04]'}`}
              aria-pressed={active} aria-label={`${room(r.ty, t)} ${r.ty.size} sqft: ${pos ? '+' : '−'}${money(r.v.cash)}`}>
              <div className={`text-[11px] font-semibold tabular-nums mb-1 ${active ? 'text-white' : 'text-slate-300'}`}>
                {pos ? '+' : '−'}{Math.round(Math.abs(r.v.cash)).toLocaleString('en-MY')}
              </div>
              <div className="w-full flex flex-col items-center">
                <div className="w-full flex items-end justify-center" style={{ height: up }}>
                  {pos && <div className="w-[62%] max-w-7 rounded-t-md" style={{ height: h, background: `linear-gradient(180deg, ${color}, ${color}66)` }} />}
                </div>
                <div className="w-full h-px bg-white/25" />
                <div className="w-full flex items-start justify-center" style={{ height: down }}>
                  {!pos && <div className="w-[62%] max-w-7 rounded-b-md" style={{ height: h, background: `linear-gradient(0deg, ${color}, ${color}66)` }} />}
                </div>
              </div>
              <div className="mt-1.5 text-[11px] text-slate-300 leading-tight text-center">{room(r.ty, t)}</div>
              <div className="text-[10.5px] text-slate-400 tabular-nums">{r.ty.size.toLocaleString()}</div>
            </button>
          )
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-slate-300">
        <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: POS }} />{t('租金够付月供', 'Rent covers it')}</span>
        <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: NEG }} />{t('每月要自己补', 'You top up monthly')}</span>
        <span className="text-slate-400">{t('单位：RM/月，面积 sqft', 'RM per month; size in sqft')}</span>
      </div>
    </div>
  )
}

function Waterfall({ r, t }) {
  const { v } = r
  const lines = [
    { k: 'rent', label: t('预计月租', 'Expected rent'), val: v.rentMo, sign: '+' },
    { k: 'hold', label: t('持有成本（空置、门牌税、管理费等）', 'Holding costs (vacancy, assessment, maintenance…)'), val: v.holdMo, sign: '−' },
    { k: 'inst', label: t(`月供（贷 ${v.ltv}%）`, `Instalment (${v.ltv}% loan)`), val: v.inst, sign: '−' },
  ]
  const max = Math.max(v.rentMo, v.inst + v.holdMo)
  return (
    <div className="mt-4 space-y-2.5" data-testid="pro-waterfall">
      {lines.map(l => (
        <div key={l.k}>
          <div className="flex justify-between text-[12.5px]">
            <span className="text-slate-300">{l.label}</span>
            <span className="tabular-nums font-medium text-white">{l.sign} {money(l.val)}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-white/[.06] overflow-hidden">
            <div className="h-full rounded-full" style={{ width: `${(l.val / max) * 100}%`, background: l.sign === '+' ? '#60a5fa' : 'rgba(255,255,255,.35)' }} />
          </div>
        </div>
      ))}
      <div className="flex justify-between border-t border-white/10 pt-2.5 text-[14px]">
        <span className="font-medium text-white">{t('每月净现金流', 'Net cash each month')}</span>
        <span className="tabular-nums font-semibold" style={{ color: v.cash >= 0 ? POS : NEG }}>{v.cash >= 0 ? '+' : '−'} {money(v.cash)}</span>
      </div>
    </div>
  )
}

export default function LaunchProDark({ p }) {
  const { t } = useLang()
  const { loan } = useLoanAssumptions()
  const scored = useMemo(() => launchScore(p, { rate: loan.rate, years: loan.years, ltv: loan.ltv }), [p, loan.rate, loan.years, loan.ltv])
  const rows = useMemo(() => typRows(p, loan), [p, loan.rate, loan.years, loan.ltv])
  const [selId, setSelId] = useState(null)
  const sel = rows.find(r => r.ty.id === (selId ?? scored.typ?.id)) || rows[0]
  const band = scoreBand(scored.score)
  const entry = sel ? entryCostOf({ price: sel.ty.price_from, down: sel.v.down, typ: sel.ty }) : null

  const coverage = sel ? sel.v.netRentMo / sel.v.inst : null
  const covers = sel?.v.covers
  const gap = sel ? Math.abs(sel.v.cash) : null
  const target = sel ? discountToTargetGross(sel.ty.price_from, sel.ty.size, sel.psf, 5) : null
  const area = t(p.area_zh, p.area_en)
  const yDelta = scored.yieldDelta

  const headline = !sel ? t('暂无足够数据算现金流', 'Not enough data to work out cash flow')
    : covers ? t(`租金能付清月供，每月还剩 ${money(gap)}`, `Rent pays the instalment with ${money(gap)} left each month`)
      : t(`租金能付 ${Math.round(coverage * 100)}% 月供，每月要补 ${money(gap)}`, `Rent pays ${Math.round(coverage * 100)}% of the instalment; you top up ${money(gap)} a month`)

  let next = null
  if (sel && target && !target.alreadyMet) {
    next = {
      kicker: t('下一步', 'Next step'),
      title: t(`砍价到 ${money(target.neededPrice)}`, `Negotiate to ${money(target.neededPrice)}`),
      sub: t(`约便宜 ${target.discountPct.toFixed(1)}%，毛回报才到 5%`, `About ${target.discountPct.toFixed(1)}% off gets gross yield to 5%`),
    }
  } else if (sel) {
    next = {
      kicker: t('下一步', 'Next step'),
      title: t('核对可比租金再下订', 'Check rent comps before booking'),
      sub: t('表价已有 5% 毛回报，关键看租得出去', 'List price already yields 5% gross; renting it out is the risk'),
    }
  }

  return (
    <div className="min-h-full bg-[#0a0d12] text-white pb-28" data-testid="pro-dark">
      {/* Hero: photo + verdict-first title */}
      <header className="relative">
        <div className="absolute inset-0 overflow-hidden">
          {p.render?.src && <img src={p.render.src} alt="" className="w-full h-full object-cover opacity-70" />}
          <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-[#0a0d12]/70 to-[#0a0d12]" />
        </div>
        <div className="relative max-w-xl mx-auto px-4 pt-4 pb-5">
          <div className="flex items-center justify-between">
            <a href={`#/launch/${p.id}`} className="inline-flex items-center gap-1 rounded-full bg-black/35 backdrop-blur-md ring-1 ring-white/15 px-3 py-1.5 text-[12.5px] text-white/90">
              ← {t('普通版', 'Standard view')}
            </a>
            <LangToggle />
          </div>
          <div className="mt-16 text-[11px] font-semibold tracking-[.14em] uppercase" style={{ color: '#fbbf24' }}>
            {t('投资视角', 'Investor view')} · {area}
          </div>
          <h1 className="mt-1.5 text-[28px] leading-[1.15] font-semibold tracking-tight">{p.card_name || p.name}</h1>
          <p className="mt-2 text-[15px] leading-snug text-slate-200" data-testid="pro-headline">{headline}</p>
          {sel && (
            <p className="mt-1 text-[12px] text-slate-400">
              {t(`以 ${room(sel.ty, t)} ${sel.ty.size.toLocaleString()} sqft、表价 ${money(sel.ty.price_from)}、贷 ${loan.ltv}% · ${loan.rate}% · ${loan.years} 年计算`,
                `${room(sel.ty, t)} ${sel.ty.size.toLocaleString()} sqft at list ${money(sel.ty.price_from)}, ${loan.ltv}% loan · ${loan.rate}% · ${loan.years} yrs`)}
            </p>
          )}

          {/* Next action: the one glass card that sits on the photo */}
          {next && (
            <div className="mt-5 flex items-center gap-3.5 rounded-[22px] bg-white/[.08] backdrop-blur-xl ring-1 ring-white/15 px-3.5 py-3 shadow-[0_8px_30px_rgba(0,0,0,.35)]" data-testid="pro-next">
              <Ring value={coverage} color={covers ? POS : NEG} label={coverage != null ? `${Math.round(coverage * 100)}%` : '—'} />
              <div className="min-w-0 flex-1">
                <div className="text-[11px] text-slate-300">{next.kicker}</div>
                <div className="text-[16px] font-semibold leading-tight">{next.title}</div>
                <div className="mt-0.5 text-[12px] text-slate-300">{next.sub}</div>
              </div>
              {scored.score != null && (
                <span className="shrink-0 self-start rounded-full px-2 py-0.5 text-[11px] font-semibold border" style={{ color: band.color, background: `${band.color}22`, borderColor: `${band.color}88` }}>
                  {scored.score.toFixed(1)} · {t(band.zh, band.en)}
                </span>
              )}
            </div>
          )}
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 space-y-3">
        {rows.length > 0 && (
          <section className="rounded-[22px] bg-[#131821] ring-1 ring-white/[.08] p-4" data-testid="pro-cash">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-[16px] font-semibold">{t('每个户型每月现金流', 'Monthly cash flow by unit type')}</h2>
              <span className="shrink-0 rounded-full bg-white/[.07] ring-1 ring-white/10 px-2 py-0.5 text-[11px] text-slate-300 tabular-nums">{t(`贷 ${loan.ltv}%`, `${loan.ltv}% loan`)}</span>
            </div>
            {sel && (
              <div className="mt-2.5 flex flex-wrap gap-1.5" data-testid="pro-capsules">
                <Capsule label={t('毛回报', 'Gross')} value={pct(sel.y?.gross)} />
                <Capsule label={t('净回报', 'Net')} value={pct(sel.y?.net)} />
                <Capsule label="psf" value={`RM${Math.round(sel.ty.psf_from || sel.ty.price_from / sel.ty.size).toLocaleString('en-MY')}`} />
                {yDelta != null && sel.ty.id === scored.typ?.id && (
                  <Capsule label={t(`比${area}已建成`, `vs ${area} completed`)} value={`${yDelta >= 0 ? '+' : '−'}${Math.abs(yDelta).toFixed(2)} pt`} tone={yDelta >= 0 ? POS : NEG} />
                )}
              </div>
            )}
            <div className="mt-4">
              <CashBars rows={rows} sel={sel?.ty.id} onSel={setSelId} t={t} />
            </div>
            <p className="mt-2 text-[11.5px] text-slate-400">{t('点柱子切换户型。租金按附近可比叫租估算，不是保证租金。', 'Tap a bar to switch unit type. Rent is estimated from nearby asking rents, not a guarantee.')}</p>
          </section>
        )}

        {sel && (
          <section className="rounded-[22px] bg-[#131821] ring-1 ring-white/[.08] p-4">
            <h2 className="text-[16px] font-semibold">{t(`${room(sel.ty, t)} ${sel.ty.size.toLocaleString()} sqft：钱去哪了`, `${room(sel.ty, t)} ${sel.ty.size.toLocaleString()} sqft: where the money goes`)}</h2>
            <Waterfall r={sel} t={t} />
          </section>
        )}

        {entry && (
          <section className="rounded-[22px] bg-[#131821] ring-1 ring-white/[.08] p-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-[16px] font-semibold">{t('上车要准备的钱', 'Cash to get in')}</h2>
              <div className="text-[22px] font-semibold tabular-nums">{money(entry.total)}</div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[12.5px]">
              {[
                [t('首付', 'Down payment'), entry.down],
                [t('印花税', 'Stamp duty'), entry.stamp],
                [t('律师费（估）', 'Legal (est.)'), entry.legal],
                [t('装修（估）', 'Renovation (est.)'), entry.renovation],
              ].map(([k, val]) => (
                <div key={k} className="flex justify-between gap-2">
                  <span className="text-slate-400">{k}</span>
                  <span className="tabular-nums text-white">{money(val)}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        <p className="px-1 pt-1 text-[11.5px] leading-relaxed text-slate-500">
          {t('深色投资视图为试点版本。数据整理自公开资料，仅供参考。', 'Dark investor view is a pilot. Data compiled from public sources, for reference only.')}
          {p.render?.credit_zh ? ` ${t(p.render.credit_zh, p.render.credit_en)}` : ''}
        </p>
      </main>

      {/* Floating glass tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 pb-[max(env(safe-area-inset-bottom),12px)] px-4 pointer-events-none">
        <div className="pointer-events-auto mx-auto max-w-sm flex items-center justify-between gap-1 rounded-full bg-[#1a202b]/80 backdrop-blur-xl ring-1 ring-white/10 p-1.5 shadow-[0_10px_30px_rgba(0,0,0,.45)]">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[.12] px-3.5 py-2 text-[13px] font-medium">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M3 3v18h18" /><path d="M7 15l4-4 3 3 5-6" /></svg>
            {t('投资', 'Invest')}
          </span>
          <a href={`#/explore/${p.id}`} className="rounded-full px-3.5 py-2 text-[13px] text-slate-300 hover:text-white">{t('地图', 'Map')}</a>
          <a href={`#/launch/${p.id}`} className="rounded-full px-3.5 py-2 text-[13px] text-slate-300 hover:text-white">{t('详情', 'Details')}</a>
          <a href="#/" className="rounded-full px-3.5 py-2 text-[13px] text-slate-300 hover:text-white">{t('全部', 'All')}</a>
        </div>
      </nav>
    </div>
  )
}
