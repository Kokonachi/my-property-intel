import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

export async function readBody(req, max = 4 * 1024 * 1024) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body
  if (typeof req.body === 'string') { try { return JSON.parse(req.body) } catch { return {} } }
  const chunks = []
  let n = 0
  for await (const c of req) { n += c.length; if (n > max) return { __tooLarge: true }; chunks.push(c) }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') } catch { return {} }
}

export const sha = (s, len = 32) => createHash('sha256').update(String(s)).digest('hex').slice(0, len)
export const newToken = () => randomBytes(24).toString('base64url')

export function bearer(req) {
  const h = req.headers?.authorization || req.headers?.Authorization || ''
  const m = /^Bearer\s+(.+)$/i.exec(h)
  return m ? m[1].trim() : ''
}

export function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b))
  return x.length === y.length && timingSafeEqual(x, y)
}

export function clientIp(req) {
  const f = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim()
  return f || req.headers?.['x-real-ip'] || req.socket?.remoteAddress || 'unknown'
}

export function queryOf(req) {
  if (req.query && typeof req.query === 'object') return req.query
  try { return Object.fromEntries(new URL(req.url, 'http://x').searchParams) } catch { return {} }
}

export const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max)
