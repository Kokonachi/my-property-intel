import { useMemo, useState } from 'react'
import { AppNav } from '../components/AppNav.jsx'
import { Footer } from '../components/ui.jsx'
import ShareButton from '../components/ShareButton.jsx'
import SubscribeBox from '../components/SubscribeBox.jsx'
import { NOTIFICATIONS_READY } from '../lib/features.js'
import UnitRentals from '../components/UnitRentals.jsx'
import AgentReviews from '../components/AgentReviews.jsx'
import { NoteChip } from '../components/NoteChip.jsx'
import { useLang } from '../lib/i18n.jsx'
import { typRentPsf } from '../data/launches.js'
import { typYields, workingPrice } from '../lib/launchYield.js'
import { fmtRM } from '../data/properties.js'
import { REAL_META } from '../data/real.js'
import { LoanAssumptionsBar } from '../components/LtvVerdict.jsx'
import { useLoanAssumptions } from '../lib/loanAssumptions.js'
import { launchScore, entryCostOf } from '../lib/launchScore.js'
import { FirstBuyerNote, FirstHomeCheck, RentPrompt } from '../components/HolderSheet.jsx'
import { useHolder } from '../lib/holderProfile.js'
import { cashVsRent, entryCost } from '../lib/mortgage.js'
import { SalaryBox } from '../components/SalaryBox.jsx'
import { NextSteps } from '../components/NextSteps.jsx'
import { Term } from '../components/Term.jsx'
import { launchRisks } from '../lib/launchRisk.js'
import { HOME_HASH, backTo } from '../lib/nav.js'
import { catalogByDetail } from '../data/launchCatalog.js'
import { EntryFacts, EntryStack, BuyVsRent } from '../components/CompareTiles.jsx'
import { NeighbourCompare } from '../components/NeighbourCompare.jsx'
import { IconKey, IconCalendar, IconInfo } from '../components/icons.jsx'

const pct = v => (v == null || Number.isNaN(v) ? '—' : `${v.toFixed(2)}%`)
const rm = v => (v == null || Number.isNaN(v) ? '—' : fmtRM(v))

function roomsLabel(beds, t) {
  if (beds == null) return null
  if (beds <= 0) return t('套房', 'Studio')
  return t(`${beds} 房`, beds === 1 ? '1 bed' : `${beds} beds`)
}

