// API test for owner rentals. Run: node scripts/test_rentals.mjs   (uses a temporary local store)
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
const dir = mkdtempSync(path.join(tmpdir(), 'mpi-rent-'))
process.env.MPI_LOCAL_STORE = dir
const { default: rentals } = await import('../api/rentals.js')
const { putJSON, getJSON } = await import('../api/_lib/store.js')
const { sha } = await import('../api/_lib/http.js')
const { createSessionToken } = await import('../api/_lib/session.js')
const cookie = name => 'mpi_session=' + encodeURIComponent(createSessionToken({ sub: name, name, email: name + '@example.com' }))

let ip = 1
async function call(method, { q = {}, body, key } = {}) {
  const out = { headers: {} }
  const res = { setHeader: (k, v) => { out.headers[k] = v }, status: c => { out.status = c; return res }, json: o => { out.body = o; return res } }
  await rentals({ method, query: q, body, headers: { 'x-forwarded-for': '10.0.0.' + ip, ...(key ? { cookie: cookie(key) } : {}) } }, res)
  return { status: out.status, ...out.body }
}
const post = (body, key) => call('POST', { body, key })
async function agent(n, extra = {}) {
  const id = sha(`REN ${n}`, 24), token = `${id}.secret${n}`
  await putJSON(`agents/${id}.json`, { id, user_hash: sha('sub:agent' + n, 40), name: `Agent ${n}`, ren: `REN ${n}`, agency: 'A', phone: `01200000${n}`, whatsapp: '', email: `a${n}@example.com`, token_hash: sha(token, 64), status: 'approved', points: 0, ...extra })
  await putJSON('agent-users/' + sha('sub:agent' + n, 40) + '.json', { id })
  return { id, token: 'agent' + n }
}
const P = 'property-real-test'
const unit = { action: 'create', project: P, rooms: 2, rent: '2500' }
const a = await agent(11), b = await agent(22, { reviewed: [P] }), pend = await agent(33, { status: 'pending' })

// Agents are offered only after approval and opting in; no contact details in the picker.
assert.equal((await call('GET', { q: { view: 'agents', project: P } })).agents.length, 0)
assert.equal((await post({ action: 'accepting', on: true }, pend.token)).status, 403)
for (const x of [a, b]) assert.equal((await post({ action: 'accepting', on: true }, x.token)).on, true)
let r = await call('GET', { q: { view: 'agents', project: P } })
assert.deepEqual(r.agents.map(x => x.name), ['Agent 22', 'Agent 11'])
assert.ok(!/0120000|@/.test(JSON.stringify(r)))

// Create: validation, key issued once, unapproved agent refused.
r = await post({ action: 'create', project: P })
assert.deepEqual(r.fields, ['rooms', 'rent'])
assert.equal((await post({ ...unit, agent_id: pend.id })).error, 'agent_unavailable')
r = await post({ ...unit, agent_id: a.id, name: 'Tan', phone: '0123', unit_no: 'A-12-3' }, 'owner1')
const key = 'owner1', id = r.unit.id
assert.equal(r.status, 200)
assert.equal(r.key, undefined)
const second = await post({ ...unit, rooms: 0, rent: 1800 }, key)
assert.equal(second.key, undefined)
assert.ok(!/Tan|0123|A-12-3/.test(JSON.stringify(await getJSON(`rentals/${id.replace('~', '/')}.json`))), 'extra personal fields are never stored')

// Public view: count, WhatsApp of the authorised agent, nothing about the owner.
r = await call('GET', { q: { project: P } })
assert.equal(r.count, 2)
assert.equal(r.units[0].agent.whatsapp, '0120000011')
assert.ok(!/owner|expires|created/.test(JSON.stringify(r)))

// Only the owner can change a unit; another owner or an agent cannot.
assert.equal((await post(unit, 'owner2')).status, 200)
const other = 'owner2'
assert.equal((await post(unit)).status, 401)
for (const k of [other, a.token, undefined]) for (const action of ['authorise', 'renew', 'remove']) assert.ok([401, 404].includes((await post({ action, id, agent_id: null }, k)).status))
assert.equal((await call('GET', { q: { view: 'mine' }, key })).units.length, 2)

// Switching agent moves the unit; the old agent loses it.
assert.equal((await post({ action: 'authorise', id, agent_id: b.id }, key)).unit.agent.name, 'Agent 22')
assert.equal((await call('GET', { q: { view: 'assigned' }, key: a.token })).units.length, 0)
assert.equal((await call('GET', { q: { view: 'assigned' }, key: b.token })).units.length, 1)
assert.equal((await post({ action: 'release', id }, a.token)).status, 404)
assert.equal((await post({ action: 'release', id }, b.token)).status, 200)
assert.equal((await call('GET', { q: { view: 'mine' }, key })).units.find(u => u.id === id).agent, null)

// A suspended agent disappears from units at once.
await post({ action: 'authorise', id, agent_id: a.id }, key)
await agent(11, { status: 'suspended', rentals_on: true })
r = await call('GET', { q: { project: P } })
assert.equal(r.units.find(u => u.id === id).agent, null)

// Expired units leave the count and come back on renewal.
const f = `rentals/${id.replace('~', '/')}.json`
await putJSON(f, { ...(await getJSON(f)), expires_at: '2020-01-01T00:00:00Z' })
assert.equal((await call('GET', { q: { project: P } })).count, 2)
await post({ action: 'renew', id }, key)
assert.equal((await call('GET', { q: { project: P } })).count, 3)

// Removing deletes every trace of the unit.
await post({ action: 'remove', id }, key)
const files = d => readdirSync(d).flatMap(n => { const p = path.join(d, n); return statSync(p).isDirectory() ? files(p) : [p] })
assert.ok(!files(dir).some(p => p.includes(id.split('~')[1]) || readFileSync(p, 'utf8').includes(id)))

// Daily limit per network address; malformed ids are rejected.
ip = 2
for (let i = 0; i < 10; i++) assert.equal((await post(unit, 'daily' + i)).status, 200)
assert.equal((await post(unit, 'daily-last')).error, 'too_many')
assert.equal((await post({ action: 'remove', id: '../../agents/x' }, key)).status, 404)
assert.equal((await call('GET', { q: { project: '../agents' } })).status, 400)
console.log('rentals: all checks passed')
