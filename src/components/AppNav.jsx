import { useEffect, useRef } from 'react'
import { LangToggle, useLang } from '../lib/i18n.jsx'
import { accountMode, useSignedIn } from '../lib/session.js'
import { Logo } from './ui.jsx'

export function NavTabs({ active, className = '' }) {
  const { t, lang } = useLang()
  const ref = useRef(null)
  useEffect(() => {
    const nav = ref.current
    const el = nav?.querySelector('[aria-current="page"]')
    if (!nav || !el || !nav.clientWidth) return
    const n = nav.getBoundingClientRect(), e = el.getBoundingClientRect()
    if (e.left < n.left || e.right > n.right) nav.scrollLeft += e.left - n.left - (n.width - e.width) / 2
  }, [active, lang])
  const tab = (id, href, zh, en) => (
    <a href={href} data-testid={`nav-${id}`} aria-current={active === id ? 'page' : undefined}
      className={`shrink-0 flex-auto sm:flex-none text-center px-0.5 min-[375px]:px-1 sm:px-2 xl:px-3 py-[13px] sm:py-1.5 leading-[18px] rounded-full text-[12px] sm:text-[13px] font-semibold whitespace-nowrap ${active === id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
      {t(zh, en)}
    </a>
  )
  return (
    <nav ref={ref} className={`flex items-center gap-0 sm:gap-1 p-0.5 rounded-full bg-slate-100/80 border border-slate-200 overflow-x-auto no-scrollbar max-w-full ${className}`} aria-label={t('栏目', 'Sections')}>
      {tab('launches', '#/', '新楼盘', 'New')}
      {tab('map', '#/map', '地图', 'Map')}
      {tab('loan', '#/loan', '贷款计算器', 'Loan calculator')}
    </nav>
  )
}

// Keeps the page (and its return link) when someone switches between Sign up and Sign in there.
function accountHref(mode) {
  const [path, query] = window.location.hash.split('?')
  const here = /^#\/me(\/|$)/.test(path)
  const params = new URLSearchParams(here ? query : '')
  params.set('mode', mode)
  return `${here ? path : '#/me'}?${params}`
}

/** Sign up and Sign in as two buttons; one My account button once signed in. */
export function AccountButtons({ active = false }) {
  const { t } = useLang()
  const signedIn = useSignedIn()
  const mode = active ? accountMode() : null
  const button = (id, href, label, solid, current) => (
    <a href={href} data-testid={`account-${id}`} aria-current={current ? 'page' : undefined}
      className={`shrink-0 inline-flex items-center h-11 sm:h-9 px-2.5 sm:px-3 lg:px-3.5 rounded-full border text-[12px] sm:text-[13px] font-semibold whitespace-nowrap ${solid ? 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700' : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'}`}>
      {label}
    </a>
  )
  if (signedIn) return button('me', '#/me', t('我的账户', 'My account'), false, active)
  return (
    <div className="shrink-0 flex items-center gap-1.5 sm:gap-2">
      {button('signup', accountHref('signup'), t('注册', 'Sign up'), true, mode === 'signup')}
      {button('signin', accountHref('signin'), t('登录', 'Sign in'), false, mode === 'signin')}
    </div>
  )
}

export function AppNav({ active, end, below, className = '' }) {
  return (
    <header className={`sticky top-0 z-[1100] border-b border-slate-200 bg-white/95 backdrop-blur ${className}`}>
      <div className="flex items-center gap-2 sm:gap-3 px-4 sm:px-6 h-14 sm:h-[72px]">
        <Logo compact />
        <div className="hidden lg:block min-w-0"><NavTabs active={active} /></div>
        <div className="flex-1 min-w-0" />
        {end}
        <AccountButtons active={active === 'me'} />
        <LangToggle />
      </div>
      <div className="lg:hidden px-2 pb-2">
        <NavTabs active={active} className="sm:w-fit sm:mx-4" />
      </div>
      {below ? <div className="px-4 sm:px-6 pb-2 max-w-xl mx-auto w-full">{below}</div> : null}
    </header>
  )
}
