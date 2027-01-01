// Rental listings entered by owners: take a fake one off the site, or put it back.
import { useState } from 'react'
import { useLang } from '../../lib/i18n.jsx'
import { useUnitText } from '../UnitRentals.jsx'
import { Search, Filters } from './AgentList.jsx'
import { Btn, chip, IcEye, IcEyeOff, IcExternal, agoText, projectOf } from './kit.jsx'

function Unit({ u, agent, same, busy, act }) {
  const { t } = useLang()
  const unitText = useUnitText()
  const [asking, setAsking] = useState(false)
  const project = projectOf(u.project)
  const run = async action => { if (await act({ action, id: u.id })) setAsking(false) }
  return (
    <li className="py-5" data-testid="admin-unit">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h3 className="text-[15px] font-semibold text-slate-900">{project.href
          ? <a href={project.href} className="inline-flex items-center gap-1 hover:text-blue-700 hover:underline">{project.name}<IcExternal size={14} className="text-slate-500" /></a> : project.name}</h3>
        {u.hidden ? <span className={`${chip} bg-rose-100 text-rose-900`}><IcEyeOff size={13} />{t('已隐藏', 'Hidden')}</span>
          : u.live ? <span className={`${chip} bg-emerald-100 text-emerald-900`}>{t('公开中', 'Public')}</span>
          : <span className={`${chip} bg-slate-200 text-slate-800`}>{t('已过期', 'Expired')}</span>}
      </div>
      <p className="mt-1 text-[15px] text-slate-900">RM {Number(u.rent).toLocaleString('en-MY')}{t('/月', '/month')} · {unitText(u)}</p>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-slate-600">
        <span>{t(`${agoText(u.created_at, t)}登记`, `Listed ${agoText(u.created_at, t)}`)}</span>
        <span>·</span>
        {agent ? <span>{t('授权中介', 'Agent')}: <a href={`#/admin?view=agents&id=${agent.id}`} className="font-medium text-slate-800 hover:text-blue-700 hover:underline">{agent.name}</a></span> : <span>{t('没有授权中介', 'No agent authorised')}</span>}
        {same > 1 && <><span>·</span><span>{t(`同一账号登记了 ${same} 个单位`, `${same} units from the same account`)}</span></>}
      </div>
      {asking ? (
        <div className="mt-3 rounded-lg bg-rose-50 p-3 ring-1 ring-rose-200" role="group">
          <p className="text-[14px] text-rose-950">{t('隐藏后租客和中介都看不到这条登记，业主会看到「平台已下架」。之后可以恢复。', 'Tenants and agents will no longer see this listing, and the owner sees “Taken down”. You can restore it later.')}</p>
          <div className="mt-2.5 flex gap-2"><Btn v="dangerSolid" autoFocus disabled={busy} onClick={() => run('hide_unit')} data-testid="admin-unit-hide-confirm">{t('隐藏登记', 'Hide listing')}</Btn><Btn v="quiet" onClick={() => setAsking(false)}>{t('取消', 'Cancel')}</Btn></div>
        </div>
      ) : (
        <div className="mt-3">
          {u.hidden ? <Btn disabled={busy} onClick={() => run('unhide_unit')} data-testid="admin-unit-unhide"><IcEye size={16} />{t('恢复显示', 'Restore')}</Btn>
            : <Btn v="danger" disabled={busy} onClick={() => setAsking(true)} data-testid="admin-unit-hide"><IcEyeOff size={16} />{t('隐藏…', 'Hide…')}</Btn>}
        </div>
      )}
    </li>
  )
}

export function Rentals({ units, agents, busy, act }) {
  const { t } = useLang()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const byId = new Map(agents.map(a => [a.id, a]))
  const perOwner = units.reduce((m, u) => m.set(u.owner, (m.get(u.owner) || 0) + 1), new Map())
  const needle = q.trim().toLowerCase()
  const base = units.filter(u => !needle || [projectOf(u.project).name, byId.get(u.agent_id)?.name].some(x => String(x || '').toLowerCase().includes(needle)))
  const tests = { all: () => true, live: u => u.live, expired: u => !u.live && !u.hidden, hidden: u => u.hidden }
  const names = { all: t('全部', 'All'), live: t('公开中', 'Public'), expired: t('已过期', 'Expired'), hidden: t('已隐藏', 'Hidden') }
  const list = base.filter(tests[filter])
  return (
    <div className="h-full overflow-y-auto bg-white">
      <div className="mx-auto max-w-[860px] px-4 py-4 sm:px-6 lg:py-6">
        <div className="space-y-2.5">
          <Search value={q} onChange={setQ} label={t('搜索楼盘或中介', 'Search project or agent')} testid="admin-unit-search" />
          <Filters label={t('筛选出租登记', 'Filter listings')} value={filter} onChange={setFilter} items={Object.keys(tests).map(k => [k, names[k], base.filter(tests[k]).length])} />
        </div>
        {list.length ? <ul className="mt-2 divide-y divide-slate-200">{list.map(u => <Unit key={u.id} u={u} agent={byId.get(u.agent_id)} same={perOwner.get(u.owner)} busy={busy} act={act} />)}</ul>
          : <p className="py-16 text-center text-[14px] text-slate-700">{units.length ? t('没有符合条件的登记。', 'No listings match.') : t('还没有业主登记出租单位。', 'No owner has listed a unit yet.')}</p>}
      </div>
    </div>
  )
}
