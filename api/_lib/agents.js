// Agent records: agents/<id>.json  { id, name, ren, agency, agency_reg, phone, email, whatsapp, token_hash, status, points, ... }
// id = hash of the REN number, so one REN can register once.
import { getJSON, putJSON } from './store.js'
import { sha, safeEqual } from './http.js'
import { getSession } from './session.js'
import { tierOf } from '../../src/lib/agentTiers.js'

/** "REN 12345", "ren12345", "REN-012345" → "REN 12345"; null if not a REN number. */
export function normRen(v) {
  const m = /^\s*REN\s*[-.:]?\s*0*(\d{1,6})\s*$/i.exec(String(v || ''))
  return m ? `REN ${m[1]}` : null
}
export const agentIdOf = ren => sha(ren, 24)
export const agentPath = id => `agents/${id}.json`

export async function loadAgent(id) { return id ? getJSON(agentPath(id)) : null }
export async function saveAgent(a) { a.updated_at = new Date().toISOString(); await putJSON(agentPath(a.id), a) }

export const accountHash = user => sha('sub:' + user.sub, 40)
export const agentLinkPath = hash => 'agent-users/' + hash + '.json'

/** The agent linked to a Google account; only the signed session identifies the caller. */
export async function agentForHash(hash) {
  if (!hash) return null
  const link = await getJSON(agentLinkPath(hash))
  if (!link?.id) return null
  const a = await loadAgent(link.id)
  return a && a.user_hash === hash ? a : null
}
export const agentForUser = user => user?.sub ? agentForHash(accountHash(user)) : Promise.resolve(null)
/** Discussion comments store the first 24 characters of the same account hash. */
export async function agentForComment(shortHash) {
  if (!/^[a-f0-9]{24}$/.test(String(shortHash || ''))) return null
  const link = await getJSON('agent-comments/' + shortHash + '.json')
  if (!link?.hash || link.hash.slice(0, 24) !== shortHash) return null
  return agentForHash(link.hash)
}

export async function linkAgentToUser(hash, id) {
  await putJSON(agentLinkPath(hash), { id })
  await putJSON('agent-comments/' + hash.slice(0, 24) + '.json', { hash })
}

export async function agentFromReq(req) {
  return agentForUser(getSession(req))
}

/** Legacy agent key: only proof for a one-time link to a Google account, never a login. */
export async function legacyAgent(key) {
  if (typeof key !== 'string' || key.length > 200) return null
  const i = key.indexOf('.')
  if (i < 1) return null
  const id = key.slice(0, i)
  if (!/^[a-f0-9]{24}$/.test(id)) return null
  const a = await loadAgent(id)
  if (!a?.token_hash || !safeEqual(a.token_hash, sha(key, 64))) return null
  return a
}

/** Public view: never includes email, phone, ID uploads or the token. */
export function publicAgent(a) {
  const tier = tierOf(a.points || 0)
  return { id: a.id, name: a.name, ren: a.ren, agency: a.agency, points: a.points || 0, tier: tier.id }
}

/** What the agent sees about themselves. */
export function selfAgent(a) {
  return { ...publicAgent(a), status: a.status, reject_reason: a.reject_reason || null, email: a.email, phone: a.phone,
    whatsapp: a.whatsapp || '', agency_reg: a.agency_reg || '', created_at: a.created_at, verified_at: a.verified_at || null,
    points_log: (a.points_log || []).slice(-20).reverse() }
}

export async function addPoints(agentId, delta, reason) {
  const a = await loadAgent(agentId)
  if (!a) return null
  a.points = Math.max(0, (a.points || 0) + delta)
  a.points_log = [...(a.points_log || []), { at: new Date().toISOString(), delta, reason }].slice(-100)
  await saveAgent(a)
  return a
}
