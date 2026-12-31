// Build-time SEO/GEO pages. Runs after "vite build" and writes crawlable static HTML into dist/:
//   /projects/            all completed projects (index)
//   /areas/               all areas (index)
//   /area/<area>/         one page per area
//   /project/<slug>/      one page per completed project
//   /new-launch/<id>/     one page per new launch
//   /sitemap.xml, /llms.txt, /llms-full.txt
// Every number comes from the same data modules the app uses (src/data/real.js, src/data/launches.js).
// The interactive app at / (hash routes #/...) is not touched.
import fs from 'node:fs'
import path from 'node:path'
import { REAL, REAL_META, rentSampleN, RANK_MIN_SAMPLES } from '../src/data/real.js'
import { LAUNCHES } from '../src/data/launches.js'
import { legalPages, legalBody } from './legal_pages.mjs'
import { areaCompletedStats } from '../src/lib/launchScore.js'

const SITE = 'https://my-property-intel.vercel.app'
const DIST = path.resolve('dist')
const UPDATED = (REAL_META.generated_at || '').slice(0, 10)
const SITE_ZH = '马来西亚房地产智能平台'
const SITE_EN = 'Malaysia Property Intelligence'

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const rm = n => (n == null || Number.isNaN(+n)) ? null : 'RM ' + Math.round(+n).toLocaleString('en-MY')
const pct = n => (n == null || Number.isNaN(+n)) ? null : (+n).toFixed(2) + '%'
const num = n => (n == null || Number.isNaN(+n)) ? null : Math.round(+n).toLocaleString('en-MY')
const isIp = p => p.value_source?.type === 'iproperty_asking'
const median = arr => { const a = arr.filter(v => v != null).map(Number).sort((x, y) => x - y); if (!a.length) return null; const i = Math.floor(a.length / 2); return a.length % 2 ? a[i] : (a[i - 1] + a[i]) / 2 }
const ddmmyyyy = s => { if (!s) return null; const m = String(s).match(/^(\d\d)\/(\d\d)\/(\d{4})$/); return m ? m[3] + '-' + m[2] + '-' + m[1] : s }

const TYPE = { 'Condo': ['公寓', 'Condo'], 'Serviced Residence': ['服务式公寓', 'Serviced residence'], 'Landed': ['有地住宅', 'Landed'] }
const TENURE = { 'Freehold': ['永久地契', 'Freehold'], 'Leasehold': ['租赁地契', 'Leasehold'], 'Freehold, Leasehold': ['永久 / 租赁地契', 'Freehold / Leasehold'] }
const typeZh = t => (TYPE[t] || [t, t])[0]
const typeEn = t => (TYPE[t] || [t, t])[1]
const tenZh = t => (TENURE[t] || [t || '—', t || '—'])[0]
const tenEn = t => (TENURE[t] || [t || '—', t || '—'])[1]

// ---------- data prep ----------
const projects = REAL.filter(p => !/haus on 15/i.test(p.name || ''))
const launches = LAUNCHES.filter(p => !/haus on 15/i.test(p.name || ''))

// Project ids are unique (the two Residensi Vivo projects are real-residensi-vivo-okr / -klcc), so the slug is the id.
const slugSeen = {}
for (const p of projects) {
  let slug = p.id
  if (slugSeen[slug]) throw new Error('Duplicate project id: ' + slug)
  slugSeen[slug] = 1
  p._slug = slug
  p._app = '/#/property/' + encodeURIComponent(p.id)
}

// Areas: group by area code; label = most common area_en / area_zh in that group.
const areaMap = new Map()
for (const p of projects) {
  if (!areaMap.has(p.area)) areaMap.set(p.area, [])
  areaMap.get(p.area).push(p)
}
const mode = arr => { const m = {}; arr.forEach(v => { if (v) m[v] = (m[v] || 0) + 1 }); return Object.entries(m).sort((a, b) => b[1] - a[1])[0]?.[0] || '' }
const areas = [...areaMap.entries()].map(([code, list]) => {
  const en = mode(list.map(p => p.area_en)) || code
  const zh = mode(list.map(p => p.area_zh)) || en
  const withY = list.filter(p => p.gross != null)
  const ranked = withY.filter(p => rentSampleN(p) >= RANK_MIN_SAMPLES)
  return {
    code, en, zh, list,
    n: list.length,
    nYield: withY.length,
    grossMed: areaCompletedStats(code).medianGross,
    nComparable: areaCompletedStats(code).n,
    netMed: median(withY.map(p => p.net)),
    psfMed: median(list.map(p => p.psf)),
    ranked,
  }
}).sort((a, b) => b.n - a.n || a.en.localeCompare(b.en))
const areaByCode = Object.fromEntries(areas.map(a => [a.code, a]))
const areaUrl = a => '/area/' + a.code + '/'
const projUrl = p => '/project/' + p._slug + '/'
const launchUrl = l => '/new-launch/' + l.id + '/'
const areaLabelZh = a => (a.zh && a.zh !== a.en) ? a.zh + ' ' + a.en : a.en
const totalWithYield = projects.filter(p => p.gross != null).length

