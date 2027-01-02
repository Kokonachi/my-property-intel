import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Polygon, Marker, useMap } from 'react-leaflet'
import L from '../lib/leaflet-globals.js'
import { DISTRICTS, DISTRICT_NAMES, SUBAREAS, DISTRICT_ZOOM_MAX, SUB_ZOOM_MAX } from '../lib/districts.js'
import { REAL } from '../data/real.js'
import { useLang } from '../lib/i18n.jsx'
import { fmtRMk } from '../lib/money.js'
import { placeLabels, placePoints } from '../lib/labelPlace.js'

// One fill for every district and sub-area: a near-transparent grey, same colour throughout.
// Yield colour is only on the big % number (legend bands); fewer than 3 yields stay as "—".
const FILL = '#64748b'
const FILL_OPACITY = 0.1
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


// Label shapes to try, best first: name with the area's median price under it, then the name alone; one line, then two.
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
function labelVariants(name, price) {
  const c = measureLabel.ctx || (measureLabel.ctx = document.createElement('canvas').getContext('2d'))
  const family = typeof document !== 'undefined' ? (getComputedStyle(document.body).fontFamily || 'sans-serif') : 'sans-serif'
  const w = (lines, fs) => { c.font = `700 ${fs}px ${family}`; return Math.max(...lines.map(l => c.measureText(l).width)) + 8 }
  const two = splitTwo(name)
  const names = two ? [[name], two] : [[name]]
  const out = [...(price ? names.map(lines => ({ lines, price })) : []), ...names.map(lines => ({ lines }))]
  return out.map(v => ({ ...v, w: Math.max(w(v.lines, 12), v.price ? w([v.price], 13) : 0), h: v.lines.length * 13.5 + (v.price ? 15 : 0) + 4 }))
}
// Secondary names from the basemap's own place layer (real OSM names only), revealed as you zoom in:
// cities first, then towns, then villages / neighbourhoods. Our own sub-area names always win a collision.
const PLACE_MIN_ZOOM = { city: 10.25, town: 10.75, village: 11.25 }
const PLACE_ORDER = { city: 0, town: 1, village: 2 }
const norm = s => String(s || '').toLowerCase().replace(/\b(district|daerah|city|bandar|bandaraya)\b/g, '').replace(/[^a-z0-9\u4e00-\u9fff]+/g, '')
function measurePlace(name) {
  const c = measureLabel.ctx || (measureLabel.ctx = document.createElement('canvas').getContext('2d'))
  const family = typeof document !== 'undefined' ? (getComputedStyle(document.body).fontFamily || 'sans-serif') : 'sans-serif'
  c.font = `600 12px ${family}`
  return { w: c.measureText(name).width + 8, h: 16 }
}
// Same place as one of our own names (Petaling Jaya, Subang / Subang Jaya …): skip it, we already label that area.
const OWN_NAMES = [...DISTRICTS.map(d => [DISTRICT_NAMES[d.name].en, DISTRICT_NAMES[d.name].zh]), ...SUBAREAS.map(a => [a.name, a.zh])].flat().map(norm).filter(n => n.length >= 3)
const isOwn = n => { const x = norm(n); return !x || OWN_NAMES.some(o => o === x || (x.length >= 4 && o.length >= 4 && (x.includes(o) || o.includes(x)))) }
// Neighbourhood names from our own project data (area_en / area_zh at the median pin of that area), biggest first.
// Shown tier by tier as you zoom in; never the same name as one of our district / sub-area labels.
const OWN_EXACT = new Set(OWN_NAMES)
const AREA_TIERS = [[11, 30], [11.4, 12], [11.75, 5]] // [min zoom, min project count]
const AREA_POINTS = (() => {
  const by = new Map()
  for (const p of REAL) {
    const lat = Number(p.lat), lng = Number(p.lng)
    if (!p.area_en || p.on_map === false || !Number.isFinite(lat) || !Number.isFinite(lng)) continue
    const en = p.area_en.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s*\/.*$/, '').trim()
    if (!en) continue
    const zh = (p.area_zh || '').replace(/（.*?）/g, '').trim()
    const o = by.get(en) || { en, zh: '', pts: [] }
    if (/[\u4e00-\u9fff]/.test(zh)) o.zh = zh
    o.pts.push([lat, lng])
    by.set(en, o)
  }
  const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] }
  return [...by.values()].filter(o => !OWN_EXACT.has(norm(o.en)) && !OWN_EXACT.has(norm(o.zh)))
    .map(o => ({ en: o.en, zh: o.zh || o.en, n: o.pts.length, latlng: [med(o.pts.map(p => p[0])), med(o.pts.map(p => p[1]))] }))
    .sort((a, b) => b.n - a.n)
})()
function readAreas(lang, z) {
  return AREA_POINTS.filter(a => AREA_TIERS.some(([minZ, minN]) => z >= minZ && a.n >= minN))
    .map(a => ({ key: 'ar-' + a.en, name: lang === 'zh' ? a.zh : a.en, cls: 'area', latlng: a.latlng, n: a.n }))
}
function readPlaces(lang) {
  const gl = typeof window !== 'undefined' ? window.__mpiGl : null
  if (!gl) return []
  let feats = []
  try { feats = gl.querySourceFeatures('openmaptiles', { sourceLayer: 'place' }) } catch (e) { return [] }
  const seen = new Map()
  for (const f of feats) {
    const p = f.properties || {}
    const cls = p.class
    if (!(cls in PLACE_ORDER) || !f.geometry || f.geometry.type !== 'Point') continue
    const en = p['name:en'] || p['name:latin'] || p.name
    const name = lang === 'zh' ? (p['name:zh'] || p['name:zh-Hans'] || p.name || en) : (en || p.name)
    if (!name) continue
    if (isOwn(en) || isOwn(p.name) || isOwn(name)) continue
    const [lng, lat] = f.geometry.coordinates
    if (!seen.has(name)) seen.set(name, { key: 'pl-' + name, name, cls, rank: p.rank ?? 99, latlng: [lat, lng] })
  }
  return [...seen.values()].sort((a, b) => PLACE_ORDER[a.cls] - PLACE_ORDER[b.cls] || a.rank - b.rank || a.name.localeCompare(b.name))
}
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]))

