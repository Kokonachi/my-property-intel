// Rental units entered by owners: rentals/<project>/<unit>.json
//   { id, project, owner_id, rooms, size, rent, furnish, agent_id, created_at, expires_at }
// Privacy by design: there is no field for the owner's name, phone, email or unit number, so none can leak or be resold.
// The owner is known only by a random key kept on their own device; the server stores a hash of it.
// Pointer files make "my units" and "units authorised to me" cheap to list:
//   rental-owners/<owner_id>/<unit>.json and rental-agents/<agent_id>/<unit>.json → { id }
import { getJSON, putJSON, listPaths, remove } from './store.js'
import { sha, bearer, newToken } from './http.js'
import { loadAgent, publicAgent } from './agents.js'

export const DAYS_LIVE = 60
export const ROOMS = [0, 1, 2, 3, 4]            // 0 = studio, 4 = four or more
export const FURNISH = ['none', 'part', 'full']

const ID = /^((?:launch|property)-[A-Za-z0-9_-]{1,80})~([a-f0-9]{24})$/
export function parseUnitId(id) {
  const m = ID.exec(String(id || ''))
  return m ? { project: m[1], unit: m[2] } : null
}
const unitPath = ref => `rentals/${ref.project}/${ref.unit}.json`
const ownerPtr = (ownerId, ref) => `rental-owners/${ownerId}/${ref.unit}.json`
const agentPtr = (agentId, ref) => `rental-agents/${agentId}/${ref.unit}.json`

export const newOwnerKey = () => `own_${newToken()}`
/** Hash of the owner key in the Authorization header, or null. */
export function ownerFromReq(req) {
  const key = bearer(req)
  return /^own_[A-Za-z0-9_-]{32}$/.test(key) ? sha(`owner:${key}`, 40) : null
}

export const expiry = () => new Date(Date.now() + DAYS_LIVE * 864e5).toISOString()
export const isLive = u => Date.parse(u.expires_at) > Date.now()

export async function loadUnit(id) {
  const ref = parseUnitId(id)
  return ref ? getJSON(unitPath(ref)) : null
}

/** Saves a unit and keeps the agent pointer in step with agent_id. */
export async function saveUnit(u, prevAgentId = null) {
  const ref = parseUnitId(u.id)
  await putJSON(ownerPtr(u.owner_id, ref), { id: u.id })
  if (u.agent_id) await putJSON(agentPtr(u.agent_id, ref), { id: u.id })
  await putJSON(unitPath(ref), u)
  if (prevAgentId && prevAgentId !== u.agent_id) await remove(agentPtr(prevAgentId, ref))
}

export async function deleteUnit(u) {
  const ref = parseUnitId(u.id)
  await remove(unitPath(ref))
  await remove(ownerPtr(u.owner_id, ref))
  if (u.agent_id) await remove(agentPtr(u.agent_id, ref))
}

const readAll = async prefix => (await Promise.all((await listPaths(prefix)).map(getJSON))).filter(Boolean)
const follow = async prefix => (await Promise.all((await readAll(prefix)).map(p => loadUnit(p.id)))).filter(Boolean)

export const unitsOfProject = async project => (await readAll(`rentals/${project}/`)).filter(isLive)
export const allUnits = async () => (await readAll('rentals/')).filter(isLive)
export const unitsOfOwner = async ownerId => (await follow(`rental-owners/${ownerId}/`)).filter(u => u.owner_id === ownerId)
export const unitsOfAgent = async agentId => (await follow(`rental-agents/${agentId}/`)).filter(u => u.agent_id === agentId && isLive(u))

/** An agent can act for owners once verified and after switching rentals on (which is their consent to show WhatsApp). */
export const canAct = a => Boolean(a && a.status === 'approved' && a.rentals_on)

/** Map of agent id → public card with WhatsApp, for the agents currently able to act. */
export async function agentCards(units) {
  const out = new Map()
  await Promise.all([...new Set(units.map(u => u.agent_id).filter(Boolean))].map(async id => {
    const a = await loadAgent(id)
    if (canAct(a)) out.set(id, { ...publicAgent(a), whatsapp: a.whatsapp || a.phone || '' })
  }))
  return out
}

/** The facts about a unit that anyone may see. */
export const publicUnit = (u, cards) => ({
  id: u.id, project: u.project, rooms: u.rooms, size: u.size, rent: u.rent, furnish: u.furnish,
  agent: cards?.get(u.agent_id) || null,
})
