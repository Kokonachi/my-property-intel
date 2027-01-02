// Light helpers for the new-launch catalogue. No project data here, so the home page stays small.

// Government affordable-housing schemes (PPAM, Rumah Selangorku, Rumah Idaman, RUMAWIP / Madani) sell only to
// eligible buyers. Flagged by scheme name (priced up to RM500k), or a top price of RM300k on 2-bed-plus units.
const AFFORDABLE = /selangorku|rsku|ppam|penjawat awam|idaman|kos rendah|madani|rumawip|wilayah/i
export const isAffordable = p => {
  const top = p.price_max ?? p.price_min
  if (top == null) return AFFORDABLE.test(p.name)
  if (AFFORDABLE.test(p.name)) return top <= 500000
  return top <= 300000 && (p.beds_min ?? 0) >= 2
}

// In-site links only: a launch without its own analysis page leads to the loan calculator, never to another site.
export const detailHref = p => p.detail_id ? '#/launch/' + p.detail_id : null
/** Every launch has a page on this site: the full analysis, or the basic facts. */
export const projectHref = p => '#/launch/' + (p.detail_id || p.slug)
// The calculator starts at RM50,000; below that it would show a payment for the wrong price.
export const hasLoanPrice = p => p.price_min != null && p.price_min >= 50000
export const loanHref = p => !hasLoanPrice(p) ? null : `#/loan?p=${p.price_min}&n=${encodeURIComponent(p.detail_id || p.slug)}`

// Chinese area names, so a search for 蕉赖 finds Cheras.
const AREA_ZH = {
  'Shah Alam': '莎阿南', 'Sepang': '雪邦', 'Petaling Jaya': '八打灵再也', 'Subang Jaya': '梳邦再也', 'Cheras': '蕉赖', 'Kajang': '加影',
  'Puchong': '蒲种', 'Setapak': '文良港', 'Segambut': '泗岩沫', 'Klang': '巴生', 'Mont Kiara': '满家乐', 'Ampang Jaya': '安邦', 'Ampang Hilir': '安邦',
  'Bangi': '万宜', 'Rawang': '万挠', 'Semenyih': '士毛月', 'Sri Petaling': '大城堡', 'Sentul': '冼都', 'Bukit Jalil': '武吉加里尔',
  'Bukit Bintang': '武吉免登', 'Bangsar South': '孟沙南', 'Bangsar': '孟沙', 'Seri Kembangan': '沙登', 'Taman Desa': '德沙花园', 'Pudu': '半山芭',
  'Sungai Besi': '新街场', 'Selayang': '士拉央', 'Gombak': '鹅唛', 'Gombak Setia': '鹅唛', 'Jalan Klang Lama (Old Klang Road)': '旧巴生路',
  'TRX': '敦拉萨国际贸易中心', 'Wangsa Maju': '旺沙玛朱', 'Jinjang': '增江', 'Brickfields': '十五碑', 'Sungai Buloh': '双溪毛糯', 'Cyberjaya': '赛城',
  'KLCC': '吉隆坡城中城', 'Seputeh': '士布爹', 'Salak South': '沙叻南', 'Sri Hartamas': '斯里哈达马斯', 'Kepong': '甲洞', 'Beranang': '武来岸',
  'Dengkil': '龙溪', 'Hulu Langat': '乌鲁冷岳', 'Petaling': '八打灵', 'Kuala Langat': '瓜拉冷岳', 'Nilai': '汝来', 'Jenjarom': '仁嘉隆',
  'Bandar Tasik Selatan': '南湖镇', 'Ara Damansara': '阿拉白沙罗', 'Bukit Damansara': '白沙罗高原', 'Kampung Bharu': '甘榜峇鲁', 'Batu': '峇都', 'Bandar Tun Razak': '敦拉萨镇',
}
export const areaZh = area => AREA_ZH[area] || area
/** "蕉赖 · 吉隆坡"; just the state when the record has no area of its own. */
export function launchPlace(p, t) {
  const state = p.state === 'kl' ? t('吉隆坡', 'KL') : t('雪兰莪', 'Selangor')
  return ['selangor', 'kuala lumpur'].includes((p.area || '').toLowerCase()) ? state : `${t(areaZh(p.area), p.area)} · ${state}`
}
const STATE_WORDS = { kl: 'kuala lumpur kl 吉隆坡', sel: 'selangor 雪兰莪' }

/** Every word typed must appear in the project name, area (English or Chinese) or state. */
export function matchesQuery(p, q) {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const hay = `${p.name} ${p.area} ${AREA_ZH[p.area] || ''} ${STATE_WORDS[p.state] || ''}`.toLowerCase()
  return words.every(w => hay.includes(w))
}
