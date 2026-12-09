import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { Polygon, Marker, useMap } from 'react-leaflet'
import L from '../lib/leaflet-globals.js'
import { DISTRICTS, DISTRICT_NAMES, SUBAREAS, DISTRICT_ZOOM_MAX, SUB_ZOOM_MAX } from '../lib/districts.js'
import { useLang } from '../lib/i18n.jsx'
import { placeLabels } from '../lib/labelPlace.js'

// One fill for every district and sub-area: a near-transparent grey, same colour throughout.
// Yield colour is only on the big % number (legend bands); fewer than 3 yields stay as "—".
const FILL = '#64748b'
const FILL_OPACITY = 0.1
const STROKE = '#64748b'
if (typeof window !== 'undefined') { window.__districts = DISTRICTS; window.__subareas = SUBAREAS }

// Pixel size of a degree span at zoom z (Web Mercator, 256 px tiles); lat spans stretch by 1/cos(lat).
const pxLng = (deg, z) => (deg * 256 * 2 ** z) / 360
const pxLat = (deg, z) => pxLng(deg, z) / Math.cos((3.1 * Math.PI) / 180)

function measureLabel(name, valText) {
  const c = measureLabel.ctx || (measureLabel.ctx = document.createElement('canvas').getContext('2d'))
  const family = typeof document !== 'undefined' ? (getComputedStyle(document.body).fontFamily || 'sans-serif') : 'sans-serif'
  c.font = `700 12px ${family}`
  const nw = c.measureText(name).width
  void valText // labels show the name only (no % at district / sub-area level)
  return { w: nw + 16, h: 22 } // +16 for the white stroke
}
function labelInView(map, latlng, name, valText, padT = 112, padB = 200) {
  const p = map.latLngToContainerPoint(latlng)
  const size = map.getSize()
  const { w, h } = measureLabel(name, valText)
  const isM = size.x < 768
  const pad = { l: 8, r: 8, t: isM ? padT : 16, b: isM ? padB : 16 }
  return p.x - w / 2 >= pad.l && p.x + w / 2 <= size.x - pad.r && p.y - h / 2 >= pad.t && p.y + h / 2 <= size.y - pad.b
}


// Label shapes to try, best first: one line at 12px, one line at 11px, two lines at 11px, two lines at 10px.
function splitTwo(name) {
  const words = name.split(/\s+/)
  if (words.length < 2) return null
  let best = null
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ')
    const m = Math.max(a.length, b.length)
    if (!best || m < best.m) best = { m, lines: [a, b] }
  }
  return best.lines
}
function labelVariants(name) {
  const c = measureLabel.ctx || (measureLabel.ctx = document.createElement('canvas').getContext('2d'))
  const family = typeof document !== 'undefined' ? (getComputedStyle(document.body).fontFamily || 'sans-serif') : 'sans-serif'
  const w = (lines, fs) => { c.font = `700 ${fs}px ${family}`; return Math.max(...lines.map(l => c.measureText(l).width)) + 8 }
  const two = splitTwo(name)
  const out = [{ lines: [name], fs: 12 }]
  out.push({ lines: [name], fs: 11 })
  if (two) out.push({ lines: two, fs: 11 })
  if (two) out.push({ lines: two, fs: 10 })
  return out.map(v => ({ ...v, w: w(v.lines, v.fs), h: v.lines.length * v.fs * 1.1 + 4 }))
}
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]))

/** Three levels by zoom: 10 districts (low) → parliament-constituency sub-areas (mid) → the existing pins (high).
 *  Every area uses the same near-transparent fill; the name and a big coloured % sit in the middle (or "—" if fewer than 3 yields).
 *  Pins/clusters are hidden (CSS class on the map container) except at high zoom. Tapping drills down one level. */
