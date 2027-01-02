import { useEffect, useRef, useState } from 'react'
import { useLang } from '../lib/i18n.jsx'
import { accountMode, useSession } from '../lib/session.js'
import { loadGoogleGsi, signInWithGoogle } from '../lib/portfolioApi.js'
import { Footer, LegalLinks } from './ui.jsx'

function GoogleSignIn({ mode }) {
  const { t, lang } = useLang()
  const { auth } = useSession()
  const ref = useRef(null)
  const [msg, setMsg] = useState('')
  useEffect(() => {
    if (!auth?.configured || !auth?.googleClientId || !ref.current) return
    let cancelled = false
    loadGoogleGsi().then(g => {
      if (cancelled || !g?.accounts?.id || !ref.current) return
      g.accounts.id.initialize({
        client_id: auth.googleClientId,
        callback: async resp => {
          if (!resp?.credential) return
          try { await signInWithGoogle(resp.credential) }
          catch { setMsg(t('登录失败', 'Sign-in failed')) }
        },
      })
      ref.current.innerHTML = ''
      g.accounts.id.renderButton(ref.current, {
        text: mode === 'signup' ? 'signup_with' : 'signin_with', theme: 'filled_black', size: 'large', shape: 'pill',
        width: Math.min(310, Math.floor(ref.current.clientWidth || 310)),
        locale: lang === 'zh' ? 'zh_CN' : 'en',
      })
    }).catch(() => { if (!cancelled) setMsg(t('无法加载 Google 登录组件', 'Could not load Google Sign-In')) })
    return () => { cancelled = true }
  }, [auth?.configured, auth?.googleClientId, lang, t, mode])

  return (
    <div className="space-y-4">
      <div ref={ref} className="flex justify-center min-h-12 items-center" data-testid="me-google-signin">
        {auth && !auth.configured ? <span className="text-[14px] text-slate-600">{t('Google 登录暂不可用', 'Google sign-in is unavailable')}</span> : null}
      </div>
      {msg && <div className="text-center text-[14px] text-rose-700" role="alert">{msg}</div>}
      <LegalLinks />
    </div>
  )
}

const Icon = ({ children, className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">{children}</svg>
)
export const MeIcons = {
  user: <Icon><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></Icon>,
  portfolio: <Icon><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></Icon>,
  rentals: <Icon><circle cx="8" cy="15" r="5" /><path d="m11.5 11.5 9-9M16 7l3 3M19 4l2 2" /></Icon>,
  agent: <Icon><path d="M12 3 20 6v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V6l8-3Z" /><path d="M9 10h6M9 14h6" /></Icon>,
}

// What someone gets for signing in, one line per entry.
const BENEFITS = {
  owner: { icon: 'rentals', color: 'bg-blue-600', zh: '业主', en: 'Owners', lineZh: '登记出租，自己决定谁能联系你。', lineEn: 'List your unit and choose who can contact you.' },
  agent: { icon: 'agent', color: 'bg-indigo-600', zh: 'REN 中介', en: 'REN agents', lineZh: '通过认证后，可以在楼盘页评论，并接受业主授权出租。', lineEn: 'Once verified, comment on project pages and take rental units owners authorise.' },
  portfolio: { icon: 'portfolio', color: 'bg-emerald-600', zh: '有房的人', en: 'Home owners', lineZh: '记录自己的房产，看每间每月赚还是补。', lineEn: 'Track your homes and see what each one gains or costs a month.' },
}

export function SignedOut({ purpose = null }) {
  const { t } = useLang()
  const mode = accountMode()
  return (
    <section className="mt-6 rounded-3xl bg-white p-6 sm:p-10 text-center shadow-[0_8px_30px_-16px_rgba(15,23,42,.25)]" data-testid="me-signed-out">
      <div className="mx-auto mb-5 w-20 h-20 rounded-full bg-gradient-to-br from-blue-500 to-indigo-700 text-white grid place-items-center shadow-lg shadow-blue-600/20">
        <Icon className="w-10 h-10"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></Icon>
      </div>
      <h1 className="text-[28px] font-bold text-slate-900 mb-6">{mode === 'signup' ? t('注册', 'Sign up') : mode === 'signin' ? t('登录', 'Sign in') : t('注册 / 登录', 'Sign up / Sign in')}</h1>
      <ul className="-mt-2 mb-6 space-y-3 text-left" data-testid="signin-benefits">
        {(purpose ? [purpose] : ['portfolio', 'owner', 'agent']).map(k => {
          const b = BENEFITS[k]
          return (
            <li key={k} className="flex items-start gap-3">
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white [&>svg]:h-5 [&>svg]:w-5 ${b.color}`}>{MeIcons[b.icon]}</span>
              <span className="min-w-0 text-[14px] leading-snug text-slate-700"><b className="block text-[15px] font-semibold text-slate-900">{t(b.zh, b.en)}</b>{t(b.lineZh, b.lineEn)}</span>
            </li>
          )
        })}
      </ul>
      <GoogleSignIn mode={mode} />
    </section>
  )
}

/** The signed-out card already has the legal links beside the sign-in button. */
export function AccountFooter() {
  const { auth } = useSession()
  return auth && !auth.user ? null : <Footer />
}

export function AccountGate({ children, purpose = null }) {
  const { auth, loading, error, reload } = useSession()
  const { t } = useLang()
  if (loading) return <div className="h-48 rounded-3xl bg-white ring-1 ring-slate-200 animate-pulse" aria-busy="true" />
  if (error) return (
    <div className="rounded-2xl bg-white p-6 text-center" role="alert">
      <button className="h-12 px-6 rounded-full bg-slate-900 text-white" onClick={reload}>{t('读取失败，重试', 'Could not load. Retry')}</button>
    </div>
  )
  if (!auth?.user) return <SignedOut purpose={purpose} />
  return typeof children === 'function' ? children(auth.user) : children
}
