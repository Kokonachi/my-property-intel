// Client side of owner rentals: the owner key in localStorage, the private link that carries it, and API calls.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { api, projectKey } from './agentApi.js'

const KEY = 'mpi-owner-key'
const VALID = /^own_[A-Za-z0-9_-]{32}$/
const subs = new Set()
let state = { key: (() => { try { const k = localStorage.getItem(KEY) || ''; return VALID.test(k) ? k : '' } catch { return '' } })(), incoming: '' }
const set = next => { state = { ...state, ...next }; subs.forEach(f => f()) }

export function setOwnerKey(k) {
  try { k ? localStorage.setItem(KEY, k) : localStorage.removeItem(KEY) } catch {}
  set({ key: k || '', incoming: '' })
}
export const dismissIncoming = () => set({ incoming: '' })
export const useOwnerKey = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => state, () => state)

/** Takes the key out of a private link (#/owner?key=...) and out of the address bar, before analytics or history see it.
 *  A device that already holds another key keeps it until the person agrees to switch. */
export function takeOwnerKey() {
  const m = /^#\/owner\?(?:.*&)?key=([^&]*)/.exec(window.location.hash)
  if (!m) return
  window.history.replaceState(null, '', '#/owner')
  if (!VALID.test(m[1]) || m[1] === state.key) return
  if (state.key) set({ incoming: m[1] })
  else setOwnerKey(m[1])
}

export function clearOwnerKey() {
  // If two legacy links are present, dismiss only the incoming one first.
  if (state.incoming) { set({ incoming: '' }); return }
  setOwnerKey('')
}
export const ownerApi = (path, opts = {}) => api(path, { ...opts, auth: false })
export const post = body => ownerApi('/api/rentals', { method: 'POST', body })

/** Fetches a rentals view; data is null while loading, { ok: false } on failure. */
export function useRentals(query, fetcher = ownerApi, dep = '') {
  const [data, setData] = useState(null)
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!query) { setData(null); return }
    let live = true
    fetcher(`/api/rentals?${query}`).then(r => { if (live) setData(r) })
    return () => { live = false }
  }, [query, n, fetcher, dep])
  return [data, () => setN(x => x + 1)]
}

export const waLink = (n, text) => {
  const d = String(n).replace(/\D/g, '').replace(/^0/, '60')
  return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ''}`
}
export { projectKey }
