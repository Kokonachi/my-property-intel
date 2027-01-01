// Exact v4 portfolio return formulas using the platform's existing mortgage & entry-cost helpers.
import { REAL, realById } from '../data/real.js'
import { monthlyInstalment, holdingCosts, entryCost } from './mortgage.js'

export const LOAN_RATE = 4.3
export const LOAN_YEARS = 35

export const digits = s => String(s ?? '').replace(/\D/g, '')
export const num = n => Math.round(Math.abs(n)).toLocaleString('en-US')
export const rm = n => 'RM ' + num(n)
export const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + rm(n)
export const returnPct = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(1) + '%'

export const formatInput = s => {
  const d = digits(s).replace(/^0+(?=\d)/, '').slice(0, 9)
  return d ? num(Number(d)) : ''
}
export const parseInput = s => Number(digits(s)) || 0

const LOCAL_PHOTOS = {"real-tropika-paradise":"photos/real-tropika-paradise.webp","real-union-suites":"photos/real-union-suites.webp","real-usj-1-landed":"photos/real-usj-1-landed.webp","real-usj-11-landed":"photos/real-usj-11-landed.webp","real-usj-12-landed":"photos/real-usj-12-landed.webp","real-usj-13-landed":"photos/real-usj-13-landed.webp","real-usj-14-landed":"photos/real-usj-14-landed.webp","real-usj-16-landed":"photos/real-usj-16-landed.webp","real-usj-17-landed":"photos/real-usj-17-landed.webp","real-usj-18-landed":"photos/real-usj-18-landed.webp","real-usj-2-landed":"photos/real-usj-2-landed.webp","real-usj-20-landed":"photos/real-usj-20-landed.webp","real-usj-22-landed":"photos/real-usj-22-landed.webp","real-usj-23-landed":"photos/real-usj-23-landed.webp","real-usj-26-landed":"photos/real-usj-26-landed.webp","real-usj-3-landed":"photos/real-usj-3-landed.webp","real-usj-4-landed":"photos/real-usj-4-landed.webp","real-usj-5-landed":"photos/real-usj-5-landed.webp","real-usj-6-landed":"photos/real-usj-6-landed.webp","real-usj-8-landed":"photos/real-usj-8-landed.webp","real-usj-9-landed":"photos/real-usj-9-landed.webp","real-usj-heights-landed":"photos/real-usj-heights-landed.webp","real-usj-one-avenue":"photos/real-usj-one-avenue.webp","real-usj-one-you-one":"photos/real-usj-one-you-one.webp","real-wisma-infinitum":"photos/real-wisma-infinitum.webp","real-ss19-landed":"photos/real-ss19-landed.webp","real-starville":"photos/real-starville.webp","real-subang-avenue":"photos/real-subang-avenue.webp","real-subang-jaya-apartment":"photos/real-subang-jaya-apartment.webp","real-subang-olives-residence":"photos/real-subang-olives-residence.webp","real-subang-parkhomes":"photos/real-subang-parkhomes.webp","real-subang-perdana-goodyear-court-1":"photos/real-subang-perdana-goodyear-court-1.webp","real-subang-perdana-goodyear-court-10":"photos/real-subang-perdana-goodyear-court-10.webp","real-subang-perdana-goodyear-court-2":"photos/real-subang-perdana-goodyear-court-2.webp","real-subang-perdana-goodyear-court-3":"photos/real-subang-perdana-goodyear-court-3.webp","real-subang-perdana-goodyear-court-6":"photos/real-subang-perdana-goodyear-court-6.webp","real-subang-perdana-goodyear-court-7":"photos/real-subang-perdana-goodyear-court-7.webp","real-subang-perdana-goodyear-court-8":"photos/real-subang-perdana-goodyear-court-8.webp","real-subang-perdana-goodyear-court-9":"photos/real-subang-perdana-goodyear-court-9.webp","real-subang-soho-one-soho":"photos/real-subang-soho-one-soho.webp","real-summer-villa":"photos/real-summer-villa.webp","real-sunway-velocity-two":"photos/real-sunway-velocity-two.webp","real-taman-bukit-angkasa-angkasapuri-flat":"photos/real-taman-bukit-angkasa-angkasapuri-flat.webp","real-taman-bukit-angkasa-taman-angkasapuri-flat":"photos/real-taman-bukit-angkasa-taman-angkasapuri-flat.webp","real-taman-subang-mewah-landed":"photos/real-taman-subang-mewah-landed.webp","real-taman-subang-permai-landed":"photos/real-taman-subang-permai-landed.webp","real-taman-wangsa-baiduri-landed":"photos/real-taman-wangsa-baiduri-landed.webp","real-tanamera-usj-landed":"photos/real-tanamera-usj-landed.webp","real-the-boulevard":"photos/real-the-boulevard.webp","real-the-glades-landed":"photos/real-the-glades-landed.webp","real-the-goodwood-residence":"photos/real-the-goodwood-residence.webp","real-the-grand-subang-ss-13-subang-jaya":"photos/real-the-grand-subang-ss-13-subang-jaya.webp","real-the-manor-kl":"photos/real-the-manor-kl.webp","real-the-park-residences-1":"photos/real-the-park-residences-1.webp","real-the-regina":"photos/real-the-regina.webp","real-trinity-pentamont-mont-kiara":"photos/real-trinity-pentamont-mont-kiara.webp","real-residensi-allevia":"photos/real-residensi-allevia.webp","real-residensi-era-novum":"photos/real-residensi-era-novum.webp","real-residensi-kerinchi":"photos/real-residensi-kerinchi.webp","real-residensi-trx-1-tun-razak-exchange":"photos/real-residensi-trx-1-tun-razak-exchange.webp","real-rhythm-avenue":"photos/real-rhythm-avenue.webp","real-riverdale-usj-one-park":"photos/real-riverdale-usj-one-park.webp","real-saujana-residency":"photos/real-saujana-residency.webp","real-seni-mont-kiara":"photos/real-seni-mont-kiara.webp","real-seri-kayan":"photos/real-seri-kayan.webp","real-seri-tanjung":"photos/real-seri-tanjung.webp","real-sime-uep-industrial-park-landed":"photos/real-sime-uep-industrial-park-landed.webp","real-sjcc-lot-15-ss-16-subang-jaya":"photos/real-sjcc-lot-15-ss-16-subang-jaya.webp","real-southlink":"photos/real-southlink.webp","real-southview-residence":"photos/real-southview-residence.webp","real-spring-summer-villa":"photos/real-spring-summer-villa.webp","real-sri-bayu":"photos/real-sri-bayu.webp","real-sri-mutiara-putra-height":"photos/real-sri-mutiara-putra-height.webp","real-sri-nipah":"photos/real-sri-nipah.webp","real-sri-penaga":"photos/real-sri-penaga.webp","real-ss12-landed":"photos/real-ss12-landed.webp","real-ss13-flats":"photos/real-ss13-flats.webp","real-ss14-landed":"photos/real-ss14-landed.webp","real-ss15-landed":"photos/real-ss15-landed.webp","real-ss16":"photos/real-ss16.webp","real-ss17-landed":"photos/real-ss17-landed.webp","real-ss18-landed":"photos/real-ss18-landed.webp","real-kuala-lumpur-gateway-menara-suezcap":"photos/real-kuala-lumpur-gateway-menara-suezcap.webp","real-kuala-lumpur-gateway":"photos/real-kuala-lumpur-gateway.webp","real-lafite-apartment":"photos/real-lafite-apartment.webp","real-laman-baiduri-subang-jaya":"photos/real-laman-baiduri-subang-jaya.webp","real-laurel-residence":"photos/real-laurel-residence.webp","real-main-place-residence":"photos/real-main-place-residence.webp","real-menara-geno":"photos/real-menara-geno.webp","real-meranti":"photos/real-meranti.webp","real-mont-kiara-palma":"photos/real-mont-kiara-palma.webp","real-my-place":"photos/real-my-place.webp","real-oxley-towers":"photos/real-oxley-towers.webp","real-paloma-service-residence":"photos/real-paloma-service-residence.webp","real-pandora-service-residence":"photos/real-pandora-service-residence.webp","real-pangsapuri-seri-kayan-pinggiran-usj":"photos/real-pangsapuri-seri-kayan-pinggiran-usj.webp","real-pangsapuri-servis-conlay":"photos/real-pangsapuri-servis-conlay.webp","real-pantai-panorama":"photos/real-pantai-panorama.webp","real-pavilion-hilltop":"photos/real-pavilion-hilltop.webp","real-permai-usj-1-coral-court":"photos/real-permai-usj-1-coral-court.webp","real-pinggiran-usj-landed":"photos/real-pinggiran-usj-landed.webp","real-pkns-17-kampung-kerinchi":"photos/real-pkns-17-kampung-kerinchi.webp","real-platinum-suites-the-face-suites":"photos/real-platinum-suites-the-face-suites.webp","real-putra-heights-landed":"photos/real-putra-heights-landed.webp","real-putra-residence":"photos/real-putra-residence.webp","real-quill-residence":"photos/real-quill-residence.webp","real-residensi-22-mont-kiara":"photos/real-residensi-22-mont-kiara.webp","real-residensi-38-bangsar":"photos/real-residensi-38-bangsar.webp","real-residensi-agile-delima":"photos/real-residensi-agile-delima.webp","real-arcoris-residences":"photos/real-arcoris-residences.webp","real-armani-soho":"photos/real-armani-soho.webp","real-bangsar-permai":"photos/real-bangsar-permai.webp","real-camellia-serviced-suites":"photos/real-camellia-serviced-suites.webp","real-casa-subang":"photos/real-casa-subang.webp","real-casa-tiara":"photos/real-casa-tiara.webp","real-d-seven-lagoon-perdana":"photos/real-d-seven-lagoon-perdana.webp","real-damen-usj-service-apartment":"photos/real-damen-usj-service-apartment.webp","real-dorsett-waterfront-subang":"photos/real-dorsett-waterfront-subang.webp","real-e-tiara":"photos/real-e-tiara.webp","real-edumetro-empira-remix-2-subang-jaya":"photos/real-edumetro-empira-remix-2-subang-jaya.webp","real-empire-subang":"photos/real-empire-subang.webp","real-fairville":"photos/real-fairville.webp","real-first-subang-ss-15-courtyard":"photos/real-first-subang-ss-15-courtyard.webp","real-goodyear-court-4-fasa-3":"photos/real-goodyear-court-4-fasa-3.webp","real-grand-subang-jaya-ss15":"photos/real-grand-subang-jaya-ss15.webp","real-harmoni-1":"photos/real-harmoni-1.webp","real-impian-meridian":"photos/real-impian-meridian.webp","real-indera-subang":"photos/real-indera-subang.webp","real-isola":"photos/real-isola.webp","real-jamnah-view":"photos/real-jamnah-view.webp","real-jati-1":"photos/real-jati-1.webp","real-jati-2":"photos/real-jati-2.webp","real-kenwingston-usj-1":"photos/real-kenwingston-usj-1.webp","real-keranji":"photos/real-keranji.webp","real-kiara-163":"photos/real-kiara-163.webp","real-kl-eco-city":"photos/real-kl-eco-city.webp","real-kl-gateway":"photos/real-kl-gateway.webp","real-10-stonor":"photos/real-10-stonor.webp","real-11-mont-kiara-mk11":"photos/real-11-mont-kiara-mk11.webp","real-28-mont-kiara":"photos/real-28-mont-kiara.webp","real-angsana":"photos/real-angsana.webp","real-arcadia":"photos/real-arcadia.webp"}
export const photoOf = p =>
  p?.photo?.src ||
  (p?.id && LOCAL_PHOTOS[p.id]) ||
  (p?.id === 'real-taman-bukit-angkasa'
    ? 'photos/real-taman-bukit-angkasa-angkasapuri-flat.webp'
    : null)

