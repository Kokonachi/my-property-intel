// House loan calculator (#/loan). The answer is drawn as a condo tower at night: one floor per loan year, lit windows
// are the share of that year's payments that repays principal. Rate, tenure and loan % are the site-wide assumptions.
import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { useLang } from '../lib/i18n.jsx'
import { useLoanAssumptions, setLoanAssumptions } from '../lib/loanAssumptions.js'
import { useHolder, getHolder, ltvCapFor } from '../lib/holderProfile.js'
import {
  LTV_MIN, RENO_PSF, RATE_MIN, RATE_MAX, YEARS_MIN, YEARS_MAX, LOAN_RATE_RANGE, SALARY_COMFORT, SALARY_TIGHT,
  cashVsRent, monthlyInstalment, parseMoney, salaryBurden,
} from '../lib/mortgage.js'
import { amortise, halfwayYear, cashToPrepare, priceForInstalment } from '../lib/amortise.js'
import { AppNav } from '../components/AppNav.jsx'
import { FirstHomeCheck, LoansControl } from '../components/HolderSheet.jsx'
import LoanTower, { Skyline } from '../components/LoanTower.jsx'
import { drawPoster, sharePoster } from '../lib/loanPoster.js'
import { Footer } from '../components/ui.jsx'
import { track } from '../lib/analytics.js'
import { fmtRM } from '../lib/money.js'
import { backTo } from '../lib/nav.js'
import { LAUNCHES, launchById } from '../data/launches.js'
import { catalogBySlug, CATALOG_LAUNCHES } from '../data/launchCatalog.js'
import { realById } from '../data/real.js'
import { hasLoanPrice, launchPlace, projectHref } from '../lib/launchInfo.js'

const PRICE_KEY = 'mpi-loan-price'
const PRICE_MIN = 50000
const PRICE_MAX = 50000000
const EXTRAS = [0, 100, 300, 500, 1000]
const rm = fmtRM
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const card = 'rounded-2xl bg-white p-4 sm:p-5 ring-1 ring-slate-200/80'

function readQuery() {
  const q = new URLSearchParams(window.location.hash.split('?')[1] || '')
  const num = k => { const n = Number(q.get(k)); return q.get(k) && Number.isFinite(n) ? n : null }
  return { price: num('p'), ltv: num('ltv'), rate: num('r'), years: num('y'), extra: num('x'), size: num('s'), name: q.get('n') }
}

/** The project a link came from, so the page can say whose numbers these are. Unknown ids are ignored. */
function projectOf(id) {
  if (!id) return null
  const launch = launchById(id) || catalogBySlug(id)
  if (launch) return { id, name: launch.card_name || launch.name, href: '#/launch/' + id }
  const done = realById(id)
  return done ? { id, name: done.name, href: '#/property/' + id } : null
}

function initialPrice(q) {
  let v = q.price
  if (v == null) { try { v = Number(localStorage.getItem(PRICE_KEY)) || null } catch { /* ignore */ } }
  return v ? clamp(Math.round(v), PRICE_MIN, PRICE_MAX) : 500000
}

/** Text box that commits on blur / Enter, so half-typed numbers never reach the maths. */
function NumberBox({ value, format, parse, onCommit, label, testId, prefix, suffix, width = 'w-24', placeholder }) {
  const [draft, setDraft] = useState(null)
  const commit = () => {
    if (draft == null) return
    const n = parse(draft)
    setDraft(null)
    if (n != null || draft.trim() === '') onCommit(n)
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 h-10 focus-within:border-blue-600">
      {prefix && <span className="text-[13px] text-slate-500">{prefix}</span>}
      <input data-testid={testId} aria-label={label} inputMode="decimal" enterKeyHint="done" placeholder={placeholder}
        className={`${width} bg-transparent outline-none text-right text-[16px] font-semibold tabular-nums text-slate-900 placeholder:font-normal placeholder:text-slate-500`}
        value={draft ?? (value == null ? '' : format(value))}
        onFocus={e => { setDraft(value == null ? '' : format(value)); const el = e.currentTarget; requestAnimationFrame(() => el.select()) }}
        onChange={e => setDraft(e.target.value.replace(/[^\d.,]/g, '').slice(0, 12))}
        onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
      {suffix && <span className="text-[13px] text-slate-500">{suffix}</span>}
    </span>
  )
}

const money = { format: v => Math.round(v).toLocaleString('en-MY'), parse: parseMoney }

function Dial({ label, hint, box, min, max, step, value, onChange, testId, valueText }) {
  const p = clamp((value - min) / (max - min) * 100, 0, 100)
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[14px] font-medium text-slate-900">{label}</div>
          {hint && <div className="text-[12px] leading-snug text-slate-500 tabular-nums">{hint}</div>}
        </div>
        {box}
      </div>
      <input type="range" className="loan-range mt-1" data-testid={testId} aria-label={label} aria-valuetext={valueText}
        min={min} max={max} step={step} value={clamp(value, min, max)} style={{ '--p': `${p}%` }} onChange={e => onChange(Number(e.target.value))} />
    </div>
  )
}