// ---------- layout ----------
const CSS = fs.readFileSync(new URL('./seo_pages.css', import.meta.url), 'utf8')
function layout({ title, desc, url, jsonld, body, ogImage = '/og.png' }) {
  const canon = SITE + url
  return '<!doctype html>\n<html lang="zh-Hans">\n<head>\n<meta charset="UTF-8" />\n<meta name="viewport" content="width=device-width, initial-scale=1.0" />\n' +
    '<link rel="icon" type="image/svg+xml" href="/favicon.svg" />\n<meta name="theme-color" content="#ffffff" />\n' +
    '<title>' + esc(title) + '</title>\n<meta name="description" content="' + esc(desc) + '" />\n' +
    '<link rel="canonical" href="' + esc(canon) + '" />\n<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large" />\n' +
    '<meta property="og:type" content="website" />\n<meta property="og:site_name" content="' + SITE_ZH + ' · ' + SITE_EN + '" />\n<meta property="og:url" content="' + esc(canon) + '" />\n' +
    '<meta property="og:title" content="' + esc(title) + '" />\n<meta property="og:description" content="' + esc(desc) + '" />\n' +
    '<meta property="og:image" content="' + SITE + ogImage + '" />\n<meta property="og:image:width" content="1200" />\n<meta property="og:image:height" content="630" />\n' +
    '<meta property="og:locale" content="zh_CN" />\n<meta property="og:locale:alternate" content="en_MY" />\n' +
    '<meta name="twitter:card" content="summary_large_image" />\n<meta name="twitter:title" content="' + esc(title) + '" />\n<meta name="twitter:description" content="' + esc(desc) + '" />\n<meta name="twitter:image" content="' + SITE + ogImage + '" />\n' +
    '<style>' + CSS + '</style>\n' +
    (jsonld ? '<script type="application/ld+json">' + JSON.stringify(jsonld).replace(/</g, '\\u003c') + '<\/script>\n' : '') +
    '</head>\n<body>\n<header class="top"><a class="brand" href="/"><span class="logo">MY</span><span><b>' + SITE_ZH + '</b><small>' + SITE_EN + '</small></span></a>' +
    '<nav aria-label="资料页 / Pages"><a href="/areas/">地区 Areas</a><a href="/projects/">楼盘 Projects</a><a href="/#/map">互动地图 Map</a></nav></header>\n<main>\n' +
    body + '\n</main>\n<footer><p>※ 数据来自公开网页（Brickz.my 成交中位价；部分吉隆坡楼盘用 iProperty 同面积叫价 + PropertyGuru / Mudah.my 叫租；有地住宅为区域同类房源估算）。净回报中的管理费、空置、门牌税等为估算假设。叫租不等于实际租金。不构成投资建议。</p>' +
    '<p>※ Data from public pages (Brickz.my transacted medians; some KL projects use iProperty same-size asking prices + PropertyGuru / Mudah.my asking rents; landed rents are area-level estimates). Net-yield costs (maintenance, vacancy, assessment etc.) are estimated assumptions. Asking rents are not achieved rents. Not investment advice.</p>' +
    '<p><a href="/privacy/">隐私政策 Privacy Policy</a> · <a href="/terms/">使用条款 Terms of Use</a></p>' +
    '<p><a href="/">' + SITE_ZH + ' 首页 Home</a> · <a href="/areas/">地区 Areas</a> · <a href="/projects/">楼盘 Projects</a> · <a href="/llms.txt">llms.txt</a>' + (UPDATED ? ' · 数据更新 / Updated ' + UPDATED : '') + '</p></footer>\n<script defer src="/mpi-analytics.js"></script>\n</body>\n</html>\n'
}
const crumbs = items => ({ '@type': 'BreadcrumbList', itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: SITE + it.url })) })
const ORG = { '@type': 'Organization', '@id': SITE + '/#org', name: SITE_ZH + ' · ' + SITE_EN, url: SITE + '/' }
function write(url, html) {
  const dir = path.join(DIST, url)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'index.html'), html)
}
const stat = (label, value, sub = '') => '<div class="stat"><div class="k">' + label + '</div><div class="v' + (value == null ? ' na' : '') + '">' + (value == null ? '—' : esc(value)) + '</div>' + (sub ? '<div class="s">' + sub + '</div>' : '') + '</div>'

function projRow(p, rank) {
  const a = areaByCode[p.area]
  return '<tr><td>' + (rank != null ? rank : '') + '</td><td><a href="' + projUrl(p) + '">' + esc(p.name) + '</a><small>' + esc(typeZh(p.type)) + ' · ' + esc(tenZh(p.tenure)) + '</small></td>' +
    '<td class="n">' + (isIp(p) ? '' : p.psf != null ? 'RM ' + num(p.psf) : '—') + '</td><td class="n">' + (p.rent != null ? rm(p.rent) : '—') + '</td>' +
    '<td class="n g">' + (p.gross != null ? pct(p.gross) : '—') + '</td><td class="n">' + (p.net != null ? pct(p.net) : '—') + '</td></tr>'
}
const tableHead = '<thead><tr><th>#</th><th>楼盘 Project</th><th class="n">成交 psf<br>Transacted psf</th><th class="n">月租<br>Rent / mo</th><th class="n">毛回报<br>Gross</th><th class="n">净回报<br>Net</th></tr></thead>'
function projTable(list) {
  const sorted = [...list].sort((a, b) => (b.gross ?? -1) - (a.gross ?? -1) || a.name.localeCompare(b.name))
  return '<div class="tw"><table>' + tableHead + '<tbody>' + sorted.map((p, i) => projRow(p, p.gross != null ? i + 1 : '')).join('') + '</tbody></table></div>'
}

