// Place one name label inside each area polygon, in the part of it that is actually visible on screen
// (below the top bar, above the bottom sheet). Used at the district and sub-area map levels.

// Sutherland–Hodgman: clip a ring ([{x,y}]) to an axis-aligned rect.
function clipRect(ring, r) {
  const edges = [
    [p => p.x >= r.l, (a, b) => ({ x: r.l, y: a.y + (b.y - a.y) * (r.l - a.x) / (b.x - a.x) })],
    [p => p.x <= r.r, (a, b) => ({ x: r.r, y: a.y + (b.y - a.y) * (r.r - a.x) / (b.x - a.x) })],
    [p => p.y >= r.t, (a, b) => ({ x: a.x + (b.x - a.x) * (r.t - a.y) / (b.y - a.y), y: r.t })],
    [p => p.y <= r.b, (a, b) => ({ x: a.x + (b.x - a.x) * (r.b - a.y) / (b.y - a.y), y: r.b })],
  ]
  let out = ring
  for (const [inside, cross] of edges) {
    if (!out.length) break
    const inp = out; out = []
    for (let i = 0; i < inp.length; i++) {
      const cur = inp[i], prev = inp[(i + inp.length - 1) % inp.length]
      const ci = inside(cur), pi = inside(prev)
      if (ci) { if (!pi) out.push(cross(prev, cur)); out.push(cur) }
      else if (pi) out.push(cross(prev, cur))
    }
  }
  return out
}

function ringArea(r) { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j].x * r[i].y - r[i].x * r[j].y); return Math.abs(a / 2) }

function inRing(p, r) {
  let c = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j]
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c
  }
  return c
}
function distSeg(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}
function distEdge(p, rings) {
  let d = Infinity
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) d = Math.min(d, distSeg(p, r[j], r[i]))
  return d
}

// Pole of inaccessibility (approx.): grid search + local refinement for the interior point farthest from any edge.
function pole(rings) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  rings.forEach(r => r.forEach(p => { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y) }))
  const inside = p => rings.some(r => inRing(p, r)) // holes are not expected in these datasets
  let best = null
  const N = 28
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const p = { x: x0 + (x1 - x0) * i / N, y: y0 + (y1 - y0) * j / N }
    if (!inside(p)) continue
    const d = distEdge(p, rings)
    if (!best || d > best.d) best = { ...p, d }
  }
  if (!best) return null
  let step = Math.max(x1 - x0, y1 - y0) / N
  for (let k = 0; k < 6; k++) {
    step /= 2
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const p = { x: best.x + dx * step, y: best.y + dy * step }
      if (!inside(p)) continue
      const d = distEdge(p, rings)
      if (d > best.d) best = { ...p, d }
    }
  }
  return best
}

const overlap = (a, b, gap = 2) => !(a.x1 + gap <= b.x0 || b.x1 + gap <= a.x0 || a.y1 + gap <= b.y0 || b.y1 + gap <= a.y0)
const boxAt = (p, w, h) => ({ x0: p.x - w / 2, y0: p.y - h / 2, x1: p.x + w / 2, y1: p.y + h / 2 })
const inRect = (b, r) => b.x0 >= r.l && b.x1 <= r.r && b.y0 >= r.t && b.y1 <= r.b

/**
 * areas: [{ key, latlngs: [poly[ring[[lat,lng]]]], variants: [{ lines:[..], w, h }] }]  (variants ordered best → smallest)
 * rect: visible screen rect {l,t,r,b} in container px.
 * Returns Map key → { latlng, variant } for every area whose visible part is big enough to read.
 */
export function placeLabels(map, areas, rect, minVisiblePx = 900) {
  const out = new Map()
  const prep = []
  for (const a of areas) {
    const parts = []
    for (const poly of a.latlngs) {
      const outer = poly[0].map(([lat, lng]) => map.latLngToContainerPoint([lat, lng]))
      const clipped = clipRect(outer, rect)
      if (clipped.length >= 3) parts.push({ ring: clipped, area: ringArea(clipped) })
    }
    if (!parts.length) continue
    parts.sort((p, q) => q.area - p.area)
    const vis = parts.reduce((s, p) => s + p.area, 0)
    if (vis < minVisiblePx) continue
    // candidate points: pole of the biggest visible part(s), plus a grid of interior points ranked by clearance
    const cands = []
    for (const part of parts.slice(0, 3)) {
      const p = pole([part.ring])
      if (p) cands.push(p)
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
      part.ring.forEach(q => { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y) })
      for (let i = 1; i < 14; i++) for (let j = 1; j < 14; j++) {
        const q = { x: x0 + (x1 - x0) * i / 14, y: y0 + (y1 - y0) * j / 14 }
        if (inRing(q, part.ring)) cands.push({ ...q, d: distEdge(q, [part.ring]) })
      }
    }
    cands.sort((p, q) => q.d - p.d)
    // fallback anchors for small areas whose name is wider than the area: points along the pole's row / column,
    // which may spill a little over a neighbour (only used after every inside placement failed)
    const spill = []
    const pole0 = cands[0]
    if (pole0) for (const off of [0, 10, -10, 20, -20, 30, -30]) {
      spill.push({ x: pole0.x + off, y: pole0.y })
      spill.push({ x: pole0.x, y: pole0.y + off })
    }
    prep.push({ a, cands, spill, vis })
  }
  // Small areas first: they have the fewest places to put a name; big areas can shift their label elsewhere.
  prep.sort((p, q) => p.vis - q.vis)
  const placed = []
  for (const { a, cands, spill } of prep) {
    let done = null
    outer:
    for (let vi = 0; vi < a.variants.length; vi++) {
      const v = a.variants[vi]
      // prefer fully inside its own polygon, then inside the visible rect but overlapping other areas a bit
      for (const strict of [true, false]) {
        for (const c of cands) {
          const b = boxAt(c, v.w, v.h)
          if (!inRect(b, rect)) continue
          if (strict && c.d < v.h / 2) continue
          if (placed.some(p => overlap(p, b))) continue
          done = { c, vi, b }
          break outer
        }
      }
    }
    if (!done) {
      // Small area, long name: let the name spill a little past the boundary, centred on the area, if it hits no other label.
      outer2:
      for (let vi = a.variants.length - 1; vi >= 0; vi--) {
        const v = a.variants[vi]
        for (const c of spill) {
          const b = boxAt(c, v.w, v.h)
          if (!inRect(b, rect)) continue
          if (placed.some(p => overlap(p, b))) continue
          done = { c, vi, b }
          break outer2
        }
      }
    }
    if (!done) continue
    placed.push(done.b)
    out.set(a.key, { latlng: map.containerPointToLatLng([done.c.x, done.c.y]), variant: done.vi })
  }
  out.boxes = placed
  return out
}

/**
 * Second-priority labels (basemap place names): a point each, placed only where they fit inside `rect` and hit
 * nothing already placed (`taken` = boxes from placeLabels). items: [{ key, latlng:[lat,lng], w, h }] best first.
 * Returns the keys that were placed, as Map key → latlng.
 */
export function placePoints(map, items, rect, taken = []) {
  const placed = [...taken]
  const out = new Map()
  for (const it of items) {
    const p = map.latLngToContainerPoint(it.latlng)
    const b = boxAt(p, it.w, it.h)
    if (!inRect(b, rect)) continue
    if (placed.some(q => overlap(q, b, 4))) continue
    placed.push(b)
    out.set(it.key, it.latlng)
  }
  return out
}
