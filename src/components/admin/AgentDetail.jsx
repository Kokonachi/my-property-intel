// One agent: check the uploads against what they typed in, decide, and manage points.
import { useState } from 'react'
import { useLang } from '../../lib/i18n.jsx'
import { TierBadge } from '../AgentReviews.jsx'
import { tierOf, nextTier } from '../../lib/agentTiers.js'
import { Docs } from './Docs.jsx'
import { Btn, btn, field, StatusChip, IcCopy, IcCheck, IcExternal, IcBack, agoText, dateText, pointsReason } from './kit.jsx'

const BOVAEA = 'https://lppeh.gov.my/' // site menu: Search Registered Persons
const waLink = n => `https://wa.me/${String(n).replace(/\D/g, '').replace(/^0/, '60')}`

const REASONS = {
  reject: [
    { zh: '照片不清楚，请重新拍摄', en: 'The photo is not clear. Please take it again' },
    { zh: '在 BOVAEA 查不到这个 REN 号码', en: 'This REN number is not on the BOVAEA register' },
    { zh: '姓名与 REN 卡不一致', en: 'The name does not match the REN card' },
    { zh: '公司与 REN 卡或名片不一致', en: 'The agency does not match the REN card or business card' },
    { zh: 'REN 卡已过期', en: 'The REN card has expired' },
  ],
  suspend: [
    { zh: 'REN 卡已过期', en: 'The REN card has expired' },
    { zh: '已离开所属公司', en: 'No longer with this agency' },
    { zh: '多次发布违规评论', en: 'Repeated comments that broke the rules' },
  ],
}

function Copy({ value }) {
  const { t } = useLang()
  const [done, setDone] = useState(false)
  const go = async () => { try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500) } catch {} }
  return (
    <button type="button" onClick={go} aria-label={t(`复制 ${value}`, `Copy ${value}`)}
      className={`grid h-11 w-11 lg:h-8 lg:w-8 shrink-0 place-items-center rounded-lg hover:bg-slate-100 ${done ? 'text-emerald-700' : 'text-slate-600'}`}>
      {done ? <IcCheck size={16} /> : <IcCopy size={16} />}
    </button>
  )
}

function Section({ title, aside, children }) {
  return (
    <section className="border-t border-slate-200 pt-5 mt-6">
      <div className="mb-3 flex items-center justify-between gap-3"><h3 className="text-[15px] font-semibold text-slate-900">{title}</h3>{aside}</div>
      {children}
    </section>
  )
}

function CheckList({ agent, ticks, setTicks }) {
  const { t } = useLang()
  const rows = [
    ['name', t('姓名', 'Name'), agent.name, true],
    ['ren', t('REN 号码', 'REN no.'), agent.ren, true],
    ['agency', t('公司', 'Agency'), agent.agency + (agent.agency_reg ? ` · ${agent.agency_reg}` : ''), true],
    ['expiry', t('有效期', 'Expiry'), t('看 REN 卡上的日期', 'Read the date on the REN card'), false],
  ]
  return (
    <ul className="divide-y divide-slate-200 border-t border-slate-200">
      {rows.map(([k, label, value, copy]) => (
        <li key={k} className="flex items-center gap-2 py-1">
          <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
            <input type="checkbox" checked={!!ticks[k]} onChange={e => setTicks({ ...ticks, [k]: e.target.checked })} className="h-[18px] w-[18px] shrink-0 accent-blue-600" />
            <span className="w-[76px] shrink-0 text-[13px] text-slate-600">{label}</span>
            <span className={`min-w-0 break-words text-[14px] ${copy ? 'font-medium text-slate-900' : 'text-slate-700'}`}>{value}</span>
          </label>
          {copy && <Copy value={k === 'agency' ? agent.agency : value} />}
        </li>
      ))}
    </ul>
  )
}

function ReasonForm({ kind, busy, onCancel, onSubmit }) {
  const { t, L } = useLang()
  const [text, setText] = useState('')
  const reject = kind === 'reject'
  return (
    <form onSubmit={e => { e.preventDefault(); onSubmit(text.trim()) }} data-testid="admin-reason">
      <label htmlFor="admin-reason-text" className="text-[14px] font-semibold text-slate-900">{reject ? t('为什么拒绝？', 'Why reject?') : t('为什么暂停？', 'Why suspend?')}</label>
      <p className="text-[13px] text-slate-600">{reject ? t('中介会看到这段话，改好后可以重新提交。', 'The agent sees this and can fix it and submit again.') : t('中介会看到这段话。暂停期间评论不会公开显示。', 'The agent sees this. Their comments stay off the site while suspended.')}</p>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {REASONS[kind].map(r => (
          <button type="button" key={r.en} aria-pressed={text === L(r)} onClick={() => setText(L(r))}
            className={`min-h-9 lg:min-h-8 rounded-lg px-2.5 py-1 text-left text-[13px] ring-1 ring-inset ${text === L(r) ? 'bg-blue-50 text-blue-800 ring-blue-600' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'}`}>{L(r)}</button>
        ))}
      </div>
      <textarea id="admin-reason-text" rows={2} maxLength={300} value={text} onChange={e => setText(e.target.value)} placeholder={t('选一个原因，或自己写', 'Pick a reason or write your own')} className={`${field} mt-2.5 py-2`} />
      <div className="mt-2.5 flex gap-2">
        <Btn v="dangerSolid" type="submit" disabled={busy || !text.trim()} data-testid="admin-reason-submit">{busy ? t('处理中…', 'Working…') : reject ? t('拒绝申请', 'Reject application') : t('暂停账户', 'Suspend account')}</Btn>
        <Btn v="quiet" onClick={onCancel}>{t('取消', 'Cancel')}</Btn>
      </div>
    </form>
  )
}