const urls = [] // for sitemap
const addUrl = (u, pri) => urls.push({ u, pri })

// ---------- project pages ----------
for (const p of projects) {
  const a = areaByCode[p.area]
  const url = projUrl(p)
  const rentN = rentSampleN(p)
  const thin = p.gross != null && rentN < RANK_MIN_SAMPLES
  const period = p.tx?.period ? ddmmyyyy(p.tx.period[0]) + ' 至 ' + ddmmyyyy(p.tx.period[1]) : null
  const periodEn = p.tx?.period ? ddmmyyyy(p.tx.period[0]) + ' to ' + ddmmyyyy(p.tx.period[1]) : null
  const landed = !!p.rent_estimate
  const ip = isIp(p)
  const zhBits = []
  zhBits.push(p.name + ' 位于' + (a.zh || a.en) + '，' + typeZh(p.type) + '，' + tenZh(p.tenure) + '。')
  if (p.gross != null) {
    zhBits.push('毛回报 ' + pct(p.gross) + (p.net != null ? '，净回报 ' + pct(p.net) : '') + '。')
    if (ip && p.net_costs?.ref_rent != null) zhBits.push('同面积（' + num(p.net_costs.ref_size) + ' sqft）叫租中位 ' + rm(p.net_costs.ref_rent) + '/月。')
    else if (p.rent != null) zhBits.push((landed ? '区域估算月租 ' : '叫租中位 ') + rm(p.rent) + '/月' + (rentN ? '（' + rentN + ' 则' + (landed ? '区域租盘' : '租盘') + '）' : '') + '。')
    if (ip && p.price != null) zhBits.push('回报按 ' + num(p.size) + ' sqft 单位计算，估值用 iProperty 叫价 ' + rm(p.price) + '（同面积最便宜 3 个挂牌的中间价，' + p.value_source.date + '），不是成交价。')
    else if (p.size) zhBits.push('回报按 ' + num(p.size) + ' sqft 单位计算' + (p.price != null ? '，估值 ' + rm(p.price) : '') + '。')
  } else {
    zhBits.push(p.excluded ? '此楼盘不计算回报。' : '没有租金数据，暂不能计算回报。')
  }
  if (!ip && p.psf != null) zhBits.push('成交中位 RM ' + num(p.psf) + ' psf' + (p.tx?.count ? '（' + p.tx.count + ' 宗成交' + (period ? '，' + period : '') + '）' : '') + '。')
  if (a.grossMed != null && p.gross != null) zhBits.push(areaLabelZh(a).split(' ')[0] + '可比已建成楼盘毛回报中位为 ' + pct(a.grossMed) + '。')
  if (thin) zhBits.push('租盘少于 ' + RANK_MIN_SAMPLES + ' 则，回报仅供参考。')

  const enBits = []
  enBits.push(p.name + ' is a ' + tenEn(p.tenure).toLowerCase() + ' ' + typeEn(p.type).toLowerCase() + ' in ' + a.en + ', Kuala Lumpur / Selangor, Malaysia.')
  if (p.gross != null) {
    enBits.push('Gross rental yield ' + pct(p.gross) + (p.net != null ? ', net yield ' + pct(p.net) : '') + '.')
    if (ip && p.net_costs?.ref_rent != null) enBits.push('Median asking rent at the same size (' + num(p.net_costs.ref_size) + ' sqft) ' + rm(p.net_costs.ref_rent) + '/month.')
    else if (p.rent != null) enBits.push((landed ? 'Area-estimated rent ' : 'Median asking rent ') + rm(p.rent) + '/month' + (rentN ? ' (' + rentN + (landed ? ' area rent listings' : ' rent ads') + ')' : '') + '.')
    if (ip && p.price != null) enBits.push('Yield is calculated for a ' + num(p.size) + ' sqft unit, valued at the iProperty asking price of ' + rm(p.price) + ' (middle of the 3 cheapest listings at this size, ' + p.value_source.date + '), not a transacted price.')
    else if (p.size) enBits.push('Yield is calculated for a ' + num(p.size) + ' sqft unit' + (p.price != null ? ', value used ' + rm(p.price) : '') + '.')
  } else {
    enBits.push(p.excluded ? 'No yield is shown for this project.' : 'No rent data, so yield cannot be calculated.')
  }
  if (!ip && p.psf != null) enBits.push('Median transacted price RM ' + num(p.psf) + ' psf' + (p.tx?.count ? ' (' + p.tx.count + ' transactions' + (periodEn ? ', ' + periodEn : '') + ')' : '') + '.')
  if (a.grossMed != null && p.gross != null) enBits.push('Median gross yield of comparable completed projects in ' + a.en + ' (excluding low-cost flats and projects with fewer than 3 rent ads): ' + pct(a.grossMed) + '.')
  if (thin) enBits.push('Fewer than ' + RANK_MIN_SAMPLES + ' rent ads, so the yield is indicative only.')

  const title = p.name + ' 租金回报' + (p.gross != null ? ' ' + pct(p.gross) : '') + ' · ' + a.en + ' | ' + SITE_EN
  const desc = (p.gross != null ? p.name + '（' + a.zh + '）毛回报 ' + pct(p.gross) + (p.net != null ? '，净回报 ' + pct(p.net) : '') + '。' : p.name + '（' + a.zh + '）成交价与租金资料。') +
    (ip && p.price != null ? '估值用 iProperty 叫价 ' + rm(p.price) + '。' : !ip && p.psf != null ? '成交中位 RM ' + num(p.psf) + ' psf。' : '') + ' ' + enBits.slice(1, 2).join(' ')
  const photo = p.photo?.src ? '/' + p.photo.src : null
  const others = a.list.filter(x => x !== p)
  const body = '<nav class="bc" aria-label="breadcrumb"><a href="/">首页 Home</a> › <a href="/areas/">地区 Areas</a> › <a href="' + areaUrl(a) + '">' + esc(a.zh) + ' ' + esc(a.en) + '</a> › <span>' + esc(p.name) + '</span></nav>\n' +
    '<article class="card">' + (photo ? '<img class="hero" src="' + esc(photo) + '" alt="' + esc(p.name) + '" width="1000" height="546" loading="eager" />' : '') +
    '<h1>' + esc(p.name) + '</h1><p class="sub">' + esc(a.zh) + ' ' + esc(a.en) + ' · ' + esc(typeZh(p.type)) + ' ' + esc(typeEn(p.type)) + ' · ' + esc(tenZh(p.tenure)) + ' ' + esc(tenEn(p.tenure)) + '</p>' +
    '<div class="stats">' +
      stat('毛回报 Gross yield', p.gross != null ? pct(p.gross) : null, thin ? '租盘少 Few rent ads' : '') +
      stat('净回报 Net yield', p.net != null ? pct(p.net) : null) +
      (ip
        ? stat('同面积月租 Same-size rent', p.net_costs?.ref_rent != null ? rm(p.net_costs.ref_rent) : null, p.net_costs?.ref_size ? num(p.net_costs.ref_size) + ' sqft' : '') +
          stat('iProperty 叫价 iProperty asking', p.price != null ? rm(p.price) : null, (p.size ? num(p.size) + ' sqft · ' : '') + p.value_source.date)
        : stat(landed ? '区域估算月租 Area rent' : '中位月租 Median rent', p.rent != null ? rm(p.rent) : null, rentN ? rentN + ' 则租盘 rent ads' : '') +
          stat('成交 psf Transacted psf', p.psf != null ? 'RM ' + num(p.psf) : null, p.tx?.count ? p.tx.count + ' 宗成交 sales' : '') +
          stat('成交中位价 Median sale price', p.tx?.price_median != null ? rm(p.tx.price_median) : null) +
          stat('回报所用估值 Value used for yield', p.price != null ? rm(p.price) : null, p.size ? num(p.size) + ' sqft' : '')) +
    '</div>' +
    '<section lang="zh-Hans"><h2>概况</h2><p>' + esc(zhBits.join('')) + '</p></section>' +
    '<section lang="en"><h2>Summary</h2><p>' + esc(enBits.join(' ')) + '</p></section>' +
    (p.excluded ? '<p class="note">' + esc(p.excluded) + '</p>' : '') +
    (!ip && period ? '<p class="note">成交记录期间 / Transaction period: ' + period + '</p>' : '') +
    (ip ? '<p class="note">估值来源 / Value source: iProperty 叫价 asking price, ' + esc(p.value_source.date) + (p.value_source.cheapest3?.length ? ' · 最便宜 3 个 / 3 cheapest: ' + p.value_source.cheapest3.map(x => rm(x.price)).join(' / ') : '') + '</p>' : '') +
    (p.scraped_at ? '<p class="note">本楼盘资料收集于 / Data collected ' + esc(String(p.scraped_at).slice(0, 10)) + '</p>' : '') +
    (UPDATED ? '<p class="note">数据更新 / Updated: ' + UPDATED + '</p>' : '') +
    '<p class="cta"><a class="btn" href="' + p._app + '">在互动页面查看月供与租金对比 · Open interactive page (instalment vs rent)</a></p>' +
    '</article>\n' +
    (others.length ? '<section class="card"><h2>' + esc(a.zh) + '其他楼盘 · Other projects in ' + esc(a.en) + '</h2>' + projTable(others) + '<p><a href="' + areaUrl(a) + '">' + esc(a.en) + ' 全部楼盘 · All ' + esc(a.en) + ' projects →</a></p></section>' : '')
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      ORG,
      crumbs([{ name: '首页 Home', url: '/' }, { name: '地区 Areas', url: '/areas/' }, { name: a.zh + ' ' + a.en, url: areaUrl(a) }, { name: p.name, url }]),
      {
        '@type': 'WebPage', '@id': SITE + url + '#page', url: SITE + url, name: title, description: desc, inLanguage: ['zh-Hans', 'en'],
        ...(UPDATED ? { dateModified: UPDATED } : {}),
        isPartOf: { '@type': 'WebSite', '@id': SITE + '/#website', name: SITE_ZH + ' · ' + SITE_EN, url: SITE + '/' },
        about: {
          '@type': 'Place', name: p.name,
          ...(p.lat != null && p.lng != null ? { geo: { '@type': 'GeoCoordinates', latitude: p.lat, longitude: p.lng } } : {}),
          address: { '@type': 'PostalAddress', addressLocality: a.en, addressCountry: 'MY' },
          ...(photo ? { image: SITE + photo } : {}),
          additionalProperty: [
            p.gross != null ? { '@type': 'PropertyValue', name: 'Gross rental yield', value: +(+p.gross).toFixed(2), unitText: '%' } : null,
            p.net != null ? { '@type': 'PropertyValue', name: 'Net rental yield', value: +(+p.net).toFixed(2), unitText: '%' } : null,
            ip && p.net_costs?.ref_rent != null ? { '@type': 'PropertyValue', name: 'Median asking monthly rent at the same size', value: Math.round(p.net_costs.ref_rent), unitText: 'MYR/month' }
              : p.rent != null ? { '@type': 'PropertyValue', name: landed ? 'Area-estimated monthly rent' : 'Median asking monthly rent', value: Math.round(p.rent), unitText: 'MYR/month' } : null,
            ip && p.price != null ? { '@type': 'PropertyValue', name: 'iProperty asking price used for yield (' + p.value_source.date + ')', value: Math.round(p.price), unitText: 'MYR' } : null,
            !ip && p.psf != null ? { '@type': 'PropertyValue', name: 'Median transacted price per sqft', value: Math.round(p.psf), unitText: 'MYR/sqft' } : null,
            !ip && p.tx?.count != null ? { '@type': 'PropertyValue', name: 'Recorded transactions', value: p.tx.count } : null,
            p.tenure ? { '@type': 'PropertyValue', name: 'Tenure', value: p.tenure } : null,
            p.type ? { '@type': 'PropertyValue', name: 'Property type', value: p.type } : null,
          ].filter(Boolean),
        },
      },
    ],
  }
  write(url, layout({ title, desc, url, jsonld: ld, body, ogImage: photo || '/og.png' }))
  addUrl(url, p.gross != null ? 0.7 : 0.4)
}

