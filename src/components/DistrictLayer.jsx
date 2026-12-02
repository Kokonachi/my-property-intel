import { useEffect, useMemo, useState } from 'react'
import { Polygon, Marker, useMap } from 'react-leaflet'
import L from '../lib/leaflet-globals.js'
import { yieldBand } from '../data/properties.js'
import { DISTRICTS, DISTRICT_NAMES, SUBAREAS, DISTRICT_ZOOM_MAX, SUB_ZOOM_MAX } from '../lib/districts.js'
import { useLang } from '../lib/i18n.jsx'

const NEUTRAL = '#cbd5e1'
if (typeof window !== 'undefined') { window.__districts = DISTRICTS; window.__subareas = SUBAREAS }

// Pixel size of a degree span at zoom z (Web Mercator, 256 px tiles); lat spans stretch by 1/cos(lat).
const pxLng = (deg, z) => (deg * 256 * 2 ** z) / 360
const pxLat = (deg, z) => pxLng(deg, z) / Math.cos((3.1 * Math.PI) / 180)

/** Three levels by zoom: 10 districts (low) → parliament-constituency sub-areas (mid) → the existing pins (high).
 *  Each area is filled by its average gross yield, name + big % in the middle; fewer than 3 yields = neutral fill and "—".
 *  Pins/clusters are hidden (CSS class on the map container) except at high zoom. Tapping drills down one level. */
export default function DistrictLayer() {
  const map = useMap()
  const { lang } = useLang()
  const [z, setZ] = useState(map.getZoom() ?? 99)
  const [ready, setReady] = useState(!!map.getPane('districtPoly'))
  useEffect(() => {
    const upd = () => setZ(map.getZoom() ?? 99)
    map.on('zoomend', upd)
    map.on('moveend', upd)
    if (!map.getPane('districtPoly')) {
      map.createPane('districtPoly').style.zIndex = 420
      map.createPane('districtLabel').style.zIndex = 680
      map.getPane('districtLabel').style.pointerEvents = 'none'
    }
    setReady(true)
    upd()
    return () => { map.off('zoomend', upd); map.off('moveend', upd) }
  }, [map])
  const level = z < DISTRICT_ZOOM_MAX ? 'district' : z < SUB_ZOOM_MAX ? 'sub' : 'pins'
  useEffect(() => {
    map.getContainer().classList.toggle('district-mode', level !== 'pins')
    return () => map.getContainer().classList.remove('district-mode')
  }, [map, level])

  const flyTo = (latlngs, minZ, maxZ) => {
    const b = L.latLngBounds(latlngs.flat(2))
    const isM = map.getContainer().clientWidth < 768
    const fit = map.getBoundsZoom(b, false, L.point(24, isM ? 80 : 24))
    map.flyTo(b.getCenter(), Math.min(Math.max(fit, minZ), maxZ), { duration: 0.7 })
  }
  // district → mid level (sub-areas show), sub-area → pins
  const onDistrict = d => flyTo(d.latlngs, DISTRICT_ZOOM_MAX + 0.25, SUB_ZOOM_MAX - 0.25)
  const onSub = a => flyTo(a.latlngs, SUB_ZOOM_MAX + 0.5, 15)

  const mk = (key, name, val) => {
    const col = val == null ? '#64748b' : yieldBand(val).color
    const html = `<div class="dl"><div class="dl-name">${name}</div><div class="dl-val" style="color:${col}">${val == null ? '—' : val.toFixed(1) + '%'}</div></div>`
    return L.divIcon({ className: 'district-label', html, iconSize: [0, 0] })
  }
  const dLabels = useMemo(() => DISTRICTS.map(d => ({ d, icon: mk(d.name, lang === 'zh' ? DISTRICT_NAMES[d.name].zh : DISTRICT_NAMES[d.name].en, d.shown) })), [lang])
  const sLabels = useMemo(() => SUBAREAS.map(a => ({ a, icon: mk(a.code, lang === 'zh' ? a.zh : a.name, a.shown) })), [lang])

  if (level === 'pins' || !ready) return null
  const sty = (val, weight) => {
    const c = val == null ? NEUTRAL : yieldBand(val).color
    return { color: val == null ? '#94a3b8' : c, weight, fillColor: c, fillOpacity: val == null ? 0.28 : 0.42 }
  }
  if (level === 'district') return (
    <>
      {DISTRICTS.map(d => (
        <Polygon key={d.name} positions={d.latlngs} pane="districtPoly" pathOptions={sty(d.shown, 2)}
          eventHandlers={{ click: e => { L.DomEvent.stopPropagation(e); onDistrict(d) } }} />
      ))}
      {dLabels.map(({ d, icon }) => <Marker key={d.name + lang} position={d.label} icon={icon} pane="districtLabel" interactive={false} keyboard={false} />)}
    </>
  )
  // mid level: skip labels whose area is too small to hold them at this zoom (the fill stays)
  const fits = a => pxLng(a.spanLng, z) >= 54 && pxLat(a.spanLat, z) >= 38
  return (
    <>
      {SUBAREAS.map(a => (
        <Polygon key={a.code} positions={a.latlngs} pane="districtPoly" pathOptions={sty(a.shown, 1.5)}
          eventHandlers={{ click: e => { L.DomEvent.stopPropagation(e); onSub(a) } }} />
      ))}
      {sLabels.filter(({ a }) => fits(a)).map(({ a, icon }) => <Marker key={a.code + lang} position={a.label} icon={icon} pane="districtLabel" interactive={false} keyboard={false} />)}
    </>
  )
}
