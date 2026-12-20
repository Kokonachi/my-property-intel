import { useLang } from '../lib/i18n.jsx'
import { REAL_UPDATED } from '../data/real.js'
import { LAUNCHES } from '../data/launches.js'

export function Logo({ compact = false }) {
  const { t } = useLang()
  return (
    <a href="#/" className="flex items-center gap-2 min-w-0" aria-label={t('马来西亚房地产智能平台 首页', 'Malaysia Property Intelligence home')}>
      <div className="h-8 w-8 shrink-0 rounded-xl bg-blue-600 text-white grid place-items-center font-black text-sm">MY</div>
      <div className={`leading-tight min-w-0 ${compact ? 'max-sm:hidden' : ''}`}>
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

/** Newest date across the data sets the site shows (resale/rent scrape, launch price lists). */
export const DATA_UPDATED = [REAL_UPDATED, ...LAUNCHES.map(p => p.as_of)]
  .filter(Boolean).map(d => String(d).slice(0, 10)).sort().pop() || '2026-11-15'

export function Footer({ className = '' }) {
  const { t } = useLang()
  return (
    <footer className={`border-t border-slate-200 bg-white/60 text-[12px] text-slate-600 leading-relaxed px-4 py-6 ${className}`} data-testid="site-footer">
      <div className="max-w-3xl mx-auto space-y-2 text-center">
        <p className="font-medium text-slate-800" data-testid="disclaimer">
          {t('仅供参考，不构成投资建议。买房前请自行核实，并咨询持牌专业人士。', 'For reference only. Not investment advice. Check the details yourself and speak to a licensed professional before you buy.')}
        </p>
        <p data-testid="data-sources">
          {t('数据整理自公开资料，包括政府申报成交记录、公开房源广告、发展商资料和媒体报道，仅供参考。',
            'Data compiled from public information, including government-filed transaction records, public listings, developer materials and press coverage. For reference only.')}
        </p>
        <p>
          <span className="font-medium text-slate-800" data-testid="data-updated">{t(`数据更新于 ${DATA_UPDATED}`, `Data updated ${DATA_UPDATED}`)}</span>
          {' · '}
          {t('叫租不等于实际成交租金；净回报里的管理费、空置、门牌税等是估算假设。有地住宅租金为区域同类房源估算。',
            'Asking rents are not achieved rents. Net-yield costs (maintenance, vacancy, assessment) are estimates. Landed rents are area-level estimates.')}
        </p>
        <p className="text-slate-500">Map © OpenFreeMap / OpenMapTiles / OpenStreetMap contributors / CARTO; imagery © Esri.</p>
      </div>
    </footer>
  )
}
