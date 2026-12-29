import { useEffect } from 'react'
import { useMap } from 'react-leaflet'
import L from '../lib/leaflet-globals.js'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import '@maplibre/maplibre-gl-leaflet'

export const OFM_ATTR = '&copy; <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
export const ESRI_GRAY_ATTR = 'Tiles &copy; Esri — Esri, HERE, Garmin, &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors, and the GIS user community'
export const ESRI_ATTR = 'Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community'

// kind: 'map' (OpenFreeMap Positron vector, via MapLibre GL) | 'sat' (Esri World Imagery + place labels)

// Hide the mid-zoom "Kuala Lumpur" typeset so the KLCC cluster does not cover "pur".
// Other city labels (Petaling Jaya, Subang Jaya, Ampang) stay. We draw our own haloed label.
function hideKualaLumpurLabel(glMap) {
  if (!glMap || glMap.__klLabelHidden) return
  const notKl = ['!=', ['downcase', ['to-string', ['coalesce', ['get', 'name_en'], ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']]]], 'kuala lumpur']
  try {
    if (glMap.getLayer('label_city')) {
      glMap.setFilter('label_city', ['all', ['==', ['get', 'class'], 'city'], ['!=', ['get', 'capital'], 2], notKl])
    }
    if (glMap.getLayer('label_city_capital')) {
      glMap.setFilter('label_city_capital', ['all', ['==', ['get', 'class'], 'city'], ['==', ['get', 'capital'], 2], notKl])
    }
    glMap.__klLabelHidden = true
  } catch (e) { /* style may still be swapping */ }
}

// Hide highway number shields (the "2" next to Aviera is Federal Route 2).
// Optional, used on the new-launch home map so a shield is not read as a UI badge.
function hideRoadShields(glMap) {
  if (!glMap || glMap.__shieldsHidden) return
  try {
    const layers = glMap.getStyle?.()?.layers || []
    for (const layer of layers) {
      const id = layer.id || ''
      const src = layer['source-layer'] || ''
      if (/shield/i.test(id) || /shield/i.test(src)) {
        glMap.setLayoutProperty(id, 'visibility', 'none')
      }
    }
    glMap.__shieldsHidden = true
  } catch (e) { /* style may still be swapping */ }
}

// MapLibre needs WebGL. Some phones, locked-down office PCs and in-app browsers have none, and MapLibre then
// throws inside Leaflet, which used to unmount the whole page (blank screen). Check once and fall back to raster.
let webglOk = null
export function hasWebGL() {
  if (webglOk != null) return webglOk
  try {
    const c = document.createElement('canvas')
    const gl = c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl')
    webglOk = !!gl
    gl?.getExtension?.('WEBGL_lose_context')?.loseContext?.()
  } catch { webglOk = false }
  return webglOk
}

function rasterPositron() {
  return L.layerGroup([
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, maxNativeZoom: 16, className: 'basemap-raster' }),
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, maxNativeZoom: 16, className: 'basemap-raster-labels' }),
  ])
}

export default function Basemap({ kind = 'map', hideShields = false }) {

  const map = useMap()
  useEffect(() => {
    const layers = []
    let attr = kind === 'sat' ? ESRI_ATTR : OFM_ATTR
    if (kind !== 'sat' && !hasWebGL()) {
      layers.push(rasterPositron())
      attr = ESRI_GRAY_ATTR
    } else if (kind === 'sat') {
      layers.push(L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, className: 'basemap-sat' }))
      layers.push(L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, className: 'basemap-sat-labels' }))
    } else {
      const gl = L.maplibreGL({ style: 'https://tiles.openfreemap.org/styles/positron', interactive: false })
      layers.push(gl)
      const hook = () => {
        const glMap = gl.getMaplibreMap?.() || gl._maplibre || gl._glMap
        if (!glMap) return false
        const apply = () => {
          hideKualaLumpurLabel(glMap)
          if (hideShields) hideRoadShields(glMap)
        }
        if (glMap.isStyleLoaded?.()) apply()
        else glMap.once?.('load', apply)
        return true
      }
      if (!hook()) {
        const t1 = setTimeout(hook, 400)
        const t2 = setTimeout(hook, 1200)
        // cleared in the effect cleanup via layers removal; timers are short
        gl._klTimers = [t1, t2]
      }
    }
    layers.forEach((l, i) => {
      try { l.addTo(map) } catch (e) {
        // WebGL failed after all (context lost, driver blocklist): swap in the raster basemap.
        webglOk = false
        try { map.removeLayer(l) } catch { /* half-built layer */ }
        const r = rasterPositron(); layers[i] = r; r.addTo(map); attr = ESRI_GRAY_ATTR
      }
    })
    // The MapLibre plugin injects the style's own attribution and never removes it; own the list ourselves.
    const ac = map.attributionControl
    const reset = () => { if (ac) { ac._attributions = {}; ac.addAttribution(attr) } }
    reset()
    const t = setTimeout(reset, 1500)
    return () => { clearTimeout(t); layers.forEach(l => { (l._klTimers || []).forEach(clearTimeout); try { map.removeLayer(l) } catch { /* ignore */ } }); if (ac) { ac._attributions = {}; ac._update() } }
  }, [kind, map, hideShields])
  return null
}
