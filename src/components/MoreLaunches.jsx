import { useLang } from '../lib/i18n.jsx'
import { CANDIDATES, CANDIDATES_META, candidatesByArea } from '../data/candidates.js'
import { CandidateFacts, SourceLink } from './CandidatePins.jsx'
import { track } from '../lib/analytics.js'

/** Research-list launches beyond the fully analysed ones, grouped by area. */
export default function MoreLaunches({ className = '' }) {
  const { t } = useLang()
  const groups = candidatesByArea()
  return (
    <section className={`rounded-2xl bg-white ring-1 ring-slate-200/80 ${className}`} data-testid="more-launches">
      <div className="px-4 pt-4 pb-2">
        <h2 className="text-[18px] font-semibold text-slate-900">{t(`更多新盘：吉隆坡和雪兰莪 ${CANDIDATES.length} 个`, `${CANDIDATES.length} more launches in KL & Selangor`)}</h2>
        <p className="mt-1 text-[12px] text-slate-500 leading-snug">
          {t(`参考数据：起价、交房年份、剩余单位，部分盘附按周边叫租粗估的毛回报。资料来自 PropLaunch.my 等公开页面，截至 ${CANDIDATES_META.generated_at}，每个盘都附来源，买前请向发展商核实。`,
            `Reference data: list prices, completion year, units left, and for some projects a rough gross yield from nearby asking rents. From PropLaunch.my and other public pages as of ${CANDIDATES_META.generated_at}; every project links its source. Check with the developer before you buy.`)}
        </p>
      </div>
      {groups.map(g => (
        <details key={g.area_en} className="border-t border-slate-100 group" onToggle={e => { if (e.currentTarget.open) track('area_open', { view: 'more_launches', area: g.area_en }) }}>
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-[14px] font-medium text-slate-800">
            <span>{t(g.area_zh, g.area_en)} <span className="text-slate-500 font-normal">· {g.items.length}</span></span>
            <span className="text-slate-400 transition group-open:rotate-90" aria-hidden="true">›</span>
          </summary>
          <ul className="px-4 pb-3 space-y-3">
            {g.items.map(p => (
              <li key={p.id} className="rounded-xl bg-slate-50 px-3 py-2.5" data-testid={`more-launch-${p.id}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-[14px] text-slate-900 leading-snug">{p.name}</span>
                  <a href="#/map" className="shrink-0 text-[12px] font-medium text-slate-500 hover:text-slate-900">{t('地图', 'Map')}</a>
                </div>
                <div className="text-[11px] text-slate-500">{p.locality}{p.developer ? ` · ${p.developer_parent || p.developer}` : ''}</div>
                <CandidateFacts p={p} className="mt-1" />
                <SourceLink p={p} className="mt-1 inline-block" />
              </li>
            ))}
          </ul>
        </details>
      ))}
    </section>
  )
}