/** Three levels by zoom: 10 districts (low) → parliament-constituency sub-areas (mid) → the existing pins (high).
 *  Every area uses the same near-transparent fill; the name and a big coloured % sit in the middle (or "—" if fewer than 3 yields).
 *  Pins/clusters are hidden (CSS class on the map container) except at high zoom. Tapping drills down one level. */
export default function DistrictLayer({ onSelect, onLevel, selected = null, padT = 112, padB = 200, prices = true }) {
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
  // The basemap's tiles load after we mount / after each pan: re-read its place names when it goes idle.
  const [glTick, setGlTick] = useState(0)
  useEffect(() => {
    let gl = null, t = null
    const bump = () => { clearTimeout(t); t = setTimeout(() => setGlTick(v => v + 1), 120) }
    const attach = () => {
      if (!window.__mpiGl || gl === window.__mpiGl) return
      gl = window.__mpiGl
      gl.on('idle', bump)
      bump()
    }
    attach()
    window.addEventListener('mpi-gl-ready', attach)
    return () => { window.removeEventListener('mpi-gl-ready', attach); clearTimeout(t); try { gl?.off('idle', bump) } catch (e) { /* gone */ } }
  }, [])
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

  // On-map area labels: name and median resale price. The user found the district / sub-area % on the map not
  // meaningful; percentages stay on the pins (Pro) and in the bottom cards.
  const mk = (key, name, v) => {
    const vv = v || { lines: [name] }
    const html = `<div class="dl"><div class="dl-name">${vv.lines.map(esc).join('<br>')}</div>${vv.price ? `<div class="dl-price">${vv.price}</div>` : ''}</div>`
    return L.divIcon({ className: 'district-label', html, iconSize: [0, 0] })
  }
  const dLabels = useMemo(() => DISTRICTS.map(d => { const name = lang === 'zh' ? DISTRICT_NAMES[d.name].zh : DISTRICT_NAMES[d.name].en; const valText = d.shown == null ? '—' : d.shown.toFixed(1) + '%'; return { d, name, valText, price: prices && d.median ? fmtRMk(d.median) : null, icon: mk(d.name, name) } }), [lang, prices])
  const sLabels = useMemo(() => SUBAREAS.map(a => { const name = lang === 'zh' ? a.zh : a.name; const valText = a.shown == null ? '—' : a.shown.toFixed(1) + '%'; return { a, name, valText, price: prices && a.median ? fmtRMk(a.median) : null, icon: mk(a.code, name) } }), [lang, prices])

  // Place each label inside the part of its area that is visible on screen (pole of inaccessibility of the visible
  // part), trying smaller / two-line variants before giving up, and avoiding other labels. Recomputed on pan/zoom.
  const placed = useRef({ boxes: [], rect: null })
  const place = (items, keyOf, shapeOf) => {
    void view
    if (!ready) return []
    const size = map.getSize()
    const isM = size.x < 768
    const rect = { l: 6, r: size.x - 6, t: (isM ? padT : 16) - 4, b: size.y - (isM ? padB : 16) + 4 }
    const areas = items.map(it => ({ key: keyOf(it), latlngs: shapeOf(it), variants: labelVariants(it.name, it.price) }))
    const res = placeLabels(map, areas, rect)
    placed.current = { boxes: res.boxes || [], rect }
    return items.filter(it => res.has(keyOf(it))).map(it => {
      const r = res.get(keyOf(it))
      return { key: keyOf(it), pos: r.latlng, icon: mk(keyOf(it), it.name, areas.find(a => a.key === keyOf(it)).variants[r.variant]) }
    })
  }
  const dPlaced = useMemo(() => (level === 'district' ? place(dLabels, it => it.d.name, it => it.d.latlngs) : []), [dLabels, level, view, z, ready, padT, padB, lang])
  const sPlaced = useMemo(() => (level === 'sub' ? place(sLabels, it => it.a.code, it => it.a.latlngs) : []), [sLabels, level, view, z, ready, padT, padB, lang])

  // Place names from the basemap, tiered by zoom, placed after (and around) our own sub-area labels.
  const pPlaced = useMemo(() => {
    if (!ready || level !== 'sub' || !placed.current.rect) return []
    const areas = readAreas(lang, z)
    const taken = new Set(areas.map(a => norm(a.name)))
    const cand = [...areas, ...readPlaces(lang).filter(p => z >= PLACE_MIN_ZOOM[p.cls] && !taken.has(norm(p.name)))].map(p => ({ ...p, ...measurePlace(p.name) }))
    if (!cand.length) return []
    const res = placePoints(map, cand, placed.current.rect, placed.current.boxes)
    return cand.filter(p => res.has(p.key)).map(p => ({
      key: p.key, pos: res.get(p.key),
      icon: L.divIcon({ className: 'district-label district-label-place', html: `<div class="dl"><div class="dl-name dl-place">${esc(p.name)}</div></div>`, iconSize: [0, 0] }),
    }))
  }, [sPlaced, glTick, level, lang, z, view, ready])

  // Selected area: no outline lines between areas — a soft blue wash on the chosen district / sub-area instead.
  const selShape = !selected ? null : selected.level === 'district' ? DISTRICTS.find(d => d.name === selected.key)?.latlngs : SUBAREAS.find(a => a.code === selected.key)?.latlngs
  // Selected area: a slightly darker slate line, not the old thick navy — boundaries should stay quiet.
  const outline = selShape && ready ? <Polygon key={`sel-${selected.key}`} positions={selShape} pane="districtPoly" interactive={false} pathOptions={{ color: '#334155', weight: 1.75, opacity: 0.6, fill: false }} /> : null
  const wash = selShape && ready ? <Polygon key={`wash-${selected.key}`} positions={selShape} pane="districtPoly" interactive={false} pathOptions={{ stroke: false, fillColor: '#2563eb', fillOpacity: 0.14 }} /> : null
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
  const sty = () => ({ stroke: false, fillColor: FILL, fillOpacity: FILL_OPACITY }) // no lines between areas
  if (level === 'district') return (
    <>
      {wash}
      {DISTRICTS.map(d => (
        <Polygon key={d.name} positions={d.latlngs} pane="districtPoly" pathOptions={sty()}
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
      {wash}
      {SUBAREAS.map(a => (
        <Polygon key={a.code} positions={a.latlngs} pane="districtPoly" pathOptions={sty()}
          eventHandlers={{ click: e => { L.DomEvent.stopPropagation(e); onSub(a) } }} />
      ))}
      {sPlaced.map(({ key, pos, icon }) => <Marker key={key + lang} position={pos} icon={icon} pane="districtLabel" interactive={false} keyboard={false} />)}
      {pPlaced.map(({ key, pos, icon }) => <Marker key={key + lang} position={pos} icon={icon} pane="districtLabel" interactive={false} keyboard={false} />)}
    </>
  )
}
