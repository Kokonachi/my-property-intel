// Real "我的房产" (My Properties) portfolio tracker + Google sign-in + saved alerts.
// Replicates the approved v4 design pixel-faithfully; stores per-user data in private Vercel Blob.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLang, LangToggle } from '../lib/i18n.jsx'
import { Logo, LegalLinks } from '../components/ui.jsx'
import { AccountButtons, NavTabs } from '../components/AppNav.jsx'
import { REAL, realById } from '../data/real.js'
import {
  getAuth, signInWithGoogle, signOut,
  getPortfolio, addHolding, updateHolding, deleteHolding, updateAlerts,
  loadGoogleGsi,
} from '../lib/portfolioApi.js'
import {
  digits, rm, signed, returnPct, formatInput, parseInput,
  photoSrc, refMaintOf, refRentOf, refSizeOf, sizeChoicesOf,
  computeHolding, summarizePortfolio, TRACKABLE_PROJECTS, DEMO_HOLDINGS,
} from '../lib/portfolioCalc.js'
import { track } from '../lib/analytics.js'
import { NOTIFICATIONS_READY } from '../lib/features.js'
import './PortfolioPage.css'

// Names come from the project data, so a new area never shows its internal code. KLCC rows spell the name three ways.
const AREA_NAMES = new Map(REAL.filter(p => p.area).map(p => [p.area, { zh: p.area_zh, en: p.area_en }]))
AREA_NAMES.set('klcc', { zh: '吉隆坡城中城', en: 'KLCC' })
const areaName = (code, L) => AREA_NAMES.has(code) ? L(AREA_NAMES.get(code)) : code

const go = sub => { window.location.hash = '#/portfolio' + (sub ? '/' + sub : '') }

const PATHS = {
  bell: <><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20a2 2 0 0 0 4 0" /></>,
  mail: <><rect x="3" y="5.5" width="18" height="13" rx="2" /><path d="M3.5 7l8.5 6 8.5-6" /></>,
  cal: <><rect x="3.5" y="5.5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3.5v4M16 3.5v4" /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></>,
  ruler: <><rect x="3" y="8" width="18" height="8" rx="1.5" /><path d="M7 8v3M11 8v4M15 8v3M19 8v4" /></>,
  pin: <><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></>,
  bank: <path d="M3 9.5L12 4l9 5.5M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" />,
  tag: <><path d="M3 12V4h8l10 10-8 8z" /><circle cx="7.5" cy="8.5" r="1" /></>,
  key: <><circle cx="8" cy="15" r="4" /><path d="m11 12 9-9m-3 3 3 3m-6 0 2 2" /></>,
  back: <path d="m15 5-7 7 7 7" />,
  plus: <path d="M12 5v14M5 12h14" />,
  tool: <path d="M14.5 6.5a4 4 0 0 1 5-3.9l-2.6 2.6 1.9 1.9 2.6-2.6a4 4 0 0 1-5.3 4.9L8 17.5a2.1 2.1 0 0 1-3-3l8.1-8.1" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
}

function Icon({ name, size = 20, style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={style} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  )
}

function GoogleG() {
  return (
    <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.4 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z" />
      <path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.7 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.3 0 11.6-2.1 15.5-5.7l-7.7-6c-2.1 1.4-4.8 2.3-7.8 2.3-6.3 0-11.6-3.9-13.5-9.4l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
  )
}

function Sample({ light = false }) {
  const { t } = useLang()
  return <span className={'pf-sample' + (light ? ' light' : '')} data-testid="sample-tag">{t('示例', 'Sample')}</span>
}

function Photo({ p, size = 52, radius }) {
  return (
    <div className="pf-photo" style={{ width: size, height: size, borderRadius: radius }}>
      {photoSrc(p) ? <img src={photoSrc(p)} alt="" onError={e => { e.currentTarget.style.display = 'none' }} /> : null}
    </div>
  )
}

function Header({ user, onLogout }) {
  const { t } = useLang()
  const [menuOpen, setMenuOpen] = useState(false)
  const initial = (user?.name || user?.email || 'U').trim().charAt(0).toUpperCase()
  return (
    <header className="pf-header">
      <div className="pf-header-top">
        <Logo compact />
        <div className="hidden sm:block"><NavTabs active="me" /></div>
        <div className="pf-spacer" />
        {user && (
          <div className="pf-user-wrap">
            <button
              type="button"
              className="pf-avatar-btn"
              data-testid="pf-user-avatar"
              aria-label={t('账户', 'Account')}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(o => !o)}
            >
              {user.picture ? <img src={user.picture} alt="" referrerPolicy="no-referrer" /> : initial}
            </button>
            {menuOpen && (
              <div className="pf-user-menu" role="menu">
                <div className="pf-user-name">{user.name || t('已登录', 'Signed in')}</div>
                {user.email && <div className="pf-user-email">{user.email}</div>}
                <button
                  type="button"
                  className="pf-user-logout"
                  data-testid="pf-logout"
                  onClick={() => { setMenuOpen(false); onLogout() }}
                >
                  {t('退出登录', 'Sign out')}
                </button>
              </div>
            )}
          </div>
        )}
        <AccountButtons active />
        <LangToggle />
      </div>
      <div className="sm:hidden -mx-2 pb-2">
        <NavTabs active="me" />
      </div>
    </header>
  )
}

function Dock({ children }) {
  return <div className="pf-dock"><div className="pf-dock-inner">{children}</div></div>
}