function PointsForm({ agent, busy, onSubmit, onCancel }) {
  const { t, L } = useLang()
  const [delta, setDelta] = useState('')
  const [reason, setReason] = useState('')
  const d = Math.trunc(Number(delta))
  const valid = !!d && Math.abs(d) <= 1000
  const after = Math.max(0, agent.points + (valid ? d : 0))
  return (
    <form onSubmit={e => { e.preventDefault(); if (valid) onSubmit(d, reason.trim()) }} className="mt-4 rounded-lg bg-slate-50 p-4 ring-1 ring-slate-200" data-testid="admin-points-form">
      <div className="flex flex-wrap items-end gap-3">
        <label className="w-28 text-[13px] text-slate-700">{t('加减多少分', 'Points to add')}
          <input autoFocus type="number" min={-1000} max={1000} step={1} value={delta} onChange={e => setDelta(e.target.value)} placeholder="+20" className={`${field} mt-1 h-11 lg:h-9 tabular-nums`} data-testid="admin-points-delta" /></label>
        <label className="min-w-[180px] flex-1 text-[13px] text-slate-700">{t('原因（中介会看到）', 'Reason (the agent sees it)')}
          <input value={reason} maxLength={80} onChange={e => setReason(e.target.value)} placeholder={t('例如：提供了成交价资料', 'For example: shared transacted prices')} className={`${field} mt-1 h-11 lg:h-9`} /></label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Btn v="primary" type="submit" disabled={busy || !valid} data-testid="admin-points-submit">{busy ? t('处理中…', 'Working…') : t('保存积分', 'Save points')}</Btn>
        <Btn v="quiet" onClick={onCancel}>{t('取消', 'Cancel')}</Btn>
        <span className="text-[13px] text-slate-700 tabular-nums" aria-live="polite">
          {valid ? t(`${agent.points} → ${after} 分，${L(tierOf(after))}`, `${agent.points} → ${after} pts, ${L(tierOf(after))}`) : delta && t('请输入 -1000 到 1000 之间的整数，不能是 0', 'Enter a whole number from -1000 to 1000, not 0')}
        </span>
      </div>
    </form>
  )
}

