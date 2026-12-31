// Single public catalogue shared by All launches and the map.
// Only reuse coordinates already recorded for the same named project.
import DATA from './all_launches.json' with { type: 'json' }
import { launchById } from './launches.js'
import { CANDIDATES } from './candidates.js'

export const nameKey = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '')
const key = nameKey
export const hasLocation = p => Boolean(p) && Number.isFinite(p.lat) && Number.isFinite(p.lng)
const located = new Map(CANDIDATES.filter(hasLocation).map(p => [key(p.name), p]))

export const CATALOG_LAUNCHES = DATA.projects.map(p => {
  const detailed = p.detail_id ? launchById(p.detail_id) : null
  const loc = hasLocation(detailed) ? detailed : located.get(key(p.name))
  return {
    ...p,
    id: 'catalog-' + p.slug,
    catalog: true,
    lat: hasLocation(loc) ? loc.lat : null,
    lng: hasLocation(loc) ? loc.lng : null,
    loc_approx: hasLocation(loc) ? Boolean(loc.loc_approx) : false,
  }
})

const BY_ID = new Map(CATALOG_LAUNCHES.map(p => [p.id, p]))
export const catalogById = id => BY_ID.get(id)
export const catalogHref = p => p.detail_id ? '#/launch/' + p.detail_id : p.source_url

// Government affordable-housing schemes remain identifiable and visible by default.
const AFFORDABLE = /selangorku|rsku|ppam|penjawat awam|idaman|kos rendah|madani|rumawip|wilayah/i
export const isAffordable = p => {
  const top = p.price_max ?? p.price_min
  if (top == null) return AFFORDABLE.test(p.name)
  if (AFFORDABLE.test(p.name)) return top <= 500000
  return top <= 300000 && (p.beds_min ?? 0) >= 2
}
