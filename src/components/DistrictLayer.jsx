import { useEffect, useMemo, useState } from 'react'
import { Polygon, Marker, useMap } from 'react-leaflet'
import L from '../lib/leaflet-globals.js'
import { yieldBand } from '../data/properties.js'
import { DISTRICTS, DISTRICT_NAMES, DISTRICT_ZOOM_MAX } from '../lib/districts.js'
import { useLang } from '../lib/i18n.jsx'

const NEUTRAL = '#cbd5e1'
if (typeof window !== 'undefined') window.__districts = DISTRICTS

/** Low-zoom view: each district filled by its average gross yield, name + big % in the middle.
 *  Hides pins/clusters (CSS class on the map container) and tapping a district zooms into it. */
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
  const on = z < DISTRICT_ZOOM_MAX
  useEffect(() => {
    map.getContainer().classList.toggle('district-mode', on)
    return () => map.getContainer().classList.remove('district-mode')
  }, [map, on])

  const zoomTo = d => {
    const b = L.latLngBounds(d.latlngs.flat(2))
    const isM = map.getContainer().clientWidth < 768
    const fit = map.getBoundsZoom(b, false, L.point(24, isM ? 80 : 24))
    map.flyTo(b.getCenter(), Math.max(fit, DISTRICT_ZOOM_MAX + 0.5), { duration: 0.7 })
  }

  const labels = useMemo(() => DISTRICTS.map(d => {
    const nm = DISTRICT_NAMES[d.name]
    const col = d.gross == null ? '#64748b' : yieldBand(d.gross).color
    const html = `<div class="dl"><div class="dl-name">${lang === 'zh' ? nm.zh : nm.en}</div><div class="dl-val" style="color:${col}">${d.gross == null ? '—' : d.gross.toFixed(1) + '%'}</div></div>`
    return { d, icon: L.divIcon({ className: 'district-label', html, iconSize: [0, 0] }) }
  }), [lang])

  if (!on || !ready) return null
  return (
    <>
      {DISTRICTS.map(d => {
        const c = d.gross == null ? NEUTRAL : yieldBand(d.gross).color
        return (
          <Polygon key={d.name} positions={d.latlngs} pane="districtPoly"
            pathOptions={{ color: d.gross == null ? '#94a3b8' : c, weight: 2, fillColor: c, fillOpacity: d.gross == null ? 0.28 : 0.42 }}
            eventHandlers={{ click: e => { L.DomEvent.stopPropagation(e); zoomTo(d) } }} />
        )
      })}
      {labels.map(({ d, icon }) => (
        <Marker key={d.name + lang} position={d.label} icon={icon} pane="districtLabel" interactive={false} keyboard={false} />
      ))}
    </>
  )
}
