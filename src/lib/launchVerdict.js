/** One-sentence conclusion for an analysed launch, from the page's own numbers only. Pure rules, no opinion added.
 *  premium: % per sqft above (+) or below (−) resale nearby. gapMo: RM a month more (+) or less (−) than the same size resale. */
const NEAR = 10

export function launchVerdict({ premium, gapMo, year, today = new Date() }) {
  if (premium == null) return null
  const level = premium > NEAR ? 'dear' : premium < -NEAR ? 'cheap' : 'near'
  const wait = year ? year - today.getFullYear() : 0
  const pct = Math.round(Math.abs(premium))
  const gap = gapMo == null ? null : Math.round(Math.abs(gapMo)).toLocaleString('en-MY')
  const title = {
    dear: { zh: `价格偏贵：每平方尺比同区二手贵 ${pct}%`, en: `On the expensive side: ${pct}% more per sqft than resale nearby` },
    near: { zh: '价格和同区二手差不多', en: 'Priced about the same as resale nearby' },
    cheap: { zh: `比同区二手便宜：每平方尺低 ${pct}%`, en: `Cheaper than resale nearby: ${pct}% less per sqft` },
  }[level]
  const more = gapMo > 0
  const zh = [
    gap && `同样大小，每月比买二手${more ? '多' : '少'}付 RM${gap}`,
    wait > 0 && `要等到 ${year} 年才能入住`,
  ].filter(Boolean).join('，')
  const en = [
    gap && `For the same size you pay RM${gap} ${more ? 'more' : 'less'} a month than resale`,
    wait > 0 && `you cannot move in until ${year}`,
  ].filter(Boolean).join(', and ')
  const advice = {
    dear: { zh: '想快点入住或预算紧，先看二手；不急着住、想要全新的单位，再考虑它。', en: 'If you need a home soon or money is tight, look at resale first. Consider this if you can wait and want a brand-new unit.' },
    near: { zh: '价格不是决定因素，看你能不能等，以及喜不喜欢这个地点。', en: 'Price does not decide it. Ask whether you can wait, and whether you like the location.' },
    cheap: { zh: '价格有优势，但先弄清楚为什么便宜，再看能不能等到交房。', en: 'The price is in your favour. Find out why it is lower, then ask whether you can wait for handover.' },
  }[level]
  return { level, title, body: { zh: `${zh}${zh ? '。' : ''}${advice.zh}`, en: `${en}${en ? '. ' : ''}${advice.en}` } }
}
