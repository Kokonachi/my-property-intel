// Agent records: agents/<id>.json  { id, name, ren, agency, agency_reg, phone, email, whatsapp, token_hash, status, points, ... }
// id = hash of the REN number, so one REN can register once.
import { getJSON, putJSON } from './store.js'
import { sha, bearer } from './http.js'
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

/** The agent behind the Authorization: Bearer <agentId>.<secret> header, or null. */
export async function agentFromReq(req) {
  const tok = bearer(req)
  const dot = tok.indexOf('.')
  if (dot < 1) return null
  const a = await loadAgent(tok.slice(0, dot).replace(/[^a-f0-9]/g, ''))
  if (!a || a.token_hash !== sha(tok, 64)) return null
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