function Shell({ user, onLogout, children, action }) {
  return (
    <div className="pf">
      <Header user={user} onLogout={onLogout} />
      <main className={'pf-main' + (action ? ' pf-has-dock' : '')}>
        {children}
        {user && <footer className="py-5"><LegalLinks /></footer>}
      </main>
      {action && <Dock>{action}</Dock>}
    </div>
  )
}

function Breakdown({ rent, mortgage, fees, net }) {
  const { t } = useLang()
  const base = Math.max(rent, mortgage + fees + Math.max(net, 0), 1)
  const pct = v => (Math.max(v, 0) / base) * 100
  const parts = [
    { k: 'loan', label: t('月供', 'Loan'), v: '−' + rm(mortgage), w: pct(mortgage) },
    { k: 'fees', label: t('费用', 'Fees'), v: '−' + rm(fees), w: pct(fees) },
    { k: 'net', label: t('月净赚', 'Net'), v: signed(net), w: pct(net) },
  ]
  return (
    <div className="pf-bd" role="img" aria-label={[t('月租', 'Rent') + ' +' + rm(rent), ...parts.map(c => c.label + ' ' + c.v)].join(', ')}>
      <div className="pf-bd-head">
        <span className="pf-bd-rent"><i className="pf-sw in" />{t('月租', 'Rent')}</span>
        <b>+{rm(rent)}</b>
      </div>
      <div className="pf-bd-bar">
        {parts.map(c => c.w > 0 && <span key={c.k} className={'pf-seg ' + c.k} style={{ width: c.w + '%' }} />)}
      </div>
      <div className="pf-bd-legend">
        {parts.map(c => (
          <div key={c.k} className={'pf-bd-item ' + c.k}>
            <span className="pf-bd-lab"><i className={'pf-sw ' + c.k} />{c.label}</span>
            <b>{c.v}</b>
          </div>
        ))}
      </div>
    </div>
  )
}

function ValueSpark({ buy, gain }) {
  const { t } = useLang()
  const curve = [0, .08, .04, .22, .31, .27, .46, .55, .51, .7, .79, .9, 1].map(f => Math.round(buy + gain * f))
  const min = Math.min(...curve), max = Math.max(...curve)
  const pts = curve.map((v, i) => [
    3 + i / (curve.length - 1) * 104,
    43 - (v - min) / Math.max(max - min, 1) * 36,
  ])
  const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ')
  const end = pts[pts.length - 1]
  const stroke = gain < 0 ? '#fecdd3' : '#a7f3d0'
  const stop = gain < 0 ? '#fda4af' : '#6ee7b7'
  return (
    <div className="pf4-spark" role="img" aria-label={t('总估值走势', 'Total value trend') + ': ' + signed(gain)}>
      <span>{t('估值走势', 'Value trend')}</span>
      <svg viewBox="0 0 112 48" aria-hidden="true">
        <defs>
          <linearGradient id="pf4-spark-fill-real" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={stop} stopOpacity=".42" />
            <stop offset="1" stopColor={stop} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={line + ' L107 48 L3 48 Z'} fill="url(#pf4-spark-fill-real)" />
        <path d={line} fill="none" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={end[0]} cy={end[1]} r="3.5" fill="#fff" />
      </svg>
    </div>
  )
}

function GoogleSignInControl({ auth, onSignedIn }) {
  const { t, lang } = useLang()
  const btnRef = useRef(null)
  const [busy, setBusy] = useState(false)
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
            setBusy(true)
            setMsg('')
            try {
              const out = await signInWithGoogle(resp.credential)
              onSignedIn(out.user)
            } catch (e) {
              setMsg(e.message || t('登录失败', 'Sign-in failed'))
            } finally {
              setBusy(false)
            }
          },
        })
        btnRef.current.innerHTML = ''
        g.accounts.id.renderButton(btnRef.current, {
          theme: 'filled_black',
          size: 'large',
          shape: 'pill',
          width: 310,
          locale: lang === 'zh' ? 'zh_CN' : 'en',
        })
      })
      .catch(() => {
        if (!cancelled) setMsg(t('无法加载 Google 登录组件', 'Could not load Google Sign-In'))
      })
    return () => { cancelled = true }
  }, [auth?.configured, auth?.googleClientId, lang, onSignedIn, t])

  if (auth?.configured && auth?.googleClientId) {
    return (
      <>
        <div className="pf-gis-wrap" ref={btnRef} data-testid="pf-google-gis" />
        {busy && <div className="pf-signin-note">{t('正在登录…', 'Signing in…')}</div>}
        {msg && <div className="pf-err-banner" role="alert">{msg}</div>}
      </>
    )
  }

  return (
    <>
      <button
        type="button"
        className="pf-google"
        data-testid="pf-google-btn"
        onClick={() => setMsg(t('Google 登录待配置 GOOGLE_CLIENT_ID', 'Google sign-in pending GOOGLE_CLIENT_ID setup'))}
      >
        <span className="pf-g-badge"><GoogleG /></span>
        {t('Google 登录', 'Continue with Google')}
      </button>
      {msg && <div className="pf-signin-note" role="status">{msg}</div>}
    </>
  )
}

function SignInView({ auth, onSignedIn, onOpenDemo }) {
  const { t } = useLang()
  const featured = realById('real-laurel-residence') || TRACKABLE_PROJECTS[0]
  return (
    <Shell user={null} onLogout={() => {}}>
      <section className="pf-card" style={{ display: 'grid', gap: 14, padding: 16 }}>
        {featured && (
          <div className="pf-sheet-photo">
            <img src={photoSrc(featured)} alt="" />
            <span className="pf-bigpick-shade" />
            <span className="pf-bigpick-name">{t('我的房产', 'My properties')}</span>
          </div>
        )}
        <GoogleSignInControl auth={auth} onSignedIn={onSignedIn} />
        <LegalLinks />
        <button type="button" className="pf-signin-alt" data-testid="pf-demo-open" onClick={onOpenDemo}>
          {t('查看示例', 'View sample')}
        </button>
      </section>
    </Shell>
  )
}

