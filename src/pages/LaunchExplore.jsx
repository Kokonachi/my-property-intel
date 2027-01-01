import { useEffect, useLayoutEffect, useState } from 'react'
import { pinMark, nodataMark } from '../lib/pinMark.js'
import { AppNav } from '../components/AppNav.jsx'
import { MapContainer, Marker, useMap, useMapEvents } from 'react-leaflet'
import L from '../lib/leaflet-globals.js'
import { LangToggle, useLang } from '../lib/i18n.jsx'
import { REAL, yieldOf } from '../data/real.js'
import { LAUNCHES, launchById } from '../data/launches.js'
import { REGIONS, yieldBand } from '../data/properties.js'
import Basemap from '../components/Basemap.jsx'
import { LaunchMarkers, LaunchLegend } from '../components/LaunchPins.jsx'
import LaunchPanel from '../components/LaunchPanel.jsx'
import { placeYieldMarkers, mergeYieldMarkers } from '../lib/markerClearance.js'
import { resolveMapCollisions, watchMapObstacles } from '../lib/mapCollisions.js'
import { trustOf } from '../lib/beginner.js'
import { fitExploreMap } from '../lib/exploreFit.js'

const onMapOk = p => p.lat != null && p.lng != null
const bandColor = v => (v == null ? '#94a3b8' : yieldBand(v).color)

function pillIcon(p, y, n = 1) {
  if (y == null) {
    return L.divIcon({
      className: 'ab-pill nodata',
      html: `<div data-pid="${p.id}" title="No yield">${nodataMark(p)}</div>`,
      iconSize: [0, 0], iconAnchor: [0, 0],
    })
  }
  const merged = n > 1
  const label = merged ? `${y.toFixed(1)}% · ${n}` : `${y.toFixed(1)}%`
  return L.divIcon({
    className: 'ab-pill' + (merged ? ' merged' : ''),
    html: `<div data-pid="${p.id}" data-n="${n}">${pinMark(p, bandColor(y))}${label}</div>`,
    iconSize: [0, 0], iconAnchor: [0, 0],
  })
}

function ClickDeselect({ onClick }) {
  useMapEvents({ click: () => onClick() })
  return null
}

/**
 * Collisions on the explore map: greedy by priority (launches first, then higher-confidence, then
 * higher-yield pills). A pill that cannot keep its label without covering another pill's number or a
 * launch pin collapses to a small dot, and becomes a pill again when zooming in separates them.
 */
const CONF_RANK = { high: 3, mid: 2, low: 1 }
const PROJECT_BY_ID = new Map(REAL.map(p => [p.id, p]))
function explorePriority(it) {
  const ids = (it.pid || '').split('+')
  let conf = 1
  for (const id of ids) {
    const p = PROJECT_BY_ID.get(id)
    if (p) conf = Math.max(conf, CONF_RANK[trustOf(p).level] || 1)
  }
  const y = parseFloat(it.text) || 0
  return conf * 1000 + (it.n > 1 ? 100 : 0) + y
}

function CollisionResolver() {
  const map = useMap()
  useLayoutEffect(() => {
    // Runs after markers are committed, on the next frame (Leaflet positions them), and after every
    // pan/zoom/resize or marker add/remove. No polling.
    let raf = 0
    const run = () => {
      resolveMapCollisions(map, { priority: explorePriority })
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => resolveMapCollisions(map, { priority: explorePriority }))
    }
    run()
    const pane = map.getPane('markerPane')
    const mo = pane ? new MutationObserver(run) : null
    mo?.observe(pane, { childList: true })
    // React re-applies each marker's className after a re-render (e.g. opening a launch), which strips
    // collide-dot / hidden state without adding or removing nodes. Watch class changes made by others.
    const ca = pane ? new MutationObserver(ms => {
      if (ms.some(m => !m.target.dataset.colSig || m.target.dataset.colSig !== m.target.className)) run()
    }) : null
    ca?.observe(pane, { attributes: true, attributeFilter: ['class'], subtree: true })
    const stopObstacles = watchMapObstacles(run)
    map.on('moveend zoomend resize viewreset', run)
    return () => { cancelAnimationFrame(raf); mo?.disconnect(); ca?.disconnect(); stopObstacles(); map.off('moveend zoomend resize viewreset', run) }
  })
  return null
}
function ClearedYieldMarkers({ launches }) {
  const map = useMap()
  const [, setTick] = useState(0)
  useEffect(() => {
    const upd = () => setTick(n => n + 1)
    map.on('zoomend', upd)
    map.on('moveend', upd)
    return () => { map.off('zoomend', upd); map.off('moveend', upd) }
  }, [map])
  const projects = REAL.filter(onMapOk)
  const placed = placeYieldMarkers(map, projects, launches)
  const groups = mergeYieldMarkers(map, placed, projects, p => yieldOf(p, 'long', 'gross'))
  return (
    <>
      {groups.map(g => {
        const y = g.y
        return (
          <Marker key={g.id} position={g.pos} icon={pillIcon(g.p, y, g.n)}
            zIndexOffset={Math.round((y ?? 0) * 2)}
            eventHandlers={{
              click: e => {
                L.DomEvent.stopPropagation(e)
                if (g.n > 1) {
                  map.setView(g.pos, Math.min(19, (map.getZoom() || 15) + 1.25))
                  return
                }
                window.location.hash = `#/property/${g.p.id}`
              },
            }} />
        )
      })}
    </>
  )
}

