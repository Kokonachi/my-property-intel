import { AppNav } from '../components/AppNav.jsx'
import { LegalLinks } from '../components/ui.jsx'
import { AccountGate, MeIcons } from '../components/Account.jsx'
import { useLang } from '../lib/i18n.jsx'
import { signOut } from '../lib/portfolioApi.js'
import { useAgent } from '../lib/agentApi.js'
import { useSession } from '../lib/session.js'

function ReturnToDiscussion() {
  const { t } = useLang()
  const { auth } = useSession()
  const raw = new URLSearchParams(window.location.hash.split('?')[1] || '').get('return')
  if (!raw || !/^#\/(launch|property)\/[^/?]+\?discuss=1$/.test(raw)) return null
  return (
    <a href={raw} data-testid="me-return-discussion" className={"mb-3 w-full h-11 rounded-full flex items-center justify-center text-[14px] font-semibold " + (auth?.user ? 'bg-indigo-600 text-white' : 'bg-white text-indigo-700 ring-1 ring-slate-200')}>
      ← {t('返回讨论区', 'Back to discussion')}
    </a>
  )
}

function Entry({ href, icon, color, title, detail, testid }) {
  return (
    <a href={href} data-testid={testid} className="flex items-center gap-4 min-h-[88px] rounded-2xl bg-white px-4 py-3 shadow-[0_2px_12px_-6px_rgba(15,23,42,.2)] hover:ring-1 hover:ring-slate-300 active:scale-[.99] transition">
      <span className={'w-14 h-14 shrink-0 rounded-2xl grid place-items-center text-white ' + color}>{icon}</span>
      <span className="flex-1 min-w-0 text-[17px] font-semibold text-slate-900">{title}</span>
      {detail && <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[12px] font-semibold text-slate-700">{detail}</span>}
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0 text-slate-500" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
    </a>
  )
}

function Hub({ user }) {
  const { t, L } = useLang()
  const { agent, error } = useAgent()
  const status = agent ? ({
    pending: { zh: '审核中', en: 'Pending' },
    approved: { zh: agent.ren, en: agent.ren },
    rejected: { zh: '未通过', en: 'Not approved' },
    suspended: { zh: '已暂停', en: 'Suspended' },
  })[agent.status] : null
  const initial = (user.name || user.email || 'U').trim().charAt(0).toUpperCase()
  return (
    <div className="space-y-3" data-testid="me-signed-in">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#101c2c] via-[#123b42] to-[#0f6b59] p-6 mb-5 text-white">
        <div className="flex items-center gap-4">
          <div className="w-[72px] h-[72px] shrink-0 overflow-hidden rounded-full bg-white/15 ring-2 ring-white/40 grid place-items-center text-[30px] font-bold">
            {user.picture ? <img src={user.picture} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" /> : initial}
          </div>
          <div className="min-w-0">
            <h1 className="text-[26px] leading-tight font-bold break-words" data-testid="me-name">{user.name || t('我的账户', 'My account')}</h1>
            <p className="mt-1 text-[13px] text-white/90 break-all">{user.email}</p>
          </div>
        </div>
        {agent?.status === 'approved' && <span className="inline-flex mt-4 rounded-full bg-emerald-100 text-emerald-800 px-3 py-1 text-[13px] font-semibold" data-testid="me-ren">{agent.ren}</span>}
      </section>
      <Entry href="#/portfolio" icon={MeIcons.portfolio} color="bg-emerald-600" title={t('我的房产', 'My properties')} testid="me-portfolio" />
      <Entry href="#/me/rentals" icon={MeIcons.rentals} color="bg-blue-600" title={t('业主出租', 'My rentals')} testid="me-rentals" />
      <Entry href="#/me/agent" icon={MeIcons.agent} color="bg-indigo-600" title={agent ? t('REN 认证中介', 'Certified REN agent') : t('成为认证中介', 'Become a certified agent')} detail={status ? L(status) : error ? '!' : 'REN'} testid="me-agent" />
      <button type="button" data-testid="me-logout" className="w-full h-12 mt-3 rounded-full text-[14px] font-medium text-slate-600 hover:bg-slate-200"
        onClick={async () => { try { await signOut() } catch { /* remain signed in */ } }}>{t('退出登录', 'Sign out')}</button>
    </div>
  )
}

export default function MePage() {
  return (
    <div className="min-h-full bg-[#f6f7f8] flex flex-col" data-testid="me-page">
      <AppNav active="me" />
      <main className="flex-1 max-w-xl mx-auto w-full px-4 py-4 sm:py-6">
        <ReturnToDiscussion />
        <AccountGate>{user => <Hub user={user} />}</AccountGate>
      </main>
      <footer className="py-5"><LegalLinks /></footer>
    </div>
  )
}