// ---------- area pages ----------
for (const a of areas) {
  const url = areaUrl(a)
  const zh = a.zh
  const title = zh + ' ' + a.en + ' 楼盘租金回报 · ' + a.n + ' 个楼盘 | ' + SITE_EN
  const desc = zh + '（' + a.en + '）' + a.n + ' 个楼盘' + (a.grossMed != null ? '，可比已建成楼盘毛回报中位 ' + pct(a.grossMed) : '') + (a.netMed != null ? '，净回报中位 ' + pct(a.netMed) : '') + '。Rental yields for ' + a.n + ' projects in ' + a.en + (a.grossMed != null ? ', median gross yield of comparable projects ' + pct(a.grossMed) : '') + '.'
  const zhText = zh + '（' + a.en + '）共收录 ' + a.n + ' 个楼盘，其中 ' + a.nYield + ' 个有租金回报数据。' +
    (a.grossMed != null ? '可比已建成楼盘毛回报中位 ' + pct(a.grossMed) + (a.netMed != null ? '，净回报中位 ' + pct(a.netMed) : '') + '。' : '') +
    (a.psfMed != null ? '成交中位价的中位为 RM ' + num(a.psfMed) + ' psf。' : '')
  const enText = a.en + ' has ' + a.n + ' projects on this site, ' + a.nYield + ' of them with rental yield data. ' +
    (a.grossMed != null ? 'Median gross yield of comparable completed projects ' + pct(a.grossMed) + (a.netMed != null ? ', median net yield ' + pct(a.netMed) : '') + '. ' : '') +
    (a.psfMed != null ? 'Median of project median transacted prices: RM ' + num(a.psfMed) + ' psf.' : '')
  const body = '<nav class="bc" aria-label="breadcrumb"><a href="/">首页 Home</a> › <a href="/areas/">地区 Areas</a> › <span>' + esc(zh) + ' ' + esc(a.en) + '</span></nav>\n' +
    '<article class="card"><h1>' + esc(zh) + ' ' + esc(a.en) + ' <span class="h1s">楼盘租金回报 · Rental yields</span></h1>' +
    '<div class="stats">' + stat('楼盘 Projects', String(a.n)) + stat('可比楼盘毛回报中位 Median gross', a.grossMed != null ? pct(a.grossMed) : null, a.nComparable + ' 个可比楼盘 comparable') +
    stat('净回报中位 Median net', a.netMed != null ? pct(a.netMed) : null) + stat('成交 psf 中位 Median psf', a.psfMed != null ? 'RM ' + num(a.psfMed) : null) + '</div>' +
    '<section lang="zh-Hans"><p>' + esc(zhText) + '</p></section><section lang="en"><p>' + esc(enText) + '</p></section>' +
    '<p class="note">回报按毛回报从高到低排列；“—”表示没有租金数据。/ Sorted by gross yield, high to low; “—” means no rent data.' + (UPDATED ? ' 数据更新 / Updated: ' + UPDATED : '') + '</p>' +
    '<p class="cta"><a class="btn" href="/#/map">在互动地图查看 · Open the interactive yield map</a></p></article>\n' +
    '<section class="card"><h2>楼盘列表 · Projects</h2>' + projTable(a.list) + '</section>'
  const ld = { '@context': 'https://schema.org', '@graph': [ORG,
    crumbs([{ name: '首页 Home', url: '/' }, { name: '地区 Areas', url: '/areas/' }, { name: zh + ' ' + a.en, url }]),
    { '@type': 'CollectionPage', url: SITE + url, name: title, description: desc, inLanguage: ['zh-Hans', 'en'], ...(UPDATED ? { dateModified: UPDATED } : {}),
      mainEntity: { '@type': 'ItemList', numberOfItems: a.list.length, itemListElement: [...a.list].sort((x, y) => (y.gross ?? -1) - (x.gross ?? -1)).map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.name, url: SITE + projUrl(p) })) } }] }
  write(url, layout({ title, desc, url, jsonld: ld, body }))
  addUrl(url, 0.8)
}

