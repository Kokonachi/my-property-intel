/** Standard Malaysian housing-loan instalment helpers.
 *  Default rate is a mid-market assumption, not a bank offer.
 *  BNM held the OPR at 2.75% on 5 Nov 2026, so every bank's SBR is 2.75%.
 *  Advertised standard packages in early Nov 2026 ran about 4.10–4.75% p.a.
 *  (SBR + spread). 4.3% sits in the middle of that range; first-home
 *  promotions can be lower, and investor loans can be higher.
 *  Tenure defaults to 35 years, commonly capped by the borrower's age (often 70).
 *  Loan percentage defaults to 90%, and is user-editable (50–90).
 */

export const DEFAULT_RATE = 4.3
export const DEFAULT_YEARS = 35
export const DEFAULT_LTV = 90
export const LTV_MIN = 50
export const LTV_MAX = 90
export const LTV_STEP = 5
export const RATE_MIN = 0.1
export const RATE_MAX = 15
export const YEARS_MIN = 5
export const YEARS_MAX = 35
export const LOAN_NOTE_AS_OF = '2026-11-05'
export const LOAN_RATE_RANGE = [4.10, 4.75]
export const SBR = 2.75

export function clampLtv(n) {
  const v = Math.round(Number(n))
  if (!Number.isFinite(v)) return DEFAULT_LTV
  return Math.min(LTV_MAX, Math.max(LTV_MIN, v))
}

/** Monthly instalment for a reducing-balance loan. */
export function monthlyInstalment(principal, annualRatePct, years) {
  const P = Number(principal)
  const yearsN = Number(years)
  const rate = Number(annualRatePct)
  if (!(P > 0) || !(yearsN > 0)) return null
  const n = Math.round(yearsN * 12)
  const i = rate / 100 / 12
  if (!i) return P / n
  return P * i / (1 - Math.pow(1 + i, -n))
}

/** Holding-cost assumptions shared by net yield (launchYield.typYields, scraper net_yield) and net cash flow.
 *  Vacancy 1 month a year, assessment 4% of annual rent (DBKL / MBSJ residential), quit rent + insurance
 *  RM250 a year for strata (RM550 landed). Maintenance (incl. sinking fund) is passed per project. */
export const HOLD_VACANCY_MONTHS = 1
export const HOLD_ASSESSMENT_RATE = 0.04
export const HOLD_FIXED_RM_YR = 250

export function holdingCosts({ rentMo, maintMo = 0, fixedRmYr = HOLD_FIXED_RM_YR, vacancyMonths = HOLD_VACANCY_MONTHS, assessmentRate = HOLD_ASSESSMENT_RATE }) {
  const r = Number(rentMo) > 0 ? Number(rentMo) : 0
  const vacancy = r * vacancyMonths / 12
  const assessment = r * assessmentRate
  const maint = Number(maintMo) > 0 ? Number(maintMo) : 0
  const fixed = (Number(fixedRmYr) || 0) / 12
  return { vacancy, assessment, maint, fixed, total: vacancy + assessment + maint + fixed }
}

/** Monthly cash flow of a let unit at a loan percentage.
 *  `cash` is the headline: rent − vacancy − assessment − maintenance − quit rent/insurance − instalment,
 *  i.e. what actually leaves or enters the owner's wallet each month (before income tax).
 *  `grossCash` (rent − instalment) is kept only for reference; never show it as the headline.
 *  `principalMo` is the first-month principal inside the instalment (it builds equity, it is not a cost). */
export function cashVsRent({ price, rentMo, ltv = DEFAULT_LTV, rate = DEFAULT_RATE, years = DEFAULT_YEARS, maintMo = 0, fixedRmYr = HOLD_FIXED_RM_YR }) {
  const ltvN = clampLtv(ltv)
  if (!(price > 0) || !(rentMo > 0) || !ltvN) return null
  const loan = price * ltvN / 100
  const down = price - loan
  const inst = monthlyInstalment(loan, rate, years)
  if (inst == null) return null
  const hold = holdingCosts({ rentMo, maintMo, fixedRmYr })
  const netRentMo = rentMo - hold.total
  const cash = netRentMo - inst
  const grossCash = rentMo - inst
  const interestMo = loan * (Number(rate) / 100 / 12)
  const principalMo = Math.max(0, inst - interestMo)
  const netYield = netRentMo * 12 / price * 100
  return {
    ltv: ltvN, loan, down, inst, rentMo,
    hold, holdMo: hold.total, netRentMo,
    cash, grossCash,
    // kept for older callers: same as the headline now that holding costs are in `cash`
    cashAfterMaint: cash,
    maintMo: hold.maint,
    principalMo, interestMo,
    netYield,
    negativeLeverage: netYield < Number(rate),
    covers: cash >= 0,
  }
}

export function ltvVerdicts({ price, rentMo, rate = DEFAULT_RATE, years = DEFAULT_YEARS, maintMo = 0, ltv = DEFAULT_LTV, ltvs }) {
  if (!(price > 0) || !(rentMo > 0)) return null
  const list = ltvs && ltvs.length ? ltvs : [ltv]
  return list.map(v => cashVsRent({ price, rentMo, ltv: v, rate, years, maintMo })).filter(Boolean)
}

