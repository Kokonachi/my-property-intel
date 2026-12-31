// Unified project discussion: REN agent comments + Google-signed-in user comments + reactions + position cards.
// Preview isolation: non-production Vercel deploys store under "preview/" so preview testing never writes to prod Blob data.
// GET    /api/reviews?project=property-real-southlink  -> { ok, reviews, comments, viewer }
// POST   /api/reviews  { action: 'user_comment', project, text, card? }  (Google session cookie)
// POST   /api/reviews  { action: 'delete_user_comment', project, id }    (Google session cookie)
// POST   /api/reviews  { action: 'react', id, emoji }                    (up | fire | eyes)
// POST   /api/reviews  { action: 'helpful', id }                         (legacy REN helpful vote)
// POST   /api/reviews  (Bearer agent token) { project, text, stance, represents, card? }
// DELETE /api/reviews?project=...  (Bearer agent token)
import { randomBytes } from 'node:crypto'
import { readBody, sha, clean, clientIp, queryOf } from './_lib/http.js'
import { storeReady, getJSON, putJSON, listPaths, remove } from './_lib/store.js'
import { agentFromReq, agentForComment, loadAgent, saveAgent, addPoints, publicAgent } from './_lib/agents.js'
import { getSession } from './_lib/session.js'
import { POINTS, tierRank, canShowContact } from '../src/lib/agentTiers.js'

const PROJECT = /^(launch|property)-[A-Za-z0-9_-]{1,80}$/
const STANCES = ['home', 'invest', 'both', 'wait']
const EMOJIS = ['up', 'fire', 'eyes']
const CARD_THEMES = ['emerald', 'amber', 'blue', 'violet']
const CARD_TYPES = ['rent', 'yield', 'price', 'holding']
const USER_RATE_WINDOW_MS = 10 * 60 * 1000
const USER_RATE_MAX = 5

function envPrefix() {
  if (process.env.MPI_LOCAL_STORE) return ''
  const env = process.env.VERCEL_ENV
  if (env && env !== 'production') return 'preview/'
  return ''
}

export const reviewPath = (project, agentId) => `${envPrefix()}reviews/${project}/${agentId}.json`
const userCommentPath = (project, cid) => `${envPrefix()}comments/${project}/${cid}.json`
const reactionVotePath = (safeId, emoji, voter) => `${envPrefix()}reactions/${safeId}/${emoji}/${voter}.json`
const userRatePath = subHash => `${envPrefix()}rate/ucomment-${subHash}.json`

function parseReviewId(id) {
  const m = /^((?:launch|property)-[A-Za-z0-9_-]{1,80})~([a-f0-9]{24})$/.exec(String(id || ''))
  return m ? { project: m[1], agentId: m[2] } : null
}

function parseUserCommentId(id) {
  const m = /^u~((?:launch|property)-[A-Za-z0-9_-]{1,80})~([a-z0-9_-]{6,32})$/.exec(String(id || ''))
  return m ? { project: m[1], cid: m[2] } : null
}

function sanitizeCard(raw) {
  if (!raw || typeof raw !== 'object') return null
  const type = CARD_TYPES.includes(raw.type) ? raw.type : 'rent'
  const theme = CARD_THEMES.includes(raw.theme) ? raw.theme : (type === 'holding' ? 'amber' : type === 'price' ? 'blue' : 'emerald')
  const title = clean(raw.title || '', 48)
  const subtitle = clean(raw.subtitle || '', 48)
  const label = clean(raw.label || '', 24)
  const value = clean(raw.value || '', 28)
  const subLabel = clean(raw.subLabel || '', 24)
  const subValue = clean(raw.subValue || '', 28)
  const delta = clean(raw.delta || '', 24)
  const badge = clean(raw.badge || '', 20)
  if (!value) return null
  return { type, theme, title, subtitle, label, value, subLabel, subValue, delta, badge }
}

function projectRawId(project) {
  return String(project || '').replace(/^(property|launch)-/, '')
}

async function getUserHoldingForProject(sub, project) {
  if (!sub) return null
  try {
    const p = 'portfolio/users/' + sha('sub:' + sub, 40) + '.json'
    const store = await getJSON(p)
    const holdings = Array.isArray(store?.holdings) ? store.holdings : []
    const pid = projectRawId(project)
    const hit = holdings.find(h => h && h.projectId === pid)
    if (!hit) return null
    return {
      projectId: hit.projectId,
      buyPrice: Number(hit.buyPrice) || 0,
      monthlyRent: Number(hit.monthlyRent) || 0,
      size: Number(hit.size) || 0,
      status: hit.status || 'holding',
    }
  } catch {
    return null
  }
}

