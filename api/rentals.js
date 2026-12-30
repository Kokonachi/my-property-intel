// Units for rent, entered by owners, and the licensed agent each owner authorises to answer tenants and do viewings.
// GET  /api/rentals?project=property-real-x   → { ok, count, units } live units in one project (public)
// GET  /api/rentals?view=counts               → { ok, counts: { project: n } } (public)
// GET  /api/rentals?view=agents&project=...   → { ok, agents } verified agents who accept owners (no phone numbers)
// GET  /api/rentals?view=mine                 (Bearer owner key)  → { ok, units }
// GET  /api/rentals?view=assigned             (Bearer agent token) → { ok, on, units }
// POST /api/rentals { action: 'create', project, rooms, size, rent, furnish, agent_id }  → { ok, key, unit }
// POST /api/rentals { action: 'authorise', id, agent_id|null } | { action: 'renew', id } | { action: 'remove', id }  (owner)
// POST /api/rentals { action: 'accepting', on } | { action: 'release', id }  (agent)
import { randomBytes } from 'node:crypto'
import { readBody, sha, clientIp, queryOf } from './_lib/http.js'
import { storeReady, getJSON, putJSON, listPaths } from './_lib/store.js'
import { agentFromReq, loadAgent, saveAgent, publicAgent } from './_lib/agents.js'
import { tierRank } from '../src/lib/agentTiers.js'
import {
  ROOMS, FURNISH, newOwnerKey, ownerFromReq, expiry, isLive, loadUnit, saveUnit, deleteUnit,
  unitsOfProject, allUnits, unitsOfOwner, unitsOfAgent, canAct, agentCards, publicUnit,
} from './_lib/rentals.js'

const PROJECT = /^(launch|property)-[A-Za-z0-9_-]{1,80}$/
const MAX_UNITS = 20       // per owner key
const MAX_PER_DAY = 10     // new units per network address per day

const ownerUnit = (u, cards) => ({ ...publicUnit(u, cards), expires_at: u.expires_at, live: isLive(u) })

async function get(req, res, q) {
  if (q.view === 'counts') {
    const counts = {}
    for (const u of await allUnits()) counts[u.project] = (counts[u.project] || 0) + 1
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60')
    return res.status(200).json({ ok: true, counts })
  }
  if (q.view === 'mine') {
    const owner = ownerFromReq(req)
    if (!owner) return res.status(401).json({ ok: false, error: 'not_signed_in' })
    const units = await unitsOfOwner(owner)
    units.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    const cards = await agentCards(units)
    return res.status(200).json({ ok: true, units: units.map(u => ownerUnit(u, cards)) })
  }
  if (q.view === 'assigned') {
    const a = await agentFromReq(req)
    if (!a) return res.status(401).json({ ok: false, error: 'not_signed_in' })
    const units = await unitsOfAgent(a.id)
    return res.status(200).json({ ok: true, on: canAct(a), units: units.map(u => publicUnit(u)) })
  }
  const project = String(q.project || '')
  if (!PROJECT.test(project)) return res.status(400).json({ ok: false, error: 'invalid_project' })
  if (q.view === 'agents') {
    const all = await Promise.all((await listPaths('agents/')).map(getJSON))
    const agents = all.filter(canAct)
      .map(a => ({ ...publicAgent(a), knows: (a.reviewed || []).includes(project) }))
      .sort((x, y) => Number(y.knows) - Number(x.knows) || tierRank(y.tier) - tierRank(x.tier) || y.points - x.points)
    return res.status(200).json({ ok: true, agents: agents.slice(0, 30) })
  }
  const units = await unitsOfProject(project)
  const cards = await agentCards(units)
  units.sort((a, b) => Number(cards.has(b.agent_id)) - Number(cards.has(a.agent_id)) || a.rent - b.rent)
  return res.status(200).json({ ok: true, count: units.length, units: units.map(u => publicUnit(u, cards)) })
}

