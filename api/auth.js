// GET /api/auth  -> current session + Google client ID config
// POST /api/auth -> Google ID token sign-in, logout, or preview-only test-login
import { readBody, clean } from './_lib/http.js'
import {
  getSession,
  createSessionToken,
  setSessionCookie,
  clearSessionCookie,
  googleClientId,
  verifyGoogleIdToken,
  isTestAuthEnabled,
} from './_lib/session.js'

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')

  if (req.method === 'GET') {
    const clientId = googleClientId()
    const user = getSession(req)
    return res.status(200).json({
      configured: Boolean(clientId),
      googleClientId: clientId || null,
      testAuthEnabled: isTestAuthEnabled(),
      user: user ? {
        sub: user.sub,
        name: user.name,
        email: user.email,
        picture: user.picture,
        isTest: user.isTest,
      } : null,
    })
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const body = await readBody(req, 64 * 1024)
  if (body?.__tooLarge) return res.status(413).json({ error: 'Payload too large' })

  if (body?.action === 'logout') {
    clearSessionCookie(res, req)
    return res.status(200).json({ ok: true })
  }

  if (body?.action === 'test-login') {
    if (!isTestAuthEnabled()) {
      return res.status(403).json({ error: 'Test auth is disabled' })
    }
    const sub = 'test-' + (clean(body.sub || 'preview-user', 48).replace(/[^a-zA-Z0-9_-]/g, '') || 'preview-user')
    const user = {
      sub,
      name: clean(body.name || 'Kokonachi', 60) || 'Kokonachi',
      email: clean(body.email || 'preview@example.com', 100) || 'preview@example.com',
      picture: '',
      isTest: true,
    }
    const token = createSessionToken(user)
    setSessionCookie(res, token, req)
    return res.status(200).json({ user })
  }

  const credential = typeof body?.credential === 'string' ? body.credential.trim() : ''
  if (!credential) {
    return res.status(400).json({ error: 'Missing Google credential' })
  }

  const clientId = googleClientId()
  if (!clientId) {
    return res.status(503).json({ error: 'Google sign-in is not configured yet' })
  }

  try {
    const user = await verifyGoogleIdToken(credential, clientId)
    const token = createSessionToken(user)
    setSessionCookie(res, token, req)
    return res.status(200).json({ user })
  } catch (e) {
    return res.status(401).json({ error: String(e?.message || 'Invalid Google token') })
  }
}
