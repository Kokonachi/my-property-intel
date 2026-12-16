import { useEffect, useLayoutEffect, useState } from 'react'
import { pinMark, nodataMark } from '../lib/pinMark.js'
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
 * Edge pills, explore map:
 * - a pill whose own map location is outside the visible map is hidden, so no cut-off sliver shows at the edge;
 * - a pill whose location is on screen but which is cut by the left/right edge is slid inward only if the
 *   moved pill does not cover another visible pill or a new-launch pin;
 * - if that slide would cover something, look for the nearest small shift (sideways + up/down) that puts the
 *   pill fully on screen without covering anything;
 * - if the edge pill also overlaps a neighbouring pill, that neighbour may be nudged a little too, but only when
 *   both end up fully on screen and overlapping nothing. Otherwise the pills are left where they are.
 */
function adjustEdgePills(map) {
  const wrap = map.getContainer()
  const W = wrap.clientWidth, H = wrap.clientHeight
  const wr = wrap.getBoundingClientRect()
  const GAP = 4
  const PAD = 1
  const items = []
  for (const icon of wrap.querySelectorAll('.leaflet-marker-icon.ab-pill')) {
    const d = icon.firstElementChild
    if (!d) continue
    if (d.dataset.edgeAdj) {
      d.style.marginLeft = ''; d.style.top = ''; d.style.position = ''
      delete d.dataset.edgeAdj
    }
    if (d.dataset.edgeHide) { d.style.visibility = ''; delete d.dataset.edgeHide }
    const ir = icon.getBoundingClientRect()
    items.push({ d, icon, ax: ir.left - wr.left, ay: ir.top - wr.top, label: d.innerText.trim() !== '' })
  }
  const pinEls = [...wrap.querySelectorAll('.leaflet-marker-icon.nl-pin')]
  for (const it of items) {
    if (it.ax < 0 || it.ax > W || it.ay < 0 || it.ay > H) {
      it.d.style.visibility = 'hidden'
      it.d.dataset.edgeHide = '1'
      it.hidden = true
    }
  }
  const rect = el => { const r = el.getBoundingClientRect(); return { l: r.left - wr.left, r: r.right - wr.left, t: r.top - wr.top, b: r.bottom - wr.top } }
  const overlaps = (a, b) => a.l < b.r + PAD && a.r > b.l - PAD && a.t < b.b + PAD && a.b > b.t - PAD
  const shift = (r, dx, dy) => ({ l: r.l + dx, r: r.r + dx, t: r.t + dy, b: r.b + dy })
  const obstacles = () => [
    ...items.filter(o => !o.hidden).map(o => ({ o, r: rect(o.d) })),
    ...pinEls.map(e => ({ o: null, r: rect(e.firstElementChild || e) })),
  ]
  const hits = (m, obs, skip) => obs.some(x => !skip.includes(x.o) && overlaps(m, x.r))
  const apply = (it, dx, dy) => {
    if (dx) it.d.style.marginLeft = Math.round(dx) + 'px'
    if (dy) { it.d.style.position = 'relative'; it.d.style.top = Math.round(dy) + 'px' }
    it.d.dataset.edgeAdj = '1'
  }
  const inside = m => m.l >= GAP && m.r <= W - GAP
  const candidates = (dx, maxExtra, maxDy) => {
    const out = []
    const dir = dx > 0 ? 1 : -1
    for (let extra = 0; extra <= maxExtra; extra++) {
      for (let dy = -maxDy; dy <= maxDy; dy++) {
        const cx = dx + dir * extra
        out.push([Math.abs(cx) + Math.abs(dy) + (dy ? 2 : 0), cx, dy])
      }
    }
    return out.sort((p, q) => p[0] - q[0])
  }
  for (const it of items) {
    if (it.hidden || !it.label) continue
    const r = rect(it.d)
    let dx = 0
    if (r.l < GAP) dx = GAP - r.l
    else if (r.r > W - GAP) dx = (W - GAP) - r.r
    if (!dx) continue
    let obs = obstacles()
    const moved = shift(r, dx, 0)
    if (!hits(moved, obs, [it])) { apply(it, dx, 0); continue }
    // nearest free spot for this pill alone
    let done = false
    for (const [, cx, dy] of candidates(dx, 24, 32)) {
      const m = shift(r, cx, dy)
      if (inside(m) && !hits(m, obs, [it])) { apply(it, cx, dy); done = true; break }
    }
    if (done) continue
    // overlapping neighbour: try nudging it as well
    const touching = items.filter(o => o !== it && !o.hidden && o.label && (overlaps(r, rect(o.d)) || overlaps(moved, rect(o.d))))
    if (touching.length !== 1) continue
    const nb = touching[0]
    const nr = rect(nb.d)
    let best = null
    for (const [ca, cx, dy] of candidates(dx, 24, 32)) {
      const m = shift(r, cx, dy)
      if (!inside(m) || hits(m, obs, [it, nb])) continue
      for (let ndx = -24; ndx <= 24; ndx++) {
        for (let ndy = -28; ndy <= 28; ndy++) {
          const mn = shift(nr, ndx, ndy)
          if (!inside(mn) || overlaps(m, mn) || hits(mn, obs, [it, nb])) continue
          const cost = ca + Math.abs(ndx) + Math.abs(ndy)
          if (!best || cost < best.cost) best = { cost, cx, dy, ndx, ndy }
        }
      }
      if (best && best.cost <= ca + 8) break
    }
    if (best) { apply(it, best.cx, best.dy); if (best.ndx || best.ndy) apply(nb, best.ndx, best.ndy) }
  }
}

function ClearedYieldMarkers({ launches }) {
  const map = useMap()
  const [, setTick] = useState(0)
  useLayoutEffect(() => {
    // Runs after this render's markers are committed, once more on the next frame (Leaflet positions them),
    // and after every pan/zoom/resize or marker add/remove. No polling.
    let raf = 0
    const run = () => { adjustEdgePills(map); cancelAnimationFrame(raf); raf = requestAnimationFrame(() => adjustEdgePills(map)) }
    run()
    const pane = map.getPane('markerPane')
    const mo = pane ? new MutationObserver(run) : null
    mo?.observe(pane, { childList: true })
    map.on('moveend zoomend resize viewreset', run)
    return () => { cancelAnimationFrame(raf); mo?.disconnect(); map.off('moveend zoomend resize viewreset', run) }
  })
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
    <div className={`relative h-full bg-slate-200 explore-map${selected ? ' panel-open' : ''}`} data-testid="explore-map">
      <MapContainer center={REGIONS.kv.center} zoom={15} zoomSnap={0.25} zoomDelta={0.5} maxZoom={19} minZoom={5} className="absolute inset-0" zoomControl={false} attributionControl>
        <Basemap kind="map" hideShields />
        <ClickDeselect onClick={close} />
        <FitExplore launches={LAUNCHES} panelOpen={!!selected} />
        <ClearedYieldMarkers launches={LAUNCHES} />
        <LaunchMarkers launches={LAUNCHES} selectedId={sel} onSelect={select} />
      </MapContainer>

      <div className="absolute top-0 left-0 right-0 z-[900] pt-3 px-3 pointer-events-none" data-testid="explore-chrome">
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
        <div className="absolute left-3 z-[800] bottom-[max(12px,env(safe-area-inset-bottom))]">
          <LaunchLegend />
        </div>
      )}

      {selected && (
        <div className="launch-dock">
          <LaunchPanel p={selected} onClose={close} />
        </div>
      )}
    </div>
  )
}
