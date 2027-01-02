import { Suspense, lazy, useEffect, useLayoutEffect, useState } from 'react'
import LaunchHome from './pages/LaunchHome.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
// Map, detail, explore and loan pages pull in Leaflet, MapLibre GL and Recharts; load them only when opened so the home page stays light.
const MapPage = lazy(() => import('./pages/MapPage.jsx'))
const RealDetailPage = lazy(() => import('./pages/RealDetailPage.jsx'))
const LaunchDetail = lazy(() => import('./pages/LaunchDetail.jsx'))
const LaunchBasic = lazy(() => import('./pages/LaunchBasic.jsx'))
const LoanCalculator = lazy(() => import('./pages/LoanCalculator.jsx'))
const AgentPage = lazy(() => import('./pages/AgentPage.jsx'))
const OwnerPage = lazy(() => import('./pages/OwnerPage.jsx'))
const AdminPage = lazy(() => import('./pages/AdminPage.jsx'))
const PortfolioPage = lazy(() => import('./pages/PortfolioPage.jsx'))
const MePage = lazy(() => import('./pages/MePage.jsx'))
import { realById } from './data/real.js'
import { launchById } from './data/launches.js'
import { catalogBySlug, catalogByDetail } from './data/launchCatalog.js'
import { noteEntry, restoreScroll } from './lib/nav.js'
import { takeOwnerKey } from './lib/ownerApi.js'
import { initAnalytics, trackPage } from './lib/analytics.js'

takeOwnerKey()
noteEntry()

function useHash() {
  const [h, setH] = useState(window.location.hash || '#/')
  useEffect(() => {
    const on = () => { takeOwnerKey(); noteEntry(); setH(window.location.hash || '#/') }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return h
}

export default function App() {
  const hash = useHash()
  const property = hash.match(/^#\/property\/([^/?]+)/)
  const launch = hash.match(/^#\/launch\/([^/?]+)/)
  const explore = hash.match(/^#\/explore(?:\/([^/?]+))?\/?$/)
  const portfolio = hash.match(/^#\/portfolio(?:\/([^?]*))?/)
  const isMap = hash === '#/map' || hash.startsWith('#/map?')
  // The separate catalogue page is now part of New; old links keep working, with any campaign parameters.
  const legacyAll = hash.match(/^#\/all\/?(\?.*)?$/)
  const isLoan = /^#\/loan\/?(\?|$)/.test(hash)
  const isAgent = hash === '#/me/agent' || hash.startsWith('#/me/agent?')
  const isAdmin = hash === '#/admin' || hash.startsWith('#/admin?')
  const owner = hash.match(/^#\/me\/rentals(?:\/((?:launch|property)-[A-Za-z0-9_-]{1,80}))?\/?(?:\?|$)/)
  const isOwner = Boolean(owner)
  const isPortfolio = Boolean(portfolio)
  const isMe = isAgent || isOwner || /^#\/me\/?(?:\?|$)/.test(hash)
  const legacyAgentRoute = /^#\/agent\/?(?:\?.*)?$/.test(hash)
  const legacyOwnerRoute = hash.match(/^#\/owner(?:\/((?:launch|property)-[A-Za-z0-9_-]{1,80}))?\/?(?:\?.*)?$/)
  const redirect = legacyAgentRoute ? '#/me/agent'
    : legacyOwnerRoute ? '#/me/rentals' + (legacyOwnerRoute[1] ? '/' + legacyOwnerRoute[1] : '')
    : legacyAll ? '#/' + (legacyAll[1] || '')
    // The separate launch map was merged into the main map.
    : explore ? '#/map?launches=1' + (explore[1] && catalogByDetail(decodeURIComponent(explore[1])) ? '&id=' + catalogByDetail(decodeURIComponent(explore[1])).slug : '')
    : null
  useEffect(() => {
    if (!redirect) return
    window.history.replaceState(window.history.state, '', redirect)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  }, [redirect])
  useEffect(() => { initAnalytics() }, [])
  useEffect(() => { trackPage(hash) }, [hash])
  useLayoutEffect(() => restoreScroll(), [hash])
  // Agent, owner, admin and personal portfolio pages share the SPA document; keep them out of search indexes while open.
  useEffect(() => {
    const meta = document.querySelector('meta[name="robots"]')
    if (!meta) return
    if (isMe || isAdmin || isPortfolio) meta.setAttribute('content', 'noindex, nofollow')
    else meta.setAttribute('content', 'index, follow, max-snippet:-1, max-image-preview:large')
  }, [isMe, isAdmin, isPortfolio])

  let page = <LaunchHome />
  if (redirect) return <div className="min-h-screen bg-[#f6f7f8]" aria-busy="true" />
  if (property) {
    const id = decodeURIComponent(property[1])
    const rp = realById(id)
    if (rp) page = <RealDetailPage key={rp.id} p={rp} />
    else { window.location.replace('#/'); return null }
  } else if (launch) {
    const id = decodeURIComponent(launch[1])
    const p = launchById(id)
    const basic = p ? null : catalogBySlug(id)
    if (p) page = <LaunchDetail key={p.id} p={p} />
    else if (basic?.detail_id) { window.location.replace('#/launch/' + basic.detail_id); return null }
    else if (basic) page = <LaunchBasic key={basic.id} p={basic} />
    else { window.location.replace('#/'); return null }
  } else if (isMap) {
    page = <MapPage />
  } else if (isLoan) {
    page = <LoanCalculator key={hash} />
  } else if (isPortfolio) {
    page = <PortfolioPage sub={portfolio[1] || ''} />
  } else if (isAgent) {
    page = <AgentPage />
  } else if (isOwner) {
    page = <OwnerPage key={owner[1] || ''} project={owner[1] || ''} />
  } else if (isMe) {
    page = <MePage />
  } else if (isAdmin) {
    page = <AdminPage />
  }
  return (
    <ErrorBoundary>
      <Suspense fallback={<div className="min-h-screen bg-[#f6f7f8]" aria-busy="true" />}>
        {page}
      </Suspense>
    </ErrorBoundary>
  )
}
