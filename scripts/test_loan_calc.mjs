import assert from 'node:assert/strict'
import { amortise, halfwayYear, stampDuties, cashToPrepare, priceForInstalment } from '../src/lib/amortise.js'
import { monthlyInstalment } from '../src/lib/mortgage.js'

const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `expected ${b}, got ${a}`)

// Schedule closes at zero and adds up to the closed-form total.
for (const [loan, rate, years] of [[450000, 4.3, 35], [900000, 6, 20], [100000, 0.1, 5], [5000000, 15, 35]]) {
  const s = amortise(loan, rate, years)
  assert.equal(s.months, years * 12)
  assert.equal(s.rows.length, years)
  near(s.rows.reduce((a, r) => a + r.principal, 0), loan, 0.05)
  near(s.totalPaid, monthlyInstalment(loan, rate, years) * years * 12, 0.05)
  assert.equal(s.rows.at(-1).balance, 0)
  s.rows.reduce((prev, r) => { assert.ok(r.share > prev); return r.share }, 0)
}

// Overpaying: closed-form number of months n = -ln(1 - P i / pay) / ln(1 + i).
{
  const P = 450000, i = 0.043 / 12
  const base = amortise(P, 4.3, 35)
  const x = amortise(P, 4.3, 35, 300)
  assert.equal(x.months, Math.ceil(-Math.log(1 - P * i / x.pay) / Math.log(1 + i)))
  assert.ok(x.totalInterest < base.totalInterest)
  // Principal passes half of one instalment 16.2 years before the end, partway through year 19, so year 20 is the first full one.
  assert.equal(halfwayYear(base.rows), 20)
}
assert.equal(amortise(0, 4.3, 35), null)

// First-home relief: LHDN's published RM750k example, and published transfer-duty examples in between.
{
  const top = stampDuties({ price: 750000, loan: 750000, firstHome: true })
  near(top.spa, 3750); near(top.loan, 625); near(top.saved, 12750 + 3125)
  for (const [price, spa] of [[500000, 0], [550000, 750], [600000, 1500], [650000, 2250], [700000, 3000]])
    near(stampDuties({ price, loan: price * 0.9, firstHome: true }).spa, spa)
  const over = stampDuties({ price: 750001, loan: 675000, firstHome: true })
  assert.equal(over.eligible, false); assert.equal(over.saved, 0)
  near(stampDuties({ price: 500000, loan: 450000 }).spa, 9000)
  near(stampDuties({ price: 500000, loan: 450000 }).loan, 2250)
}
{
  const c = cashToPrepare({ price: 500000, loan: 450000, firstHome: true })
  near(c.legal, (5000 + 4500) * 1.08); near(c.total, 50000 + 10260)
}
// Affordable price round-trips to just under the target instalment.
{
  const price = priceForInstalment({ inst: 2400, ratePct: 4.3, years: 35, ltv: 90 })
  const inst = monthlyInstalment(price * 0.9, 4.3, 35)
  assert.ok(inst <= 2400 && inst > 2390)
}
console.log('loan calculator tests ok')
