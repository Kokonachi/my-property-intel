import { REAL } from '../data/real.js'
import { CATALOG_LAUNCHES } from '../data/launchCatalog.js'
import { matchesQuery } from './launchInfo.js'

/** Every word typed must appear in the name or area; names that start with the query come first, area-only matches last. */
export function searchProjects(q) {
  const s = q.trim().toLowerCase()
  const words = s.split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const rank = name => { const n = name.toLowerCase(); return n.startsWith(s) ? 0 : n.includes(s) ? 1 : words.every(w => n.includes(w)) ? 2 : 3 }
  const done = REAL.filter(p => { const hay = `${p.name} ${p.area_en} ${p.area_zh}`.toLowerCase(); return words.every(w => hay.includes(w)) })
    .map(p => ({ kind: 'done', p, r: rank(p.name) }))
  const launches = CATALOG_LAUNCHES.filter(p => matchesQuery(p, q)).map(p => ({ kind: 'launch', p, r: rank(p.name) }))
  return [...done, ...launches].sort((a, b) => a.r - b.r || a.p.name.localeCompare(b.p.name))
}