export const photoSrc = p => {
  const rel = photoOf(p)
  if (!rel) return ''
  return /^https?:\/\//.test(rel) ? rel : import.meta.env.BASE_URL + rel
}

export function refRentOf(p) {
  return Math.round(p?.net_costs?.ref_rent ?? p?.rent ?? 0)
}

export function refSizeOf(p) {
  return Math.round(p?.size ?? p?.net_costs?.ref_size ?? 700)
}

export function sizeChoicesOf(p) {
  const base = refSizeOf(p)
  if (p?.id === 'real-laurel-residence') return [495, 549, 590]
  const set = new Set([base])
  const samples = (p?.ask_rent?.samples || []).map(s => Math.round(Number(s.size || 0))).filter(n => n >= 250 && n <= 10000)
  for (const s of samples) {
    if (set.size >= 3) break
    if ([...set].every(v => Math.abs(v - s) >= 40)) set.add(s)
  }
  if (set.size < 3) set.add(Math.round(base * 1.15 / 10) * 10)
  if (set.size < 3) set.add(Math.round(base * 1.3 / 10) * 10)
  return [...set].sort((a, b) => a - b).slice(0, 3)
}

// Monthly maintenance + sinking fund estimate, used until the owner enters their own bill.
export function refMaintOf(p, sqft) {
  return (p?.net_costs?.maint_psf ?? 0.35) * sqft
}

