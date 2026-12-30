// Signed httpOnly session cookie + Google Identity Services ID-token verification.
import { createHmac, timingSafeEqual } from 'node:crypto'
import { sha } from './http.js'

export const COOKIE_NAME = 'mpi_session'
const SESSION_TTL_SEC = 60 * 60 * 24 * 30 // 30 days

function sessionSecret() {
  const raw = process.env.SESSION_SECRET || process.env.ADMIN_TOKEN || process.env.BLOB_READ_WRITE_TOKEN || ''
  if (raw) return sha('mpi-session-v1:' + raw, 64)
  if (process.env.MPI_LOCAL_STORE) return sha('mpi-local-dev-secret', 64)
  return ''
}

export function isProdEnv() {
  return process.env.VERCEL_ENV === 'production'
}

export function isTestAuthEnabled() {
  if (isProdEnv()) return false
  return process.env.MPI_ALLOW_TEST_AUTH === '1' || Boolean(process.env.MPI_LOCAL_STORE)
}

export function googleClientId() {
  return String(process.env.GOOGLE_CLIENT_ID || '').trim()
}

function sign(payloadB64, secret) {
  return createHmac('sha256', secret).update(payloadB64).digest('base64url')
}

export function createSessionToken(user) {
  const secret = sessionSecret()
  if (!secret) throw new Error('SESSION_SECRET unavailable')
  const now = Math.floor(Date.now() / 1000)
  const payload = {
    sub: String(user.sub),
    email: String(user.email || ''),
    name: String(user.name || ''),
    picture: String(user.picture || ''),
    isTest: Boolean(user.isTest),
    iat: now,
    exp: now + SESSION_TTL_SEC,
  }
  const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  return b64 + '.' + sign(b64, secret)
}

export function parseCookies(req) {
  const header = String(req.headers?.cookie || '')
  const out = {}
  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx <= 0) continue
    const k = part.slice(0, idx).trim()
    const v = part.slice(idx + 1).trim()
    if (k) out[k] = decodeURIComponent(v)
  }
  return out
}

export function getSession(req) {
  const secret = sessionSecret()
  if (!secret) return null
  const token = parseCookies(req)[COOKIE_NAME]
  if (!token || !token.includes('.')) return null
  const [b64, sig] = token.split('.')
  if (!b64 || !sig) return null
  const expected = sign(b64, secret)
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  try {
    const data = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'))
    if (!data?.sub || !data?.exp) return null
    if (data.exp < Math.floor(Date.now() / 1000)) return null
    if (data.isTest && isProdEnv()) return null
    return {
      sub: String(data.sub),
      email: String(data.email || ''),
      name: String(data.name || ''),
      picture: String(data.picture || ''),
      isTest: Boolean(data.isTest),
    }
  } catch {
    return null
  }
}

export function setSessionCookie(res, token, req) {
  const isHttps = req?.headers?.['x-forwarded-proto'] === 'https' || Boolean(process.env.VERCEL)
  const attrs = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SEC}`,
  ]
  if (isHttps) attrs.push('Secure')
  res.setHeader('Set-Cookie', attrs.join('; '))
}

export function clearSessionCookie(res, req) {
  const isHttps = req?.headers?.['x-forwarded-proto'] === 'https' || Boolean(process.env.VERCEL)
  const attrs = [
    `${COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ]
  if (isHttps) attrs.push('Secure')
  res.setHeader('Set-Cookie', attrs.join('; '))
}

/** Verify a Google Identity Services ID token via Google's official tokeninfo endpoint. */
export async function verifyGoogleIdToken(idToken, expectedAud) {
  if (!idToken || typeof idToken !== 'string' || idToken.length > 8192) {
    throw new Error('Missing or invalid credential')
  }
  if (!expectedAud) {
    throw new Error('Google sign-in is not configured on this server')
  }
  const url = 'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken)
  const r = await fetch(url, { method: 'GET' })
  if (!r.ok) {
    throw new Error('Google token verification failed')
  }
  const info = await r.json()
  if (info.aud !== expectedAud) {
    throw new Error('Token audience mismatch')
  }
  const validIss = info.iss === 'accounts.google.com' || info.iss === 'https://accounts.google.com'
  if (!validIss) {
    throw new Error('Token issuer mismatch')
  }
  if (String(info.email_verified) !== 'true') {
    throw new Error('Google email not verified')
  }
  const exp = Number(info.exp || 0)
  if (!exp || exp < Math.floor(Date.now() / 1000)) {
    throw new Error('Token expired')
  }
  if (!info.sub) {
    throw new Error('Missing Google subject')
  }
  return {
    sub: String(info.sub),
    email: String(info.email || ''),
    name: String(info.name || info.given_name || info.email || 'User'),
    picture: String(info.picture || ''),
  }
}
