import { useEffect, useState } from 'react'
import { useLang } from '../lib/i18n.jsx'
import { TierBadge, STANCE } from '../components/AgentReviews.jsx'

const KEY = 'mpi-admin-token'
const BOVAEA = 'https://lppeh.gov.my/' // site menu: Search Registered Persons

const lockDuration = async r => {
  const d = await r.json().catch(() => null)
  const seconds = Number(d?.retry_after || r.headers.get('Retry-After'))
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 900
}

function useAdmin() {
  const [tok, setTok] = useState(() => { try { return sessionStorage.getItem(KEY) || '' } catch { return '' } })
  const [lockedUntil, setLockedUntil] = useState(0)
  const save = v => { setTok(v); try { v ? sessionStorage.setItem(KEY, v) : sessionStorage.removeItem(KEY) } catch {} }
  const lock = async r => {
    const seconds = await lockDuration(r)
    setLockedUntil(Date.now() + seconds * 1000)
    save('')
  }
  useEffect(() => {
    if (!lockedUntil) return
    const timer = setTimeout(() => setLockedUntil(0), Math.max(0, lockedUntil - Date.now()))
    return () => clearTimeout(timer)
  }, [lockedUntil])
  const call = async (path, opts = {}) => {
    const r = await fetch(path, { ...opts, headers: { Authorization: `Bearer ${tok}`, ...(opts.body ? { 'Content-Type': 'application/json' } : {}) } }).catch(() => null)
    if (!r) return { ok: false }
    if (r.status === 429) { await lock(r); return { ok: false, error: 'too_many_attempts' } }
    if (r.status === 401) { save(''); return { ok: false } }
    const data = await r.json().catch(() => null)
    return data && typeof data === 'object' && !Array.isArray(data) ? { ...data, ok: r.ok && data.ok !== false } : { ok: false }
  }
  return { tok, save, call, lock, lockedUntil }
}

function Doc({ path, tok, onLock }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let url = ''
    fetch(`/api/admin?doc=${encodeURIComponent(path)}`, { headers: { Authorization: `Bearer ${tok}` } })
      .then(r => {
        if (r.status === 429) { onLock(r); return null }
        return r.ok ? r.blob() : null
      }).catch(() => null).then(b => { if (b) { url = URL.createObjectURL(b); setSrc(url) } })
    return () => url && URL.revokeObjectURL(url)
  }, [path, tok])
  return src ? <a href={src} target="_blank" rel="noopener"><img src={src} alt="" className="h-28 w-44 rounded-lg object-cover ring-1 ring-slate-200" data-testid="admin-doc" /></a>
    : <div className="h-28 w-44 rounded-lg bg-slate-100" />
}

