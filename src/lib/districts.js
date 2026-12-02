// District choropleth data: OSM admin polygons (same ones the pin validator uses, scraper/kv_landed.py),
// each district's average gross yield computed from the real projects pinned inside it.
import polyData from '../data/district_polys.json'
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

export const DISTRICTS = Object.entries(polyData.districts).map(([name, d]) => {
  const ps = REAL.filter(p => p.lat != null && p.lng != null && districtOf(p.lat, p.lng) === name)
  const ys = ps.map(p => yieldOf(p, 'long', 'gross')).filter(v => v != null)
  return {
    name,
    label: d.label,
    // Leaflet wants [lat, lng]; GeoJSON rings are [lng, lat].
    latlngs: d.polys.map(poly => poly.map(ring => ring.map(([x, y]) => [y, x]))),
    projects: ps.length,
    withYield: ys.length,
    gross: ys.length ? ys.reduce((s, v) => s + v, 0) / ys.length : null,
  }
})

export const DISTRICT_ZOOM_MAX = 10.25   // below this zoom: district view; at or above: pins + clusters

export const REGION_BOUNDS = (() => {
  const pts = DISTRICTS.flatMap(d => d.latlngs.flat(2))
  const lat = pts.map(p => p[0]), lng = pts.map(p => p[1])
  return [[Math.min(...lat), Math.min(...lng)], [Math.max(...lat), Math.max(...lng)]]
})()