// ---------- areas index ----------
{
  const url = '/areas/'
  const title = '吉隆坡与雪兰莪各地区楼盘租金回报 · Areas | ' + SITE_EN
  const desc = '吉隆坡与雪兰莪 ' + areas.length + ' 个地区、' + projects.length + ' 个楼盘的租金回报、成交 psf 和租金。Rental yields by area across Kuala Lumpur and Selangor.'
  const rows = areas.map(a => '<tr><td><a href="' + areaUrl(a) + '">' + esc(a.zh) + ' ' + esc(a.en) + '</a></td><td class="n">' + a.n + '</td><td class="n g">' + (a.grossMed != null ? pct(a.grossMed) : '—') + '</td><td class="n">' + (a.netMed != null ? pct(a.netMed) : '—') + '</td><td class="n psf">' + (a.psfMed != null ? 'RM ' + num(a.psfMed) : '—') + '</td></tr>').join('')
  const body = '<nav class="bc"><a href="/">首页 Home</a> › <span>地区 Areas</span></nav><article class="card"><h1>各地区楼盘租金回报 <span class="h1s">Rental yields by area</span></h1>' +
    '<p lang="zh-Hans">吉隆坡与雪兰莪共 ' + areas.length + ' 个地区、' + projects.length + ' 个已建成楼盘，其中 ' + totalWithYield + ' 个有租金回报数据。点地区查看楼盘列表。</p>' +
    '<p lang="en">' + areas.length + ' areas and ' + projects.length + ' completed projects in Kuala Lumpur and Selangor; ' + totalWithYield + ' have rental yield data. Open an area to see its projects.</p>' +
    (UPDATED ? '<p class="note">数据更新 / Updated: ' + UPDATED + '</p>' : '') +
    '<div class="tw"><table class="areas"><thead><tr><th>地区 Area</th><th class="n">楼盘<br>Projects</th><th class="n"><span class="lng">可比楼盘毛回报中位<br>Median gross (comparable)</span><span class="sht">毛回报中位<br>Gross</span></th><th class="n"><span class="lng">净回报中位<br>Median net</span><span class="sht">净回报中位<br>Net</span></th><th class="n psf">成交 psf 中位<br>Median psf</th></tr></thead><tbody>' + rows + '</tbody></table></div></article>'
  const ld = { '@context': 'https://schema.org', '@graph': [ORG, crumbs([{ name: '首页 Home', url: '/' }, { name: '地区 Areas', url }]),
    { '@type': 'CollectionPage', url: SITE + url, name: title, description: desc, mainEntity: { '@type': 'ItemList', numberOfItems: areas.length, itemListElement: areas.map((a, i) => ({ '@type': 'ListItem', position: i + 1, name: a.zh + ' ' + a.en, url: SITE + areaUrl(a) })) } }] }
  write(url, layout({ title, desc, url, jsonld: ld, body }))
  addUrl(url, 0.9)
}

