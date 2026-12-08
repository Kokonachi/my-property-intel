import { useLang } from '../lib/i18n.jsx'
import { useMode } from '../lib/mode.js'
import { useHolder } from '../lib/holderProfile.js'
import { LoanPctControl, LoanRateYears } from './LtvVerdict.jsx'

const LOAN_OPTS = [
  { n: 0, zh: '没有', en: 'None' },
  { n: 1, zh: '1 笔', en: '1' },
  { n: 2, zh: '2 笔或以上', en: '2 or more' },
]

/** The one onboarding question, in plain words. Sets the loan % default (90%, or 70% from the 3rd housing loan). */
export function LoansChoice({ showSelected = false }) {
  const { t } = useLang()
  const { holder, setLoans } = useHolder()
  const cur = Math.min(2, holder.loans || 0)
  return (
    <div>
      <div className="text-[16px] font-semibold text-slate-900">{t('你名下现在有几笔房贷？', 'How many home loans are in your name now?')}</div>
      <div className="mt-0.5 text-[12px] text-slate-500">{t('银行借你几成看这个：已有 2 笔，最多借七成', 'It sets how much a bank lends: with 2 already, at most 70%')}</div>
      <div className="mt-2.5 grid grid-cols-3 gap-2">
        {LOAN_OPTS.map(o => {
          const on = showSelected && holder.loansAnswered && cur === o.n
          return (
            <button key={o.n} type="button" data-testid={`loans-answer-${o.n}`} aria-pressed={on} onClick={() => setLoans(o.n)}
              className={`h-11 rounded-xl border text-[14px] font-semibold ${on ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-300 text-slate-900'}`}>
              {t(o.zh, o.en)}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Bottom tab bar (Redfin-style): map home, new launches, loan settings. */
export function TabBar({ active, onLoan }) {
  const { t } = useLang()
  const item = (id, href, label, icon, onClick) => {
    const on = active === id
    const cls = `flex-1 flex flex-col items-center justify-center gap-0.5 h-full text-[11px] font-medium ${on ? 'text-slate-900' : 'text-slate-500'}`
    const inner = <>{icon(on)}<span>{label}</span></>
    return href
      ? <a key={id} href={href} className={cls} data-testid={`tab-${id}`} aria-current={on ? 'page' : undefined}>{inner}</a>
      : <button key={id} type="button" className={cls} data-testid={`tab-${id}`} onClick={onClick}>{inner}</button>
  }
  const sw = on => (on ? 2.4 : 1.8)
  return (
    <nav className="md:hidden fixed left-0 right-0 bottom-0 z-[1200] h-14 bg-white border-t border-slate-200 flex pb-[env(safe-area-inset-bottom)]" data-testid="tabbar" aria-label={t('栏目', 'Sections')}>
      {item('map', '#/map', t('地图', 'Map'), on => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw(on)} strokeLinejoin="round"><path d="M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5 9 4Z" /><path d="M9 4v13M15 6.5v13" /></svg>)}
      {item('launches', '#/launches', t('新楼盘', 'New launches'), on => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw(on)} strokeLinejoin="round"><path d="M5 21V8l7-4 7 4v13" /><path d="M9 21v-5h6v5M9 11h.01M15 11h.01" /></svg>)}
      {item('loan', null, t('我的贷款', 'My loan'), on => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw(on)} strokeLinecap="round"><circle cx="12" cy="12" r="8.5" /><path d="M14.5 9.2c-.5-.8-1.4-1.2-2.5-1.2-1.5 0-2.6.8-2.6 2 0 2.7 5.3 1.4 5.3 4.1 0 1.2-1.1 2-2.7 2-1.2 0-2.2-.5-2.7-1.3M12 6.5V8m0 8v1.5" /></svg>, onLoan)}
    </nav>
  )
}

/** "My loan" sheet: the loan-count question (current answer highlighted) + editable loan %. */
export function LoanSheet({ onClose }) {
  const { t } = useLang()
  const { pro } = useMode()
  return (
    <div className="fixed inset-0 z-[1300] bg-black/40 flex items-end justify-center" onClick={onClose} data-testid="loan-sheet">
      <div className="bg-white w-full md:w-[480px] rounded-t-3xl p-5 pb-8 space-y-5" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-lg">{t('我的贷款', 'My loan')}</h3>
          <button onClick={onClose} aria-label={t('关闭', 'Close')} className="w-8 h-8 rounded-full hover:bg-slate-100">✕</button>
        </div>
        <LoansChoice showSelected />
        <div>
          <div className="text-[16px] font-semibold text-slate-900">{t('借几成？', 'Borrow how much?')}</div>
          <div className="mt-0.5 text-[12px] text-slate-500">{t('每个楼盘的每月赚亏都按这个算', 'Every monthly figure uses this')}</div>
          <LoanPctControl variant="full" className="mt-2 rounded-xl bg-slate-50 border border-slate-200/80 px-2 py-1.5" />
        </div>
        {pro && <div data-testid="loan-rate-years"><div className="text-[16px] font-semibold text-slate-900 mb-1">{t('利率和年限', 'Rate and years')}</div><LoanRateYears /></div>}
        <button type="button" onClick={onClose} className="w-full h-12 rounded-xl bg-blue-600 text-white text-[15px] font-semibold" data-testid="loan-sheet-done">{t('好了', 'Done')}</button>
      </div>
    </div>
  )
}

/** Small always-visible segmented switch: 新手 / 进阶 (Simple / Pro). */
export function ModeSwitch({ className = '' }) {
  const { t } = useLang()
  const { mode, setMode } = useMode()
  const btn = (m, zh, en) => (
    <button type="button" data-testid={`mode-${m}`} aria-pressed={mode === m} onClick={() => setMode(m)}
      className={`h-8 px-2.5 rounded-full text-[12px] font-semibold whitespace-nowrap ${mode === m ? 'bg-slate-900 text-white' : 'text-slate-600'}`}>{t(zh, en)}</button>
  )
  return (
    <div className={`shrink-0 inline-flex items-center gap-0.5 p-1 rounded-full bg-white/95 border border-slate-200 shadow-[0_3px_12px_rgba(15,23,42,.12)] ${className}`} role="group" aria-label={t('模式', 'Mode')} data-testid="mode-switch" data-mode={mode}>
      {btn('simple', '新手', 'Simple')}{btn('pro', '进阶', 'Pro')}
    </div>
  )
}
