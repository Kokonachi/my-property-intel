import { entryYield, launchBounds } from '../src/lib/launchEntry.js'
import { LAUNCHES } from '../src/data/launches.js'
import assert from 'assert'

const av = LAUNCHES.find(p => p.id === 'nl-aviera')
const rp = LAUNCHES.find(p => p.id === 'nl-river-park-2b')
assert.ok(av.lat && av.lng, 'Aviera has coords')
assert.ok(rp.lat && rp.lng, 'River Park has coords')
assert.notEqual(av.lat, rp.lat)
// headline typ prefers a sufficient size-band
const a = entryYield(av)
assert.equal(a.typ.id, 'aviera-b', `Aviera headline typ should be Type B, got ${a.typ.id}`)
assert.ok(a.y && Math.abs(a.y.gross - 4.94) < 0.05, `Aviera B gross ~4.94, got ${a.y?.gross}`)
const r = entryYield(rp)
assert.equal(r.typ.id, 'rp-a12')
assert.ok(r.y && Math.abs(r.y.gross - 5.14) < 0.05, `River A1/A2 gross ~5.14, got ${r.y?.gross}`)
const b = launchBounds(LAUNCHES)
assert.ok(b)
assert.ok(b[0][0] < Math.min(av.lat, rp.lat), 'bounds padded south')
assert.ok(b[0][1] < Math.min(av.lng, rp.lng), 'bounds padded west')
assert.ok(b[1][0] > Math.max(av.lat, rp.lat), 'bounds padded north')
assert.ok(b[1][1] > Math.max(av.lng, rp.lng), 'bounds padded east')
assert.equal(rp.card_name, 'River Park 2B')
assert.ok(av.render.pin && rp.render.pin, 'pin thumbnails are set')
console.log('ok', { aviera: a.y.gross.toFixed(2), river: r.y.gross.toFixed(2), av: [av.lat, av.lng], rp: [rp.lat, rp.lng] })
