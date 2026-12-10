import { useEffect, useState } from 'react'
import MapPage from './pages/MapPage.jsx'
import RealDetailPage from './pages/RealDetailPage.jsx'
import LaunchHome from './pages/LaunchHome.jsx'
import LaunchExplore from './pages/LaunchExplore.jsx'
import LaunchDetail from './pages/LaunchDetail.jsx'
import DistrictCards from './pages/DistrictCards.jsx'
import { useMode } from './lib/mode.js'
import { realById } from './data/real.js'
import { launchById } from './data/launches.js'

const MERGED_IDS = {
  'real-kuala-lumpur-gateway': 'real-kl-gateway',
  'real-kuala-lumpur-gateway-menara-suezcap': 'real-kl-gateway',
}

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
  const isLaunches = hash === '#/launches' || hash.startsWith('#/launches?')
  useEffect(() => { window.scrollTo(0, 0) }, [hash])

  // Home: Simple mode opens on the district cards, Pro on the map. Decided once per page load, so flipping the
  // mode switch re-renders the current screen in place instead of jumping. #/start and #/map always reach each.
  // Home #/ follows the CURRENT mode (Simple → cards, Pro → map), so switching mode and then going home
  // (e.g. via the logo, or #/) shows the right screen without a reload.
  const { mode } = useMode()
  const isStart = hash === '#/start' || ((hash === '#/' || hash === '#') && mode !== 'pro')
  let page = isStart ? <DistrictCards /> : <MapPage />
  if (property) {
    let id = decodeURIComponent(property[1])
    // Brickz records merged into KL Gateway: old links open the merged KL Gateway page.
    if (MERGED_IDS[id]) { id = MERGED_IDS[id]; window.history.replaceState(null, '', `#/property/${id}`) }
    const rp = realById(id)
    if (rp) page = <RealDetailPage key={rp.id} p={rp} />
    else { window.location.replace('#/'); return null }
  } else if (launch) {
    const id = decodeURIComponent(launch[1])
    const p = launchById(id)
    if (p) page = <LaunchDetail key={p.id} p={p} />
    else { window.location.replace('#/launches'); return null }
  } else if (explore) {
    const id = explore[1] ? decodeURIComponent(explore[1]) : null
    page = <LaunchExplore focusId={id} />
  } else if (isLaunches) {
    page = <LaunchHome />
  }
  return (
    <>
      {page}
    </>
  )
}