export function signedRM(n, { withMo = false, t } = {}) {
  if (n == null || Number.isNaN(n)) return '—'
  const v = Math.round(n)
  const body = `RM${Math.abs(v).toLocaleString('en-MY')}`
  const sign = v > 0 ? '+' : v < 0 ? '−' : ''
  const mo = withMo ? (t ? t('/月', '/mo') : '/月') : ''
  return `${sign}${body}${mo}`
}


/** Stamp duty bands for an instrument of transfer (Stamp Act, commonly published scale). */
export const SPA_STAMP_BANDS = [
  [100000, 0.01],
  [500000, 0.02],
  [1000000, 0.03],
  [Infinity, 0.04],
]
/** Loan-agreement stamp duty, 0.5% of the loan amount. */
export const LOAN_STAMP_RATE = 0.005
/** Commonly published Solicitors’ Remuneration Order scale for conveyancing. */
export const SRO_LEGAL_BANDS = [
  [500000, 0.01],
  [1000000, 0.008],
  [3000000, 0.007],
  [5000000, 0.006],
  [7500000, 0.005],
  [Infinity, 0.005],
]
/** SST on professional legal fees (8% as of 2024). */
export const LEGAL_SST = 0.08
/** Basic fit-out allowance for a new-launch high-rise, not a contractor quote. */
export const RENO_PSF = 40
/** Salary-to-instalment guide only: under 30% comfortable, 30–40% tight, over 40% stretched. */
export const SALARY_COMFORT = 30
export const SALARY_TIGHT = 40

export function bandedFee(amount, bands) {
  let left = Math.max(0, Number(amount) || 0)
  let prev = 0
  let fee = 0
  for (const [cap, rate] of bands) {
    const slice = Math.min(left, cap - prev)
    if (slice > 0) {
      fee += slice * rate
      left -= slice
    }
    prev = cap
    if (left <= 0) break
  }
  return fee
}

export function spaStampDuty(price) {
  if (!(Number(price) > 0)) return null
  return bandedFee(price, SPA_STAMP_BANDS)
}

export function loanStampDuty(loan) {
  if (!(Number(loan) > 0)) return 0
  return Number(loan) * LOAN_STAMP_RATE
}

export function sroLegalFee(amount) {
  if (!(Number(amount) > 0)) return 0
  return bandedFee(amount, SRO_LEGAL_BANDS)
}

export function renovationEst(size) {
  if (!(Number(size) > 0)) return 0
  return Number(size) * RENO_PSF
}

export function salaryBurden(inst, salary) {
  if (!(Number(inst) > 0) || !(Number(salary) > 0)) return null
  const pct = Number(inst) / Number(salary) * 100
  const band = pct < SALARY_COMFORT ? 'comfortable' : pct <= SALARY_TIGHT ? 'tight' : 'stretched'
  return { pct, band }
}

export function parseMoney(raw) {
  if (raw == null || raw === '') return null
  const n = Number(String(raw).replace(/[RM,\s]/gi, ''))
  return Number.isFinite(n) && n >= 0 ? n : null
}

/** First-home stamp duty relief for Malaysian citizens, sale agreements signed 1 Jan 2027 – 31 Dec 2030.
 *  LHDN, 3 Dec 2026: homes up to RM500k are fully exempt; from RM500k to RM750k the first RM500k is exempt and duty on
 *  the rest is halved, for both the transfer and the loan agreement. LHDN example: a RM750k home with a RM750k loan pays
 *  RM3,750 + RM625. The order was due to be gazetted by 31 Dec 2026; not
 *  confirmed as of 1 Jan 2027, and the earlier relief leaves out serviced apartments, so this never applies by default. */
export const FIRST_HOME_FULL = 500000
export const FIRST_HOME_MAX = 750000

export function stampDuties({ price, loan, firstHome = false }) {
  const spaFull = spaStampDuty(price) || 0
  const loanFull = loanStampDuty(loan)
  const eligible = firstHome && Number(price) <= FIRST_HOME_MAX
  if (!eligible) return { spa: spaFull, loan: loanFull, saved: 0, eligible }
  const spa = (spaFull - (spaStampDuty(Math.min(price, FIRST_HOME_FULL)) || 0)) / 2
  const loanDuty = (loanFull - loanStampDuty(Math.min(loan, FIRST_HOME_FULL))) / 2
  return { spa, loan: loanDuty, saved: spaFull + loanFull - spa - loanDuty, eligible }
}

/** Cash to enter: down payment + SPA/loan stamp + legal fees (incl. SST) + renovation allowance.
 *  The one formula behind every "cash to prepare" figure on the site. Without a size, renovation is 0. */
export function entryCost({ price, down, size, firstHome = false }) {
  if (!(Number(price) > 0) || down == null || Number.isNaN(Number(down))) return null
  const priceN = Number(price)
  const downN = Number(down)
  const loan = Math.max(0, priceN - downN)
  const { spa: spaStamp, loan: loanStamp, saved, eligible } = stampDuties({ price: priceN, loan, firstHome })
  const legalEx = sroLegalFee(priceN) + sroLegalFee(loan)
  const legal = legalEx * (1 + LEGAL_SST)
  const stamp = spaStamp + loanStamp
  const renovation = renovationEst(size)
  const fees = stamp + legal
  return {
    down: downN,
    loan,
    spaStamp,
    loanStamp,
    stamp,
    saved,
    eligible,
    legalEx,
    legal,
    fees,
    renovation,
    total: downN + stamp + legal + renovation,
    renoPsf: RENO_PSF,
    legalSst: LEGAL_SST,
  }
}
