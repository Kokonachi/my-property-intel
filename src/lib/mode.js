/** View mode: 'simple' (新手, default) or 'pro' (进阶). Persisted; switching re-renders the current page in place. */
import { useSyncExternalStore } from 'react'

export const MODE_KEY = 'mpi-mode'
const read = () => { try { return localStorage.getItem(MODE_KEY) === 'pro' ? 'pro' : 'simple' } catch { return 'simple' } }
let mode = typeof window !== 'undefined' ? read() : 'simple'
const subs = new Set()
export const getMode = () => mode
export function setMode(m) {
  mode = m === 'pro' ? 'pro' : 'simple'
  try { localStorage.setItem(MODE_KEY, mode) } catch { /* ignore */ }
  subs.forEach(f => f())
}
export function useMode() {
  const m = useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => mode, () => mode)
  return { mode: m, pro: m === 'pro', simple: m !== 'pro', setMode }
}