export default function DistrictLayer({ onSelect, onLevel, selected = null, padT = 112, padB = 200 }) {
  const map = useMap()
  const { lang } = useLang()
  const [z, setZ] = useState(map.getZoom() ?? 99)
  const [view, setView] = useState(0) // increment on move/zoom so label visibility is re-checked
  const [ready, setReady] = useState(!!map.getPane('districtPoly'))
  useEffect(() => {
    const upd = () => { setZ(map.getZoom() ?? 99); setView(v => v + 1) }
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
    window.dispatchEvent(new CustomEvent('mpi-hide-places', { detail: level !== 'pins' }))
    return () => { map.getContainer().classList.remove('district-mode'); window.dispatchEvent(new CustomEvent('mpi-hide-places', { detail: false })) }
  }, [map, level])
  useEffect(() => { onLevel?.(level) }, [level])
  // Hide any label whose actual box is not fully inside the visible map (re-checked on pan/zoom).
  useLayoutEffect(() => {
    if (!ready || level === 'pins') return
    let cancelled = false
    const apply = () => {
      if (cancelled) return
      const pane = map.getPane('districtLabel')
      if (!pane) return
      const size = map.getSize()
      const origin = map.getContainer().getBoundingClientRect()
      const isM = size.x < 768
      const pad = { l: 8, r: 8, t: isM ? padT : 16, b: isM ? padB : 16 } // clears the top bar + sheet peek + tab bar
      pane.querySelectorAll('.district-label').forEach(el => {
        const dl = el.querySelector('.dl')
        if (!dl) return
        const r = dl.getBoundingClientRect()
        const left = r.left - origin.left, right = r.right - origin.left
        const top = r.top - origin.top, bottom = r.bottom - origin.top
        const ok = r.width > 1 && left >= pad.l && right <= size.x - pad.r && top >= pad.t && bottom <= size.y - pad.b
        el.style.visibility = ok ? 'visible' : 'hidden'
      })
    }
    apply()
    const t0 = setTimeout(apply, 0)
    const t1 = setTimeout(apply, 50)
    const t2 = setTimeout(apply, 200)
    const id = requestAnimationFrame(() => requestAnimationFrame(apply))
    return () => { cancelled = true; clearTimeout(t0); clearTimeout(t1); clearTimeout(t2); cancelAnimationFrame(id) }
  }, [map, level, lang, view, ready, z, padT, padB])

  const flyTo = (latlngs, minZ, maxZ) => {
    const b = L.latLngBounds(latlngs.flat(2))
    const isM = map.getContainer().clientWidth < 768
    const fit = map.getBoundsZoom(b, false, L.point(24, isM ? padT + padB : 24))
    const zz = Math.min(Math.max(fit, minZ), maxZ)
    // Centre the area in the part of the map not covered by the top bar / bottom card.
    const shift = isM ? (padB - padT) / 2 : 0
    const c = map.unproject(map.project(b.getCenter(), zz).add([0, shift]), zz)
    map.flyTo(c, zz, { duration: 0.7 })
  }
  // district → mid level (sub-areas show), sub-area → pins
  const onDistrict = d => { onSelect?.({ level: 'district', key: d.name }); flyTo(d.latlngs, DISTRICT_ZOOM_MAX + 0.25, SUB_ZOOM_MAX - 0.25) }
  const onSub = a => { onSelect?.({ level: 'sub', key: a.code }); flyTo(a.latlngs, SUB_ZOOM_MAX + 0.5, 15) }

  // On-map area labels: name only. The user found the district / sub-area % on the map not meaningful;
  // percentages stay on the pins and in the bottom cards.
  const mk = (key, name, v) => {
    const vv = v || { lines: [name], fs: 12 }
    const html = `<div class="dl"><div class="dl-name" style="font-size:${vv.fs}px">${vv.lines.map(esc).join('<br>')}</div></div>`
    return L.divIcon({ className: 'district-label', html, iconSize: [0, 0] })
  }
  const dLabels = useMemo(() => DISTRICTS.map(d => { const name = lang === 'zh' ? DISTRICT_NAMES[d.name].zh : DISTRICT_NAMES[d.name].en; const valText = d.shown == null ? '—' : d.shown.toFixed(1) + '%'; return { d, name, valText, icon: mk(d.name, name) } }), [lang])
  const sLabels = useMemo(() => SUBAREAS.map(a => { const name = lang === 'zh' ? a.zh : a.name; const valText = a.shown == null ? '—' : a.shown.toFixed(1) + '%'; return { a, name, valText, icon: mk(a.code, name) } }), [lang])

  // Place each label inside the part of its area that is visible on screen (pole of inaccessibility of the visible
  // part), trying smaller / two-line variants before giving up, and avoiding other labels. Recomputed on pan/zoom.
  const place = (items, keyOf, shapeOf) => {
    void view
    if (!ready) return []
    const size = map.getSize()
    const isM = size.x < 768
    const rect = { l: 6, r: size.x - 6, t: (isM ? padT : 16) - 4, b: size.y - (isM ? padB : 16) + 4 }
    const areas = items.map(it => ({ key: keyOf(it), latlngs: shapeOf(it), variants: labelVariants(it.name) }))
    const res = placeLabels(map, areas, rect)
    return items.filter(it => res.has(keyOf(it))).map(it => {
      const r = res.get(keyOf(it))
      return { key: keyOf(it), pos: r.latlng, icon: mk(keyOf(it), it.name, areas.find(a => a.key === keyOf(it)).variants[r.variant]) }
    })
  }
  const dPlaced = useMemo(() => (level === 'district' ? place(dLabels, it => it.d.name, it => it.d.latlngs) : []), [dLabels, level, view, z, ready, padT, padB, lang])
  const sPlaced = useMemo(() => (level === 'sub' ? place(sLabels, it => it.a.code, it => it.a.latlngs) : []), [sLabels, level, view, z, ready, padT, padB, lang])

  // Selected area: subtle darker slate outline, drawn at every level; the fill never changes.
  const selShape = !selected ? null : selected.level === 'district' ? DISTRICTS.find(d => d.name === selected.key)?.latlngs : SUBAREAS.find(a => a.code === selected.key)?.latlngs
  // Selected area: a slightly darker slate line, not the old thick navy — boundaries should stay quiet.
  const outline = selShape && ready ? <Polygon key={`sel-${selected.key}`} positions={selShape} pane="districtPoly" interactive={false} pathOptions={{ color: '#334155', weight: 1.75, opacity: 0.6, fill: false }} /> : null
  if (!ready) return null
  if (level === 'pins') return (
    <>
      {/* Pin zoom: keep the area divisions as quiet thin lines (districts solid, sub-areas dashed), under the price tags. No area names here. */}
      {DISTRICTS.map(d => (
        <Polygon key={`pd-${d.name}`} positions={d.latlngs} pane="districtPoly" interactive={false} pathOptions={{ color: '#475569', weight: 1.1, opacity: 0.45, fill: false }} />
      ))}
      {SUBAREAS.map(a => (
        <Polygon key={`ps-${a.code}`} positions={a.latlngs} pane="districtPoly" interactive={false} pathOptions={{ color: '#64748b', weight: 0.9, opacity: 0.5, dashArray: '4 4', fill: false }} />
      ))}
      {outline}
    </>
  )
  void view
  const sty = weight => ({ color: STROKE, weight, opacity: 0.55, fillColor: FILL, fillOpacity: FILL_OPACITY })
  if (level === 'district') return (
    <>
      {outline}
      {DISTRICTS.map(d => (
        <Polygon key={d.name} positions={d.latlngs} pane="districtPoly" pathOptions={sty(1.25)}
          eventHandlers={{ click: e => { L.DomEvent.stopPropagation(e); onDistrict(d) } }} />
      ))}
      {dPlaced.map(({ key, pos, icon }) => <Marker key={key + lang} position={pos} icon={icon} pane="districtLabel" interactive={false} keyboard={false} />)}
    </>
  )
  // mid level: skip labels whose area is too small to hold them at this zoom (the fill stays)
  const fits = a => pxLng(a.spanLng, z) >= 54 && pxLat(a.spanLat, z) >= 38
  void view // re-render on pan
  return (
    <>
      {outline}
      {SUBAREAS.map(a => (
        <Polygon key={a.code} positions={a.latlngs} pane="districtPoly" pathOptions={sty(1)}
          eventHandlers={{ click: e => { L.DomEvent.stopPropagation(e); onSub(a) } }} />
      ))}
      {sPlaced.map(({ key, pos, icon }) => <Marker key={key + lang} position={pos} icon={icon} pane="districtLabel" interactive={false} keyboard={false} />)}
    </>
  )
}