/** #/admin — check agents' REN card + business card, approve or reject, and moderate comments. Needs ADMIN_TOKEN. */
export default function AdminPage() {
  const { t, L } = useLang()
  const { tok, save, call, lock, lockedUntil } = useAdmin()
  const [input, setInput] = useState('')
  const [tab, setTab] = useState('pending')
  const [agents, setAgents] = useState(null)
  const [reviews, setReviews] = useState(null)
  const [n, setN] = useState(0)
  const [problem, setProblem] = useState('')
  useEffect(() => {
    if (!tok) return
    const note = r => setProblem(r.ok ? '' : (r.error || 'error'))
    if (tab === 'reviews') call('/api/admin?view=reviews').then(r => { note(r); setReviews(r.reviews || []) })
    else call(`/api/admin?view=agents${tab === 'pending' ? '&status=pending' : ''}`).then(r => { note(r); setAgents(r.agents || []) })
  }, [tok, tab, n])
  const act = async body => { await call('/api/admin', { method: 'POST', body: JSON.stringify(body) }); setN(x => x + 1) }

  if (!tok) return (
    <form onSubmit={e => { e.preventDefault(); if (lockedUntil > Date.now()) return; save(input.trim()) }} className="max-w-sm mx-auto mt-20 p-5 rounded-2xl bg-white ring-1 ring-slate-200 space-y-3" data-testid="admin-login">
      <h1 className="text-[18px] font-semibold">{t('后台登录', 'Admin sign in')}</h1>
      {lockedUntil > 0 && (
        <p className="rounded-xl bg-rose-50 px-3 py-2.5 text-[13px] text-rose-800 ring-1 ring-rose-200" role="alert" data-testid="admin-locked">
          {t(`尝试失败次数过多，后台已暂时锁定。请在约 ${Math.max(1, Math.ceil((lockedUntil - Date.now()) / 60000))} 分钟后再试。`,
            `Too many failed attempts. Admin access is temporarily locked. Please try again in about ${Math.max(1, Math.ceil((lockedUntil - Date.now()) / 60000))} minutes.`)}
        </p>
      )}
      <input type="password" value={input} onChange={e => setInput(e.target.value)} placeholder="ADMIN_TOKEN" className="h-11 w-full rounded-xl border border-slate-300 px-3" data-testid="admin-token" />
      <button disabled={lockedUntil > 0} className="h-11 w-full rounded-full bg-slate-900 text-white font-medium disabled:opacity-50">{t('进入', 'Enter')}</button>
    </form>
  )

  const tabBtn = (id, zh, en) => (
    <button onClick={() => setTab(id)} className={`h-9 rounded-full px-4 text-[13px] font-semibold ${tab === id ? 'bg-slate-900 text-white' : 'bg-white ring-1 ring-slate-300'}`}>{t(zh, en)}</button>
  )
  return (
    <div className="min-h-full bg-[#f6f7f8]">
      <main className="max-w-4xl mx-auto p-4 space-y-3" data-testid="admin">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-[20px] font-semibold mr-auto">{t('中介评语后台', 'Agent comments admin')}</h1>
          {tabBtn('pending', '待审核', 'Pending')}{tabBtn('all', '全部中介', 'All agents')}{tabBtn('reviews', '评语', 'Comments')}
          <button onClick={() => save('')} className="h-9 px-3 text-[13px] text-slate-600">{t('退出', 'Sign out')}</button>
        </div>
        {problem && (
          <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] text-amber-900 ring-1 ring-amber-200" role="status" data-testid="admin-problem">
            {problem === 'admin_not_configured' ? t('后台还没设置管理员密钥（ADMIN_TOKEN），暂时不能使用。', 'The admin key (ADMIN_TOKEN) is not set yet, so the back office is not available.')
              : problem === 'storage_not_configured' ? t('后台存储还没连接，暂时不能使用。', 'Storage is not connected yet, so the back office is not available.')
              : t('暂时读取不了数据，请稍后再试。', 'Could not load data right now. Please try again later.')}
          </p>
        )}
        {tab !== 'reviews' ? (
          <>
            <p className="text-[13px] text-slate-600">{t('核实方法：在 BOVAEA 官网搜索 REN 号码或姓名，确认姓名、REN 号码、所属公司与上传的 REN 卡和名片一致，且证件在有效期内。',
              'How to check: search the REN number or name on the BOVAEA site and confirm the name, REN number and firm match the uploaded REN card and business card, and that the card is still valid.')}{' '}
              <a href={BOVAEA} target="_blank" rel="noopener" className="font-medium text-blue-700 underline">BOVAEA / LPPEH</a></p>
            {agents === null ? <div className="h-24 rounded-xl bg-white animate-pulse" /> : agents.length === 0 ? <p className="text-[14px] text-slate-600">{t('没有记录。', 'Nothing here.')}</p> : (
              <ul className="space-y-2.5">{agents.map(a => (
                <li key={a.id} className="rounded-xl bg-white p-4 ring-1 ring-slate-200" data-testid="admin-agent">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{a.name}</span><span className="text-[13px]">{a.ren}</span><TierBadge tier={a.tier} />
                    <span className="text-[12px] rounded-full bg-slate-100 px-2 py-0.5">{a.status}</span>
                    <span className="text-[12px] text-slate-500 ml-auto">{a.points} {t('分', 'pts')}</span>
                  </div>
                  <div className="text-[13px] text-slate-600">{a.agency}{a.agency_reg ? ` (${a.agency_reg})` : ''} · {a.phone} · {a.email}</div>
                  <div className="mt-2 flex flex-wrap gap-2">{a.docs && <><Doc path={a.docs.ren_card} tok={tok} onLock={lock} /><Doc path={a.docs.business_card} tok={tok} onLock={lock} /></>}</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {a.status !== 'approved' && <button onClick={() => act({ action: 'approve', agent_id: a.id })} className="h-9 rounded-full bg-emerald-600 px-4 text-[13px] font-medium text-white" data-testid="admin-approve">{t('通过', 'Approve')}</button>}
                    {a.status !== 'rejected' && <button onClick={() => { const reason = window.prompt(t('拒绝原因（会显示给中介）', 'Reason (shown to the agent)')) ; if (reason !== null) act({ action: 'reject', agent_id: a.id, reason }) }} className="h-9 rounded-full bg-white px-4 text-[13px] font-medium ring-1 ring-rose-300 text-rose-700">{t('拒绝', 'Reject')}</button>}
                    {a.status === 'approved' && <button onClick={() => act({ action: 'suspend', agent_id: a.id })} className="h-9 rounded-full bg-white px-4 text-[13px] font-medium ring-1 ring-slate-300">{t('暂停', 'Suspend')}</button>}
                    <button onClick={() => { const d = window.prompt(t('调整积分（例如 20 或 -20）', 'Adjust points (e.g. 20 or -20)')); if (d) act({ action: 'points', agent_id: a.id, delta: Number(d), reason: 'manual' }) }} className="h-9 rounded-full bg-white px-4 text-[13px] font-medium ring-1 ring-slate-300">{t('调整积分', 'Adjust points')}</button>
                  </div>
                </li>
              ))}</ul>
            )}
          </>
        ) : reviews === null ? <div className="h-24 rounded-xl bg-white animate-pulse" /> : reviews.length === 0 ? <p className="text-[14px] text-slate-600">{t('还没有评语。', 'No comments yet.')}</p> : (
          <ul className="space-y-2.5">{reviews.map(r => (
            <li key={r.id} className={`rounded-xl bg-white p-4 ring-1 ${r.hidden ? 'ring-rose-300 opacity-70' : 'ring-slate-200'}`} data-testid="admin-review">
              <div className="text-[12px] text-slate-500">{r.project} · {r.agent_id} · 👍 {r.helpful || 0} {r.featured ? '· ★' : ''} {r.hidden ? `· ${t('已隐藏', 'hidden')}` : ''}</div>
              {r.stance && <div className="text-[12px] font-medium">{L(STANCE[r.stance])}{r.represents ? t(' · 代理此楼盘', ' · represents') : ''}</div>}
              <p className="mt-1 text-[14px] whitespace-pre-line">{r.text}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button onClick={() => act({ action: r.featured ? 'unfeature' : 'feature', id: r.id })} className="h-8 rounded-full bg-white px-3 text-[13px] ring-1 ring-slate-300" data-testid="admin-feature">{r.featured ? t('取消精选', 'Unfeature') : t('设为精选', 'Feature')}</button>
                <button onClick={() => act({ action: r.hidden ? 'unhide' : 'hide', id: r.id })} className="h-8 rounded-full bg-white px-3 text-[13px] ring-1 ring-rose-300 text-rose-700">{r.hidden ? t('恢复', 'Unhide') : t('隐藏', 'Hide')}</button>
                <a href={`#/${r.project.startsWith('launch-') ? 'launch' : 'property'}/${r.project.replace(/^(launch|property)-/, '')}`} className="h-8 inline-flex items-center px-3 text-[13px] text-blue-700">{t('打开楼盘', 'Open project')}</a>
              </div>
            </li>
          ))}</ul>
        )}
      </main>
    </div>
  )
}
