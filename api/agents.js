// POST /api/agents  register a REN agent with REN card + business card photos → { ok, token, agent }
//   body: { name, ren, agency, agency_reg, phone, email, whatsapp, ren_card, business_card, consent, website }
//   ren_card / business_card: data URLs (image/jpeg|png|webp), each at most 1.5 MB.
// GET  /api/agents  (Authorization: Bearer <token>)  → { ok, agent } the signed-in agent's own status, points and tier.
// The agent can comment only after an admin checks the uploads against the BOVAEA (LPPEH) register and approves.
import { readBody, newToken, sha, clean } from './_lib/http.js'
import { storeReady, putBytes } from './_lib/store.js'
import { normRen, agentIdOf, loadAgent, saveAgent, agentFromReq, selfAgent } from './_lib/agents.js'

const EMAIL = /^[^\s@<>()[\]\\,;:"]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,24}$/
const PHONE = /^\+?[0-9][0-9\s-]{7,16}$/
const MAX_IMG = 1.5 * 1024 * 1024

function decodeImage(dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''))
  if (!m) return null
  const buf = Buffer.from(m[2], 'base64')
  if (buf.length < 2000 || buf.length > MAX_IMG) return null
  const sig = buf.subarray(0, 12)
  const ok = (m[1] === 'image/jpeg' && sig[0] === 0xff && sig[1] === 0xd8)
    || (m[1] === 'image/png' && sig.toString('hex', 0, 4) === '89504e47')
    || (m[1] === 'image/webp' && sig.toString('ascii', 0, 4) === 'RIFF' && sig.toString('ascii', 8, 12) === 'WEBP')
  return ok ? { buf, type: m[1], ext: m[1].split('/')[1].replace('jpeg', 'jpg') } : null
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (!storeReady()) {
    if (req.method === 'GET') return res.status(200).json({ ok: true, signed_in: false, unavailable: true })
    return res.status(200).json({ ok: false, error: 'storage_not_configured' })
  }

  if (req.method === 'GET') {
    const a = await agentFromReq(req)
    if (!a) return res.status(401).json({ ok: false, error: 'not_signed_in' })
    return res.status(200).json({ ok: true, agent: selfAgent(a) })
  }
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ ok: false }) }

  const b = await readBody(req)
  if (b.__tooLarge) return res.status(413).json({ ok: false, error: 'too_large' })
  if (b.website) return res.status(200).json({ ok: true }) // honeypot

  const name = clean(b.name, 80)
  const ren = normRen(b.ren)
  const agency = clean(b.agency, 120)
  const agency_reg = clean(b.agency_reg, 40)
  const email = clean(b.email, 254).toLowerCase()
  const phone = clean(b.phone, 20)
  const whatsapp = clean(b.whatsapp || b.phone, 20)
  const errors = []
  if (name.length < 2) errors.push('name')
  if (!ren) errors.push('ren')
  if (agency.length < 2) errors.push('agency')
  if (!EMAIL.test(email)) errors.push('email')
  if (!PHONE.test(phone)) errors.push('phone')
  if (whatsapp && !PHONE.test(whatsapp)) errors.push('whatsapp')
  if (b.consent !== true) errors.push('consent')
  const renCard = decodeImage(b.ren_card)
  const bizCard = decodeImage(b.business_card)
  if (!renCard) errors.push('ren_card')
  if (!bizCard) errors.push('business_card')
  if (errors.length) return res.status(400).json({ ok: false, error: 'invalid', fields: errors })

  const id = agentIdOf(ren)
  const existing = await loadAgent(id)
  if (existing && existing.status !== 'rejected') return res.status(409).json({ ok: false, error: 'ren_registered' })

  const token = `${id}.${newToken()}`
  const now = new Date().toISOString()
  const stamp = Date.now().toString(36)
  const renPath = `agent-docs/${id}/ren-card-${stamp}.${renCard.ext}`
  const bizPath = `agent-docs/${id}/business-card-${stamp}.${bizCard.ext}`
  try {
    await putBytes(renPath, renCard.buf, renCard.type)
    await putBytes(bizPath, bizCard.buf, bizCard.type)
    const agent = {
      id, name, ren, agency, agency_reg, email, phone, whatsapp,
      token_hash: sha(token, 64),
      status: 'pending', reject_reason: null,
      docs: { ren_card: renPath, business_card: bizPath },
      points: existing?.points || 0, points_log: existing?.points_log || [],
      consent: 'agent-terms-v1', created_at: existing?.created_at || now, submitted_at: now,
    }
    await saveAgent(agent)
    return res.status(200).json({ ok: true, token, agent: selfAgent(agent) })
  } catch (e) {
    console.error('agent register failed', e?.message)
    return res.status(500).json({ ok: false, error: 'store_failed' })
  }
}