function pickUserTheme(key) {
  const idx = parseInt(sha(String(key || 'u'), 2), 16) % CARD_THEMES.length
  return CARD_THEMES[idx] || 'blue'
}

export async function visibleReviews(project, { includeHidden = false } = {}) {
  const paths = await listPaths(`${envPrefix()}reviews/${project}/`)
  const rows = (await Promise.all(paths.map(p => getJSON(p)))).filter(Boolean)
  const agents = new Map()
  await Promise.all([...new Set(rows.map(r => r.agent_id))].map(async id => agents.set(id, await loadAgent(id))))
  return rows
    .filter(r => includeHidden || !r.hidden)
    .map(r => ({ r, a: agents.get(r.agent_id) }))
    .filter(({ a }) => a && (includeHidden || a.status === 'approved'))
    .map(({ r, a }) => ({
      id: r.id, project: r.project, text: r.text, stance: r.stance, represents: r.represents,
      card: r.card || null,
      helpful: r.helpful || 0,
      reactions: r.reactions || { up: r.helpful || 0, fire: 0, eyes: 0 },
      featured: !!r.featured, hidden: !!r.hidden,
      created_at: r.created_at, updated_at: r.updated_at,
      agent: { ...publicAgent(a), whatsapp: canShowContact(a.points || 0) ? (a.whatsapp || a.phone || '') : '' },
    }))
    .sort((x, y) => tierRank(y.agent.tier) - tierRank(x.agent.tier)
      || Number(y.featured) - Number(x.featured) || y.helpful - x.helpful
      || String(y.updated_at).localeCompare(String(x.updated_at)))
}

async function visibleUserComments(project, callerSubHash) {
  const paths = await listPaths(`${envPrefix()}comments/${project}/`)
  const rows = (await Promise.all(paths.map(p => getJSON(p)))).filter(Boolean)
  const cache = new Map()
  const agentLookup = hash => {
    if (!hash) return null
    if (!cache.has(hash)) cache.set(hash, agentForComment(hash))
    return cache.get(hash)
  }
  const visible = rows
    .filter(c => !c.hidden)
    .map(async c => {
      const linked = await agentLookup(c.user_sub_hash)
      const agent = linked?.status === 'approved' ? linked : null
      return {
      id: c.id,
      kind: 'user',
      project: c.project,
      text: c.text,
      card: c.card || null,
      reactions: c.reactions || { up: 0, fire: 0, eyes: 0 },
      created_at: c.created_at,
      updated_at: c.updated_at || c.created_at,
      canDelete: Boolean(callerSubHash && c.user_sub_hash === callerSubHash),
      author: {
        name: agent ? agent.name : (c.author_name || '投资者'),
        role: agent ? 'agent' : c.is_owner ? 'owner' : 'user',
        ...(agent ? { ren: agent.ren, agency: agent.agency } : {}),
        picture: c.author_picture || '',
        theme: agent ? 'emerald' : (c.theme || pickUserTheme(c.user_sub_hash)),
      },
      };
    })
  return (await Promise.all(visible)).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
}

function reviewToComment(r) {
  return {
    id: r.id,
    kind: 'agent',
    project: r.project,
    text: r.text,
    stance: r.stance,
    represents: r.represents,
    card: r.card || null,
    reactions: r.reactions || { up: r.helpful || 0, fire: 0, eyes: 0 },
    featured: r.featured,
    created_at: r.created_at,
    updated_at: r.updated_at,
    canDelete: false,
    author: {
      name: r.agent.name,
      role: 'agent',
      ren: r.agent.ren,
      agency: r.agent.agency,
      tier: r.agent.tier,
      whatsapp: r.agent.whatsapp || '',
      theme: 'emerald',
    },
  }
}

