/** Launch funnel tracking.
 *  Steps: page view (landing) → goal_select / area_open (pick a scope) → result_view (open a project)
 *  → compare_open / share / subscribe (act).
 *  Sends to Vercel Web Analytics (page views on every plan; custom events need a Pro plan) and, when
 *  VITE_GA4_ID is set at build time, to Google Analytics 4 as well. Nothing here can throw into the UI.
 */
import { inject, pageview, track as vaTrack } from '@vercel/analytics'

const GA_ID = import.meta.env.VITE_GA4_ID

function loadGa() {
  if (!GA_ID || typeof document === 'undefined') return
  window.dataLayer = window.dataLayer || []
  window.gtag = function gtag() { window.dataLayer.push(arguments) }
  window.gtag('js', new Date())
  // Hash routing: send page views ourselves on every route change.
  window.gtag('config', GA_ID, { send_page_view: false })
  const s = document.createElement('script')
  s.async = true
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`
  document.head.appendChild(s)
}

/** Route template for a hash such as #/launch/aviera → /launch/[id]. */
export function routeOf(hash) {
  const h = (hash || '#/').replace(/^#/, '').split('?')[0] || '/'
  return h.replace(/^\/(launch|property|explore)\/[^/]+/, '/$1/[id]')
}

let started = false
export function initAnalytics() {
  if (started || typeof window === 'undefined') return
  started = true
  try {
    inject({ disableAutoTrack: true, framework: 'vite-react' })
    loadGa()
  } catch { /* analytics must never break the page */ }
}

export function trackPage(hash) {
  try {
    const path = (hash || '#/').replace(/^#/, '') || '/'
    pageview({ route: routeOf(hash), path })
    window.gtag?.('event', 'page_view', { page_path: path, page_location: window.location.href, page_title: document.title })
  } catch { /* ignore */ }
}

/** name: goal_select | area_open | result_view | compare_open | share | subscribe */
export function track(name, props = {}) {
  try {
    vaTrack(name, props)
    window.gtag?.('event', name, props)
  } catch { /* ignore */ }
}
