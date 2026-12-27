import { useRef } from 'react'
import { useLang } from '../lib/i18n.jsx'

/** One floor per loan year, twelve windows per floor. Lit windows = share of that year's payments that repays principal. */
export const WINDOWS = 12
export const TOWER = { W: 176, H: 372, floorH: 9, x: 34, w: 124, ground: 371, lobby: 16 }
const { W, H, floorH, x, w, ground, lobby } = TOWER
const winW = (w - 10) / WINDOWS
const FLOORS = 35

export const floorTop = year => ground - lobby - year * floorH
export const litCount = share => Math.round(share * WINDOWS)

/** KL skyline silhouette, drawn once and shared by the page. */
export function Skyline({ className = '' }) {
  return (
    <svg viewBox="0 0 800 260" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden="true">
      <g fill="#182842">
        <path d="M0 260v-70h34v-22h40v40h26v-66h38v48h30v-20h44v90z" />
        <path d="M690 260v-92h32v26h26v-54h30v36h22v84z" />
        <path d="M520 260v-74h36v-30h34v52h30v-26h40v78z" />
      </g>
      <g fill="#1c2d49">
        {/* Twin towers with the bridge */}
        <path d="M232 260V122l5-8V92l5-8V68l5-9 2-27 2 27 5 9v16l5 8v22l5 8v138z" />
        <path d="M284 260V122l5-8V92l5-8V68l5-9 2-27 2 27 5 9v16l5 8v22l5 8v138z" />
        <path d="M264 150h22v5h-22z" />
        {/* Telecom tower */}
        <path d="M400 260l4-138h-8l-5-9h7l-3-10 6-7 2-42 2 42 6 7-3 10h7l-5 9h-8l4 138z" />
        {/* Tall spire */}
        <path d="M606 260l5-128 9-42 13-26 5-52 3 52 12 34 7 34 5 128z" />
      </g>
    </svg>
  )
}

export default function LoanTower({ schedule, years, year, onYear, className = '' }) {
  const { t } = useLang()
  const ref = useRef(null)
  const paidYears = schedule.rows.length
  const pick = e => {
    const box = ref.current.getBoundingClientRect()
    const y = (e.clientY - box.top) / box.height * H
    onYear(Math.min(years, Math.max(1, Math.ceil((ground - lobby - y) / floorH))))
  }
  const onKey = e => {
    const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 }[e.key]
    const to = e.key === 'Home' ? 1 : e.key === 'End' ? years : step ? year + step : null
    if (to == null) return
    e.preventDefault()
    onYear(Math.min(years, Math.max(1, to)))
  }
  const row = schedule.rows[year - 1]
  const topY = floorTop(years)
  const selY = floorTop(year)

  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className={`loan-tower ${className}`} data-testid="loan-tower"
      role="slider" tabIndex={0} aria-label={t('选择第几年', 'Choose a loan year')} aria-valuemin={1} aria-valuemax={years} aria-valuenow={year}
      aria-valuetext={row ? t(`第 ${year} 年，${Math.round(row.share * 100)}% 还本金`, `Year ${year}, ${Math.round(row.share * 100)}% goes to principal`) : t(`第 ${year} 年，已还清`, `Year ${year}, already paid off`)}
      onClick={pick} onPointerMove={e => { if (e.pointerType === 'mouse') pick(e) }} onKeyDown={onKey}>
      <rect x="0" y="0" width={W} height={H} fill="transparent" />
      {/* Crown rides on the top floor */}
      <g className="loan-crown" style={{ transform: `translateY(${topY}px)` }}>
        <path d={`M${x + 12} 0v-6h${w - 24}v6z`} fill="#33486b" />
        <path d={`M${x + 40} -6v-6h${w - 80}v6z`} fill="#2a3d5e" />
        <path d={`M${x + w / 2} -12v-14`} stroke="#4b638b" strokeWidth="1.6" />
        <circle cx={x + w / 2} cy="-27" r="1.8" fill="#ff7a59" />
      </g>
      {Array.from({ length: FLOORS }, (_, k) => {
        const yr = k + 1
        const y = floorTop(yr)
        const r = schedule.rows[k]
        const built = yr <= years
        const ghost = built && yr > paidYears
        const lit = r ? litCount(r.share) : 0
        return (
          <g key={yr} className="loan-floor" style={{ opacity: built ? 1 : 0, '--k': k }}>
            {ghost
              ? <rect x={x + 0.75} y={y + 0.75} width={w - 1.5} height={floorH - 1.5} fill="none" stroke="#5fd3a6" strokeWidth=".8" strokeDasharray="3 2.4" />
              : <rect x={x} y={y} width={w} height={floorH + 0.3} fill="#1f3150" />}
            {!ghost && Array.from({ length: WINDOWS }, (_, c) => (
              <rect key={c} x={x + 5 + c * winW + 1} y={y + 1.7} width={winW - 2} height={floorH - 3.6} rx=".5"
                className={c < lit ? 'loan-win-lit' : 'loan-win'} />
            ))}
          </g>
        )
      })}
      <rect x={x - 5} y={ground - lobby} width={w + 10} height={lobby} fill="#33486b" />
      <rect x={x + w / 2 - 13} y={ground - lobby + 4} width="26" height={lobby - 4} fill="#ffd98a" />
      <path d={`M${x + w / 2} ${ground - lobby + 4}v${lobby - 4}`} stroke="#33486b" strokeWidth="1.4" />
      <g className="loan-lens" style={{ transform: `translateY(${selY}px)` }}>
        <path d={`M0 ${floorH / 2}H${x - 3}`} stroke="#fff" strokeWidth="1" />
        <rect x={x - 3} y="-.4" width={w + 6} height={floorH + 0.8} rx="1.5" fill="none" stroke="#fff" strokeWidth="1.5" />
      </g>
    </svg>
  )
}
