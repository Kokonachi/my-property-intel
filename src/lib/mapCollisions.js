/**
 * Label collision handling for the explore map and the yield map.
 *
 * Greedy placement by priority:
 *   1. new-launch pins are fixed and always win;
 *   2. labelled pills / clusters: higher data confidence first, then clusters with more projects,
 *      then higher yield, then id (stable).
 * A labelled marker keeps its pill only if the pill is fully inside the map (left/right) and does not
 * cover an already kept pill, any no-data dot, or a launch pin. Otherwise it collapses to a small dot
 * at its own location (it becomes a pill again when zooming in separates them). A collapsed dot that
 * would itself cover a kept pill, a launch pin or another dot is hidden.
 * Markers whose own map location is outside the visible map are hidden (no cut-off slivers).
 */
const PAD = 1

function overlaps(a, b) {
  return a.l < b.r + PAD && a.r > b.l - PAD && a.t < b.b + PAD && a.b > b.t - PAD
}

const clearProp = (d, prop, key) => {
  if (d.dataset[key]) { d.style[prop] = ''; delete d.dataset[key] }
}

/**
 * @param map Leaflet map
 * @param opts.priority (item) => number, higher wins. item = { pid, cluster, n, text }
 */
export function resolveMapCollisions(map, { priority } = {}) {
  const wrap = map.getContainer()
  if (!wrap) return
  const W = wrap.clientWidth, H = wrap.clientHeight
  const wr = wrap.getBoundingClientRect()
  const items = []
  for (const icon of wrap.querySelectorAll('.leaflet-marker-icon')) {
    const cluster = icon.classList.contains('yield-cluster')
    const pill = icon.classList.contains('ab-pill')
    if (!cluster && !pill) continue
    const inner = icon.firstElementChild
    if (!inner) continue
    icon.classList.remove('collide-dot')
    clearProp(icon, 'visibility', 'colHide')
    clearProp(inner, 'visibility', 'colHide')
    const ir = icon.getBoundingClientRect()
    const ax = cluster ? (ir.left + ir.right) / 2 - wr.left : ir.left - wr.left
    const ay = cluster ? ir.bottom + 6 - wr.top : ir.top - wr.top
    const text = inner.innerText.trim()
    const labelled = cluster ? true : text !== ''
    const pidEl = inner.matches('[data-pid]') ? inner : inner.querySelector('[data-pid]')
    const nEl = inner.matches('[data-n]') ? inner : inner.querySelector('[data-n]')
    const cEl = inner.matches('[data-cluster]') ? inner : inner.querySelector('[data-cluster]')
    items.push({
      icon, inner, cluster, labelled, ax, ay,
      pid: pidEl?.dataset.pid || '',
      n: cluster ? Number(cEl?.dataset.cluster || 1) : Number(nEl?.dataset.n || 1),
      text,
      off: ax < 0 || ax > W || ay < 0 || ay > H,
    })
  }
  const rectOf = el => { const r = el.getBoundingClientRect(); return { l: r.left - wr.left, r: r.right - wr.left, t: r.top - wr.top, b: r.bottom - wr.top } }
  const hide = it => {
    // hide the element that carries the visible shape; visibility inherits, but keep the icon clickable state irrelevant
    it.icon.style.visibility = 'hidden'
    it.icon.dataset.colHide = '1'
    it.hidden = true
  }
  for (const it of items) if (it.off) hide(it)

  // Floating controls over the map (top search/toggle row, legend, layers button, bottom sheet, launch panel...)
  // are obstacles: a label whose box overlaps one collapses to a dot; a dot that would sit under one is hidden.
  const obstacles = []
  const addObstacle = el => {
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden') return
    const kids = [...el.children]
    const spacer = k => !k.textContent.trim() && !k.children.length
    // data-map-band: the whole row (including gaps between buttons) is one obstacle
    if (!el.hasAttribute('data-map-band') && (el.classList.contains('pointer-events-none') || kids.some(spacer))) {
      for (const k of kids) if (!spacer(k)) addObstacle(k)
      return
    }
    const r = el.getBoundingClientRect()
    if (r.width < 1 || r.height < 1) return
    const o = { l: r.left - wr.left, r: r.right - wr.left, t: r.top - wr.top, b: r.bottom - wr.top }
    if (o.r < 0 || o.l > W || o.b < 0 || o.t > H) return
    obstacles.push(o)
  }
  for (const el of document.querySelectorAll('[data-map-obstacle]')) addObstacle(el)
  const under = r => obstacles.some(o => overlaps(r, o))

  const pins = [...wrap.querySelectorAll('.leaflet-marker-icon.nl-pin')]
    .filter(e => getComputedStyle(e).visibility !== 'hidden')
    .map(e => rectOf(e.firstElementChild || e))

  const visible = items.filter(it => !it.hidden)
  const dots = visible.filter(it => !it.labelled).map(it => ({ it, r: rectOf(it.inner) }))
  const labelled = visible.filter(it => it.labelled)
  for (const it of labelled) {
    it.r = rectOf(it.inner)
    it.prio = priority ? priority(it) : 0
  }
  labelled.sort((a, b) => b.prio - a.prio || (a.pid < b.pid ? -1 : a.pid > b.pid ? 1 : 0))

  const kept = [] // rects of kept pills and kept collapsed dots
  const collapsed = []
  for (const it of labelled) {
    const r = it.r
    const clipped = r.l < 0 || r.r > W || r.t < 0 || r.b > H
    const hit = clipped
      || under(r)
      || pins.some(p => overlaps(r, p))
      || kept.some(k => overlaps(r, k))
    if (!hit) { kept.push(r); it.kept = true; continue }
    collapsed.push(it)
  }
  // collapse losers to a dot at their own location
  for (const it of collapsed) it.icon.classList.add('collide-dot')
  const dotRects = dots.map(d => d)
  for (const it of collapsed) {
    const r = rectOf(it.inner)
    const bad = r.l < 0 || r.r > W || r.t < 0 || r.b > H
      || under(r)
      || pins.some(p => overlaps(r, p))
      || kept.some(k => overlaps(r, k))
      || dotRects.some(d => !d.gone && overlaps(r, d.r))
    if (bad) { it.icon.classList.remove('collide-dot'); hide(it); continue }
    kept.push(r)
    dotRects.push({ it, r })
  }
  // remember the class list we leave behind, so a later React class rewrite can be detected
  for (const it of items) it.icon.dataset.colSig = it.icon.className
  // no-data dots that sit on a kept pill (or launch pin) are hidden so they don't cover a number
  const keptPills = labelled.filter(it => it.kept).map(it => it.r)
  for (const d of dots) {
    if (under(d.r) || pins.some(p => overlaps(d.r, p)) || keptPills.some(k => overlaps(d.r, k))) hide(d.it)
  }
}

/**
 * Re-run collisions when a floating control moves or resizes (e.g. the bottom sheet changing height or
 * being dragged, the layers panel opening, the launch panel opening). Event-driven, no polling.
 */
export function watchMapObstacles(run) {
  const els = [...document.querySelectorAll('[data-map-obstacle]')]
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(run) : null
  const mo = new MutationObserver(run)
  for (const el of els) {
    ro?.observe(el)
    mo.observe(el, { attributes: true, attributeFilter: ['style', 'class', 'hidden', 'data-snap'] })
    el.addEventListener('transitionend', run)
  }
  const onDrag = () => run()
  document.addEventListener('pointermove', onDrag, { passive: true })
  return () => {
    ro?.disconnect(); mo.disconnect()
    for (const el of els) el.removeEventListener('transitionend', run)
    document.removeEventListener('pointermove', onDrag)
  }
}
