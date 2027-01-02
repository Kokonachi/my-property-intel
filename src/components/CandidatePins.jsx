import { Marker, useMap } from 'react-leaflet'
import { useEffect, useState } from 'react'
import L from '../lib/leaflet-globals.js'
import { useLang } from '../lib/i18n.jsx'
import { fmtRMk } from '../lib/money.js'
import { hasLoanPrice } from '../lib/launchInfo.js'
import { track } from '../lib/analytics.js'

function icon(p, active, badge) {
  const price = hasLoanPrice(p) ? p.price_min : null
  return L.divIcon({
    className: 'cand-pill' + (active ? ' active' : ''),
    html: `<div data-cid="${p.id}"><b>${badge}</b>${price ? fmtRMk(price) : ''}</div>`,
    iconSize: [0, 0], iconAnchor: [0, 0],
  })
}

const dotIcon = active => L.divIcon({ className: 'cand-dot' + (active ? ' active' : ''), html: '<i></i>', iconSize: [0, 0], iconAnchor: [0, 0] })

/** Below zoom 15: a small violet dot per project, no label (keeps the yield map readable). From zoom 15: price pill. */
export function CandidateMarkers({ items, selectedId, onSelect }) {
  const { lang, t } = useLang()
  const map = useMap()
  const [z, setZ] = useState(() => map.getZoom())
  useEffect(() => { const u = () => setZ(map.getZoom()); map.on('zoomend', u); return () => map.off('zoomend', u) }, [map])
  const badge = lang === 'zh' ? '新' : 'NEW'
  const click = id => ({ click: e => { L.DomEvent.stopPropagation(e); onSelect?.(id); track('result_view', { kind: 'candidate', id }) } })
  if (z < 15) {
    return items.map(p => (
      <Marker key={`d-${p.id}-${selectedId === p.id}`} position={[p.lat, p.lng]} icon={dotIcon(selectedId === p.id)}
        zIndexOffset={selectedId === p.id ? 3900 : 2600} title={p.name} eventHandlers={click(p.id)} />
    ))
  }
  return items.map(p => (
    <Marker key={`${p.id}-${lang}-${selectedId === p.id}`} position={[p.lat, p.lng]} icon={icon(p, selectedId === p.id, badge)}
      zIndexOffset={selectedId === p.id ? 3900 : 2600}
      eventHandlers={{ click: e => { L.DomEvent.stopPropagation(e); onSelect?.(p.id); track('result_view', { kind: 'candidate', id: p.id }) } }} />
  ))
}
