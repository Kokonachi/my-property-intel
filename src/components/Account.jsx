import { useEffect, useRef, useState } from 'react'
import { useLang } from '../lib/i18n.jsx'
import { accountMode, useSession } from '../lib/session.js'
import { loadGoogleGsi, signInWithGoogle } from '../lib/portfolioApi.js'
import { LegalLinks } from './ui.jsx'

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

export function SignedOut() {
  const { t } = useLang()
  const mode = accountMode()
  return (
    <section className="mt-6 rounded-3xl bg-white p-6 sm:p-10 text-center shadow-[0_8px_30px_-16px_rgba(15,23,42,.25)]" data-testid="me-signed-out">
      <div className="mx-auto mb-5 w-20 h-20 rounded-full bg-gradient-to-br from-blue-500 to-indigo-700 text-white grid place-items-center shadow-lg shadow-blue-600/20">
        <Icon className="w-10 h-10"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></Icon>
      </div>
      <h1 className="text-[28px] font-bold text-slate-900 mb-6">{mode === 'signup' ? t('注册', 'Sign up') : mode === 'signin' ? t('登录', 'Sign in') : t('注册 / 登录', 'Sign up / Sign in')}</h1>
      <GoogleSignIn mode={mode} />
    </section>
  )
}

export function AccountGate({ children }) {
  const { auth, loading, error, reload } = useSession()
  const { t } = useLang()
  if (loading) return <div className="h-48 rounded-3xl bg-white ring-1 ring-slate-200 animate-pulse" aria-busy="true" />
  if (error) return (
    <div className="rounded-2xl bg-white p-6 text-center" role="alert">
      <button className="h-12 px-6 rounded-full bg-slate-900 text-white" onClick={reload}>{t('读取失败，重试', 'Could not load. Retry')}</button>
    </div>
  )
  if (!auth?.user) return <SignedOut />
  return typeof children === 'function' ? children(auth.user) : children
}