// Compute a single holding using the exact approved v4 formula:
// 总投入 = 首付 + 印花税与律师费 (entryCost)
// 账面增值 = 平台参考估值 - 买入价
// 月净赚 = 月租 - 月供(4.3%, 35年) - 持有费用(管理费/空置/门牌税等)
// 总收益 = 月净赚 × 12 + 账面增值
// 总回报 = 总收益 / 总投入
export function computeHolding(h) {
  const p = realById(h.projectId)
  if (!p) return null
  const buy = Number(h.buyPrice) || 0
  const ltv = Number(h.ltv ?? 90)
  const sqft = Number(h.sqft) || refSizeOf(p)
  const refRent = refRentOf(p)
  const rent = h.rent != null && h.rent !== '' ? Number(h.rent) : refRent
  const loan = buy * ltv / 100
  const inst = monthlyInstalment(loan, LOAN_RATE, LOAN_YEARS) || 0
  const maint = h.maint != null && h.maint !== '' ? Number(h.maint) : refMaintOf(p, sqft)
  const hold = holdingCosts({ rentMo: rent, maintMo: maint }).total
  const out = Math.round(inst + hold)
  const net = rent - out
  const value = Math.round(p.price || buy)
  const down = Math.round(buy * (100 - ltv) / 100)
  const entry = entryCost({ price: buy, down, size: sqft })
  const purchaseFees = Math.round(entry.fees)
  const cash = Math.max(down + purchaseFees, 1)
  const gain = value - buy
  const profit = net * 12 + gain
  const ret = (profit / cash) * 100
  return {
    ...h,
    p,
    buy,
    ltv,
    sqft,
    rent,
    maintMo: maint,
    usingRefMaint: h.maint == null || h.maint === '',
    usingRefRent: h.rent == null || h.rent === '',
    inst,
    hold,
    out,
    net,
    value,
    down,
    purchaseFees,
    cash,
    gain,
    profit,
    ret,
  }
}