function duration(months, t) {
  const y = Math.floor(months / 12)
  const m = months % 12
  return t([y ? `${y} 年` : '', m ? `${m} 个月` : ''].filter(Boolean).join(' '),
    [y ? `${y} ${y === 1 ? 'year' : 'years'}` : '', m ? `${m} ${m === 1 ? 'month' : 'months'}` : ''].filter(Boolean).join(' '))
}

function NightScene({ base, plan, loanAmt, loan, extra, setExtra, shareUrl }) {
  const { t } = useLang()
  const [picked, setPicked] = useState(10)
  const [note, setNote] = useState('')
  const year = Math.min(picked, loan.years)
  const row = plan.rows[year - 1]
  const half = halfwayYear(plan.rows)
  const savedMonths = base.months - plan.months
  const savedInterest = base.totalInterest - plan.totalInterest

  async function poster() {
    const lines = [
      [t(`贷款 ${loan.years} 年 · ${loan.rate}%`, `${loan.years}-year loan at ${loan.rate}%`), rm(loanAmt)],
      [t('总利息', 'Total interest'), rm(plan.totalInterest)],
    ]
    if (savedMonths > 0) lines.push([t(`每月多还 ${rm(extra)}，早还清`, `Pay ${rm(extra)} extra, done sooner by`), duration(savedMonths, t), '#7be0b8'],
      [t('省下利息', 'Interest saved'), rm(savedInterest), '#7be0b8'])
    else if (half > 1) lines.push([t('本金占一半以上，要等到', 'Mostly principal only from'), t(`第 ${half} 年`, `year ${half}`), '#ffd166'])
    try {
      await document.fonts?.load?.('600 40px "Inter Variable"')
      const canvas = drawPoster({
        schedule: plan, years: loan.years, title: t('我的房贷，每月供', 'My home loan, per month'), amount: rm(plan.pay), lines,
        legend: [['#ffd166', t('还本金：变成你的房子', 'Principal: becomes yours')], ['#5a7199', t('付给银行的利息', 'Interest to the bank')]],
        site: `${window.location.host} · ${t('一层楼 = 一年房贷', 'one floor = one loan year')}`,
      })
      const res = await sharePoster(canvas, { text: t(`每月供 ${rm(plan.pay)}，你的呢？`, `${rm(plan.pay)} a month. What's yours?`), url: shareUrl() })
      if (res !== 'cancelled') track('share', { kind: 'loan', channel: res === 'shared' ? 'native_image' : 'image' })
      setNote(res === 'saved' ? t('图片已保存到下载文件夹', 'Picture saved to your downloads') : '')
    } catch { setNote(t('图片没做出来，请截图保存', "The picture couldn't be made. Please take a screenshot instead.")) }
  }
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl())
      track('share', { kind: 'loan', channel: 'copy' })
      setNote(t('链接已复制，打开就是这组数字', 'Link copied. It opens with these numbers.'))
    } catch { setNote(shareUrl()) }
  }
  useEffect(() => { if (!note) return; const id = setTimeout(() => setNote(''), 6000); return () => clearTimeout(id) }, [note])

  return (
    <section className="loan-night relative overflow-hidden rounded-[1.35rem]" data-testid="loan-scene">
      <div className="p-4 sm:p-7">
        <div className="relative grid grid-cols-[minmax(0,1fr)_9.75rem] sm:grid-cols-[minmax(0,1fr)_15rem] lg:grid-rows-[auto_1fr] xl:grid-cols-[minmax(0,1fr)_17.5rem]">
        <Skyline className="absolute -inset-x-4 bottom-0 h-44 w-[calc(100%+2rem)] sm:-inset-x-7 sm:h-60 sm:w-[calc(100%+3.5rem)]" />
        <div className="relative col-span-2 lg:col-span-1">
        <h1 className="tracking-[-0.02em]">
          <span className="block text-[17px] sm:text-[19px] font-medium text-[#dbe5f5] tracking-normal">{extra ? t(`月供（含多还的 ${rm(extra)}）`, `You pay each month (with ${rm(extra)} extra)`) : t('月供', 'Instalment each month')}</span>
          <span className={`block font-semibold leading-[1.05] tabular-nums ${rm(plan.pay).length > 8 ? 'text-[44px] sm:text-[60px] lg:text-[44px] xl:text-[60px]' : 'text-[60px] sm:text-[76px] lg:text-[60px] xl:text-[76px]'}`} data-testid="loan-inst">{rm(plan.pay)}</span>
        </h1>
        <p className="mt-2 max-w-[46ch] text-[14px] sm:text-[16px] leading-relaxed text-[#dbe5f5] tabular-nums" data-testid="loan-verdict-line">
          {t(<>借 {rm(loanAmt)}，{duration(plan.months, t)}还清，一共还 {rm(plan.totalPaid)}。其中 <b className="font-semibold text-white">{rm(plan.totalInterest)}</b> 是利息。</>,
            <>Borrow {rm(loanAmt)}, clear it in {duration(plan.months, t)}, and repay {rm(plan.totalPaid)} in all. <b className="font-semibold text-white">{rm(plan.totalInterest)}</b> of that is interest.</>)}
        </p>

        </div>
          <div className="relative min-w-0 self-center pr-1 sm:pr-4" data-testid="loan-year">
            <div className="flex items-center gap-2">
              <button type="button" aria-label={t('上一年', 'Previous year')} disabled={year <= 1} onClick={() => setPicked(year - 1)}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#2a3f61] text-[20px] leading-none hover:bg-[#365079] disabled:opacity-40">−</button>
              <span className="min-w-[4.6rem] text-center text-[20px] sm:text-[24px] font-semibold tabular-nums whitespace-nowrap">{t(`第 ${year} 年`, `Year ${year}`)}</span>
              <button type="button" aria-label={t('下一年', 'Next year')} disabled={year >= loan.years} onClick={() => setPicked(year + 1)}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#2a3f61] text-[20px] leading-none hover:bg-[#365079] disabled:opacity-40">+</button>
            </div>
            {row ? (
              <dl className="mt-4 space-y-3 tabular-nums">
                <div>
                  <dt className="flex items-center gap-1.5 text-[13px] text-[#ffe0a0]"><i className="h-2.5 w-2.5 shrink-0 bg-[#ffd166]" />{t('还本金，变成你的房子', 'Principal: becomes yours')}</dt>
                  <dd className="text-[20px] sm:text-[24px] font-semibold leading-tight">{rm(row.principal)} <span className="text-[14px] font-medium text-[#ffe0a0]">{Math.round(row.share * 100)}%</span></dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1.5 text-[13px] text-[#c3d1e8]"><i className="h-2.5 w-2.5 shrink-0 bg-[#7f97c0]" />{t('利息，付给银行', 'Interest: goes to the bank')}</dt>
                  <dd className="text-[20px] sm:text-[24px] font-semibold leading-tight">{rm(row.interest)} <span className="text-[14px] font-medium text-[#c3d1e8]">{100 - Math.round(row.share * 100)}%</span></dd>
                </div>
                <div>
                  <dt className="text-[13px] text-[#c3d1e8]">{t('年底还欠银行', 'Still owed at year end')}</dt>
                  <dd className="text-[16px] sm:text-[18px] font-semibold leading-tight">{rm(row.balance)}</dd>
                </div>
              </dl>
            ) : (
              <p className="mt-4 text-[16px] leading-snug text-[#9fe8cb]">{t('这一年已经还清了，这层楼是你省下来的。', 'Already paid off. This is a floor you saved.')}</p>
            )}
          </div>
          <LoanTower schedule={plan} years={loan.years} year={year} onYear={setPicked} className="relative w-full self-end lg:col-start-2 lg:row-start-1 lg:row-span-2" />
        </div>

        <p className="mt-3 text-[13px] sm:text-[14px] leading-snug text-[#dbe5f5]">
          {t('一层楼是一年房贷，亮灯的窗是还掉的本金。', 'Each floor is one loan year. Lit windows are principal repaid. ')}
          {half > 1 && t(`要到第 ${half} 年，还的钱才有一半以上是本金。`, `It takes until year ${half} for principal to make up half of what you pay.`)}
        </p>

        <div className="mt-5 rounded-2xl bg-[#0b1526] p-3.5 sm:p-4" data-testid="loan-extra">
          <h2 className="text-[16px] font-semibold">{t('每月多还一点，能少供几层楼？', 'Pay a little extra: how many floors go?')}</h2>
          <div className="mt-2.5 grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={t('每月多还', 'Extra each month')}>
            {EXTRAS.map(v => (
              <button key={v} type="button" role="radio" aria-checked={extra === v} data-testid={`extra-${v}`} onClick={() => setExtra(v)}
                className={`h-10 rounded-full text-[13px] sm:text-[14px] font-semibold tabular-nums whitespace-nowrap ${extra === v ? 'bg-[#ffd166] text-[#14233c]' : 'bg-[#22355a] text-white hover:bg-[#2f4675]'}`}>
                {v ? `+${v.toLocaleString('en-MY')}` : t('不多还', 'None')}
              </button>
            ))}
          </div>
          <p className="mt-2.5 min-h-[2.6em] text-[14px] leading-snug text-[#dbe5f5] tabular-nums" aria-live="polite" data-testid="extra-result">
            {savedMonths > 0
              ? t(<>早 <b className="text-[#7be0b8]">{duration(savedMonths, t)}</b>还清，省利息 <b className="text-[#7be0b8]">{rm(savedInterest)}</b>。绿色虚线就是不用供的楼层。</>,
                <>Done <b className="text-[#7be0b8]">{duration(savedMonths, t)}</b> sooner, saving <b className="text-[#7be0b8]">{rm(savedInterest)}</b> in interest. The green dashed floors are gone.</>)
              : t('选一个金额（RM/月），看楼顶哪几层会消失。', 'Pick an amount (RM a month) and watch floors come off the top.')}
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" onClick={poster} data-testid="loan-poster" className="h-11 rounded-full bg-white px-5 text-[14px] font-semibold text-slate-900 hover:bg-[#ffe9bd]">{t('把这栋楼存成图片', 'Save my tower as a picture')}</button>
          <button type="button" onClick={copyLink} data-testid="loan-copy" className="h-11 rounded-full bg-[#2a3f61] px-5 text-[14px] font-semibold hover:bg-[#365079]">{t('复制链接', 'Copy link')}</button>
          <span role="status" className="min-w-0 break-all text-[13px] text-[#dbe5f5]">{note}</span>
        </div>
      </div>
    </section>
  )
}

function AffordCard({ inst, price, loan, setPrice }) {
  const { t } = useLang()
  const { holder, setBudget } = useHolder()
  const b = salaryBurden(inst, holder.salary)
  const comfy = holder.salary ? priceForInstalment({ inst: holder.salary * SALARY_COMFORT / 100, ratePct: loan.rate, years: loan.years, ltv: loan.ltv }) : null
  const tone = { comfortable: '#047857', tight: '#b45309', stretched: '#be123c' }[b?.band]
  const word = { comfortable: t('供得轻松', 'Comfortable'), tight: t('有点紧', 'Tight'), stretched: t('压力偏大', 'Stretched') }[b?.band]
  return (
    <section className={card} data-testid="loan-afford">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[18px] font-semibold text-slate-900">{t('我供得起吗？', 'Can I afford it?')}</h2>
        <label className="flex items-center gap-2 text-[13px] text-slate-600">{t('月薪', 'Monthly salary')}
          <NumberBox {...money} value={holder.salary} prefix="RM" placeholder="8,000" width="w-20" label={t('月薪', 'Monthly salary')} testId="loan-salary" onCommit={v => setBudget({ salary: v })} />
        </label>
      </div>
      {b ? (
        <>
          <p className="mt-3 text-[22px] font-semibold leading-tight tabular-nums" style={{ color: tone }} data-testid="afford-verdict">{word}{t('，', ': ')}{t(`月供占月薪 ${Math.round(b.pct)}%`, `${Math.round(b.pct)}% of salary`)}</p>
          <div className="relative mt-4 h-3" aria-hidden="true">
            <div className="flex h-full overflow-hidden rounded-full">
              <i className="bg-emerald-300" style={{ width: `${SALARY_COMFORT / 0.8}%` }} />
              <i className="bg-amber-300" style={{ width: `${(SALARY_TIGHT - SALARY_COMFORT) / 0.8}%` }} />
              <i className="flex-1 bg-rose-300" />
            </div>
            <i className="absolute -top-1 h-5 w-1.5 -translate-x-1/2 rounded-full bg-slate-900 ring-2 ring-white" style={{ left: `${clamp(b.pct / 0.8, 1, 99)}%` }} />
          </div>
          <div className="relative mt-1.5 h-4 text-[12px] text-slate-500 tabular-nums" aria-hidden="true">
            <span className="absolute -translate-x-1/2" style={{ left: `${SALARY_COMFORT / 0.8}%` }}>30%</span>
            <span className="absolute -translate-x-1/2" style={{ left: `${SALARY_TIGHT / 0.8}%` }}>40%</span>
          </div>
          {comfy >= PRICE_MIN && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
              <p className="text-[14px] leading-snug text-slate-700">{t(<>想把月供控制在月薪 30% 内，房价约 <b className="font-semibold text-slate-900 tabular-nums">{rm(comfy)}</b> 以下。</>,
                <>To keep it within 30% of salary, look below about <b className="font-semibold text-slate-900 tabular-nums">{rm(comfy)}</b>.</>)}</p>
              {Math.abs(comfy - price) > 1000 && <button type="button" data-testid="use-comfy" onClick={() => { setPrice(comfy); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
                className="h-9 shrink-0 rounded-full border border-slate-300 px-4 text-[13px] font-semibold text-slate-900 hover:bg-slate-50">{t('用这个价算', 'Use this price')}</button>}
            </div>
          )}
          <p className="mt-3 text-[12px] leading-snug text-slate-500">{t('一般参考，不是银行审批标准。银行还会把车贷、信用卡和其他贷款算进去。', 'A general guide, not a bank approval rule. Banks also count car loans, credit cards and other debts.')}</p>
        </>
      ) : <p className="mt-2 text-[14px] leading-snug text-slate-600">{t('填月薪，看月供占多少，以及适合你的房价上限。只存在你的手机或电脑里。', 'Enter your salary to see the share this takes and a price ceiling that suits you. It stays on your device.')}</p>}
    </section>
  )
}

function RentCard({ price, loan }) {
  const { t } = useLang()
  const [rent, setRent] = useState(null)
  const [maint, setMaint] = useState(null)
  const v = rent ? cashVsRent({ price, rentMo: rent, ltv: loan.ltv, rate: loan.rate, years: loan.years, maintMo: maint || 0 }) : null
  return (
    <section className={card} data-testid="loan-rent">
      <h2 className="text-[18px] font-semibold text-slate-900">{t('租出去，租金够供吗？', 'If I let it, does rent cover it?')}</h2>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
        <label className="flex items-center gap-2 text-[13px] text-slate-600">{t('预计月租', 'Monthly rent')}
          <NumberBox {...money} value={rent} prefix="RM" placeholder="2,500" width="w-20" label={t('预计月租', 'Monthly rent')} testId="loan-rent-input" onCommit={setRent} /></label>
        <label className="flex items-center gap-2 text-[13px] text-slate-600">{t('管理费/月', 'Maintenance / mo')}
          <NumberBox {...money} value={maint} prefix="RM" placeholder="0" width="w-14" label={t('每月管理费', 'Monthly maintenance')} testId="loan-maint-input" onCommit={setMaint} /></label>
      </div>
      {v ? (
        <>
          <p className={`mt-3 text-[22px] font-semibold leading-tight tabular-nums ${v.covers ? 'text-emerald-700' : 'text-rose-700'}`} data-testid="rent-verdict">
            {v.covers ? t(`够供，每月还剩 ${rm(v.cash)}`, `Yes, with ${rm(v.cash)} left a month`) : t(`不够，每月要补 ${rm(-v.cash)}`, `No, you top up ${rm(-v.cash)} a month`)}
          </p>
          <p className="mt-1.5 text-[13px] leading-snug text-slate-600 tabular-nums">
            {maint == null && t('还没算管理费，填了才准。', 'Maintenance is not included yet; add it for a fair answer. ')}
            {t(`租金 ${rm(v.rentMo)}，扣持有成本 ${rm(v.holdMo)}，再扣月供 ${rm(v.inst)}。净回报 ${v.netYield.toFixed(2)}%，贷款利率 ${loan.rate}%。`,
              `Rent ${rm(v.rentMo)}, less holding costs ${rm(v.holdMo)}, less instalment ${rm(v.inst)}. Net yield ${v.netYield.toFixed(2)}% against a ${loan.rate}% loan rate.`)}
          </p>
          <p className="mt-2 text-[12px] leading-snug text-slate-500">{t('持有成本按每年空置 1 个月、门牌税为年租 4%、地税和保险每年 RM250 估算，加上你填的管理费。未扣所得税。',
            'Holding costs assume one vacant month a year, assessment at 4% of annual rent, RM250 a year for quit rent and insurance, plus your maintenance figure. Before income tax.')}</p>
        </>
      ) : <p className="mt-2 text-[14px] leading-snug text-slate-600">{t('填预计月租，直接看每月是赚还是要补。', 'Enter the expected rent to see whether you gain or top up each month.')}</p>}
    </section>
  )
}

function CashCard({ price, loanAmt, size, setSize }) {
  const { t } = useLang()
  const { firstHome } = useHolder()
  const c = cashToPrepare({ price, loan: loanAmt, size, firstHome })
  const rows = [
    [t('首付', 'Down payment'), c.down],
    [t('过户印花税', 'Transfer stamp duty'), c.spaStamp],
    [t('贷款合约印花税', 'Loan stamp duty'), c.loanStamp],
    [t('律师费（估算，含服务税）', 'Legal fees (est., with service tax)'), c.legal],
  ]
  return (
    <section className={card} data-testid="loan-cash">
      <h2 className="text-[18px] font-semibold text-slate-900">{t('入场现金要多少？', 'How much cash to enter?')}</h2>
      <div className="mt-2 text-[32px] font-semibold leading-none tracking-tight tabular-nums text-slate-900" data-testid="cash-total">{rm(c.total)}</div>
      <FirstHomeCheck entry={c} className="mt-3.5" />
      <dl className="mt-3.5 divide-y divide-slate-100 border-t border-slate-100 text-[14px] tabular-nums">
        {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3 py-2"><dt className="text-slate-600">{k}</dt><dd className="font-medium text-slate-900">{rm(v)}</dd></div>)}
        <div className="flex items-center justify-between gap-3 py-2" data-testid="cash-reno">
          <dt className="text-slate-600"><span className="block">{t('装修预留，单位面积', 'Renovation, for a unit of')}</span>
            <NumberBox format={v => Math.round(v).toLocaleString('en-MY')} parse={parseMoney} value={size} suffix="sqft" width="w-16" placeholder="800" label={t('单位面积（平方尺）', 'Unit size in sqft')} testId="loan-size" onCommit={setSize} /></dt>
          <dd className={size ? 'font-medium text-slate-900' : 'text-[13px] text-amber-700'}>{size ? rm(c.renovation) : t('填面积才算进去', 'Add a size to include it')}</dd>
        </div>
      </dl>
      <p className="mt-2 text-[12px] leading-snug text-slate-500">
        {t(`装修按每平方尺 RM${RENO_PSF} 预留，和楼盘页同一套算法。不含估价费；外国买家印花税更高。`,
          `Renovation is set aside at RM${RENO_PSF} per sqft, the same method as the project pages. Excludes valuation fees; foreign buyers pay higher duty.`)}
      </p>
    </section>
  )
}

function RateCard({ loanAmt, loan }) {
  const { t } = useLang()
  const now = monthlyInstalment(loanAmt, loan.rate, loan.years)
  const rows = [-0.25, 0, 0.25, 0.5, 1].map(d => ({ d, rate: Math.round((loan.rate + d) * 100) / 100 })).filter(r => r.rate >= RATE_MIN && r.rate <= RATE_MAX)
    .map(r => ({ ...r, inst: monthlyInstalment(loanAmt, r.rate, loan.years) }))
  return (
    <section className={card} data-testid="loan-rates">
      <h2 className="text-[18px] font-semibold text-slate-900">{t('如果利率变了？', 'What if rates move?')}</h2>
      <p className="mt-1 text-[13px] leading-snug text-slate-600">{t('大多数房贷是浮动利率，国家银行加息，月供会跟着涨。', 'Most home loans float, so your instalment rises when Bank Negara raises its rate.')}</p>
      <table className="mt-2.5 w-full text-[14px] tabular-nums">
        <thead><tr className="text-left text-[12px] text-slate-500"><th className="py-1.5 font-medium">{t('利率', 'Rate')}</th><th className="py-1.5 text-right font-medium">{t('月供', 'Instalment')}</th><th className="py-1.5 text-right font-medium">{t('每月相差', 'Difference')}</th></tr></thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.d} className={`border-t border-slate-100 ${r.d ? 'text-slate-700' : 'font-semibold text-slate-900'}`}>
              <td className="py-2">{r.rate.toFixed(2)}%</td>
              <td className="py-2 text-right">{rm(r.inst)}</td>
              <td className={`py-2 text-right ${r.d > 0 ? 'text-rose-700' : r.d < 0 ? 'text-emerald-700' : 'text-slate-500'}`}>{r.d ? `${r.d > 0 ? '+' : '−'}${rm(Math.abs(r.inst - now))}` : t('现在', 'Now')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

/** New launches whose from-price is at or just under this price, closest first. */
function matches(price) {
  const full = LAUNCHES.flatMap(p => p.typologies.filter(ty => ty.price_from).map(ty => ({ id: `${p.id}-${ty.id}`, name: p.card_name || p.name, from: ty.price_from, size: ty.size, place: t => t(p.area_zh, p.area_en), href: `#/launch/${p.id}` })))
  const list = CATALOG_LAUNCHES.filter(p => !p.detail_id && hasLoanPrice(p)).map(p => ({ id: p.id, name: p.name, from: p.price_min, size: null, place: t => launchPlace(p, t), href: projectHref(p) }))
  const under = [...full, ...list].filter(p => p.from <= price).sort((a, b) => b.from - a.from)
  return { n: under.length, top: under.slice(0, 4) }
}

function MatchCard({ price, loan, setPrice }) {
  const { t } = useLang()
  const { n, top } = useMemo(() => matches(price), [price])
  return (
    <section className={card} data-testid="loan-matches">
      <h2 className="text-[18px] font-semibold text-slate-900">{t('这个预算，能看哪些新盘？', 'Which new launches fit this budget?')}</h2>
      {top.length ? (
        <>
          <p className="mt-1 text-[13px] leading-snug text-slate-600">{t(`吉隆坡和雪兰莪有 ${n} 个新盘户型起价不超过 ${rm(price)}，这几个最接近：`, `${n} new-launch options in KL and Selangor start at or below ${rm(price)}. The closest:`)}</p>
          <ul className="mt-2 divide-y divide-slate-100">
            {top.map(p => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-semibold text-slate-900"><a href={p.href} className="underline decoration-slate-300 hover:decoration-slate-900">{p.name}</a></div>
                  <div className="text-[12px] text-slate-500 tabular-nums">{p.place(t)} · {t(`${rm(p.from)} 起`, `from ${rm(p.from)}`)}{p.size ? ` · ${p.size.toLocaleString()} sqft` : ''}</div>
                </div>
                <button type="button" onClick={() => { setPrice(p.from, p.size); window.scrollTo({ top: 0, behavior: 'smooth' }) }} aria-label={t(`用 ${p.name} 的价格算`, `Use ${p.name}'s price`)}
                  className="h-9 shrink-0 rounded-full border border-slate-300 px-3 text-[13px] font-semibold tabular-nums text-slate-900 hover:bg-slate-50">
                  {t(`月供 ${rm(monthlyInstalment(p.from * loan.ltv / 100, loan.rate, loan.years))}`, `${rm(monthlyInstalment(p.from * loan.ltv / 100, loan.rate, loan.years))}/mo`)}
                </button>
              </li>
            ))}
          </ul>
          <a href="#/map?launches=1" className="mt-1.5 inline-block text-[13px] font-semibold text-blue-700 hover:underline">{t('在地图上看全部', 'See all on the map')}</a>
        </>
      ) : <p className="mt-2 text-[14px] leading-snug text-slate-600">{t('目前收录的新盘起价都高于这个数。可以到地图看二手楼盘。', 'Every launch we list starts above this. Try completed projects on the map.')} <a href="#/map" className="font-semibold text-blue-700 hover:underline">{t('打开地图', 'Open the map')}</a></p>}
    </section>
  )
}

export default function LoanCalculator() {
  const { t } = useLang()
  const { loan, setLoan } = useLoanAssumptions()
  const { ltvCap } = useHolder()
  const [q] = useState(readQuery)
  const project = useMemo(() => projectOf(q.name), [q])
  const [price, setPriceRaw] = useState(() => initialPrice(q))
  const [extra, setExtra] = useState(() => (EXTRAS.includes(q.extra) ? q.extra : 0))
  const [size, setSizeRaw] = useState(() => (q.size >= 100 && q.size <= 20000 ? Math.round(q.size) : null))
  const setSize = v => setSizeRaw(v ? clamp(Math.round(v), 100, 20000) : null)
  const setPrice = v => { if (v) setPriceRaw(clamp(Math.round(v), PRICE_MIN, PRICE_MAX)) }

  // A shared link carries its own rate, tenure and loan %; this buyer's loan cap still applies.
  useLayoutEffect(() => {
    const next = {}
    if (q.rate != null) next.rate = q.rate
    if (q.years != null) next.years = q.years
    if (q.ltv != null) next.ltv = Math.min(q.ltv, ltvCapFor(getHolder().loans))
    if (Object.keys(next).length) setLoanAssumptions(next, next.ltv != null ? { source: 'user' } : {})
  }, [q])
  useEffect(() => { try { localStorage.setItem(PRICE_KEY, String(price)) } catch { /* ignore */ } }, [price])

  // Once the price is changed the numbers are no longer that project's.
  const onProjectPrice = Boolean(project && q.price && price === Math.round(q.price))
  const loanAmt = price * loan.ltv / 100
  const down = price - loanAmt
  const base = useMemo(() => amortise(loanAmt, loan.rate, loan.years), [loanAmt, loan.rate, loan.years])
  const plan = useMemo(() => amortise(loanAmt, loan.rate, loan.years, extra), [loanAmt, loan.rate, loan.years, extra])
  const minDown = 100 - ltvCap
  const setDownPct = v => setLoan({ ltv: 100 - clamp(Math.round(v), minDown, 100 - LTV_MIN) }, { source: 'user' })
  const shareUrl = () => `${window.location.origin}${window.location.pathname}#/loan?p=${price}&ltv=${loan.ltv}&r=${loan.rate}&y=${loan.years}${extra ? `&x=${extra}` : ''}${size ? `&s=${size}` : ''}${onProjectPrice ? `&n=${encodeURIComponent(project.id)}` : ''}`
  const num = v => { const n = Number(String(v).replace(/,/g, '')); return v.trim() && Number.isFinite(n) ? n : null }
  const downShown = Math.round(100 - loan.ltv)

  return (
    <div className="flex min-h-full flex-col bg-[#f6f7f8]" data-testid="loan-calculator">
      <AppNav active="loan" />
      <main className="mx-auto grid w-full max-w-xl flex-1 gap-3 px-3 py-3 sm:px-5 sm:py-5 lg:max-w-[72rem] lg:grid-cols-[minmax(0,1fr)_23rem] lg:grid-rows-[auto_auto_auto] lg:items-start lg:gap-5 lg:px-6 lg:py-7">
        <section className={`${card} space-y-4 lg:sticky lg:top-[88px] lg:col-start-2 lg:row-start-1 lg:row-span-3`} data-testid="loan-controls" aria-label={t('贷款条件', 'Loan details')}>
          {project && (
            <p className="-mb-1 text-[13px] leading-snug text-slate-600" data-testid="loan-project">
              {onProjectPrice ? t('正在算：', 'For: ') : t('你改了房价，原本在看：', 'You changed the price. You were viewing: ')}
              <a href={project.href} onClick={backTo(new RegExp('^' + project.href.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\?|$)'))} className="font-semibold text-blue-700 hover:underline">{project.name}</a>
            </p>
          )}
          <p className="flex items-baseline justify-between gap-3 border-b border-slate-100 pb-3 lg:hidden" aria-hidden="true">
            <span className="text-[14px] text-slate-600">{extra ? t('月供（含多还）', 'Instalment, with extra') : t('月供', 'Instalment')}</span>
            <span className="text-[26px] font-semibold leading-none tracking-tight tabular-nums text-slate-900">{rm(plan.pay)}</span>
          </p>
          <Dial label={t('房价', 'Home price')} testId="price-slider" min={100000} max={3000000} step={10000} value={price} onChange={setPrice} valueText={rm(price)}
            box={<NumberBox {...money} value={price} prefix="RM" label={t('房价', 'Home price')} testId="price-input" onCommit={setPrice} />} />
          <Dial label={t('首付', 'Down payment')} hint={t(`付 ${rm(down)}，借 ${rm(loanAmt)}`, `Pay ${rm(down)}, borrow ${rm(loanAmt)}`)} testId="down-slider"
            min={minDown} max={100 - LTV_MIN} step={1} value={downShown} onChange={setDownPct} valueText={`${downShown}%`}
            box={<NumberBox format={String} parse={num} value={downShown} suffix="%" width="w-10" label={t('首付百分比', 'Down payment percent')} testId="down-input" onCommit={v => { if (v != null) setDownPct(v) }} />} />
          <Dial label={t('年利率', 'Interest rate')} hint={t(`银行常见 ${LOAN_RATE_RANGE[0].toFixed(2)}–${LOAN_RATE_RANGE[1].toFixed(2)}%（2026-11）`, `Banks: about ${LOAN_RATE_RANGE[0].toFixed(2)}–${LOAN_RATE_RANGE[1].toFixed(2)}% (Nov 2026)`)}
            testId="rate-slider" min={2.5} max={8} step={0.05} value={loan.rate} onChange={v => setLoan({ rate: Math.round(v * 100) / 100 })} valueText={`${loan.rate}%`}
            box={<NumberBox format={v => v.toFixed(2)} parse={num} value={loan.rate} suffix="%" width="w-12" label={t('年利率', 'Interest rate')} testId="rate-input" onCommit={v => { if (v != null) setLoan({ rate: clamp(v, RATE_MIN, RATE_MAX) }) }} />} />
          <Dial label={t('贷款年期', 'Loan tenure')} hint={t('最长 35 年，多数银行要求 70 岁前还清', 'Up to 35 years, usually cleared by age 70')} testId="years-slider" min={YEARS_MIN} max={YEARS_MAX} step={1} value={loan.years}
            onChange={v => setLoan({ years: v })} valueText={t(`${loan.years} 年`, `${loan.years} years`)}
            box={<NumberBox format={String} parse={num} value={loan.years} suffix={t('年', 'yrs')} width="w-8" label={t('贷款年期', 'Loan tenure')} testId="years-input" onCommit={v => { if (v != null) setLoan({ years: clamp(Math.round(v), YEARS_MIN, YEARS_MAX) }) }} />} />
          <LoansControl className="border-t border-slate-100 pt-3.5" />
        </section>

        <div className="min-w-0 lg:col-start-1 lg:row-start-1"><NightScene base={base} plan={plan} loanAmt={loanAmt} loan={loan} extra={extra} setExtra={setExtra} shareUrl={shareUrl} /></div>

        <div className="grid gap-3 min-w-0 grid-cols-[minmax(0,1fr)] lg:col-start-1 lg:gap-5 xl:grid-cols-2 xl:items-start">
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 lg:gap-5">
            <AffordCard inst={base.inst} price={price} loan={loan} setPrice={setPrice} />
            <RentCard price={price} loan={loan} />
            <RateCard loanAmt={loanAmt} loan={loan} />
          </div>
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 lg:gap-5">
            <CashCard price={price} loanAmt={loanAmt} size={size} setSize={setSize} />
            <MatchCard price={price} loan={loan} setPrice={(v, s) => { setPrice(v); setSize(s) }} />
          </div>
        </div>
        <p className="px-1 text-[12px] leading-relaxed text-slate-500 lg:col-start-1">
          {t('按每月还款额固定（reducing balance）估算，不是银行报价。提前还款的效果假设多还的钱立刻抵本金；灵活房贷（flexi）通常可以，普通定期房贷请先问银行。',
            'Estimated on a reducing-balance loan; not a bank offer. Savings from paying extra assume it reduces principal straight away. Flexi loans usually do this; with a basic term loan, ask your bank first.')}
        </p>
      </main>
      <Footer />
    </div>
  )
}
