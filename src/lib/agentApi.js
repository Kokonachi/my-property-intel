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

export async function api(path, { method = 'GET', body, auth = true, headers = {} } = {}) {
  const h = { ...headers }
  if (body !== undefined) h['Content-Type'] = 'application/json'
  if (auth && token) h.Authorization = `Bearer ${token}`
  let r
  try { r = await fetch(path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }) } catch { return { ok: false, status: 0, error: 'network' } }
  let data = {}
  try { data = await r.json() } catch {}
  return { ...data, ok: r.ok && data.ok !== false, status: r.status }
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
      if (r.status === 401 || r.signed_in === false) { setAgentToken(''); setState({ loading: false, agent: null, error: null }) }
      else setState({ loading: false, agent: r.ok ? r.agent : null, error: r.ok ? null : (r.error || 'error') })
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
