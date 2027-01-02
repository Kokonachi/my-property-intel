// Every project an owner can pick, keyed the way the API stores them.
import { REAL } from '../data/real.js'
import { LAUNCHES } from '../data/launches.js'
import { projectKey } from './agentApi.js'

export const PROJECTS = [
  ...LAUNCHES.map(p => ({ key: projectKey('launch', p.id), href: `#/launch/${p.id}`, p, isNew: true })),
  ...REAL.map(p => ({ key: projectKey('property', p.id), href: `#/property/${p.id}`, p, isNew: false })),
].map(({ p, ...x }) => ({ ...x, name: p.name, area: { zh: p.area_zh, en: p.area_en }, rent: x.isNew ? null : p.rent, find: `${p.name} ${p.area_en || ''} ${p.area_zh || ''} ${p.registered_name || ''} ${p.marketing_name || ''}`.toLowerCase() }))

const BY_KEY = new Map(PROJECTS.map(p => [p.key, p]))
export const projectByKey = key => BY_KEY.get(key) || null
export function searchProjects(text, max = 8) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  const hits = words.length ? PROJECTS.filter(p => words.every(w => p.find.includes(w))) : []
  return { hits: hits.slice(0, max), more: Math.max(0, hits.length - max) }
}
