// Completed projects in the same area as a launch. The launch list and the resale data name some areas differently.
import { REAL } from '../data/real.js'

const ALIAS = { 'Jalan Klang Lama (Old Klang Road)': 'Old Klang Road', 'Bukit Damansara': 'Damansara Heights', 'Ampang Jaya': 'Ampang' }
const base = s => String(s || '').replace(/\s*\(.*?\)/g, '').trim().toLowerCase()
const MIN = 5 // fewer projects than this cannot give a fair median

/** { area, n, median } for flats with a price, or null when the area has none. */
export function resaleArea(area) {
  const name = ALIAS[area] || area
  const ps = REAL.filter(p => base(p.area_en) === base(name) && p.type !== 'Landed' && p.price > 0 && !p.excluded)
  if (!ps.length) return null
  const v = ps.map(p => p.price).sort((a, b) => a - b)
  const m = v.length >> 1
  return { area: name, n: v.length, median: v.length >= MIN ? (v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2) : null }
}