// ---------- projects index ----------
{
  const url = '/projects/'
  const title = '全部楼盘租金回报列表 · All projects | ' + SITE_EN
  const desc = projects.length + ' 个吉隆坡与雪兰莪已建成楼盘的毛回报、净回报、租金和成交 psf。All ' + projects.length + ' completed projects with gross and net rental yield.'
  const body = '<nav class="bc"><a href="/">首页 Home</a> › <span>楼盘 Projects</span></nav><article class="card"><h1>全部楼盘 <span class="h1s">All projects</span></h1>' +
    '<p lang="zh-Hans">共 ' + projects.length + ' 个已建成楼盘，按地区分组。</p><p lang="en">' + projects.length + ' completed projects, grouped by area.</p>' +
    '<p>新楼盘 New launches: ' + launches.map(l => '<a href="' + launchUrl(l) + '">' + esc(l.name) + '</a>').join(' · ') + '</p></article>' +
    areas.map(a => '<section class="card"><h2><a href="' + areaUrl(a) + '">' + esc(a.zh) + ' ' + esc(a.en) + '</a> <small>' + a.n + '</small></h2>' + projTable(a.list) + '</section>').join('\n')
  const ld = { '@context': 'https://schema.org', '@graph': [ORG, crumbs([{ name: '首页 Home', url: '/' }, { name: '楼盘 Projects', url }]), { '@type': 'CollectionPage', url: SITE + url, name: title, description: desc }] }
  write(url, layout({ title, desc, url, jsonld: ld, body }))
  addUrl(url, 0.8)
}

