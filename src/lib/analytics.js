/** Visitor analytics on Vercel Web Analytics (ported from the analytics part of 5c3e109; no GA4).
 *  Records, without any personal data:
 *   - page views for every hash route (route template + path)
 *   - traffic_source once per page load: external referrer host, utm_source / utm_medium / utm_campaign / utm_content
 *   - project_detail when a completed project (#/property/<id>) or new launch (#/launch/<id>) is opened
 *   - loan_pct_change when the visitor changes the loan %, debounced so a slider drag sends one event
 *   - agent_contact when a WhatsApp link to an agent is tapped (from: review | rental | owner)
 *   - holding_saved when a new property is saved in the portfolio (no property details)
 *  Automated browsers (navigator.webdriver) are not counted.
 *  UTM links (posts.md) put the parameters before the hash, e.g. /?utm_source=...#/map, so they are read from
 *  location.search; parameters after the hash (#/map?utm_...) are read as a fallback.
 *  Nothing here can throw into the UI.
 */
import { inject, pageview, track as vaTrack } from '@vercel/analytics'

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content']
const STORE = 'mpi_src'
const LOAN_DEBOUNCE_MS = 1000

function utmFrom(qs) {
  const out = {}
  try {
    const p = new URLSearchParams(qs || '')
    for (const k of UTM_KEYS) { const v = p.get(k); if (v) out[k] = String(v).slice(0, 100) }
  } catch { /* ignore */ }
  return out
}

function referrerHost() {
  try {
    if (!document.referrer) return ''
    const u = new URL(document.referrer)
    return u.host && u.host !== location.host ? u.host : ''
  } catch { return '' }
}

/** First-touch source for this tab: UTMs / external referrer of the landing page, kept across in-site navigation. */
export function source() {
  let saved = null
  try { saved = JSON.parse(sessionStorage.getItem(STORE) || 'null') } catch { /* ignore */ }
  const hash = location.hash || ''
  const qi = hash.indexOf('?')
  const utm = { ...utmFrom(qi >= 0 ? hash.slice(qi + 1) : ''), ...utmFrom(location.search) }
  const ref = referrerHost()
  const hasNew = Object.keys(utm).length > 0
  if (saved && (!hasNew || UTM_KEYS.every(k => (saved[k] || '') === (utm[k] || '')))) return saved
  const src = { referrer: ref || (saved && saved.referrer) || '', ...utm }
  try { sessionStorage.setItem(STORE, JSON.stringify(src)) } catch { /* ignore */ }
  return src
}

function sourceProps() {
  const s = source()
  const out = { referrer: s.referrer || 'direct' }
  for (const k of UTM_KEYS) if (s[k]) out[k] = s[k]
  return out
}

/** Route template for a hash such as #/property/real-x → /property/[id]. */
export function routeOf(hash) {
  const h = (hash || '#/').replace(/^#/, '').split('?')[0] || '/'
  return h.replace(/^\/(launch|property|explore)\/[^/]+/, '/$1/[id]').replace(/^\/me\/rentals\/[^/]+/, '/me/rentals/[id]')
}

/** Vercel includes the original hash in the URL it sends. Keep any extra parameters on agent/admin/owner URLs out of analytics. */
export function privateAnalyticsEvent(event) {
  try {
    const u = new URL(event.url)
    const hashPath = u.hash.replace(/^#/, '').split('?')[0]
    const PRIVATE = ['/agent', '/admin', '/owner', '/me']
    const isPrivate = p => PRIVATE.some(x => p === x || p.startsWith(x + '/'))
    if (!isPrivate(u.pathname) && !isPrivate(hashPath)) return event
    const kept = new URLSearchParams()
    for (const k of UTM_KEYS) { const v = u.searchParams.get(k); if (v) kept.set(k, v.slice(0, 100)) }
    u.search = kept.toString()
    u.username = ''
    u.password = ''
    if (u.hash) u.hash = PRIVATE.includes(hashPath) ? '#' + hashPath : ''
    if (isPrivate(u.pathname)) u.pathname = PRIVATE.find(x => u.pathname === x || u.pathname.startsWith(x + '/'))
    return { ...event, url: u.href }
  } catch { return null }
}

let started = false
export function initAnalytics() {
  if (started || typeof window === 'undefined') return
  started = true
  if (navigator.webdriver) return
  try {
    inject({ disableAutoTrack: true, framework: 'vite-react', beforeSend: privateAnalyticsEvent })
    vaTrack('traffic_source', { surface: 'app', landing: routeOf(location.hash), ...sourceProps() })
  } catch { /* analytics must never break the page */ }
}

let lastDetail = null
export function trackPage(hash) {
  try {
    const path = (hash || '#/').replace(/^#/, '').split('?')[0] || '/'
    pageview({ route: routeOf(hash), path })
    const m = path.match(/^\/(property|launch)\/([^/]+)/)
    if (!m) { lastDetail = null; return }
    const key = m[1] + '/' + m[2]
    if (key === lastDetail) return
    lastDetail = key
    vaTrack('project_detail', { kind: m[1] === 'launch' ? 'launch' : 'completed', id: decodeURIComponent(m[2]).slice(0, 120), surface: 'app', ...sourceProps() })
  } catch { /* ignore */ }
}

let loanTimer = null
let loanFrom = null
let loanTo = null
function flushLoan() {
  loanTimer = null
  if (loanFrom == null || loanTo == null || loanFrom === loanTo) { loanFrom = loanTo = null; return }
  try {
    vaTrack('loan_pct_change', { from: loanFrom, to: loanTo, page: routeOf(location.hash), ...sourceProps() })
  } catch { /* ignore */ }
  loanFrom = loanTo = null
}

/** Called for every manual loan-% edit; sends one event after the value stops changing for 1 s. */
export function trackLoanChange(from, to) {
  try {
    if (loanFrom == null) loanFrom = from
    loanTo = to
    if (loanTimer) clearTimeout(loanTimer)
    loanTimer = setTimeout(flushLoan, LOAN_DEBOUNCE_MS)
  } catch { /* ignore */ }
}

/** Generic event helper for feature components (subscribe, share, loan calculator, candidates). */
export function track(name, props = {}) {
  try {
    vaTrack(name, { ...props, surface: 'app', ...sourceProps() })
  } catch { /* ignore */ }
}
