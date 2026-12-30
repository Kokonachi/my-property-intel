// Agent comments on projects. One comment per agent per project (posting again edits it).
// GET    /api/reviews?project=launch-nl-aviera        → { ok, reviews: [...] } visible comments, best agents first
// POST   /api/reviews  (Bearer agent token) { project, text, stance, represents }  → create or edit own comment
// POST   /api/reviews  { action: 'helpful', id }      → a buyer marks a comment helpful (once per buyer)
// DELETE /api/reviews?project=...  (Bearer agent token) → remove own comment
import { readBody, sha, clean, clientIp, queryOf } from './_lib/http.js'
import { storeReady, getJSON, putJSON, listPaths, remove } from './_lib/store.js'
import { agentFromReq, loadAgent, saveAgent, addPoints, publicAgent } from './_lib/agents.js'
import { POINTS, tierRank, canShowContact } from '../src/lib/agentTiers.js'

const PROJECT = /^(launch|property)-[A-Za-z0-9_-]{1,80}$/
const STANCES = ['home', 'invest', 'both', 'wait']
export const reviewPath = (project, agentId) => `reviews/${project}/${agentId}.json`

function parseId(id) {
  const m = /^((?:launch|property)-[A-Za-z0-9_-]{1,80})~([a-f0-9]{24})$/.exec(String(id || ''))
  return m ? { project: m[1], agentId: m[2] } : null
}

export async function visibleReviews(project, { includeHidden = false } = {}) {
  const paths = await listPaths(`reviews/${project}/`)
  const rows = (await Promise.all(paths.map(p => getJSON(p)))).filter(Boolean)
  const agents = new Map()
  await Promise.all([...new Set(rows.map(r => r.agent_id))].map(async id => agents.set(id, await loadAgent(id))))
  return rows
    .filter(r => includeHidden || !r.hidden)
    .map(r => ({ r, a: agents.get(r.agent_id) }))
    .filter(({ a }) => a && (includeHidden || a.status === 'approved'))
    .map(({ r, a }) => ({
      id: r.id, project: r.project, text: r.text, stance: r.stance, represents: r.represents,
      helpful: r.helpful || 0, featured: !!r.featured, hidden: !!r.hidden,
      created_at: r.created_at, updated_at: r.updated_at,
      agent: { ...publicAgent(a), whatsapp: canShowContact(a.points || 0) ? (a.whatsapp || a.phone || '') : '' },
    }))
    .sort((x, y) => tierRank(y.agent.tier) - tierRank(x.agent.tier)
      || Number(y.featured) - Number(x.featured) || y.helpful - x.helpful
      || String(y.updated_at).localeCompare(String(x.updated_at)))
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  const q = queryOf(req)

  if (req.method === 'GET') {
    const project = String(q.project || '')
    if (!PROJECT.test(project)) return res.status(400).json({ ok: false, error: 'invalid_project' })
    // No storage connected yet: show an empty comment list instead of an error.
    if (!storeReady()) return res.status(200).json({ ok: true, reviews: [], unavailable: true })
    try {
      return res.status(200).json({ ok: true, reviews: await visibleReviews(project) })
    } catch (e) {
      console.error('reviews read failed', e?.message)
      return res.status(200).json({ ok: true, reviews: [], unavailable: true })
    }
  }
  if (!storeReady()) return res.status(503).json({ ok: false, error: 'storage_not_configured' })

  if (req.method === 'DELETE') {
    const a = await agentFromReq(req)
    if (!a) return res.status(401).json({ ok: false, error: 'not_signed_in' })
    const project = String(q.project || '')
    if (!PROJECT.test(project)) return res.status(400).json({ ok: false, error: 'invalid_project' })
    await remove(reviewPath(project, a.id))
    return res.status(200).json({ ok: true })
  }

  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST, DELETE'); return res.status(405).json({ ok: false }) }
  const b = await readBody(req, 16 * 1024)
  if (b.__tooLarge) return res.status(413).json({ ok: false, error: 'too_large' })

  if (b.action === 'helpful') {
    const ref = parseId(b.id)
    if (!ref) return res.status(400).json({ ok: false, error: 'invalid_id' })
    const path = reviewPath(ref.project, ref.agentId)
    const r = await getJSON(path)
    if (!r || r.hidden) return res.status(404).json({ ok: false, error: 'not_found' })
    const me = await agentFromReq(req)
    if (me && me.id === ref.agentId) return res.status(400).json({ ok: false, error: 'own_review' })
    const voter = sha(`${clientIp(req)}|${process.env.VOTE_SALT || 'mpi'}`, 32)
    const fresh = await putJSON(`votes/${ref.project}~${ref.agentId}/${voter}.json`, { at: new Date().toISOString() }, { overwrite: false })
    if (!fresh) return res.status(200).json({ ok: true, already: true, helpful: r.helpful || 0 })
    r.helpful = (r.helpful || 0) + 1
    await putJSON(path, r)
    await addPoints(ref.agentId, POINTS.helpful, `helpful:${r.project}`)
    return res.status(200).json({ ok: true, helpful: r.helpful })
  }

  const a = await agentFromReq(req)
  if (!a) return res.status(401).json({ ok: false, error: 'not_signed_in' })
  if (a.status !== 'approved') return res.status(403).json({ ok: false, error: 'not_verified', status: a.status })
  const project = String(b.project || '')
  if (!PROJECT.test(project)) return res.status(400).json({ ok: false, error: 'invalid_project' })
  const text = clean(b.text, 1500)
  if (text.length < 30) return res.status(400).json({ ok: false, error: 'too_short' })
  const stance = STANCES.includes(b.stance) ? b.stance : null
  const path = reviewPath(project, a.id)
  const prev = await getJSON(path)
  if (prev?.hidden) return res.status(403).json({ ok: false, error: 'hidden_by_admin' })
  const now = new Date().toISOString()
  const r = {
    ...(prev || {}),
    id: `${project}~${a.id}`, project, agent_id: a.id, text, stance, represents: b.represents === true,
    helpful: prev?.helpful || 0, created_at: prev?.created_at || now, updated_at: now,
  }
  await putJSON(path, r)
  // Points once per project, so deleting and posting again earns nothing more.
  const rewarded = new Set(a.reviewed || [])
  let earned = 0
  if (!rewarded.has(project)) {
    rewarded.add(project)
    a.reviewed = [...rewarded]
    a.points = (a.points || 0) + POINTS.review
    a.points_log = [...(a.points_log || []), { at: now, delta: POINTS.review, reason: `review:${project}` }].slice(-100)
    await saveAgent(a)
    earned = POINTS.review
  }
  return res.status(200).json({ ok: true, earned, points: a.points || 0 })
}
