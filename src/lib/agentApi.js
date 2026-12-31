// Client side of the REN agent feature: the agent key in localStorage, API calls, image shrinking.
import { useEffect, useState, useSyncExternalStore } from 'react'

const KEY = 'mpi-agent-token'
const subs = new Set()
let token = (() => { try { return localStorage.getItem(KEY) || '' } catch { return '' } })()

export function setAgentToken(t) {
  token = t || ''
  try { t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY) } catch {}
  subs.forEach(f => f())
}
export const getAgentToken = () => token
export const useAgentToken = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => token, () => token)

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
  if (auth && token) h.Authorization = `Bearer ${token}`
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

/** The signed-in agent ({ status, points, tier, ... }), or null. reload() refetches. */
export function useAgent() {
  const tok = useAgentToken()
  const [state, setState] = useState({ loading: !!tok, agent: null, error: null })
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!tok) { setState({ loading: false, agent: null, error: null }); return }
    let live = true
    setState(s => ({ ...s, loading: true }))
    api('/api/agents').then(r => {
      if (!live) return
      if (r.status === 401 || (r.ok && r.signed_in === false)) { setAgentToken(''); setState({ loading: false, agent: null, error: null }) }
      else {
        const agent = r.ok ? safeAgent(r.agent) : null
        setState({ loading: false, agent, error: agent ? null : (r.error || 'invalid_response') })
      }
    })
    return () => { live = false }
  }, [tok, n])
  return { ...state, signedIn: !!tok, reload: () => setN(x => x + 1) }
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