function FitExplore({ launches, panelOpen }) {
  const map = useMap()
  useEffect(() => {
    fitExploreMap(map, { launches, panelOpen })
  }, [map, launches, panelOpen])
  return null
}

export default function LaunchExplore({ focusId }) {
  const { t } = useLang()
  const [sel, setSel] = useState(focusId || null)
  useEffect(() => { if (focusId) setSel(focusId) }, [focusId])

  const select = id => {
    setSel(id)
    const next = `#/explore/${id}`
    if (window.location.hash !== next) history.replaceState(null, '', next)
  }
  const close = () => {
    setSel(null)
    if (window.location.hash !== '#/explore') history.replaceState(null, '', '#/explore')
  }
  const selected = sel ? launchById(sel) : null

  return (
    <div className="flex h-full flex-col">
    <AppNav active="launches" className="md:hidden shrink-0" />
    <div className={`relative flex-1 min-h-0 bg-slate-200 explore-map${selected ? ' panel-open' : ''}`} data-testid="explore-map">
      <MapContainer center={REGIONS.kv.center} zoom={15} zoomSnap={0.25} zoomDelta={0.5} maxZoom={19} minZoom={5} className="absolute inset-0" zoomControl={false} attributionControl>
        <Basemap kind="map" hideShields />
        <ClickDeselect onClick={close} />
        <FitExplore launches={LAUNCHES} panelOpen={!!selected} />
        <ClearedYieldMarkers launches={LAUNCHES} />
        <CollisionResolver />
        <LaunchMarkers launches={LAUNCHES} selectedId={sel} onSelect={select} />
      </MapContainer>

      <div data-map-obstacle data-map-band className="absolute top-0 left-0 right-0 z-[900] pt-3 px-3 pointer-events-none max-md:hidden" data-testid="explore-chrome">
        <div className="flex items-center gap-2 pointer-events-auto">
          <a href="#/launches" data-testid="back-home" className="shrink-0 flex items-center gap-1.5 rounded-full bg-white/95 shadow pl-2 pr-3 h-10 text-[13px] font-bold text-slate-900">
            <span aria-hidden="true">←</span>
            {t('新楼盘', 'New launches')}
          </a>
          <div className="flex-1 min-w-0" />
          <a href="#/map" data-testid="nav-map"
            className="shrink-0 flex items-center gap-1.5 rounded-full bg-white/95 shadow px-2.5 h-10 text-[12px] font-semibold text-slate-800">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="2.2" /><circle cx="16.5" cy="15" r="2.2" /><path d="M8 10.2v6.3c0 .7.6 1.2 1.2.9L16.5 13" /></svg>
            {t('回报地图', 'Yield map')}
          </a>
          <LangToggle className="h-10" />
        </div>
      </div>

      {!selected && (
        <div data-map-obstacle className="absolute left-3 z-[1001] bottom-[max(12px,env(safe-area-inset-bottom))]">
          <LaunchLegend />
        </div>
      )}

      {selected && (
        <div className="launch-dock">
          <LaunchPanel p={selected} onClose={close} />
        </div>
      )}
    </div>
    </div>
  )
}