function HoldingSheet({ item, onClose, onEdit, onDelete, busy }) {
  const { t } = useLang()
  if (!item) return null
  return (
    <div className="pf pf-overlay" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <section className="pf-sheet" role="dialog" aria-modal="true" aria-label={item.p.name}>
        <div className="pf-sheet-handle" />
        <button type="button" className="pf-icon-btn pf-sheet-close" aria-label={t('关闭', 'Close')} onClick={onClose}>
          <Icon name="close" />
        </button>
        <div className="pf-sheet-photo">
          <img src={photoSrc(item.p)} alt="" />
          <span className="pf-bigpick-shade" />
          <span className="pf-bigpick-name">{item.p.name}</span>
        </div>
        <div className="pf-sheet-meta">
          <div><span>{t('买入价', 'Bought')}</span><b>{rm(item.buy)}</b></div>
          <div><span>{t('参考估值', 'Value')}</span><b>{rm(item.value)}</b></div>
          <div><span>{t('推算总收益', 'Estimated gain')}</span><b>{signed(item.profit)}</b></div>
          <div><span>{t('月净赚', 'Net / mo')}</span><b>{signed(item.net)}</b></div>
          <div><span>{t('贷款 / 面积', 'Loan / Area')}</span><b>{item.ltv}% · {item.sqft} ft²</b></div>
          <div><span>{t('买入月份', 'Purchase month')}</span><b>{item.buyDate || '—'}</b></div>
          <div><span>{t('月租', 'Rent')}</span><b>{rm(item.rent)}</b></div>
          <div><span>{item.usingRefMaint ? t('管理费（估算）', 'Mgmt fee (est.)') : t('管理费', 'Mgmt fee')}</span><b>{rm(item.maintMo)}</b></div>
        </div>
        <div className="pf-sheet-actions">
          <button type="button" className="pf-primary" data-testid="pf-edit-holding" disabled={busy} onClick={() => onEdit(item)}>
            {t('编辑', 'Edit')}
          </button>
          <button type="button" className="pf-danger" data-testid="pf-delete-holding" disabled={busy} onClick={() => onDelete(item)}>
            {busy ? '…' : t('删除', 'Delete')}
          </button>
        </div>
      </section>
    </div>
  )
}

