/** Year-by-year loan schedule, first-home stamp duty relief and price-from-instalment helpers for the loan calculator. */
import { monthlyInstalment, entryCost } from './mortgage.js'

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

export { FIRST_HOME_FULL, FIRST_HOME_MAX, stampDuties } from './mortgage.js'

/** Cash to prepare, by loan amount. Same maths as the launch and resale pages (mortgage.entryCost). */
export function cashToPrepare({ price, loan, size, firstHome = false }) {
  return entryCost({ price, down: price - loan, size, firstHome })
}

/** Highest price whose instalment stays at or under `inst`, rounded down to RM1,000. */
export function priceForInstalment({ inst, ratePct, years, ltv }) {
  const perRinggit = monthlyInstalment(1, ratePct, years)
  if (!(inst > 0) || !perRinggit || !(ltv > 0)) return null
  return Math.floor(inst / perRinggit / (ltv / 100) / 1000) * 1000
}
