import L from '../lib/leaflet-globals.js'
import { createPathComponent } from '@react-leaflet/core'
import 'leaflet.markercluster'
import 'leaflet.markercluster/dist/MarkerCluster.css'
import { yieldBand } from '../data/properties.js'
import { fmtRMk } from '../lib/money.js'

// Price view (Simple mode): the cluster's median price, in one neutral colour.
function priceIcon(ms) {
  const v = ms.map(m => m.options.priceVal).filter(x => x > 0).sort((a, b) => a - b)
  const mid = v.length ? v[v.length >> 1] : null
  const n = ms.length
  return L.divIcon({
    className: 'yield-cluster rf-cluster' + (mid == null ? ' nodata' : ''),
    iconSize: [68, 40], iconAnchor: [34, 46],
    html: `<div style="--c:#334155;width:68px" data-cluster="${n}"><b>${mid == null ? '—' : fmtRMk(mid)}</b><span>${n}</span></div>`,
  })
}

// Cluster bubble coloured by the average yield of its children (Pro mode).
function iconCreate(cluster) {
  const ms = cluster.getAllChildMarkers()
  if (ms[0]?.options.showPrice) return priceIcon(ms)
  const ys = ms.map(m => m.options.yieldVal).filter(v => v != null)
  const avg = ys.length ? ys.reduce((s, v) => s + v, 0) / ys.length : null
  const color = avg == null ? '#64748b' : yieldBand(avg).color
  const n = ms.length
  // Redfin-style tag: the area's average yield big, the number of projects small; pointer at the centroid.
  const w = n < 10 ? 52 : n < 100 ? 58 : 64
  return L.divIcon({
    className: 'yield-cluster rf-cluster' + (avg == null ? ' nodata' : ''),
    iconSize: [w, 40],
    iconAnchor: [w / 2, 46],
    html: `<div style="--c:${color};width:${w}px" data-cluster="${n}">
      <b>${avg == null ? '—' : avg.toFixed(1) + '%'}</b><span>${n}</span></div>`,
  })
}

const ClusterGroup = createPathComponent(({ children: _c, ...props }, ctx) => {
  const instance = L.markerClusterGroup({
    iconCreateFunction: iconCreate,
    showCoverageOnHover: false,
    spiderfyOnMaxZoom: true,
    maxClusterRadius: 48,
    disableClusteringAtZoom: 16,
    ...props,
  })
  return { instance, context: { ...ctx, layerContainer: instance } }
})

export default ClusterGroup
