// Comment moderation: who wrote what about which project, with feature and hide next to each comment.
import { useState } from 'react'
import { useLang } from '../../lib/i18n.jsx'
import { TierBadge, STANCE } from '../AgentReviews.jsx'
import { POINTS } from '../../lib/agentTiers.js'
import { Search, Filters } from './AgentList.jsx'
import { Btn, btn, chip, IcStar, IcEye, IcEyeOff, IcThumb, IcX, IcExternal, StatusChip, agoText, projectOf } from './kit.jsx'

const clawback = r => -POINTS.hidden + POINTS.review + (r.helpful || 0) * POINTS.helpful + (r.featured_paid ? POINTS.featured : 0)

function Comment({ r, agent, busy, act }) {
  const { t, L } = useLang()
  const [asking, setAsking] = useState(false)
  const project = projectOf(r.project)
  const stance = Object.hasOwn(STANCE, r.stance || '') ? STANCE[r.stance] : null
  const run = async action => { if (await act({ action, id: r.id })) setAsking(false) }
  return (
    <li className="py-5" data-testid="admin-review">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h3 className="text-[15px] font-semibold text-slate-900">{project.href
          ? <a href={project.href} className="inline-flex items-center gap-1 hover:text-blue-700 hover:underline">{project.name}<IcExternal size={14} className="text-slate-500" /></a> : project.name}</h3>
        {r.hidden && <span className={`${chip} bg-rose-100 text-rose-900`}><IcEyeOff size={13} />{t('已隐藏', 'Hidden')}</span>}
        {r.featured && <span className={`${chip} bg-blue-100 text-blue-900`}><IcStar size={13} filled />{t('精选', 'Featured')}</span>}
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-slate-600">
        {agent ? <><a href={`#/admin?view=agents&id=${agent.id}`} className="font-medium text-slate-800 hover:text-blue-700 hover:underline">{agent.name}</a><TierBadge tier={agent.tier} />{agent.status !== 'approved' && <StatusChip status={agent.status} />}<span>{agent.agency}</span></> : <span>{t('中介资料已不存在', 'Agent record missing')}</span>}
        <span>{agoText(r.updated_at, t)}</span>
        <span className="inline-flex items-center gap-1 tabular-nums"><IcThumb size={14} />{t(`${r.helpful || 0} 人觉得有帮助`, `${r.helpful || 0} found it helpful`)}</span>
      </div>
      <p className={`mt-2.5 max-w-[68ch] whitespace-pre-line break-words text-[15px] leading-relaxed ${r.hidden ? 'text-slate-600' : 'text-slate-900'}`}>{r.text}</p>
      {(stance || r.represents) && <div className="mt-2.5 flex flex-wrap gap-1.5">
        {stance && <span className={`${chip} ring-1 ring-inset ${stance.cls}`}>{L(stance)}</span>}
        {r.represents && <span className={`${chip} bg-orange-50 text-orange-900 ring-1 ring-inset ring-orange-200`}>{t('自己代理此楼盘', 'Sells this project')}</span>}
      </div>}
      {asking ? (
        <div className="mt-3 rounded-lg bg-rose-50 p-3 ring-1 ring-rose-200" role="group">
          <p className="text-[14px] text-rose-950">{t(`隐藏后买家看不到这条评语，并扣中介 ${clawback(r)} 分。之后可以恢复。`, `Buyers will not see this comment and the agent loses ${clawback(r)} points. You can restore it later.`)}</p>
          <div className="mt-2.5 flex gap-2"><Btn v="dangerSolid" autoFocus disabled={busy} onClick={() => run('hide')} data-testid="admin-hide-confirm">{t('隐藏评语', 'Hide comment')}</Btn><Btn v="quiet" onClick={() => setAsking(false)}>{t('取消', 'Cancel')}</Btn></div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {!r.hidden && <Btn disabled={busy} onClick={() => run(r.featured ? 'unfeature' : 'feature')} data-testid="admin-feature"><IcStar size={16} filled={r.featured} />{r.featured ? t('取消精选', 'Unfeature') : r.featured_paid ? t('设为精选', 'Feature') : t(`设为精选（+${POINTS.featured} 分）`, `Feature (+${POINTS.featured} pts)`)}</Btn>}
          {r.hidden ? <Btn disabled={busy} onClick={() => run('unhide')} data-testid="admin-unhide"><IcEye size={16} />{t('恢复显示', 'Restore')}</Btn>
            : <Btn v="danger" disabled={busy} onClick={() => setAsking(true)} data-testid="admin-hide"><IcEyeOff size={16} />{t('隐藏…', 'Hide…')}</Btn>}
        </div>
      )}
    </li>
  )
}

export function Comments({ reviews, agents, agentId, busy, act }) {
  const { t } = useLang()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const byId = new Map(agents.map(a => [a.id, a]))
  const only = agentId && byId.get(agentId)
  const needle = q.trim().toLowerCase()
  const base = reviews.filter(r => (!agentId || r.agent_id === agentId)
    && (!needle || [projectOf(r.project).name, r.text, byId.get(r.agent_id)?.name, byId.get(r.agent_id)?.ren].some(x => String(x || '').toLowerCase().includes(needle))))
  const tests = { all: () => true, shown: r => !r.hidden, featured: r => r.featured, represents: r => r.represents, hidden: r => r.hidden }
  const names = { all: t('全部', 'All'), shown: t('公开中', 'Public'), featured: t('精选', 'Featured'), represents: t('自己代理', 'Own listing'), hidden: t('已隐藏', 'Hidden') }
  const list = base.filter(tests[filter])
  return (
    <div className="h-full overflow-y-auto bg-white">
      <div className="mx-auto max-w-[860px] px-4 py-4 sm:px-6 lg:py-6">
        <div className="space-y-2.5">
          <Search value={q} onChange={setQ} label={t('搜索楼盘、中介或内容', 'Search project, agent or text')} testid="admin-review-search" />
          <Filters label={t('筛选评语', 'Filter comments')} value={filter} onChange={setFilter} items={Object.keys(tests).map(k => [k, names[k], base.filter(tests[k]).length])} />
          {agentId && <a href="#/admin?view=reviews" className={btn('neutral')}>{t(`只看 ${only?.name || agentId}`, `Only ${only?.name || agentId}`)}<IcX size={14} /><span className="sr-only">{t('清除筛选', 'Clear filter')}</span></a>}
        </div>
        {list.length ? <ul className="mt-2 divide-y divide-slate-200">{list.map(r => <Comment key={r.id} r={r} agent={byId.get(r.agent_id)} busy={busy} act={act} />)}</ul>
          : <p className="py-16 text-center text-[14px] text-slate-700">{reviews.length ? t('没有符合条件的评语。', 'No comments match.') : t('还没有评语。中介通过审核后，就能在楼盘页面写评语，这里会自动出现。', 'No comments yet. Approved agents can write them on project pages, and they show up here.')}</p>}
      </div>
    </div>
  )
}
