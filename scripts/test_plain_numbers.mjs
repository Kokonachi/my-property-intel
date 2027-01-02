import assert from 'node:assert/strict'
import { fmtRM, fmtRMk } from '../src/lib/money.js'
import { launchVerdict } from '../src/lib/launchVerdict.js'
import { resaleArea } from '../src/lib/resaleArea.js'
import { medianPrice } from '../src/lib/districts.js'

assert.equal(fmtRM(666000), 'RM666,000')
assert.equal(fmtRMk(666000), 'RM666k')
assert.equal(fmtRMk(1630000), 'RM1.63m')
assert.equal(fmtRMk(999600), 'RM1m')

const today = new Date('2027-01-02')
assert.equal(launchVerdict({ premium: null }), null, 'no comparison, no conclusion')
assert.equal(launchVerdict({ premium: 10, today }).level, 'near')
assert.equal(launchVerdict({ premium: 10.1, today }).level, 'dear')
assert.equal(launchVerdict({ premium: -10.1, today }).level, 'cheap')
assert.match(launchVerdict({ premium: 40, gapMo: 1200, year: 2029, today }).body.zh, /多付 RM1,200.*2029/)
assert.doesNotMatch(launchVerdict({ premium: 40, gapMo: null, year: 2026, today }).body.en, /RM|2026/)

const ps = n => Array.from({ length: n }, (_, i) => ({ price: (i + 1) * 100000, type: 'Condo' }))
assert.equal(medianPrice(ps(4)).price, null, 'fewer than 5 prices give no median')
assert.equal(medianPrice(ps(5)).price, 300000)
assert.equal(resaleArea('Nowhere'), null)
assert(resaleArea('Mont Kiara').median > 0)
console.log('plain numbers ok')
