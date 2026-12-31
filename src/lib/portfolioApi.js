// Client for /api/auth and /api/portfolio (signed httpOnly cookie session, server-side Vercel Blob).
async function req(url, opts = {}) {
  const r = await fetch(url, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts,
  })
  let data = null
  try { data = await r.json() } catch {}
  if (!r.ok) {
    const err = new Error(data?.error || ('HTTP ' + r.status))
    err.status = r.status
    err.data = data
    throw err
  }
  return data
}

export const getAuth = () => req('/api/auth', { method: 'GET' })
const changed = out => { window.dispatchEvent(new Event('mpi-auth-changed')); return out }
export const signInWithGoogle = credential => req('/api/auth', { method: 'POST', body: JSON.stringify({ credential }) }).then(changed)
export const signOut = () => req('/api/auth', { method: 'POST', body: JSON.stringify({ action: 'logout' }) }).then(changed)
export const testSignIn = (opts = {}) => req('/api/auth', { method: 'POST', body: JSON.stringify({ action: 'test-login', ...opts }) }).then(changed)

export const getPortfolio = () => req('/api/portfolio', { method: 'GET' })
export const addHolding = payload => req('/api/portfolio', { method: 'POST', body: JSON.stringify(payload) })
export const updateHolding = (id, payload) => req('/api/portfolio', { method: 'PATCH', body: JSON.stringify({ id, ...payload }) })
export const deleteHolding = id => req('/api/portfolio?id=' + encodeURIComponent(id), { method: 'DELETE' })
export const updateAlerts = alerts => req('/api/portfolio', { method: 'PATCH', body: JSON.stringify({ alerts }) })

let gsiPromise = null
export function loadGoogleGsi() {
  if (typeof window === 'undefined') return Promise.resolve(null)
  if (window.google?.accounts?.id) return Promise.resolve(window.google)
  if (!gsiPromise) {
    gsiPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]')
      if (existing) {
        existing.addEventListener('load', () => resolve(window.google || null))
        existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In')))
        return
      }
      const s = document.createElement('script')
      s.src = 'https://accounts.google.com/gsi/client'
      s.async = true
      s.defer = true
      s.onload = () => resolve(window.google || null)
      s.onerror = () => reject(new Error('Failed to load Google Sign-In'))
      document.head.appendChild(s)
    })
  }
  return gsiPromise
}
