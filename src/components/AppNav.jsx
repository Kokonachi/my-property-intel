import { LangToggle, useLang } from '../lib/i18n.jsx'
import { Logo } from './ui.jsx'
import { GoalToggle } from './HolderSheet.jsx'

export function NavTabs({ active, className = '' }) {
  const { t } = useLang()
  const tab = (id, href, zh, en) => (
    <a href={href} data-testid={`nav-${id}`}
      className={`shrink-0 text-center px-2 sm:px-3 py-1.5 rounded-full text-[12px] sm:text-[13px] font-semibold whitespace-nowrap ${active === id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
      {t(zh, en)}
    </a>
  )
  return (
    <nav className={`flex items-center gap-0.5 sm:gap-1 p-0.5 rounded-full bg-slate-100/80 border border-slate-200 overflow-x-auto no-scrollbar max-w-full ${className}`} aria-label={t('栏目', 'Sections')}>
      {tab('launches', '#/', '新楼盘', 'New launches')}
      {tab('map', '#/map', '地图', 'Map')}
      {tab('portfolio', '#/portfolio', '我的房产', 'My properties')}
      {tab('all', '#/all', '全部新盘', 'All launches')}
      {tab('loan', '#/loan', '算月供', 'Loan')}
      {tab('owner', '#/owner', '业主出租', 'Owners')}
      {tab('agent', '#/agent', '中介专区', 'Agents')}
    </nav>
  )
}

export function AppNav({ active, end, below, tabBar = false }) {
  return (
    <header className="sticky top-0 z-[1100] border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="flex items-center gap-2 sm:gap-3 px-4 sm:px-6 h-14 sm:h-[72px]">
        <Logo compact />
        <div className="hidden md:block min-w-0"><NavTabs active={active} /></div>
        <div className="flex-1 min-w-0" />
        {end}
        <div className={tabBar ? 'max-md:hidden' : ''}><GoalToggle /></div>
        <LangToggle />
      </div>
      <div className={`md:hidden px-4 pb-2 ${tabBar ? 'hidden' : ''}`}>
        <NavTabs active={active} />
      </div>
      {below ? <div className="px-4 sm:px-6 pb-2 max-w-xl mx-auto w-full">{below}</div> : null}
    </header>
  )
}
