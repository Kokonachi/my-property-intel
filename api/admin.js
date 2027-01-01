// Admin back office (Authorization: Bearer $ADMIN_TOKEN).
// GET  /api/admin?view=agents[&status=pending]  agents with contact details and their upload paths
// GET  /api/admin?view=reviews                  every agent comment, hidden ones too
// GET  /api/admin?view=comments                 every user comment, hidden ones too
// GET  /api/admin?view=rentals                  every rental unit, hidden and expired ones too
// GET  /api/admin?doc=agent-docs/...            one uploaded REN card or business card image
// POST /api/admin { action: approve|reject|suspend, agent_id, reason }
// POST /api/admin { action: feature|unfeature|hide|unhide, id }   user comments (id "u~…") only take hide|unhide
// POST /api/admin { action: hide_unit|unhide_unit, id }
// POST /api/admin { action: points, agent_id, delta, reason }   manual points adjustment
import { readBody, bearer, safeEqual, queryOf, clean } from './_lib/http.js'
import { storeReady, getJSON, putJSON, listPaths, getBytes } from './_lib/store.js'
import { loadAgent, saveAgent, addPoints, selfAgent } from './_lib/agents.js'
import { allUnits, loadUnit, saveUnit, isLive } from './_lib/rentals.js'
import { checkAdmin } from './_lib/adminLimit.js'
import { POINTS, hideDelta } from '../src/lib/agentTiers.js'

function parseId(id) {
  const m = /^((?:launch|property)-[A-Za-z0-9_-]{1,80})~([a-f0-9]{24})$/.exec(String(id || ''))
  return m ? { project: m[1], agentId: m[2], path: `reviews/${m[1]}/${m[2]}.json` } : null
}

function parseCommentId(id) {
  const m = /^u~((?:launch|property)-[A-Za-z0-9_-]{1,80})~([a-z0-9_-]{6,32})$/.exec(String(id || ''))
  return m ? `comments/${m[1]}/${m[2]}.json` : null
}

// What the back office sees. owner is a short code, only there to spot many units from one account.
const adminComment = c => ({ id: c.id, project: c.project, text: c.text, name: c.author_name || '', is_owner: Boolean(c.is_owner), card: c.card || null,
  likes: c.reactions?.up || 0, hidden: Boolean(c.hidden), created_at: c.created_at, updated_at: c.updated_at || c.created_at })
