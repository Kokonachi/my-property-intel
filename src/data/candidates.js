// Research-list new launches (scripts/build_launch_candidates.py → launch_candidates.json).
// Lighter data than launches.js: list prices, completion year, a rough gross yield from nearby asking rents. Locations approximate.
import raw from './launch_candidates.json' with { type: 'json' }

export const CANDIDATES_META = { generated_at: raw.generated_at, note: raw.note }
export const CANDIDATES = raw.projects
export const candidateById = id => CANDIDATES.find(p => p.id === id)

export const STATUS_LABEL = {
  under_construction: { zh: '在建', en: 'Under construction' },
  selling: { zh: '在售', en: 'Selling' },
  launching_soon: { zh: '即将推出', en: 'Launching soon' },
  remaining_stock_completed: { zh: '已完工余房', en: 'Completed, stock left' },
}

/** Area order for lists: most projects first. */
export function candidatesByArea() {
  const m = new Map()
  for (const p of CANDIDATES) {
    const k = p.area_en
    if (!m.has(k)) m.set(k, { area_en: p.area_en, area_zh: p.area_zh, items: [] })
    m.get(k).items.push(p)
  }
  return [...m.values()].sort((a, b) => b.items.length - a.items.length)
}

export const fromPrice = p => p.open_market_from_rm || p.list_price_min || null
