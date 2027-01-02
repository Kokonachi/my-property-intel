// Remembers where someone was on each history entry, so Back returns to the same search, list length and scroll position.
import { useEffect, useState } from 'react'

const browser = typeof window !== 'undefined'
const scrolls = new Map()
const kept = new Map()
let seq = 0
let key = ''
let hash = ''

/** Call on load and on every hash change, before rendering. A new entry gets its own key and the page it came from. */
export function noteEntry() {
  if (!browser) return
  const now = window.location.hash || '#/'
  const s = window.history.state
  if (!s?.k) {
    const k = `${Date.now().toString(36)}-${++seq}`
    window.history.replaceState({ ...s, k, from: hash || null }, '', window.location.href)
  }
  key = window.history.state.k
  hash = now
}

if (browser) {
  window.history.scrollRestoration = 'manual'
  window.addEventListener('scroll', () => { if (key) scrolls.set(key, window.scrollY) }, { passive: true })
}

/** Back: return to the saved position, waiting briefly for a page that is still loading. New page: top. */
export function restoreScroll() {
  const target = scrolls.get(key) || 0
  window.scrollTo(0, target)
  if (!target) return () => {}
  let stop = false
  const end = () => { stop = true }
  const until = Date.now() + 2000
  const tick = () => {
    if (stop || Math.abs(window.scrollY - target) < 2 || Date.now() > until) return
    window.scrollTo(0, target)
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  window.addEventListener('wheel', end, { once: true, passive: true })
  window.addEventListener('touchstart', end, { once: true, passive: true })
  return () => { end(); window.removeEventListener('wheel', end); window.removeEventListener('touchstart', end) }
}

/** useState whose value comes back when the visitor returns to this page with Back. A fresh visit starts clean. */
export function useKept(name, initial) {
  const [id] = useState(() => `${key}:${name}`)
  const [v, setV] = useState(() => (kept.has(id) ? kept.get(id) : typeof initial === 'function' ? initial() : initial))
  useEffect(() => { kept.set(id, v) }, [id, v])
  return [v, setV]
}

/** onClick for an "← All launches" link: go Back when that list is where they came from, so the list is as they left it. */
export function backTo(test) {
  return e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || !test.test(window.history.state?.from || '')) return
    e.preventDefault()
    window.history.back()
  }
}
export const HOME_HASH = /^#\/(\?|$)/
