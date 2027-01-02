import assert from 'node:assert/strict'
import DATA from '../src/data/all_launches.json' with { type: 'json' }
import { NEW_LAUNCHES, DATA_YEAR, CATALOG_LAUNCHES, catalogById, catalogBySlug, hasLocation, nameKey } from '../src/data/launchCatalog.js'
import { CANDIDATES } from '../src/data/candidates.js'
import { launchById } from '../src/data/launches.js'
import { matchesQuery, detailHref, hasLoanPrice, loanHref, projectHref } from '../src/lib/launchInfo.js'

assert.equal(CATALOG_LAUNCHES.length, NEW_LAUNCHES.length)
assert(NEW_LAUNCHES.every(p => p.ready_year == null || p.ready_year >= DATA_YEAR), 'already built projects are not new launches')
assert(DATA.projects.filter(p => !NEW_LAUNCHES.includes(p)).every(p => p.ready_year < DATA_YEAR && !p.detail_id), 'only built projects are left out')
assert.deepEqual(CATALOG_LAUNCHES.map(p => p.slug), NEW_LAUNCHES.map(p => p.slug))
assert.equal(new Set(CATALOG_LAUNCHES.map(p => p.id)).size, NEW_LAUNCHES.length)
for (const [i, p] of CATALOG_LAUNCHES.entries()) {
  assert.equal(catalogById(p.id), p)
  assert.equal(p.price_min, NEW_LAUNCHES[i].price_min)
  assert.equal(p.source_url, undefined, 'source links stay in data/launch_sources.json')
  if (hasLocation(p)) {
    const sources = [launchById(p.detail_id), ...CANDIDATES].filter(Boolean)
    assert(sources.some(s => nameKey(s.name) === nameKey(p.name) && s.lat === p.lat && s.lng === p.lng), p.name)
  } else {
    assert.equal(p.lat, null)
    assert.equal(p.lng, null)
  }
}
for (const p of CATALOG_LAUNCHES) {
  assert.match(projectHref(p), /^#\/./, 'every launch has a page')
  if (!p.detail_id) assert.equal(catalogBySlug(projectHref(p).split('/').pop()), p, p.slug)
}
assert(!hasLoanPrice({ price_min: 1200 }) && !hasLoanPrice({ price_min: null }) && hasLoanPrice({ price_min: 300000 }))
for (const p of DATA.projects) for (const href of [detailHref(p), loanHref(p)]) assert(href === null || href.startsWith('#/'), p.name)
const find = q => DATA.projects.filter(p => matchesQuery(p, q))
assert(find('cheras').length > 0)
assert.deepEqual(find('蕉赖'), find('cheras').filter(p => p.area === 'Cheras'))
assert(find('bangsar aviera').some(p => p.detail_id === 'nl-aviera'))
assert.equal(find('   ').length, DATA.projects.length)
assert.equal(find('zzzz').length, 0)
const mapped = CATALOG_LAUNCHES.filter(hasLocation).length
console.log('launch catalogue:', CATALOG_LAUNCHES.length, 'total,', mapped, 'mapped,', CATALOG_LAUNCHES.length - mapped, 'list only')