async function create(req, res, b) {
  const project = String(b.project || '')
  const rooms = Number(b.rooms), rent = Math.round(Number(b.rent))
  const size = b.size == null || b.size === '' ? null : Math.round(Number(b.size))
  const bad = []
  if (!PROJECT.test(project)) bad.push('project')
  if (b.rooms == null || b.rooms === '' || !ROOMS.includes(rooms)) bad.push('rooms')
  if (!(rent >= 200 && rent <= 200000)) bad.push('rent')
  if (size !== null && !(size >= 100 && size <= 20000)) bad.push('size')
  if (!FURNISH.includes(b.furnish)) bad.push('furnish')
  if (bad.length) return res.status(400).json({ ok: false, error: 'invalid', fields: bad })
  const agentId = b.agent_id ? String(b.agent_id) : null
  if (agentId && !(/^[a-f0-9]{24}$/.test(agentId) && canAct(await loadAgent(agentId)))) {
    return res.status(400).json({ ok: false, error: 'agent_unavailable' })
  }

  let key = null
  let owner = ownerFromReq(req)
  if (!owner) { key = newOwnerKey(); owner = sha(`owner:${key}`, 40) }
  else if ((await unitsOfOwner(owner)).length >= MAX_UNITS) return res.status(429).json({ ok: false, error: 'too_many' })

  // The day is part of the hash, so an address cannot be followed from one day to the next.
  const day = new Date().toISOString().slice(0, 10)
  const from = sha(`${clientIp(req)}|${day}|${process.env.VOTE_SALT || process.env.ADMIN_TOKEN || 'mpi'}`, 32)
  if ((await listPaths(`rental-rate/${day}/${from}/`)).length >= MAX_PER_DAY) return res.status(429).json({ ok: false, error: 'too_many' })
  await putJSON(`rental-rate/${day}/${from}/${randomBytes(8).toString('hex')}.json`, {})

  const u = {
    id: `${project}~${randomBytes(12).toString('hex')}`, project, owner_id: owner,
    rooms, size, rent, furnish: b.furnish, agent_id: agentId,
    created_at: new Date().toISOString(), expires_at: expiry(),
  }
  await saveUnit(u)
  return res.status(200).json({ ok: true, ...(key ? { key } : {}), unit: ownerUnit(u, await agentCards([u])) })
}

async function ownerAction(req, res, b) {
  const owner = ownerFromReq(req)
  if (!owner) return res.status(401).json({ ok: false, error: 'not_signed_in' })
  const u = await loadUnit(b.id)
  if (!u || u.owner_id !== owner) return res.status(404).json({ ok: false, error: 'not_found' })
  if (b.action === 'remove') { await deleteUnit(u); return res.status(200).json({ ok: true }) }
  const prev = u.agent_id
  if (b.action === 'authorise') {
    const id = b.agent_id ? String(b.agent_id) : null
    if (id && !(/^[a-f0-9]{24}$/.test(id) && canAct(await loadAgent(id)))) return res.status(400).json({ ok: false, error: 'agent_unavailable' })
    u.agent_id = id
  } else u.expires_at = expiry()
  await saveUnit(u, prev)
  return res.status(200).json({ ok: true, unit: ownerUnit(u, await agentCards([u])) })
}

async function agentAction(req, res, b) {
  const a = await agentFromReq(req)
  if (!a) return res.status(401).json({ ok: false, error: 'not_signed_in' })
  if (b.action === 'accepting') {
    if (a.status !== 'approved') return res.status(403).json({ ok: false, error: 'not_verified' })
    a.rentals_on = b.on === true
    await saveAgent(a)
    return res.status(200).json({ ok: true, on: a.rentals_on })
  }
  const u = await loadUnit(b.id)
  if (!u || u.agent_id !== a.id) return res.status(404).json({ ok: false, error: 'not_found' })
  u.agent_id = null
  await saveUnit(u, a.id)
  return res.status(200).json({ ok: true })
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  const q = queryOf(req)
  if (req.method !== 'GET' && req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ ok: false }) }
  if (!storeReady()) return res.status(503).json({ ok: false, error: 'storage_not_configured' })
  try {
    if (req.method === 'GET') return await get(req, res, q)
    const b = await readBody(req, 8 * 1024)
    if (b.__tooLarge) return res.status(413).json({ ok: false, error: 'too_large' })
    if (b.action === 'create') return await create(req, res, b)
    if (['authorise', 'renew', 'remove'].includes(b.action)) return await ownerAction(req, res, b)
    if (['accepting', 'release'].includes(b.action)) return await agentAction(req, res, b)
    return res.status(400).json({ ok: false, error: 'invalid_action' })
  } catch (e) {
    console.error('rentals failed', e?.message)
    return res.status(500).json({ ok: false, error: 'store_failed' })
  }
}
