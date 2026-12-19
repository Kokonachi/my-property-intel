// POST /api/subscribe  { email, lang, source, goal, website }  → stores one private JSON per address in Vercel Blob.
// Needs BLOB_READ_WRITE_TOKEN (set automatically when the Blob store is connected to the project).
import { put } from '@vercel/blob'
import { createHash } from 'node:crypto'

const EMAIL = /^[^\s@<>()[\]\\,;:"]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,24}$/

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body
  if (typeof req.body === 'string') { try { return JSON.parse(req.body) } catch { return {} } }
  const chunks = []
  for await (const c of req) { chunks.push(c); if (chunks.reduce((n, b) => n + b.length, 0) > 4096) break }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') } catch { return {} }
}

const pick = (v, ok, d) => (ok.includes(v) ? v : d)

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ ok: false }) }
  const b = await readBody(req)
  // Honeypot: bots fill every field; people never see this one.
  if (b.website) return res.status(200).json({ ok: true })
  const email = String(b.email || '').trim().toLowerCase()
  if (email.length > 254 || !EMAIL.test(email)) return res.status(400).json({ ok: false, error: 'invalid_email' })
  if (!process.env.BLOB_READ_WRITE_TOKEN) return res.status(503).json({ ok: false, error: 'storage_not_configured' })
  const id = createHash('sha256').update(email).digest('hex').slice(0, 32)
  const record = {
    email,
    lang: pick(b.lang, ['zh', 'en'], 'zh'),
    source: String(b.source || '').slice(0, 40),
    goal: pick(b.goal, ['home', 'invest'], null),
    subscribed_at: new Date().toISOString(),
    consent: 'weekly-area-brief-v1',
  }
  try {
    await put(`subscribers/${id}.json`, JSON.stringify(record), {
      access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true,
    })
  } catch (e) {
    console.error('subscribe put failed', e?.message)
    return res.status(500).json({ ok: false, error: 'store_failed' })
  }
  return res.status(200).json({ ok: true })
}