function OverviewView({ user, onLogout, holdings, demo, onExitDemo, onEnterDemo, onStartAdd, onStartEdit, onDeleteHolding }) {
  const { t } = useLang()
  const [active, setActive] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const computed = useMemo(() => holdings.map(computeHolding).filter(Boolean), [holdings])
  const all = useMemo(() => summarizePortfolio(computed), [computed])
  const ordered = useMemo(() => [...computed].sort((a, b) => b.profit - a.profit), [computed])

  const maxPos = Math.max(0, ...computed.map(u => u.profit))
  const maxNeg = Math.max(0, ...computed.map(u => -u.profit))
  const range = Math.max(maxPos + maxNeg, 1)
  const zero = maxNeg / range * 100

  const handleDelete = async item => {
    setBusy(true)
    setErr('')
    try {
      await onDeleteHolding(item.id)
      setActive(null)
    } catch (e) {
      setErr(e.message || t('删除失败', 'Delete failed'))
    } finally {
      setBusy(false)
    }
  }

  // Empty state for signed-in user with 0 real properties
  if (!demo && computed.length === 0) {
    return (
      <Shell
        user={user}
        onLogout={onLogout}
        action={
          <div className="pf-dock-row">
            <button type="button" className="pf-primary" data-testid="pf-add-btn" onClick={onStartAdd}>
              <Icon name="plus" />{t('添加', 'Add')}
            </button>
            <button type="button" className="pf-dock-icon" data-testid="pf-alerts-btn" aria-label={NOTIFICATIONS_READY ? t('提醒', 'Alerts') : t('按条件找楼盘', 'Find homes')} onClick={() => go('alerts')}>
              <Icon name={NOTIFICATIONS_READY ? 'bell' : 'search'} />
            </button>
          </div>
        }
      >
        <section className="pf-empty-hero" data-testid="pf-empty-state">
          <div className="pf-hero-top">
            <span className="pf-hero-label pf4-title">{t('总回报', 'Total return')}</span>
          </div>
          <div className="pf-empty-title">{t('还没有房产', 'No homes yet')}</div>
          <div className="pf-empty-actions">
            <button type="button" className="pf-empty-btn" data-testid="pf-empty-add" onClick={onStartAdd}>
              <Icon name="plus" size={18} />{t('添加第一套', 'Add first home')}
            </button>
            <button type="button" className="pf-empty-ghost" data-testid="pf-empty-demo" onClick={onEnterDemo}>
              {t('示例', 'Sample')}
            </button>
          </div>
        </section>
      </Shell>
    )
  }

  const totals = [
    { k: 'cash', label: t('总投入', 'Invested'), v: rm(all.cash), tone: '' },
    { k: 'value', label: t('总估值', 'Value'), v: rm(all.value), tone: '' },
    { k: 'net', label: t('月净赚', 'Net / mo'), v: signed(all.net), tone: all.net < 0 ? 'neg' : 'pos' },
    { k: 'gain', label: t('账面增值', 'Value gain'), v: signed(all.gain), tone: all.gain < 0 ? 'neg' : 'pos' },
  ]

  return (
    <>
      <Shell
        user={user}
        onLogout={onLogout}
        action={
          demo ? (
            <button type="button" className="pf-primary" data-testid="pf-demo-exit" onClick={onExitDemo}>
              {user ? t('返回我的房产', 'Back to my homes') : t('登录记录我的房产', 'Sign in to track mine')}
            </button>
          ) : (
            <div className="pf-dock-row">
              <button type="button" className="pf-primary" data-testid="pf-add-btn" onClick={onStartAdd}>
                <Icon name="plus" />{t('添加', 'Add')}
              </button>
              <button type="button" className="pf-dock-icon" data-testid="pf-alerts-btn" aria-label={NOTIFICATIONS_READY ? t('提醒', 'Alerts') : t('按条件找楼盘', 'Find homes')} onClick={() => go('alerts')}>
                <Icon name={NOTIFICATIONS_READY ? 'bell' : 'search'} />
              </button>
            </div>
          )
        }
      >
        {demo && (
          <div className="pf-demo-bar" data-testid="pf-demo-banner">
            <span>{t('示例模式（非真实记录）', 'Sample mode (illustrative)')}</span>
            <button type="button" onClick={onExitDemo}>{t('退出示例', 'Exit')}</button>
          </div>
        )}
        {err && <div className="pf-err-banner" role="alert">{err}</div>}

        <section className={'pf-hero pf4-hero' + (all.profit < 0 ? ' neg' : '')} data-testid="pf-overview-hero">
          <div className="pf-hero-top">
            <span className="pf-hero-label pf4-title">{t('推算总回报', 'Estimated return')}</span>
            <div className="pf4-top-right">
              <div className="pf4-stack" aria-label={computed.length + t('个楼盘', ' properties')}>
                {computed.slice(0, 4).map(u => <img key={u.id} src={photoSrc(u.p)} alt="" />)}
              </div>
              {demo && <Sample light />}
            </div>
          </div>
          <div className="pf4-summary">
            <div className="pf4-main-number">
              <div className="pf-hero-value pf4-value" data-testid="pf-total-return">{returnPct(all.ret)}</div>
              <div className="pf4-profit"><span>{t('总收益', 'Total gain')}</span><b data-testid="pf-total-profit">{signed(all.profit)}</b></div>
            </div>
            <ValueSpark buy={all.buy} gain={all.gain} />
          </div>
          <dl className="pf4-totals">
            {totals.map(c => (
              <div key={c.k} className={'pf4-total ' + c.tone} data-total={c.k}>
                <dt>{c.label}</dt><dd>{c.v}</dd>
              </div>
            ))}
          </dl>
          <p className="pf4-basis" data-testid="pf-return-basis">{t('按平台估值和一年租金推算，不是已经到手的钱。', 'Estimated from our valuation and one year of rent, not money already received.')}</p>
        </section>

        <section className="pf4-contrib" aria-label={t('各盘收益', 'Return contribution')}>
          <div className="pf4-section-head">
            <h2>{t('各盘收益', 'Contribution')}</h2>
            <span className={'pf4-total-pill ' + (all.profit < 0 ? 'neg' : 'pos')}>{signed(all.profit)}</span>
          </div>
          <div className="pf4-rows">
            {ordered.map(u => (
              <div className={'pf4-row ' + (u.profit < 0 ? 'neg' : 'pos')} key={u.id}>
                <Photo p={u.p} size={40} radius={12} />
                <div className="pf4-row-body">
                  <div className="pf4-row-top">
                    <span>{u.p.name}</span>
                    <b>{signed(u.profit)}</b>
                  </div>
                  <div className="pf4-track" role="img" aria-label={u.p.name + ' ' + signed(u.profit)}>
                    <span
                      className="pf4-bar"
                      style={u.profit < 0
                        ? { left: (zero + u.profit / range * 100) + '%', width: (-u.profit / range * 100) + '%' }
                        : { left: zero + '%', width: (u.profit / range * 100) + '%' }}
                    />
                    <i className="pf4-zero" style={{ left: zero + '%' }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="pf-props pf4-props" aria-label={t('我的房产', 'My properties')}>
          {ordered.map(u => (
            <button
              type="button"
              className="pf-prop pf-prop-btn"
              key={u.id}
              data-testid={'pf-card-' + u.projectId}
              onClick={() => !demo && setActive(u)}
            >
              <div className="pf-prop-photo">
                <img src={photoSrc(u.p)} alt="" />
                <span className={'pf4-return ' + (u.ret < 0 ? 'neg' : 'pos')} aria-label={t('推算总回报', 'Estimated total return') + ' ' + returnPct(u.ret)}>
                  {returnPct(u.ret)}<small>{t('推算', 'est.')}</small>
                </span>
              </div>
              <div className="pf-prop-body">
                <div className="pf-prop-name">{u.p.name}</div>
                <div className="pf4-card-bottom">
                  <span className="pf-prop-price">{rm(u.value)}</span>
                </div>
                <div className={'pf4-card-net ' + (u.net < 0 ? 'neg' : 'pos')}>
                  <b>{signed(u.net)}</b><span>/{t('月', 'mo')}</span>
                </div>
              </div>
            </button>
          ))}
        </section>
      </Shell>

      {!demo && (
        <HoldingSheet
          item={active}
          busy={busy}
          onClose={() => setActive(null)}
          onEdit={item => { setActive(null); onStartEdit(item) }}
          onDelete={handleDelete}
        />
      )}
    </>
  )
}

function AutoInput({ value, onChange, label, invalid, loan = false, testId }) {
  return (
    <span className="pf-auto">
      <span aria-hidden="true">{value || '0'}</span>
      <input
        type="text"
        inputMode="numeric"
        pattern={loan ? '[0-9]*' : '[0-9,]*'}
        autoComplete="off"
        value={value}
        placeholder="0"
        aria-label={label}
        aria-invalid={invalid}
        data-testid={testId}
        onChange={e => onChange(e.target.value)}
      />
    </span>
  )
}

function Tile({ icon, tone, label, children, invalid, hint, className = '' }) {
  return (
    <label className={'pf-tile ' + className}>
      <span className="pf-tile-head">
        <span className={'pf-ico ' + tone}><Icon name={icon} /></span>
        <span className="pf-tile-label">{label}</span>
      </span>
      <span className="pf-tile-value">{children}</span>
      {hint && !invalid && <span className="pf-tile-hint" data-testid="pf-tile-hint">{hint}</span>}
      {invalid && <span className="pf-error" role="alert">{invalid}</span>}
    </label>
  )
}

// Local calendar month as YYYY-MM (toISOString would give last month early on the 1st in Malaysia).
const thisMonth = () => {
  const d = new Date()
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')
}
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const OLDEST_YEAR = 1980

// Own month picker: desktop Safari and Firefox have no popup for <input type="month">.
function MonthField({ value, onChange, label }) {
  const { t } = useLang()
  const [open, setOpen] = useState(false)
  const [selYear, selMonth] = (value || thisMonth()).split('-').map(Number)
  const [year, setYear] = useState(selYear)
  const trigger = useRef(null)
  const panel = useRef(null)
  const now = thisMonth()
  const lastYear = Math.max(Number(now.slice(0, 4)), selYear)
  const firstYear = Math.min(OLDEST_YEAR, selYear)
  const monthName = m => t(m + '月', MONTHS_EN[m - 1])
  const text = t(selYear + '年' + selMonth + '月', MONTHS_EN[selMonth - 1] + ' ' + selYear)

  useEffect(() => {
    if (open) panel.current?.scrollIntoView({ block: 'nearest' })
  }, [open])

  const close = () => { setOpen(false); trigger.current?.focus() }
  const closeOnEscape = e => { if (open && e.key === 'Escape') close() }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="pf-tile pf-month-tile"
        data-testid="pf-input-date"
        aria-expanded={open}
        aria-label={label + ' ' + text}
        onClick={() => { setYear(selYear); setOpen(o => !o) }}
        onKeyDown={closeOnEscape}
      >
        <span className="pf-tile-head">
          <span className="pf-ico blue"><Icon name="cal" /></span>
          <span className="pf-tile-label">{label}</span>
        </span>
        <span className="pf-month-value">{text}</span>
      </button>
      {open && (
        <div ref={panel} className="pf-month-panel" role="group" aria-label={label} data-testid="pf-month-panel" onKeyDown={closeOnEscape}>
          <div className="pf-month-year">
            <button type="button" aria-label={t('上一年', 'Previous year')} disabled={year <= firstYear} onClick={() => setYear(year - 1)}>
              <Icon name="back" />
            </button>
            <select aria-label={t('年份', 'Year')} value={year} onChange={e => setYear(Number(e.target.value))}>
              {Array.from({ length: lastYear - firstYear + 1 }, (_, i) => lastYear - i).map(y => <option key={y} value={y}>{y}</option>)}
            </select>
            <button type="button" aria-label={t('下一年', 'Next year')} disabled={year >= lastYear} onClick={() => setYear(year + 1)}>
              <Icon name="back" style={{ transform: 'scaleX(-1)' }} />
            </button>
          </div>
          <div className="pf-month-grid">
            {MONTHS_EN.map((_, i) => {
              const ym = year + '-' + String(i + 1).padStart(2, '0')
              return (
                <button
                  key={ym}
                  type="button"
                  aria-pressed={ym === value}
                  className={ym === value ? 'selected' : ''}
                  disabled={ym > now && ym !== value}
                  onClick={() => { onChange(ym); close() }}
                >
                  {monthName(i + 1)}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </>
  )
}

function PickedBanner({ p }) {
  return (
    <div className="pf-banner">
      <img src={photoSrc(p)} alt="" />
      <span className="pf-bigpick-shade" />
      <span className="pf-bigpick-name">{p.name}</span>
    </div>
  )
}

function AddWizard({ user, onLogout, editing, onSave, onCancel }) {
  const { t } = useLang()
  const initProject = editing ? realById(editing.projectId) : TRACKABLE_PROJECTS[0]
  const [step, setStep] = useState(editing ? 2 : 1)
  const [query, setQuery] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const [draft, setDraft] = useState(() => ({
    projectId: initProject?.id || 'real-laurel-residence',
    sqft: String(editing?.sqft || refSizeOf(initProject)),
    buy: formatInput(editing?.buyPrice || initProject?.price || 430000),
    date: editing?.buyDate || thisMonth(),
    ltv: String(editing?.ltv ?? 90),
    rent: formatInput(editing?.rent ?? refRentOf(initProject)),
    maint: editing?.maint == null ? null : formatInput(editing.maint), // null or '' = use the estimate
  }))

  const update = patch => setDraft(d => ({ ...d, ...patch }))
  const pickProject = p => {
    setDraft(d => ({
      ...d,
      projectId: p.id,
      sqft: String(refSizeOf(p)),
      buy: formatInput(p.price || 430000),
      rent: formatInput(refRentOf(p)),
      maint: null,
    }))
  }

  const p = realById(draft.projectId) || TRACKABLE_PROJECTS[0]
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = q
      ? TRACKABLE_PROJECTS.filter(x => `${x.name} ${x.area_en || ''} ${x.area_zh || ''}`.toLowerCase().includes(q))
      : TRACKABLE_PROJECTS
    return list.slice(0, 13)
  }, [query])
  const sel = matches.find(x => x.id === draft.projectId) || (!query.trim() ? p : null)
  const rest = matches.filter(x => x.id !== sel?.id).slice(0, 9)

  const buyVal = parseInput(draft.buy)
  const isReferencePrice = !editing && buyVal === p.price
  const sqftVal = Number(draft.sqft) || refSizeOf(p)
  const ltvVal = parseInput(draft.ltv)
  const rentVal = parseInput(draft.rent)
  const maintEst = Math.round(refMaintOf(p, sqftVal))
  const maintVal = draft.maint ? parseInput(draft.maint) : null
  const loanValid = draft.ltv !== '' && ltvVal >= 0 && ltvVal <= 95
  const stepValid = step === 1 ? Boolean(draft.projectId)
    : step === 2 ? (buyVal >= 20000 && Boolean(draft.date))
      : (loanValid && buyVal >= 20000)

  const preview = step === 3 && stepValid
    ? computeHolding({ projectId: draft.projectId, sqft: sqftVal, buyPrice: buyVal, buyDate: draft.date, ltv: ltvVal, rent: rentVal, maint: maintVal })
    : null
  const mortgage = preview ? Math.round(preview.inst) : 0

  const handleNext = async () => {
    if (step < 3) { setStep(step + 1); return }
    setSaving(true)
    setErr('')
    try {
      await onSave({
        id: editing?.id || null,
        projectId: draft.projectId,
        sqft: sqftVal,
        buyPrice: buyVal,
        buyDate: draft.date,
        ltv: ltvVal,
        rent: rentVal,
        maint: maintVal,
      })
    } catch (e) {
      setErr(e.message || t('保存失败', 'Save failed'))
      setSaving(false)
    }
  }

  const sizeChoices = sizeChoicesOf(p)

  return (
    <Shell
      user={user}
      onLogout={onLogout}
      action={
        <button type="button" className="pf-primary" data-testid="pf-wizard-next" disabled={!stepValid || saving} onClick={handleNext}>
          {saving ? '…' : step === 3 ? t('保存', 'Save') : t('下一步', 'Next')}
        </button>
      }
    >
      <div className="pf-step">
        <button
          type="button"
          className="pf-icon-btn"
          aria-label={t('返回', 'Back')}
          onClick={() => (step === 1 || (editing && step === 2) ? onCancel() : setStep(step - 1))}
        >
          <Icon name="back" size={22} />
        </button>
        <div className="pf-steps" role="progressbar" aria-label={t('步骤', 'Step')} aria-valuemin={1} aria-valuemax={3} aria-valuenow={step}>
          {[1, 2, 3].map(i => (
            <span key={i} className={'pf-stepdot' + (i < step ? ' done' : i === step ? ' now' : '')}>{i}</span>
          ))}
        </div>
        <span className="pf-step-sample" />
      </div>

      {err && <div className="pf-err-banner" role="alert">{err}</div>}

      {step === 1 && (
        <>
          <label className="pf-search">
            <Icon name="search" />
            <span>{t('搜索', 'Search')}</span>
            <input
              type="search"
              value={query}
              data-testid="pf-project-search"
              onChange={e => setQuery(e.target.value)}
              aria-label={t('搜索楼盘', 'Search properties')}
            />
          </label>
          <div role="radiogroup" aria-label={t('楼盘', 'Properties')} className="pf-picks">
            {sel && (
              <button type="button" role="radio" aria-checked="true" className="pf-bigpick" data-testid={'pf-pick-' + sel.id} onClick={() => pickProject(sel)}>
                <img src={photoSrc(sel)} alt="" />
                <span className="pf-bigpick-shade" />
                <span className="pf-bigpick-name">{sel.name}</span>
                <span className="pf-bigpick-dot" aria-hidden="true" />
              </button>
            )}
            <div className="pf-pickgrid">
              {rest.map(x => (
                <button key={x.id} type="button" role="radio" aria-checked="false" className="pf-smallpick" data-testid={'pf-pick-' + x.id} onClick={() => pickProject(x)}>
                  <span className="pf-smallpick-photo">{photoSrc(x) ? <img src={photoSrc(x)} alt="" /> : null}</span>
                  <span className="pf-smallpick-name">{x.name}</span>
                </button>
              ))}
            </div>
            {!matches.length && <div className="pf-empty">{t('无结果', 'None')}</div>}
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <PickedBanner p={p} />
          <div className="pf-tile pf-tile-area">
            <span className="pf-tile-head">
              <span className="pf-ico violet"><Icon name="ruler" /></span>
              <span className="pf-tile-label">{t('面积', 'Area')}</span>
            </span>
            <div className="pf-size-options" role="radiogroup" aria-label={t('面积', 'Area')}>
              {sizeChoices.map(s => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={Number(draft.sqft) === s}
                  className={Number(draft.sqft) === s ? 'selected' : ''}
                  onClick={() => update({ sqft: String(s) })}
                >
                  {s}<span>ft²</span>
                </button>
              ))}
            </div>
          </div>
          <div className="pf-tiles2">
            <Tile
              icon="tag"
              tone="amber"
              label={t('买入价', 'Purchase price')}
              invalid={buyVal < 20000 && t('必填', 'Required')}
              hint={isReferencePrice && t('这是参考价，请改成你的实际买入价', 'Reference price. Change it to what you paid.')}
            >
              <span className="pf-currency">RM</span>
              <AutoInput value={draft.buy} label={t('买入价', 'Purchase price')} testId="pf-input-buy" invalid={buyVal < 20000} onChange={v => update({ buy: formatInput(v) })} />
            </Tile>
            <MonthField value={draft.date} label={t('买入月份', 'Purchase month')} onChange={date => update({ date })} />
          </div>
        </>
      )}

      {step === 3 && (
        <>
          <PickedBanner p={p} />
          <div className="pf-tiles2">
            <Tile icon="bank" tone="blue" label={t('贷款', 'Loan')} invalid={!loanValid && '0%–95%'}>
              <AutoInput loan value={draft.ltv} label={t('贷款', 'Loan')} testId="pf-input-ltv" invalid={!loanValid} onChange={v => update({ ltv: digits(v).slice(0, 2) })} />
              <span className="pf-currency">%</span>
            </Tile>
            <Tile icon="key" tone="green" label={t('月租', 'Rent')}>
              <span className="pf-currency">RM</span>
              <AutoInput value={draft.rent} label={t('月租', 'Rent')} testId="pf-input-rent" onChange={v => update({ rent: formatInput(v) })} />
            </Tile>
            <Tile
              icon="tool"
              tone="violet"
              className="pf-tile-wide"
              label={t('管理费（每月）', 'Management fee / mo')}
              hint={draft.maint === null
                ? t('这是估算（含维修基金），请改成你账单上的金额', 'Estimate, including sinking fund. Change it to the amount on your bill.')
                : draft.maint === '' && t('留空会按估算 ' + rm(maintEst) + ' 计算', 'Left blank, we use our estimate of ' + rm(maintEst) + '.')}
            >
              <span className="pf-currency">RM</span>
              <AutoInput value={draft.maint ?? formatInput(maintEst)} label={t('管理费（每月）', 'Management fee per month')} testId="pf-input-maint" onChange={v => update({ maint: formatInput(v) })} />
            </Tile>
          </div>
          {preview && (
            <section className={'pf-hero pf-result' + (preview.net < 0 ? ' neg' : '')}>
              <div className="pf-hero-top"><span className="pf-hero-label">{t('月净赚', 'Net / mo')}</span></div>
              <div className="pf-hero-value" data-testid="pf-preview-net">{signed(preview.net)}</div>
              <Breakdown rent={preview.rent} mortgage={mortgage} fees={preview.out - mortgage} net={preview.net} />
            </section>
          )}
        </>
      )}
    </Shell>
  )
}

function AlertsView({ user, onLogout, alerts, onChangeAlerts }) {
  const { t, L, lang } = useLang()
  const [local, setLocal] = useState(alerts)
  useEffect(() => { setLocal(alerts) }, [alerts])

  const areas = useMemo(() => [...new Set(REAL.filter(p => !p.excluded && p.area).map(p => p.area))]
    .map(id => ({ id, name: areaName(id, L) })).sort((a, b) => a.name.localeCompare(b.name, lang === 'zh' ? 'zh-CN' : 'en')), [lang])
  const matches = useMemo(() => {
    return REAL.filter(p => !p.excluded && p.price > 0 && p.gross > 0)
      .filter(p => (!local.area || local.area === 'All' || p.area === local.area || (local.area === 'Bangsar South' && p.area === 'bss')))
      .filter(p => p.price <= local.maxPrice && p.gross >= local.minYield)
      .sort((a, b) => b.gross - a.gross)
      .slice(0, 12)
  }, [local])

  const patch = next => {
    const merged = { ...local, ...next }
    setLocal(merged)
    onChangeAlerts(merged).catch(() => {})
  }

  const toggle = (on, key, icon, label, tone) => (
    <button
      type="button"
      className={'pf-toggle' + (on ? ' on' : '')}
      role="switch"
      aria-checked={on}
      aria-label={label}
      data-testid={'pf-toggle-' + key}
      onClick={() => patch({ [key]: !on })}
    >
      <span className={'pf-ico ' + tone}><Icon name={icon} /></span>
      <span className="pf-toggle-label">{label}</span>
      <span className={'pf-switch' + (on ? ' on' : '')} aria-hidden="true"><span /></span>
    </button>
  )

  return (
    <Shell user={user} onLogout={onLogout}>
      <div className="pf-step">
        <button type="button" className="pf-icon-btn" aria-label={t('返回', 'Back')} onClick={() => go('')}>
          <Icon name="back" size={22} />
        </button>
        <div className="pf-hero-label" style={{ color: '#0f172a', background: '#e2e8f0' }}>{NOTIFICATIONS_READY ? t('筛选提醒', 'Alerts') : t('按条件找楼盘', 'Find homes')}</div>
        <span className="pf-step-sample" />
      </div>

      <section className="pf-alerthead">
        <div className="pf-alerthead-top">
          <div className="pf-chips">
            <span className="pf-chip blue"><Icon name="pin" size={16} />{local.area === 'All' ? t('全部区域', 'All areas') : areaName(local.area, L)}</span>
            <span className="pf-chip amber">{t('价格', 'Price')} <b>&lt; {rm(local.maxPrice)}</b></span>
            <span className="pf-chip green">{t('年回报', 'Yield')} <b>≥ {local.minYield}%</b></span>
          </div>
        </div>

        <div className="pf-filter-edit">
          <select className="pf-filter-select" aria-label={t('区域', 'Area')} value={local.area} onChange={e => patch({ area: e.target.value })}>
            <option value="All">{t('全部区域', 'All areas')}</option>
            {areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <select className="pf-filter-select" aria-label={t('最高价', 'Max price')} value={local.maxPrice} onChange={e => patch({ maxPrice: Number(e.target.value) })}>
            {[350000, 500000, 700000, 1000000].map(v => <option key={v} value={v}>&lt; {rm(v)}</option>)}
          </select>
        </div>

        <div className="pf-countrow">
          <span className="pf-countbadge" data-testid="pf-alert-count">{matches.length}</span>
          <span className="pf-countlabel">{t('楼盘', 'Homes')}</span>
        </div>

        {NOTIFICATIONS_READY && <div className="pf-toggles">
          {toggle(local.push, 'push', 'bell', t('提醒', 'Alerts'), 'blue')}
          {toggle(local.email, 'email', 'mail', t('邮件', 'Email'), 'violet')}
        </div>}
      </section>

      <section className="pf-alertlist">
        {matches.map(p => (
          <a className="pf-alertitem" key={p.id} href={'#/property/' + encodeURIComponent(p.id)} style={{ textDecoration: 'none', color: 'inherit' }}>
            <Photo p={p} size={56} radius={14} />
            <div className="pf-alertinfo">
              <div className="pf-prop-name">{p.name}</div>
              <div className="pf-prop-price">{rm(p.price)}</div>
            </div>
            <span className="pf-yieldpill">{p.gross.toFixed(1)}%<small>{t('年回报', 'Yield')}</small></span>
          </a>
        ))}
      </section>
    </Shell>
  )
}

export default function PortfolioPage({ sub = '' }) {
  const [auth, setAuth] = useState(null)
  const [holdings, setHoldings] = useState([])
  const [alerts, setAlerts] = useState({ area: 'bss', maxPrice: 500000, minYield: 6, push: false, email: false })
  const [loading, setLoading] = useState(true)
  const [demo, setDemo] = useState(false)
  const [editing, setEditing] = useState(null)

  const loadPortfolioData = async () => {
    const data = await getPortfolio()
    setHoldings(data.holdings || [])
    if (data.alerts) setAlerts(data.alerts)
  }

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const a = await getAuth()
        if (!alive) return
        setAuth(a)
        if (a?.user) {
          await loadPortfolioData()
        }
      } catch (e) {
        console.error('[portfolio init]', e)
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => { alive = false }
  }, [])

  const handleSignedIn = async user => {
    setAuth(a => ({ ...(a || {}), user }))
    setDemo(false)
    setLoading(true)
    try {
      await loadPortfolioData()
    } finally {
      setLoading(false)
    }
  }

  const handleLogout = async () => {
    await signOut().catch(() => {})
    setAuth(a => ({ ...(a || {}), user: null }))
    setHoldings([])
    setDemo(false)
    setEditing(null)
    go('')
  }

  const handleSaveHolding = async payload => {
    const res = payload.id
      ? await updateHolding(payload.id, payload)
      : await addHolding(payload)
    if (!payload.id) track('holding_saved')  // count only, nothing about the property
    setHoldings(res.holdings || [])
    setEditing(null)
    go('')
  }

  const handleDeleteHolding = async id => {
    const res = await deleteHolding(id)
    setHoldings(res.holdings || [])
  }

  const handleChangeAlerts = async next => {
    const res = await updateAlerts(next)
    if (res?.alerts) setAlerts(res.alerts)
  }

  if (loading) {
    return (
      <Shell user={auth?.user} onLogout={handleLogout}>
        <div className="pf-card" style={{ height: 220, opacity: .6 }} aria-busy="true" />
      </Shell>
    )
  }

  const route = (sub || '').replace(/^\/|\/$/g, '')

  // Guest (not logged in)
  if (!auth?.user) {
    if (demo) {
      return (
        <OverviewView
          user={null}
          onLogout={() => {}}
          holdings={DEMO_HOLDINGS}
          demo
          onExitDemo={() => setDemo(false)}
          onEnterDemo={() => setDemo(true)}
          onStartAdd={() => setDemo(false)}
          onStartEdit={() => {}}
          onDeleteHolding={async () => {}}
        />
      )
    }
    return <SignInView auth={auth} onSignedIn={handleSignedIn} onOpenDemo={() => setDemo(true)} />
  }

  if (route === 'add') {
    return (
      <AddWizard
        user={auth.user}
        onLogout={handleLogout}
        editing={editing}
        onSave={handleSaveHolding}
        onCancel={() => { setEditing(null); go('') }}
      />
    )
  }

  if (route === 'alerts') {
    return (
      <AlertsView
        user={auth.user}
        onLogout={handleLogout}
        alerts={alerts}
        onChangeAlerts={handleChangeAlerts}
      />
    )
  }

  return (
    <OverviewView
      user={auth.user}
      onLogout={handleLogout}
      holdings={demo ? DEMO_HOLDINGS : holdings}
      demo={demo}
      onExitDemo={() => setDemo(false)}
      onEnterDemo={() => setDemo(true)}
      onStartAdd={() => { setEditing(null); go('add') }}
      onStartEdit={item => { setEditing(item); go('add') }}
      onDeleteHolding={handleDeleteHolding}
    />
  )
}
