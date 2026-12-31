import { LegalLinks } from './ui.jsx'
// Polymarket-inspired project discussion: REN agents + Google-signed-in users + embedded gradient position cards.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLang } from '../lib/i18n.jsx'
import {
  listReviews, postReview, deleteReview,
  postUserComment, deleteUserComment, toggleReaction,
  fetchMe, getAgentToken,
} from '../lib/agentApi.js'
import { getAuth, signInWithGoogle, loadGoogleGsi } from '../lib/portfolioApi.js'
import './Discussion.css'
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


const rm = v => (v ? 'RM ' + Math.round(v).toLocaleString('en-MY') : '—')
const rmK = v => {
  if (!v) return '—'
  if (v >= 1000000) return `RM ${(v / 1000000).toFixed(2)}M`
  return `RM ${Math.round(v / 1000)}k`
}
const pct = v => (v != null && Number.isFinite(v) ? `${Number(v).toFixed(2)}%` : '—')

function relTime(iso, t) {
  if (!iso) return ''
  const diff = Math.max(0, Date.now() - new Date(iso).getTime())
  const mins = Math.floor(diff / 60000)
  if (mins < 2) return t('刚刚', 'just now')
  if (mins < 60) return t(`${mins}分钟前`, `${mins}m ago`)
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return t(`${hrs}小时前`, `${hrs}h ago`)
  const days = Math.floor(hrs / 24)
  if (days < 30) return t(`${days}天前`, `${days}d ago`)
  return String(iso).slice(0, 10)
}

function initialsOf(name) {
  const s = String(name || '').trim()
  if (!s) return 'U'
  if (/[一-鿿]/.test(s)) return s.slice(0, 1)
  const parts = s.split(/\s+/).filter(Boolean)
  return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase()
}

function CardGlyph({ type }) {
  if (type === 'holding') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 17l6-6 4 4 8-8" />
        <path d="M15 7h6v6" />
      </svg>
    )
  }
  if (type === 'price') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
        <circle cx="7" cy="7" r="1.4" fill="currentColor" />
      </svg>
    )
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="7.5" cy="14.5" r="3.5" />
      <path d="M10.5 12L20 2.5" />
      <path d="M16.5 6l2.5 2.5" />
      <path d="M14 8.5l2 2" />
    </svg>
  )
}

function GoogleG() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.4 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z" />
      <path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.7 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.3 0 11.6-2.1 15.5-5.7l-7.7-6c-2.1 1.4-4.8 2.3-7.8 2.3-6.3 0-11.6-3.9-13.5-9.4l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
  )
}

function SendIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M2.5 3.6a1 1 0 0 1 1.07-.15l17.5 7.6a1 1 0 0 1 0 1.84l-17.5 7.6A1 1 0 0 1 2.2 19.3l1.7-6.15L12 12 3.9 10.85 2.2 4.7a1 1 0 0 1 .3-1.1z" />
    </svg>
  )
}

