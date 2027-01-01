import { useEffect, useMemo, useRef, useState } from 'react'
import { useLang, LangToggle } from '../lib/i18n.jsx'
import { safeAgent, isRecord } from '../lib/agentApi.js'
import { DocLoader } from '../components/admin/Docs.jsx'
import { AgentDetail } from '../components/admin/AgentDetail.jsx'
import { AgentRows, Filters, Search, STATUS_ORDER } from '../components/admin/AgentList.jsx'
import { Comments } from '../components/admin/Comments.jsx'
import { Rentals } from '../components/admin/Rentals.jsx'
import { Btn, field, STATUS, IcShield, IcUsers, IcComment, IcHome, IcRotate, IcLogout, IcExternal, IcCopy, IcCheck, IcEye, IcEyeOff, sinceText } from '../components/admin/kit.jsx'

const KEY = 'mpi-admin-token'
const VIEWS = ['pending', 'agents', 'reviews', 'rentals']

/** One call to /api/admin. Returns { ok, status, ...data }; error is always set when ok is false. */
async function request(tok, query, body) {
  const r = await fetch(`/api/admin${query}`, {
    method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined,
    headers: { Authorization: `Bearer ${tok}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
  }).catch(() => null)
  if (!r) return { ok: false, status: 0, error: 'network' }
  const d = await r.json().catch(() => null)
  const data = isRecord(d) ? d : {}
  const ok = r.ok && data.ok === true
  const wait = Number(data.retry_after || r.headers.get('Retry-After'))
  return { ...data, ok, status: r.status, error: ok ? null : String(data.error || 'error'), retry: wait > 0 ? Math.ceil(wait) : 900 }
}

/** View and selection live in the hash (#/admin?view=agents&id=…), so back and refresh work. */
function useRoute() {
  const read = () => {
    const p = new URLSearchParams((window.location.hash.split('?')[1]) || '')
    return { view: VIEWS.includes(p.get('view')) ? p.get('view') : 'pending', id: p.get('id'), agent: p.get('agent') }
  }
  const [route, setRoute] = useState(read)
  useEffect(() => { const on = () => setRoute(read()); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on) }, [])
  return route
}
const go = (view, id) => { window.location.hash = `/admin?view=${view}${id ? `&id=${id}` : ''}` }

function useWide() {
  const mq = '(min-width: 1024px)'
  const [wide, setWide] = useState(() => window.matchMedia(mq).matches)
  useEffect(() => { const m = window.matchMedia(mq); const on = () => setWide(m.matches); m.addEventListener('change', on); return () => m.removeEventListener('change', on) }, [])
  return wide
}

function useProblemText() {
  const { t } = useLang()
  return e => ({
    unauthorized: t('密钥不对，请检查后再试。', 'That key is not right. Check it and try again.'),
    expired: t('登录已失效，请重新输入密钥。', 'You have been signed out. Enter the key again.'),
    network: t('连不上服务器，请检查网络后重试。', 'Cannot reach the server. Check your connection and retry.'),
    admin_not_configured: t('后台还没设置管理员密钥（ADMIN_TOKEN），暂时不能使用。', 'The admin key (ADMIN_TOKEN) is not set yet, so the back office is not available.'),
    storage_not_configured: t('后台存储还没连接，暂时不能使用。', 'Storage is not connected yet, so the back office is not available.'),
  }[e] || t('暂时读取不了数据，请稍后再试。', 'Could not load data right now. Please try again later.'))
}

function Login({ onLogin, busy, problem, lockedUntil }) {
  const { t } = useLang()
  const text = useProblemText()
  const [key, setKey] = useState('')
  const [show, setShow] = useState(false)
  const locked = lockedUntil > Date.now()
  const min = Math.max(1, Math.ceil((lockedUntil - Date.now()) / 60000))
  const message = locked ? t(`尝试失败次数过多，后台已暂时锁定。请在约 ${min} 分钟后再试。`, `Too many failed attempts. Admin access is temporarily locked. Please try again in about ${min} minutes.`) : problem ? text(problem) : ''
  return (
    <div className="grid min-h-dvh place-items-center bg-slate-900 p-4">
      <form onSubmit={e => { e.preventDefault(); if (!locked && key.trim()) onLogin(key.trim()) }} className="w-full max-w-[380px] rounded-2xl bg-white p-6" data-testid="admin-login">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-[20px] font-semibold text-slate-900">{t('登录后台', 'Sign in to the back office')}</h1><LangToggle className="shadow-none" />
        </div>
        <p className="mt-1 text-[14px] text-slate-600">{t('审核中介，管理评论、出租登记和积分。', 'Review agents, moderate comments and rental listings, manage points.')}</p>
        <label htmlFor="admin-key" className="mt-5 block text-[13px] font-medium text-slate-800">{t('管理员密钥', 'Admin key')}</label>
        <div className="relative mt-1.5">
          <input id="admin-key" type={show ? 'text' : 'password'} value={key} onChange={e => setKey(e.target.value)} autoComplete="current-password" autoFocus aria-invalid={!!message} aria-describedby={message ? 'admin-login-msg' : undefined} className={`${field} h-11 pr-12`} data-testid="admin-token" />
          <button type="button" onClick={() => setShow(!show)} aria-label={show ? t('隐藏密钥', 'Hide key') : t('显示密钥', 'Show key')} className="absolute right-0 top-0 grid h-11 w-11 place-items-center text-slate-600 hover:text-slate-900">{show ? <IcEyeOff /> : <IcEye />}</button>
        </div>
        {message && <p id="admin-login-msg" role="alert" className="mt-2 text-[13px] text-rose-700" data-testid={locked ? 'admin-locked' : 'admin-problem'}>{message}</p>}
        <Btn v="primary" type="submit" disabled={busy || locked || !key.trim()} className="mt-4 w-full !h-11 !text-[15px]">{busy ? t('登录中…', 'Signing in…') : t('登录', 'Sign in')}</Btn>
        <a href="#/" className="mt-4 block text-center text-[13px] text-slate-600 hover:text-slate-900 hover:underline">{t('返回网站', 'Back to the site')}</a>
      </form>
    </div>
  )
}

function InviteLink() {
  const { t } = useLang()
  const [done, setDone] = useState(false)
  const url = `${window.location.origin}/#/me/agent`
  const copy = async () => { try { await navigator.clipboard.writeText(url); setDone(true); setTimeout(() => setDone(false), 2000) } catch {} }
  return <Btn onClick={copy} data-testid="admin-invite">{done ? <IcCheck size={16} /> : <IcCopy size={16} />}{done ? t('已复制', 'Copied') : t('复制中介注册链接', 'Copy agent sign-up link')}</Btn>
}

function Empty({ title, children }) {
  return <div className="grid h-full place-items-center bg-white p-6"><div className="max-w-[42ch] pb-16 text-center"><h2 className="text-[18px] font-semibold text-slate-900">{title}</h2><div className="mt-2 space-y-4 text-[14px] leading-relaxed text-slate-700">{children}</div></div></div>
}

function Loading() {
  return <div className="flex h-full" aria-busy="true"><div className="w-full space-y-3 p-4 lg:w-[320px]">{[0, 1, 2, 3].map(i => <div key={i} className="h-14 rounded-lg bg-slate-200/70 animate-pulse" />)}</div><div className="hidden flex-1 bg-white lg:block" /></div>
}

function Agents({ view, all, reviews, route, busy, act }) {
  const { t, L } = useLang()
  const wide = useWide()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('all')
  const queue = view === 'pending'
  const needle = q.trim().toLowerCase()
  const waited = a => String(a.submitted_at || a.created_at || '')
  const found = queue ? all.filter(a => a.status === 'pending').sort((a, b) => waited(a).localeCompare(waited(b)))
    : all.filter(a => !needle || [a.name, a.ren, a.agency, a.phone, a.email].some(x => String(x || '').toLowerCase().includes(needle)))
  const list = queue || status === 'all' ? found : found.filter(a => a.status === status)
  const picked = (queue ? list : all).find(a => a.id === route.id) || null
  const current = picked || (wide ? list[0] : null) || null

  if (queue && !list.length) return (
    <Empty title={t('没有待审核的中介', 'No agents waiting')}>
      <p>{t('中介注册并上传 REN 卡和名片后，会出现在这里等你核对。可以把注册链接发给认识的中介。', 'Agents show up here after they register and upload their REN card and business card. Send the sign-up link to agents you know.')}</p><InviteLink />
    </Empty>
  )
  if (!queue && !all.length) return (
    <Empty title={t('还没有中介注册', 'No agents yet')}><p>{t('把注册链接发给持 REN 的中介，他们提交后就能在这里管理。', 'Send the sign-up link to licensed agents. You can manage them here once they apply.')}</p><InviteLink /></Empty>
  )
  return (
    <div className="flex h-full min-h-0">
      {(wide || !picked) && (
        <div className="flex w-full shrink-0 flex-col lg:w-[320px] lg:border-r lg:border-slate-200">
          {!queue && <div className="space-y-2.5 border-b border-slate-200 p-4 pb-2.5">
            <Search value={q} onChange={setQ} label={t('搜索姓名、REN 或公司', 'Search name, REN or agency')} testid="admin-agent-search" />
            <Filters label={t('按状态筛选', 'Filter by status')} value={status} onChange={setStatus}
              items={[['all', t('全部', 'All'), found.length], ...STATUS_ORDER.map(s => [s, L(STATUS[s]), found.filter(a => a.status === s).length])]} />
          </div>}
          <div className="min-h-0 flex-1 overflow-y-auto">
            {list.length ? <AgentRows agents={list} currentId={current?.id} queue={queue} onPick={id => go(view, id)} /> : <p className="px-4 py-10 text-center text-[14px] text-slate-700">{t('没有符合条件的中介。', 'No agents match.')}</p>}
          </div>
        </div>
      )}
      {current ? <div className="min-w-0 flex-1"><AgentDetail key={current.id} agent={current} comments={reviews.filter(r => r.agent_id === current.id).length} busy={busy} act={act} onBack={wide ? null : () => go(view)} /></div>
        : wide && <div className="flex-1 bg-white" />}
    </div>
  )
}

/** #/admin: check agents' REN card + business card, approve or reject, moderate comments, manage points. Needs ADMIN_TOKEN. */
export default function AdminPage() {
  const { t } = useLang()
  const text = useProblemText()
  const route = useRoute()
  const [tok, setTok] = useState(() => { try { return sessionStorage.getItem(KEY) || '' } catch { return '' } })
  const [data, setData] = useState(null) // { agents, reviews (agents' and users' comments), units }
  const [problem, setProblem] = useState('')
  const [lockedUntil, setLockedUntil] = useState(0)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [toast, setToast] = useState(null)
  const docs = useRef(new Map())

  const dropDocs = () => { docs.current.forEach(p => p.then(u => u && URL.revokeObjectURL(u))); docs.current.clear() }
  const signOut = (why = '') => {
    try { sessionStorage.removeItem(KEY) } catch {}
    dropDocs(); setTok(''); setData(null); setProblem(why); setToast(null)
  }
  /** Signs out on 401/429, which every call can return. True when the caller should stop. */
  const refused = (r, why) => {
    if (r.status === 429) { setLockedUntil(Date.now() + r.retry * 1000); signOut(); return true }
    if (r.status === 401) { signOut(why); return true }
    return false
  }
  async function load(key, why = 'expired') {
    setLoading(true)
    // Agents first and the rest after it, so a wrong key counts as one failed attempt, not four.
    const a = await request(key, '?view=agents')
    const more = a.ok ? await Promise.all(['reviews', 'comments', 'rentals'].map(v => request(key, `?view=${v}`))) : [a]
    const r = more.find(x => !x.ok) || more[0]
    setLoading(false)
    if (refused(r, why)) return false
    if (!r.ok) { setProblem(r.error); return false }
    setProblem('')
    const rows = v => (Array.isArray(v) ? v : []).filter(x => isRecord(x) && typeof x.id === 'string' && typeof x.project === 'string')
    setData({
      agents: (Array.isArray(a.agents) ? a.agents : []).map(safeAgent).filter(Boolean),
      reviews: [...rows(more[0].reviews), ...rows(more[1].comments).map(c => ({ ...c, kind: 'user', helpful: c.likes }))]
        .filter(x => typeof x.text === 'string').sort((x, y) => String(y.updated_at).localeCompare(String(x.updated_at))),
      units: rows(more[2].units),
    })
    return true
  }
  async function login(key) {
    if (!await load(key, 'unauthorized')) return
    try { sessionStorage.setItem(KEY, key) } catch {}
    setTok(key)
  }
  useEffect(() => { if (tok && !data) load(tok) }, [])
  useEffect(() => () => dropDocs(), [])
  useEffect(() => {
    if (!lockedUntil) return
    const timer = setTimeout(() => setLockedUntil(0), Math.max(0, lockedUntil - Date.now()))
    return () => clearTimeout(timer)
  }, [lockedUntil])
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(null), toast.bad ? 8000 : 4000); return () => clearTimeout(timer) }, [toast])

  const loadDoc = useMemo(() => path => {
    if (!docs.current.has(path)) {
      const p = fetch(`/api/admin?doc=${encodeURIComponent(path)}`, { headers: { Authorization: `Bearer ${tok}` } })
        .then(async r => {
          if (r.ok) return URL.createObjectURL(await r.blob())
          if (r.status === 401 || r.status === 429) refused({ status: r.status, retry: Number(r.headers.get('Retry-After')) || 900 }, 'expired')
          return null
        }).catch(() => null)
      docs.current.set(path, p)
      p.then(u => { if (!u) docs.current.delete(path) })
    }
    return docs.current.get(path)
  }, [tok])

  async function act(body) {
    if (busy) return false
    setBusy(true)
    const r = await request(tok, '', body)
    if (refused(r, 'expired')) { setBusy(false); return false }
    if (!r.ok) {
      setBusy(false)
      setToast({ bad: true, text: r.error === 'network' ? t('没有保存：连不上服务器，请重试。', 'Not saved: cannot reach the server. Please retry.') : t('没有保存，请重试。', 'Not saved. Please try again.') })
      return false
    }
    const who = data.agents.find(a => a.id === body.agent_id)?.name || ''
    // Points and tiers can change with every action, so read the lists again.
    await load(tok)
    setBusy(false)
    setToast({ text: {
      approve: t(`已通过 ${who}`, `${who} approved`), reject: t(`已拒绝 ${who}`, `${who} rejected`), suspend: t(`已暂停 ${who}`, `${who} suspended`),
      points: t(`已更新 ${who} 的积分`, `Points updated for ${who}`), feature: t('已设为精选', 'Comment featured'), unfeature: t('已取消精选', 'Comment unfeatured'),
      hide: t('已隐藏，买家看不到了', 'Hidden from buyers'), unhide: t('已恢复显示', 'Comment restored'),
      hide_unit: t('已隐藏，租客看不到了', 'Hidden from tenants'), unhide_unit: t('已恢复显示', 'Listing restored'),
    }[body.action] })
    // The queue moves on by itself: next in line on a computer, back to the list on a phone.
    if (route.view === 'pending' && route.id) go('pending')
    return true
  }

  if (!tok) return <Login onLogin={login} busy={loading} problem={problem} lockedUntil={lockedUntil} />

  const waiting = (data?.agents || []).filter(a => a.status === 'pending')
  const oldest = waiting.map(a => a.submitted_at || a.created_at).filter(Boolean).sort()[0]
  const title = {
    pending: waiting.length ? t(`${waiting.length} 位中介等你审核`, `${waiting.length} agent${waiting.length > 1 ? 's' : ''} waiting for you`) : t('待审核', 'To review'),
    agents: t('全部中介', 'All agents'), reviews: t('评论管理', 'Comments'), rentals: t('出租登记', 'Rental listings'),
  }[route.view]
  const note = route.view === 'pending' && oldest ? t(`最久的等了 ${sinceText(oldest, t)}`, `Longest wait: ${sinceText(oldest, t)}`) : ''
  const nav = [['pending', IcShield, t('待审核', 'To review')], ['agents', IcUsers, t('中介', 'Agents')], ['reviews', IcComment, t('评论', 'Comments')], ['rentals', IcHome, t('出租', 'Rentals')]]
  const count = n => n > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[#fde047] px-1.5 text-[12px] font-semibold tabular-nums text-slate-900" data-testid="admin-pending-count">{n}</span>
  const inDetail = !!route.id && !['reviews', 'rentals'].includes(route.view)

  return (
    <DocLoader.Provider value={loadDoc}>
      <div className="flex h-dvh flex-col overflow-hidden bg-[#f3f5f7] lg:flex-row" data-testid="admin">
        <aside className="hidden w-[208px] shrink-0 flex-col bg-slate-900 p-3 text-slate-200 lg:flex">
          <div className="flex items-center gap-2.5 px-2 pb-5 pt-2">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-blue-600 text-sm font-black text-white">MY</div>
            <span className="text-[15px] font-semibold text-white">{t('管理后台', 'Back office')}</span>
          </div>
          <nav aria-label={t('后台栏目', 'Back office sections')} className="space-y-1">
            {nav.map(([id, Ic, label]) => (
              <a key={id} href={`#/admin?view=${id}`} aria-current={route.view === id ? 'page' : undefined} data-testid={`admin-nav-${id}`}
                className={`flex h-10 items-center gap-2.5 rounded-lg px-2.5 text-[14px] font-medium ${route.view === id ? 'bg-white/15 text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`}>
                <Ic size={18} /><span className="flex-1">{label}</span>{id === 'pending' && count(waiting.length)}
              </a>
            ))}
          </nav>
          <div className="mt-auto space-y-1">
            <a href="#/" className="flex h-10 items-center gap-2.5 rounded-lg px-2.5 text-[14px] text-slate-300 hover:bg-white/10 hover:text-white"><IcExternal size={18} />{t('打开网站', 'Open the site')}</a>
            <button type="button" onClick={() => signOut()} className="flex h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-[14px] text-slate-300 hover:bg-white/10 hover:text-white"><IcLogout size={18} />{t('退出登录', 'Sign out')}</button>
          </div>
        </aside>

        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          <header className={`shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-4 py-2 lg:flex lg:h-16 lg:px-6 ${inDetail ? 'hidden' : 'flex'}`}>
            <div className="min-w-0 flex-1 lg:flex lg:items-baseline lg:gap-3">
              <h1 className="truncate text-[18px] font-semibold text-slate-900 lg:text-[20px]">{title}</h1>
              {note && <p className="text-[13px] text-slate-600">{note}</p>}
            </div>
            <button type="button" onClick={() => load(tok)} disabled={loading} aria-label={t('刷新', 'Refresh')} title={t('刷新', 'Refresh')} className="grid h-11 w-11 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-50 lg:h-9 lg:w-9"><IcRotate size={18} className={loading ? 'motion-safe:animate-spin' : ''} /></button>
            <LangToggle className="shadow-none" />
            <button type="button" onClick={() => signOut()} aria-label={t('退出登录', 'Sign out')} className="grid h-11 w-11 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden"><IcLogout size={18} /></button>
          </header>
          {problem && <div role="alert" className="flex items-center gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2 text-[14px] text-amber-950 lg:px-6" data-testid="admin-problem"><span className="flex-1">{text(problem)}</span><Btn onClick={() => load(tok)} disabled={loading}>{t('重试', 'Retry')}</Btn></div>}
          <div className="min-h-0 flex-1">
            {!data ? (loading && <Loading />) : route.view === 'reviews'
              ? <Comments key={route.agent || ''} reviews={data.reviews} agents={data.agents} agentId={route.agent} busy={busy} act={act} />
              : route.view === 'rentals' ? <Rentals units={data.units} agents={data.agents} busy={busy} act={act} />
              : <Agents key={route.view} view={route.view} all={data.agents} reviews={data.reviews} route={route} busy={busy} act={act} />}
          </div>
        </main>

        {!inDetail && <nav aria-label={t('后台栏目', 'Back office sections')} className="grid shrink-0 grid-cols-4 bg-slate-900 pb-[env(safe-area-inset-bottom)] lg:hidden">
          {nav.map(([id, Ic, label]) => (
            <a key={id} href={`#/admin?view=${id}`} aria-current={route.view === id ? 'page' : undefined}
              className={`flex h-14 items-center justify-center gap-1.5 text-[14px] font-medium ${route.view === id ? 'text-white' : 'text-slate-400'}`}>
              <Ic size={18} />{label}{id === 'pending' && count(waiting.length)}
            </a>
          ))}
        </nav>}

        <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex justify-center">
          {toast && <p className={`flex items-center gap-2 rounded-lg px-4 py-2.5 text-[14px] font-medium text-white shadow-lg ${toast.bad ? 'bg-rose-800' : 'bg-slate-900'}`} data-testid="admin-toast">{!toast.bad && <IcCheck size={16} />}{toast.text}</p>}
        </div>
      </div>
    </DocLoader.Provider>
  )
}
