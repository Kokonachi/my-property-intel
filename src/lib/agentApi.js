// Client side of the REN agent feature: the agent key in localStorage, API calls, image shrinking.
import { useEffect, useState, useSyncExternalStore } from 'react'

// Legacy agent key is kept only so its owner can link it to Google after signing in.
const KEY = 'mpi-agent-token'
export const getAgentToken = () => { try { return localStorage.getItem(KEY) || '' } catch { return '' } }
export const clearLegacyAgent = () => { try { localStorage.removeItem(KEY) } catch {} }

export const isRecord = v => v !== null && typeof v === 'object' && !Array.isArray(v)

/** Only keep agent data that the UI can safely render. */
export function safeAgent(a) {
  if (!isRecord(a) || typeof a.id !== 'string' || !a.id || typeof a.name !== 'string' || !a.name) return null
  if (!['pending', 'approved', 'rejected', 'suspended'].includes(a.status)) return null
  const out = { ...a }
  for (const k of ['ren', 'agency', 'tier']) if (typeof out[k] !== 'string') out[k] = ''
  if (typeof out.reject_reason !== 'string') out.reject_reason = null
  if (typeof out.points !== 'number' || !Number.isFinite(out.points)) out.points = 0
  out.points_log = Array.isArray(a.points_log)
    ? a.points_log.filter(l => isRecord(l) && typeof l.reason === 'string' && typeof l.delta === 'number' && Number.isFinite(l.delta))
    : []
  return out
}

export async function api(path, { method = 'GET', body, auth = true, headers = {} } = {}) {
  const h = { ...headers }
  if (body !== undefined) h['Content-Type'] = 'application/json'
  let r
  try { r = await fetch(path, { method, headers: h, credentials: 'same-origin', body: body === undefined ? undefined : JSON.stringify(body) }) } catch { return { ok: false, status: 0, error: 'network' } }
  try {
    const data = await r.json()
    if (!isRecord(data) || typeof data.ok !== 'boolean') return { ok: false, status: r.status, error: 'invalid_response' }
    const out = { ...data, ok: r.ok && data.ok === true, status: r.status }
    if ('error' in out && typeof out.error !== 'string') out.error = 'invalid_response'
    if ('fields' in out) {
      if (Array.isArray(out.fields)) out.fields = out.fields.filter(f => typeof f === 'string')
      else delete out.fields
      if (Array.isArray(out.fields) && !out.fields.length) delete out.fields
    }
    return out
  } catch { return { ok: false, status: r.status, error: 'invalid_response' } }
}

/** The agent linked to the current Google session, or null. */
export function useAgent() {
  const [state, setState] = useState({ loading: true, agent: null, error: null })
  const [n, setN] = useState(0)
  useEffect(() => {
    let live = true
    let seq = 0
    const load = () => {
      const cur = ++seq
      api('/api/agents').then(r => {
        if (!live || cur !== seq) return
        const agent = r.ok ? safeAgent(r.agent) : null
        const error = r.ok ? null : (r.status === 401 ? null : r.error || 'invalid_response')
        setState({ loading: false, agent, error })
      })
    }
    load()
    window.addEventListener('mpi-auth-changed', load)
    return () => { live = false; window.removeEventListener('mpi-auth-changed', load) }
  }, [n])
  return { ...state, reload: () => setN(x => x + 1) }
}

/** Shrinks a photo to at most 1600px on the long side as JPEG under ~1.3 MB, returned as a data URL. */
export async function shrinkImage(file) {
  if (!file || !/^image\//.test(file.type)) throw new Error('not_image')
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url })
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale)
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
    ctx.drawImage(img, 0, 0, c.width, c.height)
    for (const q of [0.85, 0.75, 0.65, 0.5]) {
      const d = c.toDataURL('image/jpeg', q)
      if (d.length * 0.75 < 1.3 * 1024 * 1024) return d
    }
    throw new Error('too_large')
  } finally { URL.revokeObjectURL(url) }
}

export const projectKey = (kind, id) => `${kind}-${String(id).replace(/[^A-Za-z0-9_-]/g, '_')}`

export const fetchMe = () => api('/api/agents')
export const listReviews = project => api(`/api/reviews?project=${encodeURIComponent(project)}`)
export const postReview = payload => api('/api/reviews', { method: 'POST', body: payload })
export const deleteReview = project => api(`/api/reviews?project=${encodeURIComponent(project)}`, { method: 'DELETE' })
export const postUserComment = ({ project, text, card }) =>
  api('/api/reviews', { method: 'POST', body: { action: 'user_comment', project, text, card } })
export const deleteUserComment = id =>
  api('/api/reviews', { method: 'POST', body: { action: 'delete_user_comment', id } })
export const toggleReaction = (id, emoji) =>
  api('/api/reviews', { method: 'POST', body: { action: 'react', id, emoji } })