export function summarizePortfolio(computedList) {
  const sum = k => computedList.reduce((s, u) => s + u[k], 0)
  const cash = sum('cash')
  const value = sum('value')
  const net = sum('net')
  const gain = sum('gain')
  const buy = sum('buy')
  const profit = net * 12 + gain
  const ret = cash > 0 ? (profit / cash) * 100 : 0
  return { cash, value, net, gain, buy, profit, ret }
}

// Trackable projects from platform data (those with a valid reference price & rent).
const FEATURED_IDS = [
  'real-laurel-residence',
  'real-southlink',
  'real-kl-gateway',
  'real-camellia-serviced-suites',
  'real-pantai-panorama',
  'real-residensi-kerinchi',
]

export const TRACKABLE_PROJECTS = (() => {
  const valid = REAL.filter(p => !p.excluded && p.price > 0)
  const featIdx = id => {
    const i = FEATURED_IDS.indexOf(id)
    return i === -1 ? 999 : i
  }
  return [...valid].sort((a, b) => featIdx(a.id) - featIdx(b.id) || (photoOf(b) ? 1 : 0) - (photoOf(a) ? 1 : 0) || (b.gross || 0) - (a.gross || 0))
})()

// Clearly marked Demo Mode sample holdings (identical to approved v4 design).
export const DEMO_HOLDINGS = [
  { id: 'demo-1', projectId: 'real-laurel-residence', sqft: 495, buyPrice: 430000, buyDate: '2024-06', ltv: 90, rent: 2600 },
  { id: 'demo-2', projectId: 'real-southlink', sqft: 495, buyPrice: 520000, buyDate: '2024-03', ltv: 90, rent: 2500 },
  { id: 'demo-3', projectId: 'real-pantai-panorama', sqft: refSizeOf(realById('real-pantai-panorama')), buyPrice: 380000, buyDate: '2023-11', ltv: 90, rent: refRentOf(realById('real-pantai-panorama')) },
  { id: 'demo-4', projectId: 'real-residensi-kerinchi', sqft: refSizeOf(realById('real-residensi-kerinchi')), buyPrice: 450000, buyDate: '2024-01', ltv: 90, rent: refRentOf(realById('real-residensi-kerinchi')) },
]