const adminUnit = u => ({ id: u.id, project: u.project, rooms: u.rooms, rent: u.rent, agent_id: u.agent_id || null, owner: String(u.owner_id || '').slice(0, 6),
  live: isLive(u), hidden: Boolean(u.hidden), created_at: u.created_at, expires_at: u.expires_at })

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  const want = process.env.ADMIN_TOKEN
  if (!want || want.length < 8) return res.status(200).json({ ok: false, error: 'admin_not_configured' })
  // Authentication requires persistent storage so failed attempts can always be limited.
  if (!storeReady()) return res.status(200).json({ ok: false, error: 'storage_not_configured' })
  let auth
  try {
    auth = await checkAdmin(req, safeEqual(bearer(req), want))
  } catch (e) {
    console.error('admin auth limit failed', e?.message)
    return res.status(503).json({ ok: false, error: 'auth_unavailable' })
  }
  if (auth.status === 429) {
    res.setHeader('Retry-After', String(auth.retry))
    return res.status(429).json({ ok: false, error: 'too_many_attempts', retry_after: auth.retry })
  }
  if (auth.status !== 200) return res.status(401).json({ ok: false, error: 'unauthorized' })
  const q = queryOf(req)

  if (req.method === 'GET') {
    if (q.doc) {
      const p = String(q.doc)
      if (!/^agent-docs\/[a-f0-9]{24}\/[a-z0-9.-]+$/.test(p)) return res.status(400).json({ ok: false })
      const f = await getBytes(p)
      if (!f) return res.status(404).json({ ok: false })
      res.setHeader('Content-Type', f.type)
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('Content-Disposition', 'inline')
      return res.status(200).send(f.buf)
    }
    if (q.view === 'reviews') {
      const paths = await listPaths('reviews/')
      const rows = (await Promise.all(paths.map(getJSON))).filter(Boolean)
      rows.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
      return res.status(200).json({ ok: true, reviews: rows })
    }
    if (q.view === 'comments') {
      const rows = (await Promise.all((await listPaths('comments/')).map(getJSON))).filter(Boolean)
      return res.status(200).json({ ok: true, comments: rows.map(adminComment) })
    }
    if (q.view === 'rentals') {
      const units = await allUnits()
      units.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
      return res.status(200).json({ ok: true, units: units.map(adminUnit) })
    }
    const paths = await listPaths('agents/')
    let agents = (await Promise.all(paths.map(getJSON))).filter(Boolean)
    if (q.status) agents = agents.filter(a => a.status === q.status)
    agents.sort((a, b) => String(b.submitted_at).localeCompare(String(a.submitted_at)))
    return res.status(200).json({ ok: true, agents: agents.map(a => ({ ...selfAgent(a), google_linked: Boolean(a.user_hash), google_email: a.google_email || null, submitted_at: a.submitted_at || null, docs: a.docs, reviewed: a.reviewed || [] })) })
  }

  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ ok: false }) }
  const b = await readBody(req, 16 * 1024)
  const now = new Date().toISOString()

  if (['approve', 'reject', 'suspend'].includes(b.action)) {
    const a = await loadAgent(String(b.agent_id || '').replace(/[^a-f0-9]/g, ''))
    if (!a) return res.status(404).json({ ok: false })
    a.status = b.action === 'approve' ? 'approved' : b.action === 'reject' ? 'rejected' : 'suspended'
    a.reject_reason = b.action === 'approve' ? null : clean(b.reason, 300) || null
    if (b.action === 'approve') a.verified_at = now
    await saveAgent(a)
    return res.status(200).json({ ok: true, agent: selfAgent(a) })
  }

  if (b.action === 'points') {
    const delta = Math.trunc(Number(b.delta))
    if (!delta || Math.abs(delta) > 1000) return res.status(400).json({ ok: false })
    const a = await addPoints(String(b.agent_id || '').replace(/[^a-f0-9]/g, ''), delta, `admin:${clean(b.reason, 80) || 'adjust'}`)
    return a ? res.status(200).json({ ok: true, points: a.points }) : res.status(404).json({ ok: false })
  }

  if (['hide_unit', 'unhide_unit'].includes(b.action)) {
    const u = await loadUnit(b.id)
    if (!u) return res.status(404).json({ ok: false })
    u.hidden = b.action === 'hide_unit'
    u.moderated_at = now
    await saveUnit(u)
    return res.status(200).json({ ok: true, unit: adminUnit(u) })
  }

  const commentPath = parseCommentId(b.id)
  if (commentPath) {
    if (!['hide', 'unhide'].includes(b.action)) return res.status(400).json({ ok: false, error: 'invalid_action' })
    const c = await getJSON(commentPath)
    if (!c) return res.status(404).json({ ok: false })
    c.hidden = b.action === 'hide'
    c.moderated_at = now
    await putJSON(commentPath, c)
    return res.status(200).json({ ok: true, comment: adminComment(c) })
  }

  const ref = parseId(b.id)
  if (!ref) return res.status(400).json({ ok: false, error: 'invalid_id' })
  const r = await getJSON(ref.path)
  if (!r) return res.status(404).json({ ok: false })
  let delta = 0
  if (b.action === 'feature' && !r.featured) { r.featured = true; if (!r.featured_paid) { delta = POINTS.featured; r.featured_paid = true } }
  else if (b.action === 'unfeature') r.featured = false
  else if (b.action === 'hide' && !r.hidden) {
    r.hidden = true
    // Remove what this comment earned, plus the penalty.
    delta = hideDelta(r)
    r.hidden_delta = delta
    r.featured = false
  } else if (b.action === 'unhide' && r.hidden) {
    r.hidden = false
    // Give back exactly what hiding took. Comments hidden before hidden_delta existed were charged for every like.
    delta = -(r.hidden_delta ?? hideDelta({ ...r, helpful_paid: r.helpful }))
    delete r.hidden_delta
  } else if (!['feature', 'unfeature', 'hide', 'unhide'].includes(b.action)) return res.status(400).json({ ok: false, error: 'invalid_action' })
  r.moderated_at = now
  await putJSON(ref.path, r)
  if (delta) await addPoints(ref.agentId, delta, `${b.action}:${ref.project}`)
  return res.status(200).json({ ok: true, review: r })
}
