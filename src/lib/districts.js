// District choropleth data: OSM admin polygons (same ones the pin validator uses, scraper/kv_landed.py),
// each district's average gross yield computed from the real projects pinned inside it.
import polyData from '../data/district_polys.json' with { type: 'json' }
import subData from '../data/subarea_polys.json' with { type: 'json' }
import { REAL, yieldOf } from '../data/real.js'

export const DISTRICT_NAMES = {
  'Kuala Lumpur': { zh: '吉隆坡', en: 'Kuala Lumpur' },
  Petaling: { zh: '八打灵', en: 'Petaling' },
  Klang: { zh: '巴生', en: 'Klang' },
  Gombak: { zh: '鹅唛', en: 'Gombak' },
  'Hulu Langat': { zh: '乌鲁冷岳', en: 'Hulu Langat' },
  Sepang: { zh: '雪邦', en: 'Sepang' },
  'Kuala Langat': { zh: '瓜拉冷岳', en: 'Kuala Langat' },
  'Kuala Selangor': { zh: '瓜拉雪兰莪', en: 'Kuala Selangor' },
  'Hulu Selangor': { zh: '乌鲁雪兰莪', en: 'Hulu Selangor' },
  'Sabak Bernam': { zh: '沙白安南', en: 'Sabak Bernam' },
}

function pip(x, y, ring) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j]
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-18) + xi) inside = !inside
  }
  return inside
}
const inPoly = (x, y, poly) => pip(x, y, poly[0]) && !poly.slice(1).some(h => pip(x, y, h))

function districtOf(lat, lng) {
  for (const [name, d] of Object.entries(polyData.districts)) {
    if (d.polys.some(poly => inPoly(lng, lat, poly))) return name
  }
  return null
}

// Fewer yields than this: light neutral fill and "—" instead of a coloured % (a 2-project average is not a signal).
export const MIN_YIELDS = 3

const MIN_PRICED = 5
/** Median resale price of these projects, or null when fewer than 5 have one. */
export function medianPrice(ps) {
  const v = ps.filter(p => p.price > 0 && !p.excluded).map(p => p.price).sort((a, b) => a - b)
  const m = v.length >> 1
  return { n: v.length, price: v.length < MIN_PRICED ? null : v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2 }
}

export const DISTRICTS = Object.entries(polyData.districts).map(([name, d]) => {
  const ps = REAL.filter(p => p.lat != null && p.lng != null && districtOf(p.lat, p.lng) === name)
  const ys = ps.map(p => yieldOf(p, 'long', 'gross')).filter(v => v != null)
  return {
    name,
    label: d.label,
    // Leaflet wants [lat, lng]; GeoJSON rings are [lng, lat].
    latlngs: d.polys.map(poly => poly.map(ring => ring.map(([x, y]) => [y, x]))),
    projects: ps.length,
    median: medianPrice(ps).price,
    withYield: ys.length,
    gross: ys.length ? ys.reduce((s, v) => s + v, 0) / ys.length : null,
  }
}).map(d => ({ ...d, shown: d.withYield >= MIN_YIELDS ? d.gross : null }))

export const DISTRICT_ZOOM_MAX = 10.25   // below: 10 districts
export const SUB_ZOOM_MAX = 12           // [10.25, 12): constituency sub-areas; 12 and above: pins + clusters

// Mid level: parliament constituencies (DOSM). Each project is assigned by point-in-polygon.
const subList = Object.entries(subData.areas).map(([code, a]) => ({ code, ...a }))
const subOf = (lat, lng) => subList.find(a => a.polys.some(poly => inPoly(lng, lat, poly)))?.code ?? null
const DISTRICT_BY_PROJECT = new Map(REAL.filter(p => p.lat != null && p.lng != null).map(p => [p.id, districtOf(p.lat, p.lng)]))
const SUB_BY_PROJECT = new Map(REAL.filter(p => p.lat != null && p.lng != null).map(p => [p.id, subOf(p.lat, p.lng)]))
export const SUBAREAS = subList.map(a => {
  const ps = REAL.filter(p => SUB_BY_PROJECT.get(p.id) === a.code)
  const ys = ps.map(p => yieldOf(p, 'long', 'gross')).filter(v => v != null)
  const gross = ys.length ? ys.reduce((s, v) => s + v, 0) / ys.length : null
  const bbox = q => { const xs = q[0].map(p => p[0]), ys = q[0].map(p => p[1]); return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) } }
  const big = a.polys.map(bbox).reduce((m, b) => (b.w * b.h > m.w * m.h ? b : m))
  return {
    code: a.code, name: a.name, zh: a.zh, label: a.label, state: a.state,
    district: districtOf(a.label[0], a.label[1]),
    latlngs: a.polys.map(poly => poly.map(ring => ring.map(([x, y]) => [y, x]))),
    spanLng: big.w, spanLat: big.h,   // biggest part, used to hide labels that do not fit
    projects: ps.length, median: medianPrice(ps).price, withYield: ys.length, gross,
    shown: ys.length >= MIN_YIELDS ? gross : null,
  }
})
export const SUB_UNASSIGNED = [...SUB_BY_PROJECT.values()].filter(v => v == null).length

export const REGION_BOUNDS = (() => {
  const pts = DISTRICTS.flatMap(d => d.latlngs.flat(2))
  const lat = pts.map(p => p[0]), lng = pts.map(p => p[1])
  return [[Math.min(...lat), Math.min(...lng)], [Math.max(...lat), Math.max(...lng)]]
})()

// Region filter for the list: sel = { level: 'district', key: <district name> } | { level: 'sub', key: <constituency code> }
export function inRegion(p, sel) {
  if (!sel) return true
  return (sel.level === 'district' ? DISTRICT_BY_PROJECT.get(p.id) : SUB_BY_PROJECT.get(p.id)) === sel.key
}
export function regionName(sel) {
  if (!sel) return null
  if (sel.level === 'district') return DISTRICT_NAMES[sel.key] || { zh: sel.key, en: sel.key }
  const a = SUBAREAS.find(x => x.code === sel.key)
  return a ? { zh: a.zh, en: a.name } : { zh: sel.key, en: sel.key }
}

/** Where a project sits: its district and sub-area (null when it has no coordinates / lies outside). */
export function projectRegion(p) {
  return { district: DISTRICT_BY_PROJECT.get(p.id) ?? null, sub: SUB_BY_PROJECT.get(p.id) ?? null }
}
