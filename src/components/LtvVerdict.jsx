import { useEffect, useState } from 'react'
import { useLang } from '../lib/i18n.jsx'
import { fmtRM } from '../data/properties.js'
import { cashVsRent, DEFAULT_LTV, LTV_MIN, LTV_MAX, LTV_STEP, clampLtv, RATE_MIN, RATE_MAX, YEARS_MIN, YEARS_MAX } from '../lib/mortgage.js'
import { useLoanAssumptions } from '../lib/loanAssumptions.js'
import { useHolder } from '../lib/holderProfile.js'
import { headlineVerdict, downLabel } from '../lib/launchScore.js'
import { HoldBreakdown } from './CompareTiles.jsx'

function cf(n, t) {
  const v = Math.round(n)
  const body = `RM${Math.abs(v).toLocaleString('en-MY')}${t('/月', '/mo')}`
  if (v > 0) return `+${body}`
  if (v < 0) return `−${body}`
  return body
}

export function ltvWho(ltv, t) {
  return t(`贷${ltv}%`, `${ltv}% loan`)
}

function useCurrentVerdict({ price, rentMo, maintMo = 0, fixedRmYr }) {
  const { loan } = useLoanAssumptions()
  const v = cashVsRent({ price, rentMo, ltv: loan.ltv, rate: loan.rate, years: loan.years, maintMo, ...(fixedRmYr != null ? { fixedRmYr } : {}) })
  return { loan, v }
}

/** Global loan-percentage control. Default 90%, 50–90, stepper of 5, plus a typed value. */
export function LoanPctControl({ variant = 'header', className = '' }) {
  const { t } = useLang()
  const { loan, setLoan } = useLoanAssumptions()
  const { ltvCap } = useHolder()
  const maxLtv = Math.min(LTV_MAX, ltvCap || LTV_MAX)
  const capped = n => Math.min(maxLtv, clampLtv(n))
  const [draft, setDraft] = useState(null)
  useEffect(() => { setDraft(null) }, [loan.ltv])
  const shown = draft ?? String(loan.ltv)
  const commit = raw => {
    setDraft(null)
    const n = Number(String(raw).trim())
    if (!Number.isFinite(n)) return
    setLoan({ ltv: capped(n) }, { source: 'user' })
  }
  const bump = dir => setLoan({ ltv: capped(loan.ltv + dir * LTV_STEP) }, { source: 'user' })
  const showSlider = variant !== 'compact'

  return (
    <div
      data-testid="loan-pct"
      className={`flex items-center gap-1.5 min-w-0 ${className}`}
    >
      <span className="shrink-0 text-[12px] font-medium text-slate-500">{t('贷款', 'Loan')}</span>
      <button
        type="button"
        data-testid="loan-pct-dec"
        aria-label={t('降低贷款成数', 'Decrease loan percentage')}
        disabled={loan.ltv <= LTV_MIN}
        onClick={() => bump(-1)}
        className="shrink-0 h-11 w-11 sm:h-7 sm:w-7 rounded-full border border-slate-200 bg-white text-[16px] leading-none text-slate-700 disabled:opacity-30 disabled:pointer-events-none"
      >−</button>
      <label className="shrink-0 inline-flex items-center h-11 sm:h-7 rounded-full border border-slate-200 bg-white px-2">
        <input
          data-testid="loan-pct-input"
          type="text"
          inputMode="numeric"
          aria-label={t('贷款成数', 'Loan percentage')}
          className="w-7 bg-transparent outline-none text-center text-[13px] font-semibold tabular-nums text-slate-900"
          value={shown}
          onChange={e => setDraft(e.target.value.replace(/[^\d]/g, '').slice(0, 3))}
          onBlur={e => commit(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.currentTarget.blur() } }}
        />
        <span className="text-[12px] font-semibold text-slate-500">%</span>
      </label>
      <button
        type="button"
        data-testid="loan-pct-inc"
        aria-label={t('提高贷款成数', 'Increase loan percentage')}
        disabled={loan.ltv >= maxLtv}
        onClick={() => bump(1)}
        className="shrink-0 h-11 w-11 sm:h-7 sm:w-7 rounded-full border border-slate-200 bg-white text-[16px] leading-none text-slate-700 disabled:opacity-30 disabled:pointer-events-none"
      >+</button>
      {showSlider && (
        <input
          type="range"
          data-testid="loan-pct-slider"
          min={LTV_MIN}
          max={maxLtv}
          step={LTV_STEP}
          value={loan.ltv}
          aria-label={t('贷款成数', 'Loan percentage')}
          className="min-w-0 flex-1 h-11 sm:h-7 accent-slate-900"
          onChange={e => setLoan({ ltv: capped(e.target.value) }, { source: 'user' })}
        />
      )}
    </div>
  )
}

