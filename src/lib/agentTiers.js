// Points and tiers for registered REN agents. Shared by the API (api/_lib) and the UI, so change it in one place.
// Points reward useful information: a published comment, buyers marking it helpful, and an admin "featured" pick.

export const POINTS = {
  review: 10,        // first published comment on a project (editing it later earns nothing more)
  helpful: 2,        // each signed-in person who gives the comment a 👍 (paid once per person per comment)
  featured: 30,      // admin picks the comment as featured
  hidden: -10,       // admin hides the comment (its earned points are also removed)
}

/** Points an agent loses when a comment is hidden: the penalty plus what it earned. helpful_paid = likes that paid points. */
export const hideDelta = r => POINTS.hidden - POINTS.review - (r.helpful_paid || 0) * POINTS.helpful - (r.featured_paid ? POINTS.featured : 0)

export const TIERS = [
  { id: 'new', min: 0, zh: '新人', en: 'Newcomer', color: 'bg-slate-100 text-slate-700',
    perks: [{ zh: '可以对任何新旧楼盘发表评语', en: 'Comment on any new or completed project' }] },
  { id: 'bronze', min: 50, zh: '铜牌', en: 'Bronze', color: 'bg-amber-100 text-amber-800',
    perks: [{ zh: '评语旁显示铜牌徽章', en: 'Bronze badge beside your comments' }] },
  { id: 'silver', min: 150, zh: '银牌', en: 'Silver', color: 'bg-slate-200 text-slate-800',
    perks: [{ zh: '评语下方显示 WhatsApp 联系按钮', en: 'WhatsApp contact button under your comments' }] },
  { id: 'gold', min: 400, zh: '金牌', en: 'Gold', color: 'bg-yellow-300 text-yellow-950',
    perks: [
      { zh: '评语置顶，排在其他中介前面', en: 'Your comments are pinned above other agents' },
      { zh: '楼盘页标注“金牌中介推荐”', en: '"Gold agent" highlight on project pages' },
    ] },
]

export function tierOf(points = 0) {
  let t = TIERS[0]
  for (const x of TIERS) if (points >= x.min) t = x
  return t
}
export const tierRank = id => Math.max(0, TIERS.findIndex(t => t.id === id))
export function nextTier(points = 0) {
  return TIERS.find(t => t.min > points) || null
}
export const canShowContact = points => tierRank(tierOf(points).id) >= tierRank('silver')
