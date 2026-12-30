// Agent list beside the detail pane. The pending queue shows the longest wait first; "all agents" adds search and status filters.
import { useLang } from '../../lib/i18n.jsx'
import { TierBadge } from '../AgentReviews.jsx'
import { STATUS, StatusChip, IcSearch, field, sinceText } from './kit.jsx'

export function Search({ value, onChange, label, testid }) {
  return (
    <div className="relative">
      <IcSearch size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
      <input type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={label} aria-label={label} data-testid={testid} className={`${field} h-11 lg:h-9 pl-9`} />
    </div>
  )
}

export function Filters({ items, value, onChange, label }) {
  return (
    <div className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 py-0.5 lg:flex-wrap" role="group" aria-label={label}>
      {items.map(([id, text, n]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
          className={`h-10 lg:h-8 shrink-0 rounded-lg px-2.5 text-[13px] font-medium ${value === id ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-200/70'}`}>
          {text} <span className={`tabular-nums ${value === id ? 'text-slate-300' : 'text-slate-600'}`}>{n}</span>
        </button>
      ))}
    </div>
  )
}

export function AgentRows({ agents, currentId, queue, onPick }) {
  const { t } = useLang()
  return (
    <ul className="space-y-0.5 p-2">
      {agents.map(a => (
        <li key={a.id}>
          <button type="button" onClick={() => onPick(a.id)} aria-current={a.id === currentId ? 'true' : undefined} data-testid="admin-agent"
            className={`w-full rounded-lg px-3 py-2.5 text-left ${a.id === currentId ? 'bg-blue-100/70' : 'hover:bg-slate-200/50'}`}>
            <span className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-slate-900">{a.name}</span>
              {queue ? <span className="shrink-0 text-[12px] text-slate-600">{t(`等了 ${sinceText(a.submitted_at || a.created_at, t)}`, `${sinceText(a.submitted_at || a.created_at, t)}`)}</span> : <StatusChip status={a.status} />}
            </span>
            <span className="mt-0.5 flex items-center gap-2 text-[13px] text-slate-600">
              <span className="min-w-0 flex-1 truncate">{a.ren} · {a.agency}</span>
              {!queue && a.status === 'approved' && <span className="flex shrink-0 items-center gap-1.5 tabular-nums"><TierBadge tier={a.tier} />{a.points}</span>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

export const STATUS_ORDER = Object.keys(STATUS)
