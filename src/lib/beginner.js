/** Beginner view helpers. Nothing here recomputes yields: it reads the scraper's gross/net and runs the same
 *  cash-flow maths as the detail page's "Instalment vs rent" card (lib/mortgage.cashVsRent).
 *
 *  Project confidence (可信度), from sample size only:
 *    high — ≥ 8 rent ads AND ≥ 15 transactions, rent from this project's own ads
 *    mid  — ≥ 4 rent ads AND ≥ 5 transactions, rent from this project's own ads
 *    low  — anything less, or rent estimated from other houses in the area (landed area comps)
 *
 *  Region confidence: from the projects with a yield in the area —
 *    high — ≥ 30 such projects and ≥ 60% of them are high/mid
 *    mid  — ≥ 10 such projects
 *    low  — fewer than 10
 */
import { cashVsRent } from './mortgage.js'

export function trustOf(p) {
  const nRent = (p.rent_estimate ? p.rent_estimate.n : p.ask_rent?.count) ?? 0
  const nTx = p.tx?.count || 0
  const estimated = !!p.rent_estimate || p.rent_method === 'area_comps'
  const level = estimated ? 'low' : nRent >= 8 && nTx >= 15 ? 'high' : nRent >= 4 && nTx >= 5 ? 'mid' : 'low'
  return { level, nRent, nTx, estimated }
}

/** Value / rent / maintenance the yield is computed on (net_costs.ref_*): the detail page's default unit. */
export function yieldBasis(p) {
  const c = p.net_costs
  return {
    price: c?.ref_value || p.price,
    rentMo: c?.ref_rent || p.rent,
    maintMo: c ? (c.maint_psf || 0) * (c.ref_size || 0) : (p.maint || 0),
    fixedRmYr: c?.fixed_rm_yr,
  }
}

export function cashOf(p, loan, basis = yieldBasis(p)) {
  if (p.excluded || p.gross == null) return null
  const { price, rentMo, maintMo, fixedRmYr } = basis
  return cashVsRent({ price, rentMo, maintMo, ltv: loan.ltv, rate: loan.rate, years: loan.years, ...(fixedRmYr != null ? { fixedRmYr } : {}) })
}

/** Area summary at the visitor's loan. Projects without a yield are not counted in any %; n says how many were. */
export function areaStats(projects, loan) {
  const withY = projects.filter(p => p.gross != null && !p.excluded)
  const n = withY.length
  if (!n) return { total: projects.length, n: 0 }
  let earn = 0, ge5 = 0, sum = 0, trusted = 0
  for (const p of withY) {
    const v = cashOf(p, loan)
    if (v && v.cash >= 0) earn++
    if (p.gross >= 5) ge5++
    sum += p.gross
    if (trustOf(p).level !== 'low') trusted++
  }
  const trustShare = trusted / n
  const level = n >= 30 && trustShare >= 0.6 ? 'high' : n >= 10 ? 'mid' : 'low'
  return { total: projects.length, n, earnShare: earn / n, ge5Share: ge5 / n, avg: sum / n, trustShare, level }
}

export const TRUST = {
  high: { zh: '可信度高', en: 'High confidence', dot: '#16a34a' },
  mid: { zh: '可信度中', en: 'Medium confidence', dot: '#f59e0b' },
  low: { zh: '可信度低', en: 'Low confidence', dot: '#94a3b8' },
}
