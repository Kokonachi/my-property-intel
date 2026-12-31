import { HOUSE_PATH } from '../lib/pinMark.js'

/** Legend / label glyph for landed homes (same shape as the map pin). */
export default function HouseGlyph({ color = '#475569', size = 11, className = '' }) {
  return (
    <svg viewBox="0 0 12 12" width={size} height={size} className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <path d={HOUSE_PATH} fill={color} />
    </svg>
  )
}