function Points({ agent, busy, act }) {
  const { t, L, lang } = useLang()
  const [edit, setEdit] = useState(false)
  const next = nextTier(agent.points)
  const log = agent.points_log || []
  return (
    <Section title={t('积分', 'Points')} aside={!edit && <Btn onClick={() => setEdit(true)} data-testid="admin-points">{t('调整积分', 'Adjust points')}</Btn>}>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-[24px] font-semibold leading-none tabular-nums text-slate-900" data-testid="admin-points-total">{agent.points}</span>
        <TierBadge tier={agent.tier} />
        <span className="text-[13px] text-slate-600">{next ? t(`再 ${next.min - agent.points} 分升到${next.zh}`, `${next.min - agent.points} more to ${L(next)}`) : t('已是最高等级', 'Top tier')}</span>
      </div>
      {edit && <PointsForm agent={agent} busy={busy} onCancel={() => setEdit(false)}
        onSubmit={async (delta, reason) => { if (await act({ action: 'points', agent_id: agent.id, delta, reason: reason || 'manual' })) setEdit(false) }} />}
      {log.length > 0 && (
        <ul className="mt-4 divide-y divide-slate-100 text-[13px]">
          {log.slice(0, 8).map((l, i) => (
            <li key={i} className="flex items-baseline gap-3 py-1.5">
              <span className="min-w-0 flex-1 break-words text-slate-800">{pointsReason(l.reason, t)}</span>
              <span className="shrink-0 text-slate-600">{dateText(l.at, lang)}</span>
              <span className={`w-10 shrink-0 text-right font-medium tabular-nums ${l.delta < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>{l.delta > 0 ? '+' : ''}{l.delta}</span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

/** Mount with key={agent.id} so ticks and open forms never carry over to the next agent. */
export function AgentDetail({ agent, comments, busy, act, onBack }) {
  const { t } = useLang()
  const [ticks, setTicks] = useState({})
  const [asking, setAsking] = useState(null)
  const pending = agent.status === 'pending'
  const ticked = Object.values(ticks).filter(Boolean).length
  const decide = async (action, reason) => { if (await act({ action, agent_id: agent.id, reason })) setAsking(null) }

  const check = (
    <>
      <Docs agent={agent} />
      {pending && (
        <div className="mt-6">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[15px] font-semibold text-slate-900">{t('逐项核对', 'Check each item')}</h3>
            <a href={BOVAEA} target="_blank" rel="noopener" className={btn('neutral')}>{t('去 BOVAEA 查名册', 'Search the BOVAEA register')}<IcExternal size={15} /></a>
          </div>
          <CheckList agent={agent} ticks={ticks} setTicks={setTicks} />
        </div>
      )}
    </>
  )
  return (
    <article className="flex h-full min-h-0 flex-col bg-white" data-testid="admin-agent-detail">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[760px] px-4 py-4 sm:px-6 lg:py-6">
          {onBack && <button type="button" onClick={onBack} className="-ml-2 mb-2 inline-flex h-11 items-center gap-1 rounded-lg pr-3 pl-1 text-[14px] font-medium text-blue-700"><IcBack size={18} />{t('返回列表', 'Back to list')}</button>}
          <header className="mb-5">
            <div className="flex flex-wrap items-center gap-2"><h2 className="text-[20px] font-semibold leading-tight text-slate-900">{agent.name}</h2><StatusChip status={agent.status} /></div>
            <p className="mt-1 text-[14px] text-slate-600">{agent.ren} · {agent.agency}{agent.submitted_at || agent.created_at ? ` · ${t(`${agoText(agent.submitted_at || agent.created_at, t)}提交`, `submitted ${agoText(agent.submitted_at || agent.created_at, t)}`)}` : ''}</p>
            {agent.reject_reason && !pending && <p className="mt-3 rounded-lg bg-slate-100 px-3 py-2 text-[14px] text-slate-800">{t('原因：', 'Reason: ')}{agent.reject_reason}</p>}
          </header>
          {pending && check}
          {!pending && <Points agent={agent} busy={busy} act={act} />}
          {!pending && (
            <Section title={t('评论', 'Comments')} aside={comments > 0 && <a href={`#/admin?view=reviews&agent=${agent.id}`} className={btn('neutral')}>{t('查看评论', 'View comments')}</a>}>
              <p className="text-[14px] text-slate-700">{comments ? t(`写了 ${comments} 条评论。`, `${comments} comment${comments > 1 ? 's' : ''} written.`) : t('还没有写过评论。', 'No comments yet.')}</p>
            </Section>
          )}
          <Section title={t('联系方式', 'Contact')}>
            <dl className="grid gap-x-6 gap-y-2 text-[14px] sm:grid-cols-2">
              <div><dt className="text-[13px] text-slate-600">{t('手机', 'Mobile')}</dt><dd><a className="text-blue-700 hover:underline" href={`tel:${String(agent.phone).replace(/[^\d+]/g, '')}`}>{agent.phone}</a></dd></div>
              <div><dt className="text-[13px] text-slate-600">WhatsApp</dt><dd><a className="text-blue-700 hover:underline" href={waLink(agent.whatsapp || agent.phone)} target="_blank" rel="noopener">{agent.whatsapp || agent.phone}</a></dd></div>
              <div className="min-w-0 sm:col-span-2"><dt className="text-[13px] text-slate-600">{t('邮箱', 'Email')}</dt><dd className="break-all"><a className="text-blue-700 hover:underline" href={`mailto:${agent.email}`}>{agent.email}</a></dd></div>
              <div className="min-w-0 sm:col-span-2" data-testid="admin-google-account"><dt className="text-[13px] text-slate-600">Google</dt><dd className="break-all">{agent.google_linked ? agent.google_email : t('旧账号，尚未关联 Google', 'Legacy account, Google not linked')}</dd></div>
            </dl>
          </Section>
          {!pending && <Section title={t('证件', 'Documents')}>{check}</Section>}
        </div>
      </div>
      <div className="border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto max-w-[760px] px-4 py-3 sm:px-6">
          {asking ? <ReasonForm key={asking} kind={asking} busy={busy} onCancel={() => setAsking(null)} onSubmit={r => decide(asking, r)} /> : (
            <div className="flex items-center gap-2">
              {agent.status !== 'approved' && <Btn v="primary" className="max-lg:flex-1 lg:min-w-28" disabled={busy} onClick={() => decide('approve')} data-testid="admin-approve">{busy ? t('处理中…', 'Working…') : pending ? t('通过', 'Approve') : agent.status === 'suspended' ? t('恢复账户', 'Restore account') : t('改为通过', 'Approve instead')}</Btn>}
              {pending && <Btn v="danger" className="max-lg:flex-1 lg:min-w-24" disabled={busy} onClick={() => setAsking('reject')} data-testid="admin-reject">{t('拒绝…', 'Reject…')}</Btn>}
              {agent.status === 'approved' && <Btn v="danger" disabled={busy} onClick={() => setAsking('suspend')} data-testid="admin-suspend">{t('暂停账户…', 'Suspend account…')}</Btn>}
              {pending && <span className={`ml-auto shrink-0 text-[13px] tabular-nums ${ticked === 4 ? 'font-medium text-emerald-700' : 'text-slate-600'}`}>{t(`已核对 ${ticked}/4`, `${ticked}/4 checked`)}</span>}
            </div>
          )}
        </div>
      </div>
    </article>
  )
}