/** Clearly marked sample comments shown only when a project has 0 real comments yet. */
function buildSampleComments(metrics, t) {
  const baseRent = metrics?.rent || 2400
  const basePrice = metrics?.price || 420000
  const baseGross = metrics?.gross != null ? metrics.gross : (baseRent * 12 / basePrice * 100)
  const sampleRent = Math.round(baseRent / 50) * 50
  const sampleBuy = Math.round((basePrice * 0.94) / 1000) * 1000
  const sampleOwnerYield = sampleBuy > 0 ? ((sampleRent * 12) / sampleBuy * 100) : baseGross
  const sampleDelta = Math.max(0.2, sampleOwnerYield - baseGross)

  return [
    {
      id: 'sample-1',
      kind: 'agent',
      isSample: true,
      created_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
      author: { name: 'Jason Tan', role: 'agent', ren: 'REN 48291', agency: 'PropNex', theme: 'emerald' },
      text: t(
        '本周刚签一间全配 2 房，租客看房 3 天直接定，空置期短。',
        'Just closed a fully furnished 2-bed this week — tenant signed in 3 days.'
      ),
      card: {
        type: 'rent',
        theme: 'emerald',
        title: t('实盘月租报价', 'Recent Rent Quote'),
        subtitle: t('全配整套 · 近期成交', 'Furnished whole unit · recent'),
        label: t('实盘月租', 'Rent'),
        value: rm(sampleRent),
        subLabel: t('毛回报', 'Yield'),
        subValue: pct(baseGross),
        delta: '▲',
        badge: t('示例', 'Sample'),
      },
      reactions: { up: 18, fire: 7, eyes: 4 },
    },
    {
      id: 'sample-2',
      kind: 'user',
      isSample: true,
      created_at: new Date(Date.now() - 6 * 3600 * 1000).toISOString(),
      author: { name: 'Mei Ling', role: 'owner', theme: 'amber' },
      text: t(
        '持有两年续租涨了 RM 150，租金基本盖掉月供。',
        'Held 2 years, renewal went up RM 150 — rent covers the mortgage.'
      ),
      card: {
        type: 'holding',
        theme: 'amber',
        title: t('业主实盘持仓', 'Owner Position'),
        subtitle: t('来自「我的房产」', 'From My Properties'),
        label: t('买入价', 'Bought'),
        value: rmK(sampleBuy),
        subLabel: t('年回报', 'Yield'),
        subValue: pct(sampleOwnerYield),
        delta: `▲ +${sampleDelta.toFixed(1)}%`,
        badge: t('示例', 'Sample'),
      },
      reactions: { up: 12, fire: 9, eyes: 3 },
    },
    {
      id: 'sample-3',
      kind: 'user',
      isSample: true,
      created_at: new Date(Date.now() - 19 * 3600 * 1000).toISOString(),
      author: { name: 'Kenji', role: 'user', theme: 'blue' },
      text: t(
        '高峰期门口会塞一点，但步行能到商场的盘确实好租。',
        'Peak-hour traffic at the exit, but walkable mall access keeps it easy to rent.'
      ),
      card: null,
      reactions: { up: 6, fire: 2, eyes: 5 },
    },
  ]
}

function PositionCard({ card, onDismiss }) {
  if (!card) return null
  const theme = card.theme || 'emerald'
  return (
    <div className={`pm-pos-card ${theme}`} data-testid="position-card">
      {onDismiss && (
        <button type="button" className="pm-attached-close" onClick={onDismiss} aria-label="Remove card">
          ×
        </button>
      )}
      <div className="pm-pos-top">
        <div className="pm-pos-icon"><CardGlyph type={card.type} /></div>
        <div className="pm-pos-meta">
          <div className="pm-pos-title">{card.title || card.label}</div>
          {card.subtitle && <div className="pm-pos-sub">{card.subtitle}</div>}
        </div>
        {card.badge && !onDismiss && <span className="pm-pos-pill">{card.badge}</span>}
      </div>
      <div className="pm-pos-nums">
        <div className="pm-pos-col">
          <div className="pm-pos-lbl">{card.label}</div>
          <div className="pm-pos-val">{card.value}</div>
        </div>
        {card.subValue && (
          <div className="pm-pos-col" style={{ textAlign: 'right' }}>
            <div className="pm-pos-lbl" style={{ justifyContent: 'flex-end' }}>
              <span>{card.subLabel}</span>
              {card.delta && <span className="pm-pos-delta">{card.delta}</span>}
            </div>
            <div className="pm-pos-val accent">{card.subValue}</div>
          </div>
        )}
      </div>
    </div>
  )
}