async function checkUserRateLimit(subHash) {
  const p = userRatePath(subHash)
  const now = Date.now()
  const rec = (await getJSON(p)) || { hits: [] }
  const fresh = (Array.isArray(rec.hits) ? rec.hits : []).filter(ts => now - ts < USER_RATE_WINDOW_MS)
  if (fresh.length >= USER_RATE_MAX) {
    return { allowed: false, retrySec: Math.max(10, Math.ceil((USER_RATE_WINDOW_MS - (now - fresh[0])) / 1000)) }
  }
  fresh.push(now)
  await putJSON(p, { hits: fresh })
  return { allowed: true }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  const q = queryOf(req)

  if (req.method === 'GET') {
    const project = String(q.project || '')
    if (!PROJECT.test(project)) return res.status(400).json({ ok: false, error: 'invalid_project' })
    const session = getSession(req)
    const callerSubHash = session?.sub ? sha('sub:' + session.sub, 24) : null
    if (!storeReady()) {
      return res.status(200).json({
        ok: true,
        reviews: [],
        comments: [],
        viewer: { signedIn: Boolean(session), isOwner: false, ownerHolding: null },
        unavailable: true,
      })
    }
    try {
      const [reviews, userComments, ownerHolding] = await Promise.all([
        visibleReviews(project),
        visibleUserComments(project, callerSubHash),
        session?.sub ? getUserHoldingForProject(session.sub, project) : Promise.resolve(null),
      ])
      const agentComments = reviews.map(reviewToComment)
      const comments = [...agentComments, ...userComments].sort((a, b) => {
        if (Boolean(b.featured) !== Boolean(a.featured)) return Number(Boolean(b.featured)) - Number(Boolean(a.featured))
        return String(b.updated_at || b.created_at).localeCompare(String(a.updated_at || a.created_at))
      })
      return res.status(200).json({
        ok: true,
        reviews,
        comments,
        viewer: {
          signedIn: Boolean(session),
          user: session ? { name: session.name, picture: session.picture || '' } : null,
          isOwner: Boolean(ownerHolding),
          ownerHolding,
        },
      })
    } catch (e) {
      console.error('reviews read failed', e?.message)
      return res.status(200).json({
        ok: true,
        reviews: [],
        comments: [],
        viewer: { signedIn: Boolean(session), isOwner: false, ownerHolding: null },
        unavailable: true,
      })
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

  // 1) Google-signed-in user posts a comment
  if (b.action === 'user_comment') {
    const session = getSession(req)
    if (!session?.sub) return res.status(401).json({ ok: false, error: 'not_signed_in' })
    const project = String(b.project || '')
    if (!PROJECT.test(project)) return res.status(400).json({ ok: false, error: 'invalid_project' })
    const text = clean(b.text, 500)
    if (text.length < 2) return res.status(400).json({ ok: false, error: 'too_short' })
    const subHash = sha('sub:' + session.sub, 24)
    const rate = await checkUserRateLimit(subHash)
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retrySec))
      return res.status(429).json({ ok: false, error: 'rate_limited', retry_after: rate.retrySec })
    }
    const ownerHolding = await getUserHoldingForProject(session.sub, project)
    const card = sanitizeCard(b.card)
    const now = new Date().toISOString()
    const cid = Date.now().toString(36) + '-' + randomBytes(4).toString('hex')
    const id = `u~${project}~${cid}`
    const theme = ownerHolding ? 'amber' : pickUserTheme(subHash)
    const rec = {
      id,
      project,
      user_sub_hash: subHash,
      author_name: clean(session.name || '投资者', 40) || '投资者',
      author_picture: clean(session.picture || '', 300),
      is_owner: Boolean(ownerHolding),
      theme,
      text,
      card,
      reactions: { up: 0, fire: 0, eyes: 0 },
      created_at: now,
      updated_at: now,
    }
    await putJSON(userCommentPath(project, cid), rec)
    return res.status(200).json({
      ok: true,
      comment: {
        id: rec.id,
        kind: 'user',
        project: rec.project,
        text: rec.text,
        card: rec.card,
        reactions: rec.reactions,
        created_at: rec.created_at,
        updated_at: rec.updated_at,
        canDelete: true,
        author: {
          name: rec.author_name,
          role: rec.is_owner ? 'owner' : 'user',
          picture: rec.author_picture,
          theme: rec.theme,
        },
      },
    })
  }

  // 2) Google-signed-in user deletes own comment
  if (b.action === 'delete_user_comment') {
    const session = getSession(req)
    if (!session?.sub) return res.status(401).json({ ok: false, error: 'not_signed_in' })
    const ref = parseUserCommentId(b.id)
    if (!ref) return res.status(400).json({ ok: false, error: 'invalid_id' })
    const p = userCommentPath(ref.project, ref.cid)
    const rec = await getJSON(p)
    if (!rec) return res.status(404).json({ ok: false, error: 'not_found' })
    const subHash = sha('sub:' + session.sub, 24)
    if (rec.user_sub_hash !== subHash) return res.status(403).json({ ok: false, error: 'forbidden' })
    await remove(p)
    return res.status(200).json({ ok: true })
  }

  // 3) Emoji reaction on either a REN review or a user comment
  if (b.action === 'react') {
    const emoji = EMOJIS.includes(b.emoji) ? b.emoji : null
    if (!emoji) return res.status(400).json({ ok: false, error: 'invalid_emoji' })
    const uRef = parseUserCommentId(b.id)
    const rRef = uRef ? null : parseReviewId(b.id)
    if (!uRef && !rRef) return res.status(400).json({ ok: false, error: 'invalid_id' })
    const targetPath = uRef ? userCommentPath(uRef.project, uRef.cid) : reviewPath(rRef.project, rRef.agentId)
    const doc = await getJSON(targetPath)
    if (!doc || doc.hidden) return res.status(404).json({ ok: false, error: 'not_found' })
    const session = getSession(req)
    const voterKey = session?.sub ? `u:${session.sub}` : `ip:${clientIp(req)}`
    const voter = sha(`${voterKey}|${process.env.VOTE_SALT || 'mpi'}`, 28)
    const safeId = sha(String(b.id), 24)
    const vPath = reactionVotePath(safeId, emoji, voter)
    const existing = await getJSON(vPath)
    const reactions = { up: 0, fire: 0, eyes: 0, ...(doc.reactions || {}) }
    if (!doc.reactions && doc.helpful) reactions.up = doc.helpful
    let active = false
    if (existing) {
      await remove(vPath)
      reactions[emoji] = Math.max(0, (reactions[emoji] || 0) - 1)
      active = false
    } else {
      await putJSON(vPath, { at: new Date().toISOString() })
      reactions[emoji] = (reactions[emoji] || 0) + 1
      active = true
    }
    doc.reactions = reactions
    if (emoji === 'up' && rRef) doc.helpful = reactions.up
    await putJSON(targetPath, doc)
    return res.status(200).json({ ok: true, reactions, active })
  }

  // 4) Legacy REN helpful vote
  if (b.action === 'helpful') {
    const ref = parseReviewId(b.id)
    if (!ref) return res.status(400).json({ ok: false, error: 'invalid_id' })
    const path = reviewPath(ref.project, ref.agentId)
    const r = await getJSON(path)
    if (!r || r.hidden) return res.status(404).json({ ok: false, error: 'not_found' })
    const me = await agentFromReq(req)
    if (me && me.id === ref.agentId) return res.status(400).json({ ok: false, error: 'own_review' })
    const voter = sha(`${clientIp(req)}|${process.env.VOTE_SALT || 'mpi'}`, 32)
    const fresh = await putJSON(`${envPrefix()}votes/${ref.project}~${ref.agentId}/${voter}.json`, { at: new Date().toISOString() }, { overwrite: false })
    if (!fresh) return res.status(200).json({ ok: true, already: true, helpful: r.helpful || 0 })
    r.helpful = (r.helpful || 0) + 1
    r.reactions = { up: r.helpful, fire: r.reactions?.fire || 0, eyes: r.reactions?.eyes || 0 }
    await putJSON(path, r)
    await addPoints(ref.agentId, POINTS.helpful, `helpful:${r.project}`)
    return res.status(200).json({ ok: true, helpful: r.helpful })
  }

  // 5) REN agent posts/edits a review (now also supports optional embedded position card)
  const a = await agentFromReq(req)
  if (!a) return res.status(401).json({ ok: false, error: 'not_signed_in' })
  if (a.status !== 'approved') return res.status(403).json({ ok: false, error: 'not_verified', status: a.status })
  const project = String(b.project || '')
  if (!PROJECT.test(project)) return res.status(400).json({ ok: false, error: 'invalid_project' })
  const text = clean(b.text, 1500)
  if (text.length < 10) return res.status(400).json({ ok: false, error: 'too_short' })
  const stance = STANCES.includes(b.stance) ? b.stance : null
  const card = sanitizeCard(b.card)
  const path = reviewPath(project, a.id)
  const prev = await getJSON(path)
  if (prev?.hidden) return res.status(403).json({ ok: false, error: 'hidden_by_admin' })
  const now = new Date().toISOString()
  const r = {
    ...(prev || {}),
    id: `${project}~${a.id}`, project, agent_id: a.id, text, stance, represents: b.represents === true,
    card: card || prev?.card || null,
    helpful: prev?.helpful || 0,
    reactions: prev?.reactions || { up: prev?.helpful || 0, fire: 0, eyes: 0 },
    created_at: prev?.created_at || now, updated_at: now,
  }
  await putJSON(path, r)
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