function shortLabel(s) {
  if (!s) return s
  return String(s).split(/[（(：:]/)[0].trim()
}

function KeyFact({ label, value }) {
  if (value == null || value === '' || value === '—') return null
  return (
    <div className="min-w-0">
      <div className="text-[12px] text-slate-500">{label}</div>
      <div className="mt-0.5 text-[15px] font-semibold tabular-nums text-slate-900 leading-snug">{value}</div>
    </div>
  )
}

function TypCard({ p, typ, t, draft, onChange, currentRent = null }) {
  const { loan } = useLoanAssumptions()
  const { psf, band } = typRentPsf(typ)
  const list = typ.price_from
  const d = draft || { mode: list ? 'pct' : 'price', pct: '', price: '' }
  const { firstHome } = useHolder()
  const after = workingPrice({ listPrice: list, mode: d.mode, pct: d.pct, netPrice: d.price })
  const before = list ? typYields({ size: typ.size, price: list, rentPsf: psf, maintPsf: p.maint_psf }) : null
  const afterY = after ? typYields({ size: typ.size, price: after, rentPsf: psf, maintPsf: p.maint_psf }) : null
  const discounted = after && list && Math.abs(after - list) > 1
  const impliedRent = psf && typ.size ? psf * typ.size : null
  const [discOpen, setDiscOpen] = useState(false)
  const price = after || list
  const thin = !band?.sufficient
  const bits = [
    roomsLabel(typ.beds, t),
    typ.baths ? t(`${typ.baths} 卫`, typ.baths === 1 ? '1 bath' : `${typ.baths} baths`) : null,
    typ.size ? `${typ.size.toLocaleString()} sqft` : null,
    typ.units ? t(`${typ.units} 个`, `${typ.units} units`) : null,
  ].filter(Boolean)
  const v = price && impliedRent
    ? cashVsRent({ price, rentMo: impliedRent, ltv: loan.ltv, rate: loan.rate, years: loan.years, maintMo: (p.maint_psf || 0) * typ.size })
    : null
  const typEntry = v ? entryCost({ price, down: v.down, size: typ.size, firstHome }) : null

  return (
    <section className="rounded-2xl bg-white p-4 sm:p-5 ring-1 ring-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,.04)]" data-testid={`typ-${typ.id}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {typ.tower ? <div className="text-[12px] text-slate-500">{typ.tower}</div> : null}
          <h3 className="font-semibold text-slate-900 leading-snug">{t(typ.type_zh, typ.type)}</h3>
          <div className="text-[12px] text-slate-500 mt-0.5">{bits.join(' · ')}</div>
        </div>
        {list ? (
          <div className="text-right shrink-0">
            <div className="text-[12px] text-slate-500">{discounted ? t('折后价', 'After discount') : t('起价', 'Price from')}</div>
            <div className="text-[16px] font-semibold text-slate-900 tabular-nums leading-tight">{rm(discounted ? after : list)}</div>
            {discounted ? <div className="text-[12px] text-slate-500 tabular-nums line-through">{rm(list)}</div> : null}
            {!discounted && typ.price_to && typ.price_to !== list ? (
              <div className="text-[12px] text-slate-500 tabular-nums">{rm(list)}–{rm(typ.price_to)}</div>
            ) : null}
          </div>
        ) : (
          <div className="text-right shrink-0 text-[12px] text-slate-500">{t('暂无起价', 'No starting price')}</div>
        )}
      </div>

      {typEntry && (
        <EntryFacts entry={typEntry} inst={v?.inst} className="mt-3" />
      )}
      {thin && impliedRent ? (
        <div className="mt-3 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[12px] leading-snug text-amber-900 ring-1 ring-amber-200" data-testid={`rent-estimated-${typ.id}`}>
          {t(`租金 ${rm(impliedRent)}/月是推算：附近同面积出租广告不足，改用区域中位租金，每平方尺 RM${psf.toFixed(2)}。小户型每尺租金通常更高，这个数字可能偏低。`,
            `Rent ${rm(impliedRent)}/mo is estimated: too few same-size ads nearby, so the area median of RM${psf.toFixed(2)} psf is used. Small units usually rent for more per sqft, so this may be low.`)}
          {band?.listings?.length
            ? t(` 最近的一则：${band.listings[0].project} ${band.listings[0].size} sqft，叫租 ${rm(band.listings[0].rent)}/月。`,
              ` Nearest ad: ${band.listings[0].project} ${band.listings[0].size} sqft, asking ${rm(band.listings[0].rent)}/mo.`)
            : null}
        </div>
      ) : null}
      {v?.inst != null && (
        <BuyVsRent className="mt-3" compact bare v={v} currentRent={currentRent} />
      )}

      <div className="mt-3">
        <button
          type="button"
          data-testid={`disc-toggle-${typ.id}`}
          aria-expanded={discOpen || discounted}
          onClick={() => setDiscOpen(v => !v)}
          className="-my-3 py-3 text-[13px] font-medium text-slate-700"
        >
          {t('有销售报价？填写折扣', 'Have a sales quote? Enter discount')}
          {discounted ? <span className="ml-1.5 font-semibold tabular-nums text-slate-500">{rm(after)}</span> : null}
        </button>
        {(discOpen || discounted) && (
          <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-3" data-testid={`disc-box-${typ.id}`}>
            <div className="flex flex-wrap gap-2">
              {list ? (
                <>
                  <label className={`flex-1 min-w-[8rem] rounded-xl border bg-white px-3 py-2 ${d.mode === 'pct' ? 'border-slate-900' : 'border-slate-200'}`}>
                    <div className="text-[12px] text-slate-500">{t('折扣 %', 'Discount %')}</div>
                    <div className="flex items-center gap-1">
                      <input inputMode="decimal" data-testid={`disc-pct-${typ.id}`} className="w-full bg-transparent outline-none font-semibold tabular-nums"
                        placeholder={t('例如 8', 'e.g. 8')} value={d.mode === 'pct' ? d.pct : ''}
                        onChange={e => onChange({ mode: 'pct', pct: e.target.value, price: '' })} />
                      <span className="text-slate-500">%</span>
                    </div>
                  </label>
                  <span className="self-center text-[12px] text-slate-500">{t('或', 'or')}</span>
                </>
              ) : null}
              <label className={`flex-[1.3] min-w-[10rem] rounded-xl border bg-white px-3 py-2 ${d.mode === 'price' || !list ? 'border-slate-900' : 'border-slate-200'}`}>
                <div className="text-[12px] text-slate-500">{t('折后价（RM）', 'Net price (RM)')}</div>
                <input inputMode="decimal" data-testid={`disc-price-${typ.id}`} className="w-full bg-transparent outline-none font-semibold tabular-nums"
                  placeholder={list ? t(`起价 ${list.toLocaleString('en-MY')}`, `From ${list.toLocaleString('en-MY')}`) : t('例如 850000', 'e.g. 850000')}
                  value={d.mode === 'price' ? d.price : (discounted && after ? String(Math.round(after)) : '')}
                  onChange={e => onChange({ mode: 'price', price: e.target.value, pct: '' })} />
              </label>
            </div>
            {discounted && list && afterY && (
              <div className="mt-2 text-[12px] text-slate-600 tabular-nums">
                {rm(list)} → {rm(after)} · {((1 - after / list) * 100).toFixed(1)}% · {pct(before.gross)} → {pct(afterY.gross)}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

export default function LaunchDetail({ p }) {
  const { t } = useLang()
  const { loan } = useLoanAssumptions()
  const { holder, setBudget, firstHome } = useHolder()
  const [drafts, setDrafts] = useState(() => Object.fromEntries(p.typologies.map(ty => [ty.id, { mode: ty.price_from ? 'pct' : 'price', pct: '', price: '' }])))
  const setDraft = (id, d) => setDrafts(s => ({ ...s, [id]: { ...s[id], ...d } }))
  const [selTypId, setSelTypId] = useState(null)
  const [howOpen, setHowOpen] = useState(false)

  const pricedTyp = useMemo(() => p.typologies.find(ty => ty.price_from), [p])
  const scored = useMemo(() => launchScore(p, { rate: loan.rate, years: loan.years, ltv: loan.ltv }), [p, loan.rate, loan.years, loan.ltv])
  const entry = entryCostOf(scored, firstHome)
  const selTyp = selTypId ?? scored.typ?.id ?? p.typologies[0]?.id
  const selRow = p.typologies.find(ty => ty.id === selTyp)

  const tenureLabel = /freehold/i.test(p.tenure)
    ? t('永久地契', 'Freehold')
    : t('99 年地契', p.tenure_short || '99-year leasehold')
  const metaLine = [t(p.area_zh, p.area_en) || p.area_en, shortLabel(t(p.property_type_zh, p.property_type)), tenureLabel].filter(Boolean).join(' · ')
  const transitName = p.transit?.[0] ? shortLabel(t(p.transit[0].zh, p.transit[0].en)) : null
  const transitM = p.kerinchi_lrt?.official_m || (typeof p.transit?.[0]?.official_m === 'number' ? p.transit[0].official_m : null)
  const transitValue = transitName
    ? (transitM ? `${transitName} · ${transitM >= 1000 ? `${(transitM / 1000).toFixed(1)} km` : `${transitM} m`}` : transitName)
    : null
  const midValleyValue = p.mid_valley?.km != null
    ? `${Number(p.mid_valley.km).toFixed(1)} km`
    : (p.mid_valley ? shortLabel(t(p.mid_valley.zh, p.mid_valley.en)) : null)

  const unitsValue = p.total_units != null
    ? `${p.total_units.toLocaleString()}${p.units_left != null ? t(` · 余 ${p.units_left}`, ` · ${p.units_left} left`) : p.units_left_chart != null ? t(` · 余 ${p.units_left_chart}`, ` · ${p.units_left_chart} left`) : ''}`
    : null

  const facts = [
    // Tenure is in the line under the name; handover is in the comparison table when there is one.
    scored.v && scored.typ ? null : { label: t('交房', 'Handover'), value: t(`${p.expected_completion_year} 年`, String(p.expected_completion_year)) },
    unitsValue ? { label: t('单位数', 'Units'), value: unitsValue } : null,
    p.maint_psf != null ? { label: t('管理费', 'Maintenance'), value: t(`每平方尺 RM${p.maint_psf.toFixed(2)}/月`, `RM${p.maint_psf.toFixed(2)} psf/mo`) } : null,
    transitValue ? { label: t('轨道交通', 'Transit'), value: transitValue } : null,
    midValleyValue ? { label: t('到 Mid Valley', 'To Mid Valley'), value: midValleyValue } : null,
    // Shown in the risk box when the delay is the top risk.
    p.construction_progress_pct != null && !(scored.v && launchRisks(p, scored, { loan })[0]?.id === 'extension') ? { label: t('开工进度', 'Construction'), value: `${p.construction_progress_pct}%` } : null,
  ].filter(Boolean)

  const loanFor = ty => (ty?.price_from ? `#/loan?p=${ty.price_from}${ty.size ? `&s=${ty.size}` : ''}&n=${encodeURIComponent(p.id)}` : null)

  const dataAsOf = REAL_META?.generated_at

  return (
    <div className="min-h-full bg-[#f6f7f8] flex flex-col">
      <AppNav active="launches" end={<ShareButton title={p.name} kind="launch" id={p.id} />} />
      <main className="flex-1 max-w-2xl mx-auto w-full px-3 sm:px-5 py-3 sm:py-5 space-y-3">
        <div className="flex flex-wrap items-center gap-3 text-[13px] font-medium text-slate-600">
          <a href="#/" onClick={backTo(HOME_HASH)} data-testid="back-list" className="-my-3 py-3 hover:text-slate-900">{t('← 全部新楼盘', '← All new launches')}</a>
          <a href={`#/map?launches=1&id=${catalogByDetail(p.id)?.slug || ''}`} className="-my-3 py-3 hover:text-slate-900">{t('在地图上看', 'See on the map')}</a>
        </div>

        <section className="rounded-2xl bg-white overflow-hidden ring-1 ring-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,.04)]">
          {p.render?.src ? (
            <div className="relative h-52 sm:h-72 bg-slate-200">
              <img src={p.render.src} alt="" className="absolute inset-0 w-full h-full object-cover" />
            </div>
          ) : (
            <div className="h-28 sm:h-32 bg-slate-800 text-white grid place-items-center px-4">
              <div className="text-center">
                <div className="text-[12px] uppercase tracking-wide text-slate-300">{t('暂无官方效果图', 'No official render yet')}</div>
                <div className="font-semibold text-lg mt-1">{p.name}</div>
              </div>
            </div>
          )}
          <div className="p-4 sm:p-5">
            <h1 className="text-[22px] sm:text-[26px] font-semibold text-slate-900 leading-tight tracking-tight">{p.name}</h1>
            <p className="mt-1 text-[13px] text-slate-500">{metaLine}</p>
            <p className="mt-0.5 text-[13px] text-slate-500">{p.developer}{p.developer_parent ? ` · ${p.developer_parent}` : ''}</p>

            <NeighbourCompare p={p} s={scored} entry={entry} loan={loan} currentRent={holder.currentRent} firstHome={firstHome} />

            {entry && (
              <div className="mt-4 rounded-2xl bg-slate-50 px-3.5 py-3.5" data-testid="entry-cost">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="mb-1.5 text-[13px] font-medium text-slate-600"><Term k="entry">{t('入场现金', 'Cash to enter')}</Term></div>
                    <div className="flex items-center gap-2 text-slate-900">
                      <span className="grid place-items-center rounded-lg bg-white ring-1 ring-slate-200/80 text-slate-700" style={{ width: 28, height: 28 }}><IconKey size={16} /></span>
                      <div className="text-[28px] font-semibold tabular-nums leading-none tracking-tight">{rm(entry.total)}</div>
                    </div>
                  </div>
                  <details className="relative shrink-0">
                    <summary className="cursor-pointer list-none grid place-items-center h-11 w-11 -my-2 sm:my-0 sm:h-7 sm:w-7 rounded-full text-slate-500 hover:text-slate-700" aria-label={t('说明', 'About')}>
                      <IconInfo size={15} />
                    </summary>
                    <p className="absolute right-0 top-8 z-20 w-64 rounded-xl bg-white p-3 text-[12px] leading-snug text-slate-600 ring-1 ring-slate-200 shadow-[0_8px_24px_rgba(15,23,42,.12)]">
                      {t('律师费、印花税和装修都是估算，不是律师行或承包商的报价，也不含银行手续费或家具升级。', 'Legal fees, stamp duty and renovation are estimates, not quotes from a solicitor or contractor, and they exclude bank fees or a fuller furniture budget.')}
                    </p>
                  </details>
                </div>
                <EntryStack entry={entry} t={t} className="mt-3" />
                <FirstHomeCheck entry={entry} serviced={/servic|suite/i.test(p.property_type || '')} className="mt-3" />
                {scored.v?.inst != null ? (
                  <div className="mt-3 pt-3 border-t border-slate-200/80">
                    <div className="mb-1.5 text-[13px] font-medium text-slate-600"><Term k="inst">{t('月供', 'Instalment')}</Term></div>
                    <div className="flex items-center gap-2 text-slate-900">
                      <span className="grid place-items-center rounded-lg bg-white ring-1 ring-slate-200/80 text-slate-700" style={{ width: 28, height: 28 }}><IconCalendar size={16} /></span>
                      <div className="text-[18px] font-semibold tabular-nums leading-none">{rm(scored.v.inst)}{t('/月', '/mo')}</div>
                    </div>
                    <BuyVsRent className="mt-3" v={scored.v} currentRent={holder.currentRent} />
                    <RentPrompt className="mt-2" compact />
                  </div>
                ) : null}
              </div>
            )}

            {facts.length > 0 && (
              <div className="mt-4 grid grid-cols-2 gap-3" data-testid="key-facts">
                {facts.map(f => <KeyFact key={f.label} label={f.label} value={f.value} />)}
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-start gap-1.5">
              {p.price_conflict && (
                <NoteChip testId="price-conflict" label={t('两种起价', 'Two from-prices')}>
                  <div className="font-medium text-slate-600">{t(p.price_conflict.title_zh, p.price_conflict.title_en)}</div>
                  <p className="mt-1">{t(p.price_conflict.body_zh, p.price_conflict.body_en)}</p>
                </NoteChip>
              )}
              {p.bumi_discount_pct ? (
                <NoteChip testId="bumi-discount" label={t(`土著折扣 ${p.bumi_discount_pct}%`, `Bumi discount ${p.bumi_discount_pct}%`)}>
                  {t(`已公布土著折扣 ${p.bumi_discount_pct}%（须符合资格），和下面你自己填的销售折扣不是同一回事，不会自动套用。`,
                    `A published Bumiputera discount of ${p.bumi_discount_pct}% (eligibility rules apply) is separate from the user-entered sales discount below, and is not applied automatically.`)}
                </NoteChip>
              ) : null}
              {!p.maint_is_published && p.maint_psf != null ? (
                <NoteChip testId="maint-note" label={t('管理费为假设', 'Assumed maintenance')}>
                  {t(`管理费每平方尺每月 RM${p.maint_psf.toFixed(2)} 是假设，开发商没有公布，用孟沙南已建成楼盘的假设。`, `RM${p.maint_psf.toFixed(2)} psf/mo is not published; this uses the Bangsar South assumption.`)}
                </NoteChip>
              ) : null}
            </div>
          </div>
        </section>

        {scored.v?.inst != null && (
          <SalaryBox inst={scored.v.inst} salary={holder.salary} onSave={v => setBudget({ salary: v })} t={t} />
        )}

        <LoanAssumptionsBar end={<FirstBuyerNote compact />} />

        <h2 className="pt-1 text-[15px] font-semibold text-slate-900">{t('各户型的入场现金', 'Cash to enter by unit type')}</h2>
        <div className="-mx-3 px-3 sm:mx-0 sm:px-0 flex gap-1.5 overflow-x-auto no-scrollbar" role="tablist" aria-label={t('户型', 'Unit types')} data-testid="typ-tabs">
          {p.typologies.map(typ => {
            const on = typ.id === selTyp
            const label = [roomsLabel(typ.beds, t), `${typ.size.toLocaleString()} sqft`].filter(Boolean).join(' · ')
            return (
              <button key={typ.id} type="button" role="tab" aria-selected={on} data-testid={`typ-tab-${typ.id}`} onClick={() => setSelTypId(typ.id)}
                className={`shrink-0 rounded-full px-3.5 sm:px-3 h-11 sm:h-8 text-[13px] sm:text-[12px] font-medium whitespace-nowrap ${on ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200'}`}>
                {label}
              </button>
            )
          })}
        </div>
        <div className="space-y-3">
          {p.typologies.filter(typ => typ.id === selTyp).map(typ => (
            <TypCard key={typ.id} p={p} typ={typ} t={t} draft={drafts[typ.id]} onChange={d => setDraft(typ.id, d)} currentRent={holder.currentRent} />
          ))}
        </div>

        {(p.facilities?.length || p.extras || p.address) && (
          <details className="rounded-2xl bg-white ring-1 ring-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,.04)] group" data-testid="facilities">
            <summary className="cursor-pointer list-none px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-[15px] font-semibold text-slate-900">
              <span>{t('设施与位置', 'Facilities and location')}</span>
              <span className="text-slate-500 text-[13px] font-medium group-open:hidden">{t('展开', 'Show')}</span>
              <span className="text-slate-500 text-[13px] font-medium hidden group-open:inline">{t('收起', 'Hide')}</span>
            </summary>
            <div className="px-4 sm:px-5 pb-5 border-t border-slate-100 text-[13px] text-slate-600">
              {p.facilities?.map(g => (
                <div key={g.group_en} className="mt-3">
                  <div className="font-medium text-slate-800">{t(g.group_zh, g.group_en)}</div>
                  <div className="leading-relaxed">{t(g.items_zh.join(' · '), g.items_en.join(' · '))}</div>
                </div>
              ))}
              {p.extras && <div className="mt-3">{p.extras.join(' · ')}</div>}
              {p.address && <div className="mt-3 text-[12px] text-slate-500">{p.address}</div>}
            </div>
          </details>
        )}

        <details
          className="rounded-2xl bg-white ring-1 ring-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,.04)] group"
          data-testid="how-calculated"
          open={howOpen}
          onToggle={e => setHowOpen(e.currentTarget.open)}
        >
          <summary className="cursor-pointer list-none px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-[15px] font-semibold text-slate-900">
            <span>{t('怎么计算 / 数据', 'How we calculate / Data')}</span>
            <span className="text-slate-500 text-[13px] font-medium group-open:hidden">{t('展开', 'Show')}</span>
            <span className="text-slate-500 text-[13px] font-medium hidden group-open:inline">{t('收起', 'Hide')}</span>
          </summary>
          <div className="px-4 sm:px-5 pb-5 border-t border-slate-100 space-y-3 text-[13px] text-slate-600 leading-relaxed">
            {dataAsOf || p.units_left_as_of ? (
              <p className="mt-3 text-[12px] text-slate-500" data-testid="data-as-of">
                {dataAsOf ? t(`已建成楼盘租金数据截至 ${dataAsOf}。`, `Completed-project rent data as of ${dataAsOf}.`) : null}
                {p.units_left_as_of ? t(` 剩余单位数字截至 ${p.units_left_as_of}。`, ` Units-left figure as of ${p.units_left_as_of}.`) : null}
              </p>
            ) : null}
            <ul className="mt-3 space-y-1.5 list-disc pl-5">
              <li>{t('入场现金 = 首付 + 印花税（买卖合约和贷款协议）+ 律师费（按常见收费表估算，加 8% 服务税）+ 装修（每平方尺 RM40）。不含银行手续费和家具。',
                'Cash to enter = down payment + stamp duty (SPA and loan agreement) + legal fees (common scale, plus 8% SST) + renovation (RM40 per sqft). Bank fees and furniture are not included.')}</li>
              <li>{t('月供按贷款成数、年利率和年期算，默认 90%、4.3%、35 年，都可以改。4.3% 是目前常见浮动房贷（约 4.10–4.75%，2026 年 11 月）的中间值，不是银行批复利率。年期多半不能超过 70 岁。',
                'The instalment comes from the loan share, rate and tenure: 90%, 4.3% and 35 years by default, all editable. 4.3% is the middle of common floating packages (about 4.10–4.75%, November 2026), not a bank offer. Most loans must end by age 70.')}</li>
              <li>{t('月供里的本金等于存进房子里，真正花掉的是利息和杂费。首付本来可以赚的利息没有算进去。',
                'Principal in the instalment stays in the home; what you actually spend is interest and fees. Returns the down payment could have earned elsewhere are not counted.')}</li>
              <li>{t('交房前利息：假设银行按施工进度放款，已完成的部分现在放，其余到交房前平均放出。这是粗估，实际按开发商的进度款时间表。',
                'Interest before handover assumes the bank releases the loan with construction: what is built is drawn now, the rest evenly until handover. A rough estimate; the developer’s billing schedule decides the real figure.')}</li>
              <li>{t('数字默认用起价；填了销售报价，才按折后价重算。', 'Figures use the starting price; they switch to the discounted price once you enter a sales quote.')}</li>
              <li>{t('租金按附近同面积出租广告的中位数估算，不是交房后的实收租金。毛回报 = 一年租金 ÷ 价格，填折扣后才显示。',
                'Rent is the median of nearby same-size ads, not achieved rent after handover. Gross yield = a year of rent ÷ price, shown once you enter a discount.')}</li>
              <li>{t(p.maint_source_zh, p.maint_source)}</li>
              {(p.data_notes || []).map(n => <li key={n.en}>{t(n.zh, n.en)}</li>)}
            </ul>
            {p.render?.credit_zh ? <p className="text-[12px] text-slate-500">{t('效果图', 'Render')}: {t(p.render.credit_zh, p.render.credit_en)}</p> : null}
            <a href="#/map" className="inline-block text-[13px] font-medium text-slate-700 hover:text-slate-950">{t('打开孟沙南已建成楼盘的租金回报地图 →', 'Open the rental-yield map of completed Bangsar South projects →')}</a>
          </div>
        </details>

        {NOTIFICATIONS_READY && <SubscribeBox source="launch" />}
        <NextSteps id={p.id} name={p.name} loan={loanFor(selRow?.price_from ? selRow : pricedTyp)}
          resale={{ href: `#/map?q=${encodeURIComponent(p.area_en)}`, zh: '和同区二手比', en: 'Compare with resale nearby' }} />
        <UnitRentals kind="launch" id={p.id} name={p.name} compact />
        <AgentReviews kind="launch" id={p.id} metrics={{ name: p.name, gross: scored?.v?.gross ?? null, rent: scored?.v?.rent ?? null, price: scored?.v?.price ?? null, areaMedian: null }} />
      </main>
      <Footer note="estimate" />
    </div>
  )
}
