import { useEffect, useRef } from 'react'
import { LangToggle, useLang } from '../lib/i18n.jsx'
import { useSignedIn } from '../lib/session.js'
import { Logo } from './ui.jsx'
import { GoalToggle } from './HolderSheet.jsx'

export function NavTabs({ active, className = '' }) {
  const { t, lang } = useLang()
  const signedIn = useSignedIn()
  const ref = useRef(null)
  useEffect(() => {
    const nav = ref.current
    const el = nav?.querySelector('[aria-current="page"]')
    if (!nav || !el || !nav.clientWidth) return
    const n = nav.getBoundingClientRect(), e = el.getBoundingClientRect()
    if (e.left < n.left || e.right > n.right) nav.scrollLeft += e.left - n.left - (n.width - e.width) / 2
  }, [active, lang, signedIn])
  const tab = (id, href, zh, en) => (
    <a href={href} data-testid={`nav-${id}`} aria-current={active === id ? 'page' : undefined}
      className={`shrink-0 flex-auto sm:flex-none text-center px-0.5 min-[375px]:px-1 sm:px-2 xl:px-3 py-1.5 rounded-full text-[12px] sm:text-[13px] font-semibold whitespace-nowrap ${active === id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
      {t(zh, en)}
    </a>
  )
  return (
    <nav ref={ref} className={`flex items-center gap-0 sm:gap-1 p-0.5 rounded-full bg-slate-100/80 border border-slate-200 overflow-x-auto no-scrollbar max-w-full ${className}`} aria-label={t('栏目', 'Sections')}>
      {tab('launches', '#/', '新楼盘', 'New')}
      {tab('map', '#/map', '地图', 'Map')}
      {tab('all', '#/all', '全部新盘', 'All launches')}
      {tab('loan', '#/loan', '贷款计算器', 'Loan calculator')}
      {signedIn ? tab('me', '#/me', '我的', 'Me') : tab('me', '#/me', '注册 / 登录', 'Sign up / Sign in')}
    </nav>
  )
}

export function AppNav({ active, end, below, tabBar = false }) {
  return (
    <header className="sticky top-0 z-[1100] border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="flex items-center gap-2 sm:gap-3 px-4 sm:px-6 h-14 sm:h-[72px]">
        <Logo compact />
        <div className="hidden lg:block min-w-0"><NavTabs active={active} /></div>
        <div className="flex-1 min-w-0" />
        {end}
        <div className={tabBar ? 'max-md:hidden' : ''}><GoalToggle /></div>
        <LangToggle />
      </div>
      <div className={`lg:hidden px-2 pb-2 ${tabBar ? 'hidden' : ''}`}>
        <NavTabs active={active} />
      </div>
      {below ? <div className="px-4 sm:px-6 pb-2 max-w-xl mx-auto w-full">{below}</div> : null}
    </header>
  )
}
