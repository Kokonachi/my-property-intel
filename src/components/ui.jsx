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
      <a href={'/privacy/' + suffix} className="underline underline-offset-2 hover:text-slate-900" data-testid="legal-privacy">{t('隐私政策', 'Privacy Policy')}</a>
      <a href={'/terms/' + suffix} className="underline underline-offset-2 hover:text-slate-900" data-testid="legal-terms">{t('使用条款', 'Terms of Use')}</a>
    </div>
  )
}

export function Footer() {
  const { t } = useLang()
  return (
    <footer className="text-[12px] text-slate-600 leading-relaxed px-4 py-6 text-center">
      {t('※ 数据来自公开网页的小规模抓取（Brickz.my 成交中位价；部分吉隆坡楼盘用 iProperty 同面积叫价 + PropertyGuru / Mudah.my 叫租；有地住宅为区域同类房源估算）。净回报中的管理费、空置、门牌税等为估算假设。叫租不等于实际租金，不构成投资建议。',
        '※ Data from a small scrape of public pages (Brickz.my transacted medians; some KL projects use iProperty same-size asking prices + PropertyGuru / Mudah.my asking rents; landed rents are area-level estimates). Net-yield costs (maintenance, vacancy, assessment etc.) are estimated assumptions. Asking rents are not achieved rents. Not investment advice.')}
      {' '}Map © OpenFreeMap / OpenMapTiles / OpenStreetMap contributors; imagery © Esri.
      <LegalLinks className="flex items-center justify-center gap-4 text-[12px] text-slate-600 mt-3" />
    </footer>
  )
}
