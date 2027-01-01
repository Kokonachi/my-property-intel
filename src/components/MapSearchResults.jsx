import { useMemo } from 'react'
import { useLang } from '../lib/i18n.jsx'
import { hasLocation } from '../data/launchCatalog.js'
import { searchProjects } from '../lib/searchProjects.js'
import { launchLocation } from './MapLaunchList.jsx'

const LIMIT = 30
const short = v => (v >= 1e6 ? `RM${Number((v / 1e6).toFixed(2))}m` : `RM${Math.round(v / 1000)}k`)

/** Phone map: the answer to a search, right under the search box. Covers both completed projects and new launches. */
export function MapSearchResults({ query, onPick }) {
  const { t, L } = useLang()
  const found = useMemo(() => searchProjects(query), [query])
  // Scrolling the list puts the phone keyboard away, so more results show.
  const hideKeyboard = () => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur() }
  return (
    <div className="mt-2 max-h-[calc(100dvh-180px)] overflow-y-auto overscroll-contain rounded-2xl bg-white shadow-[0_8px_28px_rgba(15,23,42,.28)] ring-1 ring-slate-200" data-testid="search-results" onTouchMove={hideKeyboard}>
      <div className="px-4 pt-3 pb-1 text-[13px] text-slate-500" role="status" data-testid="search-count">
        {found.length ? t(`找到 ${found.length} 个`, found.length === 1 ? '1 result' : `${found.length} results`)
          : <span className="block pb-3 text-[14px] leading-snug text-slate-700">{t(`没有找到“${query.trim()}”。试试只打楼盘名的一部分，或打地区名，例如 Cheras。`, `Nothing found for “${query.trim()}”. Try part of the project name, or an area such as Cheras.`)}</span>}
      </div>
      <ul className="divide-y divide-slate-100">
        {found.slice(0, LIMIT).map(({ kind, p }) => {
          const price = kind === 'launch' ? p.price_min : p.price
          return (
            <li key={`${kind}-${p.id}`}>
              <button type="button" onClick={() => onPick(kind, p)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left active:bg-slate-100" data-testid="search-result">
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold leading-snug text-slate-900">{p.name}</span>
                  <span className="block text-[12px] text-slate-500">
                    {kind === 'launch' ? <><b className="font-semibold text-violet-700">{t('新盘', 'New launch')}</b> · {launchLocation(p, t)}</> : L({ zh: p.area_zh, en: p.area_en })}
                    {(kind === 'launch' ? !hasLocation(p) : p.lat == null) && ` · ${t('地图上没有位置', 'not on the map')}`}
                  </span>
                </span>
                {price > 0 && <span className="shrink-0 text-[14px] font-semibold tabular-nums text-slate-900">{short(price)}{kind === 'launch' && <span className="text-[12px] font-normal text-slate-500"> {t('起', '+')}</span>}</span>}
              </button>
            </li>
          )
        })}
      </ul>
      {found.length > LIMIT && <p className="border-t border-slate-100 px-4 py-3 text-[13px] text-slate-500">{t(`先列出前 ${LIMIT} 个，再多打几个字会更准。`, `Showing the first ${LIMIT}. Type more to narrow it down.`)}</p>}
    </div>
  )
}
