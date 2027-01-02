// Map pin glyph: landed homes get a small house, high-rise keeps the round dot. Same colour = same yield band.
const HOUSE_PATH = 'M1.2 6.2 6 1.6l4.8 4.6V11H1.2z'

export const houseSvg = (fill, stroke = 'none') =>
  `<svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="${HOUSE_PATH}" fill="${fill}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round"/></svg>`

export const isLanded = p => p?.type === 'Landed'

/** <i> mark inside a yield pill. */
export function pinMark(p, color) {
  return isLanded(p) ? `<i class="hm">${houseSvg(color)}</i>` : `<i style="background:${color}"></i>`
}

/** <i> mark of a no-yield pin (hollow dot / hollow house). */
export function nodataMark(p) {
  return isLanded(p) ? `<i class="hm">${houseSvg('#fff', '#64748b')}</i>` : '<i></i>'
}

export { HOUSE_PATH }

/** Inner HTML of a price tag on the map (Simple mode). One neutral colour: a price is not good or bad by itself. */
export function priceTag(p, text) {
  return `<div data-pid="${p.id}" style="--c:#334155">${isLanded(p) ? `<i class="hm">${houseSvg('#fff')}</i>` : ''}${text}</div>`
}