// ---------- new launch pages ----------
for (const l of launches) {
  const url = launchUrl(l)
  const a = areaByCode[l.area]
  const typs = (l.typologies || l.types || l.units || []).filter(Boolean)
  const prices = typs.map(t => t.price_from).filter(v => v != null)
  const from = prices.length ? Math.min(...prices) : null
  const title = l.name + ' 新楼盘 · ' + (l.area_zh || '') + ' ' + (l.area_en || '') + ' | ' + SITE_EN
  const desc = l.name + '（' + (l.area_zh || '') + '）新楼盘资料' + (from != null ? '，所列户型最低起价 ' + rm(from) : '') + (l.tenure ? '，' + (TENURE[l.tenure] ? tenZh(l.tenure) : (/^leasehold/i.test(l.tenure) ? '租赁地契' : /^freehold/i.test(l.tenure) ? '永久地契' : l.tenure)) : '') + '。New launch details for ' + l.name + '.'
  const typRows = typs.map(t => '<tr><td>' + esc(t.type_zh || t.type || '') + '<small>' + esc(t.type || '') + (t.tower ? ' · ' + esc(t.tower) : '') + '</small></td><td class="n">' + (t.size ? num(t.size) + ' sqft' : '—') + '</td><td class="n">' + (t.price_from != null ? rm(t.price_from) : '—') + '</td><td class="n">' + (t.price_to != null ? rm(t.price_to) : '—') + '</td><td class="n">' + (t.psf_from != null ? 'RM ' + num(t.psf_from) : '—') + '</td></tr>').join('')
  const facts = [
    ['发展商 Developer', l.developer],
    ['地点 Location', l.address],
    ['地契 Tenure', l.tenure ? (tenZh(l.tenure) === tenEn(l.tenure) ? l.tenure : tenZh(l.tenure) + ' ' + tenEn(l.tenure)) : null],
    ['类型 Type', l.property_type ? (l.property_type_zh ? l.property_type_zh + ' ' : '') + l.property_type : null],
    ['总单位 Total units', l.total_units ? num(l.total_units) : null],
    ['预计交房 Expected completion', l.expected_completion_year],
    ['管理费 Maintenance', l.maint_psf != null ? 'RM ' + l.maint_psf + ' psf' : null],
  ].filter(f => f[1] != null && f[1] !== '')
  const body = '<nav class="bc"><a href="/">首页 Home</a> › <span>新楼盘 New launch</span> › <span>' + esc(l.name) + '</span></nav>' +
    '<article class="card"><h1>' + esc(l.name) + ' <span class="h1s">新楼盘 · New launch</span></h1><p class="sub">' + esc(l.area_zh || '') + ' ' + esc(l.area_en || '') + '</p>' +
    '<dl class="facts">' + facts.map(f => '<div><dt>' + f[0] + '</dt><dd>' + esc(f[1]) + '</dd></div>').join('') + '</dl>' +
    (typRows ? '<h2>户型与价格 · Unit types and prices</h2><div class="tw"><table><thead><tr><th>户型 Unit type</th><th class="n">面积 Size</th><th class="n">起价 From</th><th class="n">最高 To</th><th class="n">起价 psf</th></tr></thead><tbody>' + typRows + '</tbody></table></div>' : '') +
    (l.price_conflict ? '<section lang="zh-Hans"><h2>' + esc(l.price_conflict.title_zh || '') + '</h2><p>' + esc(l.price_conflict.body_zh || '') + '</p></section><section lang="en"><h2>' + esc(l.price_conflict.title_en || '') + '</h2><p>' + esc(l.price_conflict.body_en || '') + '</p></section>' : '') +
    '<p class="cta"><a class="btn" href="/#/launch/' + encodeURIComponent(l.id) + '">在互动页面查看月供、租金与现金流 · Open interactive page</a></p>' +
    (a ? '<p><a href="' + areaUrl(a) + '">' + esc(a.zh) + ' ' + esc(a.en) + ' 已建成楼盘租金回报 · Completed projects in ' + esc(a.en) + ' →</a></p>' : '') +
    '</article>'
  const ld = { '@context': 'https://schema.org', '@graph': [ORG, crumbs([{ name: '首页 Home', url: '/' }, { name: l.name, url }]),
    { '@type': 'WebPage', url: SITE + url, name: title, description: desc, inLanguage: ['zh-Hans', 'en'], about: { '@type': 'Place', name: l.name, ...(l.lat != null ? { geo: { '@type': 'GeoCoordinates', latitude: l.lat, longitude: l.lng } } : {}), address: { '@type': 'PostalAddress', streetAddress: l.address || undefined, addressLocality: l.area_en || undefined, addressCountry: 'MY' } } }] }
  write(url, layout({ title, desc, url, jsonld: ld, body }))
  addUrl(url, 0.8)
}

