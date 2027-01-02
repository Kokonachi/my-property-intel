import { useLang } from '../lib/i18n.jsx'

export function Logo({ compact = false }) {
  const { t } = useLang()
  return (
    <a href="#/" className="flex items-center gap-2 min-w-0" aria-label={t('马来西亚房地产智能平台 首页', 'Malaysia Property Intelligence home')}>
      <div className="h-8 w-8 shrink-0 rounded-xl bg-blue-600 text-white grid place-items-center font-black text-sm">MY</div>
      <div className={`leading-tight min-w-0 ${compact ? 'max-sm:hidden' : 'max-xl:hidden'}`}>
        <div className={`font-bold text-slate-900 text-sm sm:text-base truncate ${compact ? 'max-sm:max-w-[11.5rem]' : ''}`}>{t('马来西亚房地产智能平台', 'Malaysia Property Intelligence')}</div>
        <div className="text-[12px] text-slate-600 truncate">{t('新楼盘 · 租金回报', 'New launches · rental yield')}</div>
      </div>
    </a>
  )
}

export function Bi({ zh, en, className = '' }) {
  const { t } = useLang()
  return <span className={className}>{t(zh, en)}</span>
}

export function LegalLinks({ className = 'flex items-center justify-center gap-4 text-[12px] text-slate-600' }) {
  const { t, lang } = useLang()
  const suffix = lang === 'en' ? '#en' : ''
  return (
    <div className={className} data-testid="legal-links">
      <a href={'/privacy/' + suffix} className="py-[13px] -my-1 underline underline-offset-2 hover:text-slate-900" data-testid="legal-privacy">{t('隐私政策', 'Privacy Policy')}</a>
      <a href={'/terms/' + suffix} className="py-[13px] -my-1 underline underline-offset-2 hover:text-slate-900" data-testid="legal-terms">{t('使用条款', 'Terms of Use')}</a>
    </div>
  )
}

// Each page says only what applies to it: 'estimate' for new launches, 'yield' where rent and yield are shown, nothing elsewhere.
// Map and photo credits sit on the map and the photos themselves.
const FOOT_NOTE = {
  estimate: { zh: '都是估算，仅供参考，不构成投资建议。', en: 'Estimates for reference only. Not investment advice.' },
  yield: { zh: '都是估算，仅供参考，不构成投资建议。租金用叫租，有地住宅按同区估算；净回报的费用是假设。', en: 'Estimates for reference only. Not investment advice. Rents are asking rents, area-level for landed homes; net-yield costs are assumed.' },
}

export function Footer({ note = null }) {
  const { L } = useLang()
  return (
    <footer className="text-[12px] text-slate-600 leading-relaxed px-4 py-6 text-center" data-testid="footer">
      {note && <p className="mb-3" data-testid="footer-note">{L(FOOT_NOTE[note])}</p>}
      <LegalLinks />
    </footer>
  )
}