function CommentRow({ item, localReacts, onReact, onDelete, t }) {
  const theme = item.author?.theme || (item.kind === 'agent' ? 'emerald' : item.author?.role === 'owner' ? 'amber' : 'blue')
  const reacts = item.reactions || { up: 0, fire: 0, eyes: 0 }
  const mine = localReacts[item.id] || {}
  const chips = [
    { key: 'up', glyph: '👍', n: reacts.up || 0 },
    { key: 'fire', glyph: '🔥', n: reacts.fire || 0 },
    { key: 'eyes', glyph: '👀', n: reacts.eyes || 0 },
  ]

  return (
    <article className="pm-comment" data-testid={item.isSample ? 'sample-comment' : 'real-comment'}>
      <div className={`pm-ring ${theme}`}>
        <div className="pm-ring-inner">
          {item.author?.picture ? (
            <img src={item.author.picture} alt="" className="pm-avatar-fill" referrerPolicy="no-referrer" />
          ) : (
            <span className={`pm-avatar-fill ${theme}`}>{initialsOf(item.author?.name)}</span>
          )}
        </div>
      </div>

      <div className="pm-c-body">
        <div className="pm-c-head">
          <span className={`pm-c-name ${theme}`}>{item.author?.name || t('投资者', 'Investor')}</span>
          {item.author?.role === 'agent' && (
            <span className="pm-badge agent">{item.author.ren || 'REN'}</span>
          )}
          {item.author?.role === 'owner' && (
            <span className="pm-badge owner">{t('业主', 'Owner')}</span>
          )}
          {item.author?.role === 'user' && (
            <span className="pm-badge user">{t('投资者', 'Investor')}</span>
          )}
          {item.isSample && !item.card && (
            <span className="pm-badge sample">{t('示例', 'Sample')}</span>
          )}
          <span className="pm-c-time">{relTime(item.created_at, t)}</span>
        </div>

        <p className="pm-c-text">{item.text}</p>

        {item.card && <PositionCard card={item.card} />}

        <div className="pm-reacts">
          {chips.map(ch => (
            <button
              key={ch.key}
              type="button"
              className={`pm-react-btn ${mine[ch.key] ? 'active' : ''}`}
              onClick={() => onReact(item, ch.key)}
              aria-pressed={Boolean(mine[ch.key])}
            >
              <span>{ch.glyph}</span>
              <span>{ch.n}</span>
            </button>
          ))}
          {item.author?.whatsapp && (
            <a
              className="pm-wa-btn"
              href={`https://wa.me/${String(item.author.whatsapp).replace(/\D/g, '')}`}
              target="_blank"
              rel="noreferrer"
            >
              WhatsApp
            </a>
          )}
          {item.canDelete && (
            <button type="button" className="pm-del-btn" onClick={() => onDelete(item)}>
              {t('删除', 'Delete')}
            </button>
          )}
        </div>
      </div>
    </article>
  )
}

function ComposerGoogleSignIn({ auth, onSignedIn }) {
  const { t, lang } = useLang()
  const btnRef = useRef(null)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    if (!auth?.configured || !auth?.googleClientId || !btnRef.current) return
    let cancelled = false
    loadGoogleGsi()
      .then(g => {
        if (cancelled || !g?.accounts?.id || !btnRef.current) return
        g.accounts.id.initialize({
          client_id: auth.googleClientId,
          callback: async resp => {
            if (!resp?.credential) return
            try {
              const out = await signInWithGoogle(resp.credential)
              onSignedIn(out.user)
            } catch (e) {
              setMsg(e.message || t('登录失败', 'Sign-in failed'))
            }
          },
        })
        btnRef.current.innerHTML = ''
        g.accounts.id.renderButton(btnRef.current, {
          theme: 'filled_black',
          size: 'large',
          shape: 'pill',
          width: 224,
          locale: lang === 'zh' ? 'zh_CN' : 'en',
        })
      })
      .catch(() => {
        if (!cancelled) setMsg(t('Google 登录加载失败', 'Google Sign-In failed to load'))
      })
    return () => { cancelled = true }
  }, [auth?.configured, auth?.googleClientId, lang, onSignedIn, t])

  return (
    <div className="pm-signin-bar" data-testid="discussion-signin-bar">
      {msg && <div className="pm-err-note">{msg}</div>}
      <div className="pm-signin-row">
        {auth?.configured && auth?.googleClientId ? (
          <div ref={btnRef} data-testid="discussion-google-gsi" style={{ minHeight: 40, display: 'flex', alignItems: 'center' }} />
        ) : (
          <button
            type="button"
            className="pm-google-fallback"
            data-testid="discussion-google-btn"
            onClick={() => setMsg(t('请先在我的房产完成 Google 登录', 'Sign in with Google via My Properties'))}
          >
            <GoogleG />
            <span>{t('Google 登录发言', 'Sign in to comment')}</span>
          </button>
        )}
        <a href="#/me/agent" className="pm-ren-link" data-testid="discussion-ren-link">
          {t('REN 中介', 'REN Agent')}
        </a>
      </div>
      <LegalLinks className="flex items-center justify-center gap-4 text-[12px] text-slate-600 mt-2" />
    </div>
  )
}