// ---------- legal pages ----------
for (const page of legalPages) {
  const url = '/' + page.slug + '/'
  const html = layout({ title: page.title, desc: page.desc, url, body: legalBody(page, esc),
    jsonld: { '@context': 'https://schema.org', '@type': 'WebPage', url: SITE + url, name: page.title, description: page.desc, inLanguage: ['zh-Hans', 'en'] } })
  write(url, html)
  addUrl(url, 0.3)
}

// ---------- sitemap ----------
addUrl('/', 1.0)
const sm = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.sort((a, b) => b.pri - a.pri || a.u.localeCompare(b.u)).map(x => '  <url><loc>' + SITE + x.u + '</loc>' + (UPDATED ? '<lastmod>' + UPDATED + '</lastmod>' : '') + '<priority>' + x.pri.toFixed(1) + '</priority></url>').join('\n') +
  '\n</urlset>\n'
fs.writeFileSync(path.join(DIST, 'sitemap.xml'), sm)

// ---------- llms.txt ----------
const llms = '# ' + SITE_ZH + ' · ' + SITE_EN + '\n\n' +
  '> 吉隆坡与雪兰莪 ' + projects.length + ' 个已建成楼盘（' + areas.length + ' 个地区）的成交价、租金、毛回报与净回报，以及 ' + launches.length + ' 个孟沙南新楼盘的价格、月供与租金对比。中英双语。\n' +
  '> Rental yields (gross and net), transacted prices and rents for ' + projects.length + ' completed projects in ' + areas.length + ' areas of Kuala Lumpur and Selangor, Malaysia, plus ' + launches.length + ' new launches in Bangsar South. Chinese and English.\n\n' +
  'Data: transacted prices from Brickz.my; some KL projects are valued at iProperty same-size asking prices (2026-12-13) instead of transacted prices; asking rents from PropertyGuru and Mudah.my (landed rents are area-level estimates). Net yield deducts estimated maintenance, vacancy (1 month a year), assessment, quit rent and insurance. Asking rents are not achieved rents. Not investment advice.' + (UPDATED ? ' Data updated ' + UPDATED + '.' : '') + '\n\n' +
  'The interactive app lives at ' + SITE + '/ and uses hash routes (#/map, #/property/<id>, #/launch/<id>). The pages below are static HTML versions that can be read without JavaScript.\n\n' +
  '## Key pages\n\n' +
  '- [Interactive app (home)](' + SITE + '/): new launches in Bangsar South, loan settings, yield map\n' +
  '- [Areas](' + SITE + '/areas/): all ' + areas.length + ' areas with median gross yield of comparable projects and median net yield\n' +
  '- [All projects](' + SITE + '/projects/): all ' + projects.length + ' projects grouped by area\n' +
  launches.map(l => '- [' + l.name + ' (new launch)](' + SITE + launchUrl(l) + ')').join('\n') + '\n\n' +
  '## Areas\n\n' +
  areas.map(a => '- [' + a.en + ' ' + a.zh + '](' + SITE + areaUrl(a) + '): ' + a.n + ' projects' + (a.grossMed != null ? ', median gross yield of comparable projects ' + pct(a.grossMed) : '')).join('\n') + '\n\n' +
  '## Optional\n\n- [Privacy Policy / 隐私政策](' + SITE + '/privacy/)\n- [Terms of Use / 使用条款](' + SITE + '/terms/)\n- [Full project list with URLs](' + SITE + '/llms-full.txt)\n- [Sitemap](' + SITE + '/sitemap.xml)\n'
fs.writeFileSync(path.join(DIST, 'llms.txt'), llms)
const full = '# ' + SITE_ZH + ' · ' + SITE_EN + ' — project index\n\n' +
  areas.map(a => '## ' + a.en + ' ' + a.zh + '\n\n' + [...a.list].sort((x, y) => (y.gross ?? -1) - (x.gross ?? -1)).map(p => '- [' + p.name + '](' + SITE + projUrl(p) + ')' + (p.gross != null ? ': gross ' + pct(p.gross) + (p.net != null ? ', net ' + pct(p.net) : '') : ': no yield data')).join('\n')).join('\n\n') + '\n'
fs.writeFileSync(path.join(DIST, 'llms-full.txt'), full)

// ---------- 404 page (keeps real 404 status; Vercel serves dist/404.html) ----------
fs.writeFileSync(path.join(DIST, '404.html'), layout({ title: '页面不存在 · Page not found | ' + SITE_EN, desc: '页面不存在 Page not found', url: '/404.html',
  body: '<article class="card"><h1>页面不存在 · Page not found</h1><p><a href="/">首页 Home</a> · <a href="/areas/">地区 Areas</a> · <a href="/projects/">楼盘 Projects</a></p></article>' }).replace('<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large" />', '<meta name="robots" content="noindex" />'))

// safety: never publish Haus on 15
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])
const leak = walk(DIST).filter(f => /\.(html|txt|xml)$/.test(f) && /haus on 15/i.test(fs.readFileSync(f, 'utf8')))
if (leak.length) { console.error('HAUS ON 15 found in', leak); process.exit(1) }
console.log('[seo] pages: ' + projects.length + ' projects, ' + areas.length + ' areas, ' + launches.length + ' launches; sitemap urls: ' + urls.length)