/** One calm tinted verdict for the current loan percentage. */
export function LoanVerdict({ price, rentMo, maintMo = 0, className = '', compact = false }) {
  const { t } = useLang()
  const { loan, v } = useCurrentVerdict({ price, rentMo, maintMo })
  if (!v) {
    return (
      <div className={`text-[12px] text-slate-500 ${className}`} data-testid="loan-verdict">
        {t('填报价后可看月供 vs 租金', 'Enter a quote to compare instalment vs rent')}
      </div>
    )
  }
  const s = { v, ltv: loan.ltv }
  const line = headlineVerdict(s, t)
  const down = downLabel(v.down, t)
  return (
    <div
      data-testid="loan-verdict"
      data-ltv={loan.ltv}
      title={t(
        `${ltvWho(loan.ltv, t)}：月供约 RM${Math.round(v.inst).toLocaleString('en-MY')}，持有成本约 RM${Math.round(v.holdMo).toLocaleString('en-MY')}/月，参考叫租 RM${Math.round(v.rentMo).toLocaleString('en-MY')}/月，首付约 RM${Math.round(v.down).toLocaleString('en-MY')}。租金是叫租估算。`,
        `${ltvWho(loan.ltv, t)}: instalment about RM${Math.round(v.inst).toLocaleString('en-MY')}, holding costs about RM${Math.round(v.holdMo).toLocaleString('en-MY')}/mo, asking rent RM${Math.round(v.rentMo).toLocaleString('en-MY')}/mo, down payment about RM${Math.round(v.down).toLocaleString('en-MY')}. Rent is an asking-rent estimate.`,
      )}
      className={`rounded-xl px-2.5 py-1.5 ${v.covers ? 'bg-[#eef7f2] text-[#176b45]' : 'bg-[#f8eeee] text-[#9f1239]'} ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-semibold leading-snug">{line}</span>
      </div>
      {!compact && (
        <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[12px] font-medium tabular-nums text-slate-600">
          <span>{t('月供', 'Inst.')} RM{Math.round(v.inst).toLocaleString('en-MY')}</span>
          <span>{t('持有', 'Costs')} RM{Math.round(v.holdMo).toLocaleString('en-MY')}</span>
          <span>{t('租金', 'Rent')} RM{Math.round(v.rentMo).toLocaleString('en-MY')}</span>
          {down && <span>{down}</span>}
        </div>
      )}
    </div>
  )
}

/** @deprecated alias — single current-LTV verdict. */
export function LtvChips(props) {
  return <LoanVerdict {...props} compact={props.stacked ? false : true} />
}

export function LtvRows(props) {
  return <LoanVerdict {...props} />
}

/** Detail-page bars: rent vs (holding costs + instalment) at the current loan %, headline = net monthly cash flow.
 *  Same 方案 3 · Monarch style as CompareTiles (big): coloured verdict banner on top, two proportional bars below. */
export function LtvCompare({ price, rentMo, maintMo, fixedRmYr, hideTitle = false }) {
  const { t } = useLang()
  const { loan, v } = useCurrentVerdict({ price, rentMo, maintMo, fixedRmYr })
  if (!v || !rentMo) return null
  const rentR = Math.round(rentMo)
  // Headline = the rounded net cash flow; the outgoings figure is derived from it so the two bar
  // amounts always subtract exactly to the banner amount (no RM1 rounding drift).
  const netR = Math.round(v.cash)
  const outR = Math.max(0, rentR - netR)
  const short = netR < 0
  const even = netR === 0
  const banner = short ? '#be123c' : even ? '#475569' : '#059669'
  const maxR = Math.max(rentR, outR, 1)
  const p2 = n => `${Math.max(2, Math.min(100, (n / maxR) * 100)).toFixed(2)}%`
  const amt = fmtRM(Math.abs(netR))
  const holdMo = v.holdMo > 0 ? v.holdMo : 0
  const outName = holdMo > 0
    ? t(`${loan.ltv}% 房贷 + 费用`, `Mortgage + costs (${loan.ltv}%)`)
    : t(`${loan.ltv}% 房贷`, `Mortgage (${loan.ltv}%)`)
  const aria = short
    ? t(`如果买来出租，每月需补贴 ${amt}：租金 ${fmtRM(rentR)}，${outName} ${fmtRM(outR)}`, `If you buy to rent out, top up ${amt} a month: rent ${fmtRM(rentR)}, ${outName.toLowerCase()} ${fmtRM(outR)}`)
    : netR > 0
      ? t(`如果买来出租，每月净赚 ${amt}：租金 ${fmtRM(rentR)}，${outName} ${fmtRM(outR)}`, `If you buy to rent out, earn ${amt} a month: rent ${fmtRM(rentR)}, ${outName.toLowerCase()} ${fmtRM(outR)}`)
      : t('如果买来出租，租金刚好打平月供', 'If you buy to rent out, rent just covers it')
  const barRow = (name, val, color, testId) => (
    <div className="mt-[11px]" data-testid={testId}>
      <div className="flex items-baseline justify-between gap-2 mb-[5px]">
        <span className="text-[13px] font-medium text-slate-700 whitespace-nowrap">{name}</span>
        <span className="text-[14px] font-semibold text-slate-900 tabular-nums whitespace-nowrap">{fmtRM(val)}</span>
      </div>
      <div className="relative h-3 w-full rounded-full overflow-hidden" style={{ background: '#eef1f4' }}>
        <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: p2(val), background: color }} />
      </div>
    </div>
  )
  return (
    <div className="mt-3 rounded-xl overflow-hidden bg-white" style={{ boxShadow: 'inset 0 0 0 1px #e8edf2' }} data-testid="ltv-compare" data-state={short ? 'shortfall' : even ? 'even' : 'surplus'}>
      <div role="img" aria-label={aria}>
        <div className="px-4 pt-[11px] pb-3 text-white" style={{ background: banner }} data-testid="monarch-banner">
          <div className="flex items-baseline justify-between gap-2">
            <div className="text-[12px] font-medium text-white/85 whitespace-nowrap" data-testid="tile-rental-label">{t('如果买来出租', 'If you buy to rent out')}</div>
            {!hideTitle ? <div className="text-[12px] text-white/75 text-right">{t('叫租估算，非实收', 'Asking-rent estimate, not achieved rent')}</div> : null}
          </div>
          <div className="mt-0.5 text-[22px] sm:text-[23px] font-bold leading-tight tracking-[-0.01em] whitespace-nowrap" data-testid="net-cash">
            {short
              ? t(`每月需补贴 ${amt}`, `Top up ${amt}`)
              : netR > 0
                ? t(`每月净赚 ${amt}`, `Earn ${amt}`)
                : t('租金刚好打平月供', 'Break even')}
            {!even ? <span className="text-[14px] font-medium text-white/85">{t('', ' / mo')}</span> : null}
          </div>
        </div>
        <div className="px-4 pt-[3px] pb-3.5" data-testid="rent-bar">
          {barRow(t('租金', 'Rent'), rentR, '#10b981', 'bar-rent')}
          {barRow(outName, outR, short ? '#dc2626' : '#64748b', 'bar-out')}
        </div>
      </div>
      <div className="px-4 pb-3.5">
        <HoldBreakdown v={v} t={t} className="!mt-0" />
        <div className="mt-2 text-[12px] text-slate-600 tabular-nums">
          {t(`首付 RM${Math.round(v.down).toLocaleString('en-MY')}（该价格的 ${100 - loan.ltv}%）`,
            `Down payment RM${Math.round(v.down).toLocaleString('en-MY')} (${100 - loan.ltv}% of this price)`)}
        </div>
      </div>
    </div>
  )
}

function parseYears(raw) {
  const n = Math.round(Number(String(raw).trim()))
  return Number.isFinite(n) && n >= YEARS_MIN && n <= YEARS_MAX ? n : null
}

function parseRate(raw) {
  const n = Number(String(raw).trim())
  return Number.isFinite(n) && n >= RATE_MIN && n <= RATE_MAX ? n : null
}

function selectAll(el) {
  if (!el) return
  el.select()
  try { el.setSelectionRange(0, el.value.length) } catch { /* ignore */ }
}

export function LoanRateYears({ className = '' }) {
  const { t } = useLang()
  const { loan, setLoan } = useLoanAssumptions()
  const [rateDraft, setRateDraft] = useState(null)
  const [yearsDraft, setYearsDraft] = useState(null)
  useEffect(() => { setRateDraft(null) }, [loan.rate])
  useEffect(() => { setYearsDraft(null) }, [loan.years])

  const [err, setErr] = useState(null)
  useEffect(() => {
    if (!err) return undefined
    const id = setTimeout(() => setErr(null), 4000)
    return () => clearTimeout(id)
  }, [err])
  const commitRate = raw => {
    const n = parseRate(raw)
    if (n != null) { setLoan({ rate: n }); setErr(null) }
    else if (String(raw).trim() !== String(loan.rate)) setErr(t(`利率要在 ${RATE_MIN}%–${RATE_MAX}% 之间，已保留 ${loan.rate}%。`, `Rate must be ${RATE_MIN}–${RATE_MAX}%; kept ${loan.rate}%.`))
    setRateDraft(null)
  }
  const commitYears = raw => {
    const n = parseYears(raw)
    if (n != null) { setLoan({ years: n }); setErr(null) }
    else if (String(raw).trim() !== String(loan.years)) setErr(t(`年期要在 ${YEARS_MIN}–${YEARS_MAX} 年之间，已保留 ${loan.years} 年。`, `Tenure must be ${YEARS_MIN}–${YEARS_MAX} years; kept ${loan.years}.`))
    setYearsDraft(null)
  }

  return (
    <>
    <div className={`mt-2 grid grid-cols-2 gap-2 ${className}`} data-testid="loan-rate-years">
      <label className="rounded-xl border border-slate-200 bg-white px-3 py-2">
        <div className="text-[12px] text-slate-500">{t('年利率', 'Interest rate')}</div>
        <div className="flex items-center gap-1">
          <input
            type="text"
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            data-testid="loan-rate"
            aria-label={t('年利率', 'Interest rate')}
            className="w-full bg-transparent outline-none font-semibold tabular-nums text-[16px] leading-snug"
            value={rateDraft ?? String(loan.rate)}
            onFocus={e => { setRateDraft(String(loan.rate)); requestAnimationFrame(() => selectAll(e.target)) }}
            onClick={e => selectAll(e.currentTarget)}
            onChange={e => setRateDraft(e.target.value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 6))}
            onBlur={e => commitRate(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') setRateDraft(null)
            }}
          />
          <span className="text-[12px] text-slate-500 shrink-0">{t('%', '% p.a.')}</span>
        </div>
      </label>
      <label className="rounded-xl border border-slate-200 bg-white px-3 py-2">
        <div className="text-[12px] text-slate-500">{t('贷款年期', 'Tenure')}</div>
        <div className="flex items-center gap-1">
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            enterKeyHint="done"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            data-testid="loan-years"
            aria-label={t('贷款年期', 'Tenure')}
            className="w-full bg-transparent outline-none font-semibold tabular-nums text-[16px] leading-snug"
            value={yearsDraft ?? String(loan.years)}
            onFocus={e => { setYearsDraft(String(loan.years)); requestAnimationFrame(() => selectAll(e.target)) }}
            onClick={e => selectAll(e.currentTarget)}
            onChange={e => setYearsDraft(e.target.value.replace(/[^\d]/g, '').slice(0, 2))}
            onBlur={e => commitYears(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') setYearsDraft(null)
            }}
          />
          <span className="text-[12px] text-slate-500 shrink-0">{t('年', 'yrs')}</span>
        </div>
      </label>
    </div>
    {err ? <div className="mt-1.5 text-[12px] text-[#9f1239]" role="alert" data-testid="loan-input-error">{err}</div> : null}
    </>
  )
}

/** Compact loan % + rate/tenure controls. Explanatory copy lives in the page’s data section. */
export function LoanAssumptionsBar({ end }) {
  return (
    <div className="rounded-2xl bg-white p-3 sm:p-4 ring-1 ring-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,.04)]" data-testid="loan-assumptions">
      <div className="flex items-center gap-2">
        <LoanPctControl variant="full" className="flex-1 min-w-0 rounded-xl bg-slate-50 border border-slate-200/80 px-2 py-1" />
        {end}
      </div>
      <LoanRateYears />
    </div>
  )
}

export { DEFAULT_LTV }