/** Prominent Polymarket-style entry bar mounted near the hero key numbers on the project page. */
export function DiscussionEntryBar({ kind, id, metrics }) {
  const { t } = useLang()
  const project = `${kind}-${id}`
  const [count, setCount] = useState(null)

  useEffect(() => {
    let alive = true
    listReviews(project).then(r => {
      if (alive && r.ok) setCount((r.comments || r.reviews || []).length)
    }).catch(() => {})
    const onUpdated = ev => {
      if (ev?.detail?.project === project && typeof ev.detail.count === 'number') setCount(ev.detail.count)
    }
    window.addEventListener('mpi-discussion-count', onUpdated)
    return () => { alive = false; window.removeEventListener('mpi-discussion-count', onUpdated) }
  }, [project])

  const openSheet = () => {
    window.dispatchEvent(new CustomEvent('mpi-open-discussion', { detail: { project } }))
  }

  const highlight = count > 0
    ? t('查看最新实盘报价与业主回报', 'See latest quotes & owner returns')
    : t('中介报价 · 业主实盘', 'REN quotes · Owner returns')

  const badgeText = count > 0
    ? t(`${count} 条`, `${count}`)
    : t('示例 3', '3 sample')

  return (
    <button type="button" className="pm-entry" onClick={openSheet} data-testid="discussion-entry-bar">
      <div className="pm-entry-left">
        <div className="pm-avatars" aria-hidden="true">
          <span className="pm-mini-av em">J</span>
          <span className="pm-mini-av am">M</span>
          <span className="pm-mini-av bl">K</span>
        </div>
        <div className="pm-entry-text">
          <div className="pm-entry-top">
            <span className="pm-entry-title">{t('实盘讨论区', 'Discussion')}</span>
            <span className="pm-entry-count">{badgeText}</span>
          </div>
          <div className="pm-entry-sub">{highlight}</div>
        </div>
      </div>
      <span className="pm-entry-cta">{t('进入 →', 'Open →')}</span>
    </button>
  )
}

