import { Component, useEffect, useState } from 'react'
import { useLang } from '../lib/i18n.jsx'
import { api, useAgent, projectKey, isRecord } from '../lib/agentApi.js'
import { TIERS } from '../lib/agentTiers.js'

export const STANCE = {
  home: { zh: '适合自住', en: 'Good to live in', cls: 'bg-sky-50 text-sky-800 ring-sky-200' },
  invest: { zh: '适合投资', en: 'Good to invest', cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200' },
  both: { zh: '自住投资都合适', en: 'Good for both', cls: 'bg-violet-50 text-violet-800 ring-violet-200' },
  wait: { zh: '建议观望', en: 'Wait and see', cls: 'bg-amber-50 text-amber-900 ring-amber-200' },
}

export function TierBadge({ tier, className = '' }) {
  const { L } = useLang()
  const t = TIERS.find(x => x.id === tier) || TIERS[0]
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${t.color} ${className}`} data-testid="tier-badge">{L(t)}</span>
}

function safeReviews(list) {
  const str = v => (typeof v === 'string' ? v : '')
  return list.flatMap(r => {
    if (!isRecord(r) || typeof r.id !== 'string' || !r.id || typeof r.text !== 'string') return []
    const a = r.agent
    if (!isRecord(a) || typeof a.id !== 'string' || !a.id || typeof a.name !== 'string' || !a.name) return []
    return [{
      ...r,
      stance: Object.hasOwn(STANCE, typeof r.stance === 'string' ? r.stance : '') ? r.stance : null,
      helpful: typeof r.helpful === 'number' && Number.isFinite(r.helpful) && r.helpful >= 0 ? r.helpful : 0,
      updated_at: typeof r.updated_at === 'string' || (typeof r.updated_at === 'number' && Number.isFinite(r.updated_at)) ? r.updated_at : null,
      agent: { ...a, ren: str(a.ren), agency: str(a.agency), tier: str(a.tier), whatsapp: str(a.whatsapp) },
    }]
  })
}

const voted = id => { try { return JSON.parse(localStorage.getItem('mpi-voted') || '[]').includes(id) } catch { return false } }
const markVoted = id => { try { const v = JSON.parse(localStorage.getItem('mpi-voted') || '[]'); localStorage.setItem('mpi-voted', JSON.stringify([...v, id].slice(-500))) } catch {} }
const waLink = n => `https://wa.me/${String(n).replace(/\D/g, '').replace(/^0/, '60')}`

function ReviewCard({ r, mine }) {
  const { t, L, lang } = useLang()
  const [helpful, setHelpful] = useState(r.helpful)
  const [done, setDone] = useState(voted(r.id))
  const st = STANCE[r.stance]
  const gold = r.agent.tier === 'gold'
  async function vote() {
    if (done || mine) return
    setDone(true); markVoted(r.id)
    let res = null
    try { res = await api('/api/reviews', { method: 'POST', body: { action: 'helpful', id: r.id } }) } catch { /* keep the comment visible */ }
    if (res?.ok && typeof res.helpful === 'number' && Number.isFinite(res.helpful)) setHelpful(res.helpful)
  }
  const d = r.updated_at == null ? null : new Date(r.updated_at)
  const date = d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-MY', { year: 'numeric', month: 'short', day: 'numeric' }) : ''
  return (
    <li className={`rounded-xl p-3.5 ring-1 ${gold ? 'bg-yellow-50/60 ring-yellow-300' : 'bg-white ring-slate-200'}`} data-testid="review-card">
      {gold && <div className="mb-1.5 text-[11px] font-semibold text-yellow-900">{t('★ 金牌中介推荐', '★ Gold agent')}</div>}
      <div className="flex items-start gap-2.5">
        <div className="h-9 w-9 shrink-0 rounded-full bg-slate-900 text-white grid place-items-center text-[13px] font-semibold">{r.agent.name.slice(0, 1).toUpperCase()}</div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold text-[14px] text-slate-900">{r.agent.name}</span>
            <TierBadge tier={r.agent.tier} />
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200" data-testid="ren-verified">
              {r.agent.ren} · {t('已验证', 'verified')}
            </span>
          </div>
          <div className="text-[12px] text-slate-600 truncate">{r.agent.agency} · {date}</div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {st && <span className={`rounded-full px-2 py-0.5 text-[12px] font-medium ring-1 ${st.cls}`}>{L(st)}</span>}
        {r.featured && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[12px] font-medium text-blue-800 ring-1 ring-blue-200">{t('编辑精选', 'Featured')}</span>}
        {r.represents && <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[12px] font-medium text-orange-900 ring-1 ring-orange-200" data-testid="represents">{t('利益声明：该中介代理此楼盘', 'Disclosure: this agent sells this project')}</span>}
      </div>
      <p className="mt-2 text-[14px] leading-relaxed text-slate-800 whitespace-pre-line">{r.text}</p>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <button type="button" onClick={vote} disabled={done || mine} data-testid="helpful"
          className={`h-8 rounded-full px-3 text-[13px] font-medium ring-1 ${done ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'} disabled:cursor-default`}>
          👍 {t('有帮助', 'Helpful')}{helpful ? ` · ${helpful}` : ''}
        </button>
        {r.agent.whatsapp ? (
          <a href={waLink(r.agent.whatsapp)} target="_blank" rel="noopener" 
            className="h-8 inline-flex items-center rounded-full bg-emerald-600 px-3 text-[13px] font-medium text-white" data-testid="agent-whatsapp">
            {t('WhatsApp 联系', 'WhatsApp')}
          </a>
        ) : null}
      </div>
    </li>
  )
}

function Composer({ project, existing, agent, onSaved }) {
  const { t, L } = useLang()
  const [text, setText] = useState(existing?.text || '')
  const [stance, setStance] = useState(existing?.stance || '')
  const [represents, setRepresents] = useState(!!existing?.represents)
  const [state, setState] = useState({ s: 'idle' })
  async function submit(e) {
    e.preventDefault()
    if (text.trim().length < 30) { setState({ s: 'error', msg: t('评语至少 30 个字。', 'Please write at least 30 characters.') }); return }
    setState({ s: 'sending' })
    let r
    try { r = await api('/api/reviews', { method: 'POST', body: { project, text, stance: stance || null, represents } }) } catch { r = null }
    if (!r) { setState({ s: 'error', msg: t('暂时没能发布，请稍后再试。', 'Could not post right now. Please try again.') }); return }
    if (!r.ok) { setState({ s: 'error', msg: r.error === 'not_verified' ? t('你的 REN 还在审核中。', 'Your REN is still being checked.') : t('暂时没能发布，请稍后再试。', 'Could not post right now. Please try again.') }); return }
    setState({ s: 'idle' })
    onSaved(typeof r.earned === 'number' && Number.isFinite(r.earned) ? r.earned : 0)
  }
  return (
    <form onSubmit={submit} className="rounded-xl bg-slate-50 p-3.5 ring-1 ring-slate-200 space-y-2.5" data-testid="review-form">
      <div className="text-[13px] font-semibold text-slate-800">
        {existing ? t('修改你的评语', 'Edit your comment') : t('发表你的专业评语', 'Add your professional comment')}
        <span className="ml-2 font-normal text-slate-500">{agent.name} · {agent.ren}</span>
      </div>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('你的看法', 'Your view')}>
        {Object.entries(STANCE).map(([k, v]) => (
          <button type="button" key={k} role="radio" aria-checked={stance === k} onClick={() => setStance(stance === k ? '' : k)}
            className={`h-8 rounded-full px-3 text-[13px] font-medium ring-1 ${stance === k ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-700 ring-slate-300'}`}>{L(v)}</button>
        ))}
      </div>
      <textarea value={text} onChange={e => setText(e.target.value)} rows={5} maxLength={1500} data-testid="review-text"
        placeholder={t('例如：实际成交价、租客需求、管理质量、交通、周边新盘竞争、需要注意的问题……具体的信息最有用。',
          'For example: real transacted prices, tenant demand, management quality, transport, nearby competing launches, things to watch out for. Specifics help most.')}
        className="w-full rounded-xl border border-slate-300 bg-white p-3 text-[14px] leading-relaxed outline-none focus:border-slate-900" />
      <label className="flex items-start gap-2 text-[13px] text-slate-700">
        <input type="checkbox" checked={represents} onChange={e => setRepresents(e.target.checked)} className="mt-0.5" data-testid="review-represents" />
        <span>{t('我代理或正在销售这个楼盘（会公开显示利益声明）', 'I represent or sell this project (a disclosure is shown publicly)')}</span>
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={state.s === 'sending'} data-testid="review-submit"
          className="h-10 rounded-full bg-slate-900 px-5 text-[14px] font-medium text-white disabled:opacity-60">
          {state.s === 'sending' ? t('发布中…', 'Posting…') : existing ? t('保存修改', 'Save changes') : t('发布评语', 'Post comment')}
        </button>
        <span className="text-[12px] text-slate-500">{text.trim().length}/1500</span>
      </div>
      {state.s === 'error' && <p className="text-[13px] text-rose-700" role="alert">{state.msg}</p>}
    </form>
  )
}

/** "持牌中介评语" section for a launch or completed project page. kind: 'launch' | 'property'. */
function AgentReviewsSection({ kind, id, className = '' }) {
  const { t } = useLang()
  const project = projectKey(kind, id)
  const { agent, signedIn } = useAgent()
  const [rows, setRows] = useState(null)
  const [n, setN] = useState(0)
  const [flash, setFlash] = useState(null)
  const [unavailable, setUnavailable] = useState(false)
  useEffect(() => {
    let live = true
    const fail = () => { if (live) { setRows([]); setUnavailable(true) } }
    Promise.resolve()
      .then(() => api(`/api/reviews?project=${encodeURIComponent(project)}`, { auth: false }))
      .then(r => {
        if (!live) return
        if (!r?.ok || !Array.isArray(r.reviews)) return fail()
        const reviews = safeReviews(r.reviews)
        if (r.reviews.length && !reviews.length) return fail()
        setRows(reviews)
        setUnavailable(!!r.unavailable)
      })
      .catch(fail)
    return () => { live = false }
  }, [project, n])
  const mine = agent && rows ? rows.find(r => r.agent.id === agent.id) : null
  return (
    <section className={`rounded-2xl bg-white p-4 sm:p-5 ring-1 ring-slate-200/80 ${className}`} data-testid="agent-reviews">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[17px] font-semibold text-slate-900">{t('持牌中介评语', 'Licensed agent comments')}</h2>
        {rows?.length ? <span className="text-[12px] text-slate-500">{t(`${rows.length} 条`, `${rows.length}`)}</span> : null}
      </div>
      <p className="mt-1 text-[12px] text-slate-500 leading-snug">
        {t('只有 REN 已经人工核实的注册中介才能发表评语。中介观点仅供参考，可能有利益关系，请留意利益声明。',
          'Only registered agents whose REN we have checked by hand can comment. Their views are for reference and may be interested, so look for the disclosure.')}
      </p>

      {rows === null ? <div className="mt-3 h-16 rounded-xl bg-slate-100 animate-pulse" /> : rows.length ? (
        <ul className="mt-3 space-y-2.5">{rows.map(r => <ReviewCard key={r.id} r={r} mine={agent?.id === r.agent.id} />)}</ul>
      ) : (
        <p className="mt-3 rounded-xl bg-slate-50 px-3 py-3 text-[13px] text-slate-600" data-testid="reviews-empty">{t('还没有中介评语。', 'No agent comments yet.')}</p>
      )}

      <div className="mt-3">
        {flash !== null && (
          <p className="mb-2 rounded-xl bg-emerald-50 px-3 py-2 text-[13px] font-medium text-emerald-800" role="status" data-testid="review-saved">
            {flash ? t(`已发布，获得 ${flash} 积分。`, `Posted. You earned ${flash} points.`) : t('已保存。', 'Saved.')}
          </p>
        )}
        {agent?.status === 'approved' ? (
          <Composer key={mine?.id || 'new'} project={project} existing={mine} agent={agent} onSaved={e => { setFlash(e); setN(x => x + 1) }} />
        ) : signedIn && agent ? (
          <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] text-amber-900" data-testid="agent-pending">
            {agent.status === 'pending' ? t('你的 REN 卡和名片正在审核，通过后就可以在这里发表评语。', 'We are checking your REN card and business card. Once approved you can comment here.')
              : t('你的中介账户暂时不能发表评语。', 'Your agent account cannot comment right now.')}
            {' '}<a href="#/agent" className="font-medium underline">{t('查看状态', 'See status')}</a>
          </p>
        ) : unavailable ? (
          <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-[13px] text-slate-600" data-testid="reviews-unavailable">
            {t('中介评语功能即将开放。', 'Agent comments are coming soon.')}
          </p>
        ) : (
          <a href="#/agent" className="flex items-center justify-between gap-3 rounded-xl bg-slate-900 px-4 py-3 text-white" data-testid="agent-cta">
            <span className="text-[14px] font-medium">{t('你是持牌中介（REN）？注册后发表评语、赚积分', 'Are you a registered agent (REN)? Sign up to comment and earn points')}</span>
            <span aria-hidden="true">→</span>
          </a>
        )}
      </div>
    </section>
  )
}

function ReviewsUnavailable({ className = '' }) {
  const { t } = useLang()
  return (
    <section className={`rounded-2xl bg-white p-4 sm:p-5 ring-1 ring-slate-200/80 ${className}`} data-testid="agent-reviews">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[17px] font-semibold text-slate-900">{t('持牌中介评语', 'Licensed agent comments')}</h2>
      </div>
      <div className="mt-3">
        <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-[13px] text-slate-600" data-testid="reviews-unavailable">
          {t('中介评语功能即将开放。', 'Agent comments are coming soon.')}
        </p>
      </div>
    </section>
  )
}

/** A failure inside the comment section must not take down the detail page. */
class ReviewsBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (this.state.failed) return <ReviewsUnavailable className={this.props.className} />
    return this.props.children
  }
}

export default function AgentReviews(props) {
  return (
    <ReviewsBoundary key={`${props.kind}:${props.id}`} className={props.className}>
      <AgentReviewsSection {...props} />
    </ReviewsBoundary>
  )
}
