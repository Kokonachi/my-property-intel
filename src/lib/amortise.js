/** Year-by-year loan schedule, first-home stamp duty relief and price-from-instalment helpers for the loan calculator. */
import { monthlyInstalment, spaStampDuty, loanStampDuty, sroLegalFee, LEGAL_SST } from './mortgage.js'

/** Simulates a reducing-balance loan month by month. `extra` is paid on top of the instalment every month and goes to
 *  principal straight away (true for semi/full-flexi loans; basic term loans may ask for notice first).
 *  Returns one row per loan year: { year, principal, interest, paid, balance, share } where share = principal / paid. */
export function amortise(loan, ratePct, years, extra = 0) {
  const inst = monthlyInstalment(loan, ratePct, years)
  if (inst == null) return null
  const i = Number(ratePct) / 100 / 12
  const n = Math.round(Number(years) * 12)
  const pay = inst + Math.max(0, Number(extra) || 0)
  const rows = []
  let bal = Number(loan)
  let months = 0
  let totalInterest = 0
  while (bal > 0.005 && months < n) {
    const yi = Math.floor(months / 12)
    const row = rows[yi] || (rows[yi] = { year: yi + 1, principal: 0, interest: 0, paid: 0, balance: bal, share: 0 })
    const interest = bal * i
    const principal = Math.min(bal, pay - interest)
    bal -= principal
    months += 1
    totalInterest += interest
    row.principal += principal
    row.interest += interest
    row.paid += principal + interest
    row.balance = bal > 0.005 ? bal : 0
  }
  rows.forEach(r => { r.share = r.paid ? r.principal / r.paid : 0 })
  return { inst, pay, months, rows, totalInterest, totalPaid: Number(loan) + totalInterest }
}

/** First loan year in which at least half of what you pay is principal. */
export function halfwayYear(rows) {
  return rows?.find(r => r.share >= 0.5)?.year ?? null
}

/** First-home stamp duty relief for Malaysian citizens, sale agreements signed 1 Jan 2027 – 31 Dec 2030.
 *  LHDN, 3 Dec 2026: homes up to RM500k are fully exempt; from RM500k to RM750k the first RM500k is exempt and duty on
 *  the rest is halved, for both the transfer and the loan agreement. LHDN example: a RM750k home with a RM750k loan pays
 *  RM3,750 + RM625. The order was due to be gazetted by 31 Dec 2026; re-check once it is out. */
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

/** Cash needed before you get the keys: down payment, stamp duty and legal fees. */
export function cashToPrepare({ price, loan, firstHome = false }) {
  const duty = stampDuties({ price, loan, firstHome })
  const legal = (sroLegalFee(price) + sroLegalFee(loan)) * (1 + LEGAL_SST)
  const down = price - loan
  return { down, spaStamp: duty.spa, loanStamp: duty.loan, legal, saved: duty.saved, eligible: duty.eligible, total: down + duty.spa + duty.loan + legal }
}

/** Highest price whose instalment stays at or under `inst`, rounded down to RM1,000. */
export function priceForInstalment({ inst, ratePct, years, ltv }) {
  const perRinggit = monthlyInstalment(1, ratePct, years)
  if (!(inst > 0) || !perRinggit || !(ltv > 0)) return null
  return Math.floor(inst / perRinggit / (ltv / 100) / 1000) * 1000
}