export default function AgentReviews({ kind, id, metrics }) {
  const { t } = useLang()
  const project = `${kind}-${id}`
  const [open, setOpen] = useState(() => typeof window !== 'undefined' && window.location.hash.includes('discuss=1'))
  const [realComments, setRealComments] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [viewer, setViewer] = useState({ signedIn: false, user: null, isOwner: false, ownerHolding: null })
  const [auth, setAuth] = useState(null)
  const [agentMe, setAgentMe] = useState(null)
  const [localReacts, setLocalReacts] = useState({})

  // Composer state
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [cardMode, setCardMode] = useState('rent')
  const [inpMain, setInpMain] = useState('')
  const [inpSub, setInpSub] = useState('')
  const [attachedCard, setAttachedCard] = useState(null)

  const refresh = () => {
    listReviews(project).then(r => {
      if (r.ok) {
        const list = Array.isArray(r.comments) ? r.comments : []
        setRealComments(list)
        if (r.viewer) setViewer(r.viewer)
        window.dispatchEvent(new CustomEvent('mpi-discussion-count', { detail: { project, count: list.length } }))
      }
      setLoaded(true)
    }).catch(() => setLoaded(true))
  }

  useEffect(() => {
    setLoaded(false)
    refresh()
    getAuth().then(a => setAuth(a)).catch(() => {})
    fetchMe().then(r => { if (r.ok) setAgentMe(r.agent?.status === 'approved' ? r.agent : null) }).catch(() => {})
  }, [project])

  useEffect(() => {
    const onOpen = ev => {
      if (!ev?.detail?.project || ev.detail.project === project) setOpen(true)
    }
    const onHash = () => { if (window.location.hash.includes('discuss=1')) setOpen(true) }
    window.addEventListener('mpi-open-discussion', onOpen)
    window.addEventListener('hashchange', onHash)
    return () => {
      window.removeEventListener('mpi-open-discussion', onOpen)
      window.removeEventListener('hashchange', onHash)
    }
  }, [project])

  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = e => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const sampleComments = useMemo(() => buildSampleComments(metrics, t), [metrics?.rent, metrics?.price, metrics?.gross, t])
  const showingSample = loaded && realComments.length === 0
  const feed = realComments.length > 0 ? realComments : sampleComments
  const canPost = Boolean(viewer.signedIn || auth?.user || agentMe)

  const yieldFillPct = useMemo(() => {
    const g = metrics?.gross
    if (g == null) return 50
    return Math.max(12, Math.min(96, Math.round((g / 10) * 100)))
  }, [metrics?.gross])

  const handleReact = async (item, emoji) => {
    if (item.isSample) {
      setLocalReacts(prev => {
        const cur = prev[item.id] || {}
        const nextActive = !cur[emoji]
        item.reactions[emoji] = Math.max(0, (item.reactions[emoji] || 0) + (nextActive ? 1 : -1))
        return { ...prev, [item.id]: { ...cur, [emoji]: nextActive } }
      })
      return
    }
    const r = await toggleReaction(item.id, emoji)
    if (r.ok) {
      setRealComments(prev => prev.map(c => c.id === item.id ? { ...c, reactions: r.reactions } : c))
      setLocalReacts(prev => ({ ...prev, [item.id]: { ...(prev[item.id] || {}), [emoji]: r.active } }))
    }
  }

  const handleDelete = async item => {
    if (item.isSample) return
    const r = item.kind === 'agent' ? await deleteReview(project) : await deleteUserComment(item.id)
    if (r.ok) refresh()
  }

  const attachOwnerCard = () => {
    const h = viewer.ownerHolding
    if (!h) return
    const buy = h.buyPrice || metrics?.price || 0
    const rent = h.monthlyRent || metrics?.rent || 0
    const y = buy > 0 && rent > 0 ? (rent * 12 / buy * 100) : null
    setAttachedCard({
      type: 'holding',
      theme: 'amber',
      title: t('业主实盘持仓', 'Owner Position'),
      subtitle: h.size ? `${h.size} sqft · ${t('我的房产', 'My Properties')}` : t('来自「我的房产」', 'From My Properties'),
      label: t('买入价', 'Bought'),
      value: rmK(buy),
      subLabel: t('年回报', 'Yield'),
      subValue: y != null ? pct(y) : rm(rent),
      delta: y != null && metrics?.gross != null && y > metrics.gross ? `▲ +${(y - metrics.gross).toFixed(1)}%` : '',
      badge: t('业主', 'Owner'),
    })
    setPickerOpen(false)
  }

  const buildCustomCard = () => {
    const n1 = Number(String(inpMain).replace(/[^0-9.]/g, ''))
    if (!n1 || n1 <= 0) {
      setErr(t('请输入有效数字', 'Enter a valid number'))
      return
    }
    setErr('')
    const priceRef = metrics?.price || 420000
    const rentRef = metrics?.rent || 2400
    if (cardMode === 'rent') {
      const estYield = priceRef > 0 ? (n1 * 12 / priceRef * 100) : null
      setAttachedCard({
        type: 'rent',
        theme: 'emerald',
        title: t('实盘月租报价', 'Rent Quote'),
        subtitle: inpSub ? inpSub.trim() : t('整套出租参考', 'Whole-unit reference'),
        label: t('月租', 'Rent'),
        value: rm(n1),
        subLabel: t('估算回报', 'Est. yield'),
        subValue: estYield != null ? pct(estYield) : '',
        delta: estYield != null && metrics?.gross != null && estYield > metrics.gross ? `▲ +${(estYield - metrics.gross).toFixed(1)}%` : '',
        badge: agentMe ? agentMe.ren : t('实盘', 'Live'),
      })
    } else if (cardMode === 'price') {
      const estYield = n1 > 0 && rentRef > 0 ? (rentRef * 12 / n1 * 100) : null
      setAttachedCard({
        type: 'price',
        theme: 'blue',
        title: t('实盘成交/叫价', 'Price Quote'),
        subtitle: inpSub ? inpSub.trim() : t('近期看房报价', 'Recent viewing quote'),
        label: t('报价', 'Price'),
        value: rmK(n1),
        subLabel: t('估算回报', 'Est. yield'),
        subValue: estYield != null ? pct(estYield) : '',
        delta: '',
        badge: agentMe ? agentMe.ren : t('实盘', 'Live'),
      })
    } else {
      setAttachedCard({
        type: 'holding',
        theme: 'amber',
        title: t('实盘回报记录', 'Return Snapshot'),
        subtitle: inpSub ? inpSub.trim() : t('投资人实盘', 'Investor snapshot'),
        label: t('年回报', 'Yield'),
        value: `${n1.toFixed(2)}%`,
        subLabel: t('参考月租', 'Rent'),
        subValue: rm(rentRef),
        delta: '▲',
        badge: viewer.isOwner ? t('业主', 'Owner') : t('实盘', 'Live'),
      })
    }
    setInpMain('')
    setInpSub('')
    setPickerOpen(false)
  }

  const submit = async e => {
    e.preventDefault()
    const cleanText = text.trim()
    if (cleanText.length < 2) {
      setErr(t('写几个字再发', 'Write a short comment first'))
      return
    }
    setBusy(true)
    setErr('')
    try {
      let r
      if (agentMe) {
        if (cleanText.length < 10) {
          setErr(t('中介短评至少 10 个字', 'Agent comments need at least 10 characters'))
          setBusy(false)
          return
        }
        r = await postReview({ project, text: cleanText, stance: 'invest', represents: false, card: attachedCard })
      } else {
        r = await postUserComment({ project, text: cleanText, card: attachedCard })
      }
      if (!r.ok) {
        if (r.error === 'rate_limited') setErr(t('发言太频繁，请稍后再试', 'Too many comments — try again shortly'))
        else if (r.error === 'not_signed_in') setErr(t('请先登录', 'Please sign in first'))
        else setErr(t('发送失败，请重试', 'Could not post — please try again'))
      } else {
        setText('')
        setAttachedCard(null)
        setPickerOpen(false)
        refresh()
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {/* Inline preview card at the bottom of the project page */}
      <section className="pm-inline-sec" data-testid="agent-reviews">
        <div className="pm-inline-head">
          <div className="pm-inline-title">
            <span>{t('实盘讨论区', 'Discussion')}</span>
            <span className="pm-entry-count">
              {realComments.length > 0 ? t(`${realComments.length} 条`, `${realComments.length}`) : t('示例', 'Sample')}
            </span>
          </div>
          <button type="button" className="pm-inline-open" onClick={() => setOpen(true)} data-testid="open-discussion-inline">
            {t('打开讨论 / 发言', 'Open & Post')}
          </button>
        </div>
        <div className="pm-inline-body">
          {feed.slice(0, 2).map(item => (
            <CommentRow
              key={item.id}
              item={item}
              localReacts={localReacts}
              onReact={handleReact}
              onDelete={handleDelete}
              t={t}
            />
          ))}
        </div>
      </section>

      {/* Full-height Polymarket-style Discussion Sheet */}
      {open && typeof document !== 'undefined' && createPortal(
        <div className="pm-backdrop" role="dialog" aria-modal="true" aria-label={t('实盘讨论区', 'Project Discussion')} onClick={e => { if (e.target === e.currentTarget) setOpen(false) }}>
          <div className="pm-sheet" data-testid="discussion-sheet">
            {/* Pinned Key Numbers Header */}
            <header className="pm-header" data-testid="discussion-pinned-header">
              <div className="pm-header-row">
                <div className="pm-header-name">{metrics?.name || t('楼盘讨论', 'Discussion')}</div>
                <button type="button" className="pm-close-btn" onClick={() => setOpen(false)} aria-label={t('关闭', 'Close')} data-testid="discussion-close">
                  ×
                </button>
              </div>

              <div className="pm-kpi-strip">
                <div className="pm-kpi-box">
                  <div className="pm-kpi-lbl">{t('毛回报', 'Gross yield')}</div>
                  <div className="pm-kpi-hero">{pct(metrics?.gross)}</div>
                </div>
                <div className="pm-kpi-box">
                  <div className="pm-kpi-lbl">{t('参考月租', 'Rent / mo')}</div>
                  <div className="pm-kpi-val">{rm(metrics?.rent)}</div>
                </div>
                <div className="pm-kpi-box">
                  <div className="pm-kpi-lbl">{t('参考均价', 'Price')}</div>
                  <div className="pm-kpi-val">{rmK(metrics?.price)}</div>
                </div>
              </div>

              <div className="pm-gauge-wrap">
                <div className="pm-gauge-track">
                  <div className="pm-gauge-fill" style={{ width: `${yieldFillPct}%` }} />
                </div>
                <div className="pm-gauge-meta">
                  <span>{metrics?.areaMedian != null ? t(`片区中位 ${pct(metrics.areaMedian)}`, `Area median ${pct(metrics.areaMedian)}`) : t('实盘讨论', 'Live discussion')}</span>
                  <span className="pm-gauge-pill">
                    {metrics?.gross != null && metrics?.areaMedian != null
                      ? (metrics.gross >= metrics.areaMedian
                          ? t(`高于片区 +${(metrics.gross - metrics.areaMedian).toFixed(2)}%`, `+${(metrics.gross - metrics.areaMedian).toFixed(2)}% vs area`)
                          : t(`低于片区 ${(metrics.gross - metrics.areaMedian).toFixed(2)}%`, `${(metrics.gross - metrics.areaMedian).toFixed(2)}% vs area`))
                      : (realComments.length > 0
                          ? t(`${realComments.length} 条讨论`, `${realComments.length} comments`)
                          : t('欢迎首评', 'Be first'))}
                  </span>
                </div>
              </div>
            </header>

            {/* Scrollable Feed */}
            <div className="pm-feed" data-testid="discussion-feed">
              {showingSample && (
                <div className="pm-sample-banner" data-testid="sample-banner">
                  <span>{t('以下为示例样式，登录后发第一条实盘看法', 'Sample preview — sign in to post the first real comment')}</span>
                  <span className="pm-sample-tag">{t('示例', 'Sample')}</span>
                </div>
              )}

              {feed.map(item => (
                <CommentRow
                  key={item.id}
                  item={item}
                  localReacts={localReacts}
                  onReact={handleReact}
                  onDelete={handleDelete}
                  t={t}
                />
              ))}
            </div>

            {/* Pinned Bottom Composer */}
            <div className="pm-composer" data-testid="discussion-composer">
              {err && <div className="pm-err-note" role="alert">{err}</div>}

              {canPost ? (
                <>
                  {attachedCard && (
                    <div className="pm-attached-wrap" data-testid="attached-card-preview">
                      <PositionCard card={attachedCard} onDismiss={() => setAttachedCard(null)} />
                    </div>
                  )}

                  {pickerOpen && (
                    <div className="pm-card-picker" data-testid="card-picker">
                      <div className="pm-picker-tabs">
                        <button type="button" className={`pm-picker-tab ${cardMode === 'rent' ? 'active' : ''}`} onClick={() => setCardMode('rent')}>
                          {t('月租卡', 'Rent')}
                        </button>
                        <button type="button" className={`pm-picker-tab ${cardMode === 'price' ? 'active' : ''}`} onClick={() => setCardMode('price')}>
                          {t('报价卡', 'Price')}
                        </button>
                        <button type="button" className={`pm-picker-tab ${cardMode === 'yield' ? 'active' : ''}`} onClick={() => setCardMode('yield')}>
                          {t('回报卡', 'Yield')}
                        </button>
                        {viewer.isOwner && (
                          <button type="button" className="pm-picker-tab" style={{ borderColor: '#ea580c', color: '#c2410c' }} onClick={attachOwnerCard} data-testid="attach-owner-card">
                            {t('我的实盘', 'My unit')}
                          </button>
                        )}
                      </div>
                      <div className="pm-picker-inputs">
                        <input
                          type="number"
                          inputMode="decimal"
                          className="pm-picker-inp"
                          value={inpMain}
                          onChange={e => setInpMain(e.target.value)}
                          placeholder={cardMode === 'rent' ? t('月租 RM', 'Rent RM') : cardMode === 'price' ? t('价格 RM', 'Price RM') : t('回报 %', 'Yield %')}
                          data-testid="card-main-input"
                        />
                        <input
                          type="text"
                          className="pm-picker-inp"
                          value={inpSub}
                          onChange={e => setInpSub(e.target.value)}
                          placeholder={t('户型/备注', 'Unit note')}
                          data-testid="card-sub-input"
                        />
                        <button type="button" className="pm-picker-add" onClick={buildCustomCard} data-testid="card-attach-btn">
                          {t('附上', 'Attach')}
                        </button>
                      </div>
                    </div>
                  )}

                  <form className="pm-input-row" onSubmit={submit}>
                    <button
                      type="button"
                      className={`pm-plus-btn ${pickerOpen || attachedCard ? 'active' : ''}`}
                      onClick={() => setPickerOpen(v => !v)}
                      aria-label={t('附带数字卡片', 'Attach number card')}
                      data-testid="composer-plus-btn"
                    >
                      +
                    </button>
                    <input
                      type="text"
                      className="pm-text-input"
                      value={text}
                      onChange={e => setText(e.target.value)}
                      maxLength={500}
                      placeholder={agentMe ? t('以认证中介身份发言…', 'Comment as a certified agent…') : viewer.isOwner ? t('以业主身份分享实盘看法…', 'Share as an owner…') : t('写一句实盘看法…', 'Share your take…')}
                      data-testid="composer-input"
                    />
                    <button
                      type="submit"
                      className="pm-send-btn"
                      disabled={busy || text.trim().length < 2}
                      aria-label={t('发送', 'Send')}
                      data-testid="composer-send-btn"
                    >
                      <SendIcon />
                    </button>
                  </form>
                </>
              ) : (
                <ComposerGoogleSignIn
                  auth={auth}
                  onSignedIn={user => {
                    setAuth(prev => ({ ...(prev || {}), user }))
                    fetchMe().then(r => { if (r.ok) setAgentMe(r.agent?.status === 'approved' ? r.agent : null) }).catch(() => {})
                    refresh()
                  }}
                />
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  )
}
