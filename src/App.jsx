import { Suspense, lazy, useEffect, useState } from 'react'
import LaunchHome from './pages/LaunchHome.jsx'
// Map, detail and explore pages pull in Leaflet, MapLibre GL and Recharts; load them only when opened so the home page stays light.
const MapPage = lazy(() => import('./pages/MapPage.jsx'))
const RealDetailPage = lazy(() => import('./pages/RealDetailPage.jsx'))
const LaunchExplore = lazy(() => import('./pages/LaunchExplore.jsx'))
const LaunchDetail = lazy(() => import('./pages/LaunchDetail.jsx'))
const AgentPage = lazy(() => import('./pages/AgentPage.jsx'))
const AdminPage = lazy(() => import('./pages/AdminPage.jsx'))
const PortfolioPage = lazy(() => import('./pages/PortfolioPage.jsx'))
import { realById } from './data/real.js'
import { launchById } from './data/launches.js'
import { initAnalytics, trackPage } from './lib/analytics.js'

function useHash() {
  const [h, setH] = useState(window.location.hash || '#/')
  useEffect(() => {
    const on = () => setH(window.location.hash || '#/')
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
  const isAgent = hash === '#/agent' || hash.startsWith('#/agent?')
  const isAdmin = hash === '#/admin' || hash.startsWith('#/admin?')
  const isPortfolio = Boolean(portfolio)
  useEffect(() => { initAnalytics() }, [])
  useEffect(() => { trackPage(hash) }, [hash])
  useEffect(() => { window.scrollTo(0, 0) }, [hash])
  // Agent, admin and personal portfolio pages share the SPA document; keep them out of search indexes while open.
  useEffect(() => {
    const meta = document.querySelector('meta[name="robots"]')
    if (!meta) return
    if (isAgent || isAdmin || isPortfolio) meta.setAttribute('content', 'noindex, nofollow')
    else meta.setAttribute('content', 'index, follow, max-snippet:-1, max-image-preview:large')
  }, [isAgent, isAdmin, isPortfolio])

  let page = <LaunchHome />
  if (property) {
    const id = decodeURIComponent(property[1])
    const rp = realById(id)
    if (rp) page = <RealDetailPage key={rp.id} p={rp} />
    else { window.location.replace('#/'); return null }
  } else if (launch) {
    const id = decodeURIComponent(launch[1])
    const p = launchById(id)
    if (p) page = <LaunchDetail key={p.id} p={p} />
    else { window.location.replace('#/'); return null }
  } else if (explore) {
    const id = explore[1] ? decodeURIComponent(explore[1]) : null
    page = <LaunchExplore focusId={id} />
  } else if (isMap) {
    page = <MapPage />
  } else if (isPortfolio) {
    page = <PortfolioPage sub={portfolio[1] || ''} />
  } else if (isAgent) {
    page = <AgentPage />
  } else if (isAdmin) {
    page = <AdminPage />
  }
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f6f7f8]" aria-busy="true" />}>
      {page}
    </Suspense>
  )
}
