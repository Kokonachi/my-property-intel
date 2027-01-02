// A launch we only have basic facts for: price, instalment, cash to enter, handover, area. Nothing is guessed;
// anything the record does not have is left out or said to be unknown.
import { AppNav } from '../components/AppNav.jsx'
import { Footer } from '../components/ui.jsx'
import ShareButton from '../components/ShareButton.jsx'
import { LoanAssumptionsBar } from '../components/LtvVerdict.jsx'
import { SalaryBox } from '../components/SalaryBox.jsx'
import { NextSteps } from '../components/NextSteps.jsx'
import { Term } from '../components/Term.jsx'
import { typeZh } from '../components/LaunchCatalog.jsx'
import { useLang } from '../lib/i18n.jsx'
import { useHolder } from '../lib/holderProfile.js'
import { useLoanAssumptions } from '../lib/loanAssumptions.js'
import { entryCost, monthlyInstalment } from '../lib/mortgage.js'
import { hasLoanPrice, isAffordable, launchPlace, loanHref } from '../lib/launchInfo.js'
import { resaleArea } from '../lib/resaleArea.js'
import { HOME_HASH, backTo } from '../lib/nav.js'
import { fmtRM, fmtRMk } from '../lib/money.js'
import { hasLocation } from '../data/launchCatalog.js'
import DATA from '../data/all_launches.json' with { type: 'json' }

/** The one thing to check first, most serious first. */
function watchOut(p, t) {
  const years = p.ready_year ? p.ready_year - new Date().getFullYear() : null
  if (isAffordable(p)) return t('这看来是可负担房屋，只卖给符合资格的人。先查收入、公民身份和名下有没有房子这几项条件。', 'This looks like an affordable-housing scheme, sold only to eligible buyers. Check the income, citizenship and ownership rules first.')
  if (p.stage === 'upcoming') return t('还没开卖，价格和交房时间都可能改。先别付任何订金。', 'Not on sale yet, so the price and handover date can change. Do not pay a deposit yet.')
  if (years >= 3) return t(`最快 ${p.ready_year} 年才交房，要等约 ${years} 年。这几年要同时付现在的房租和银行的放款利息。`, `Handover is ${p.ready_year} at the earliest, about ${years} years away. Until then you pay your current rent and the bank's progress interest.`)
  if (p.tenure === 'leasehold') return t(`是${p.lease_years ? ` ${p.lease_years} 年` : ''}租赁地契。剩下的年期越短，越难转售和贷款。`, `It is ${p.lease_years ? `${p.lease_years}-year ` : ''}leasehold. The shorter the remaining lease, the harder it is to resell or finance.`)
  if (!p.ready_year) return t('没有公布交房年份。签约前请问清楚合约上的交房日期。', 'No handover year is published. Ask for the date in the sale agreement before you sign.')
  return null
}

function Big({ label, value, sub, testId }) {
  return (
    <div className="min-w-0 rounded-2xl bg-slate-50 px-3.5 py-3" data-testid={testId}>
      <div className="text-[13px] text-slate-600">{label}</div>
      <div className="mt-1 text-[22px] font-semibold leading-none tracking-tight tabular-nums text-slate-900">{value}</div>
      {sub && <div className="mt-1.5 text-[12px] leading-snug text-slate-500">{sub}</div>}
    </div>
  )
}

export default function LaunchBasic({ p }) {
  const { t } = useLang()
  const { loan } = useLoanAssumptions()
  const { holder, setBudget, firstHome } = useHolder()
  const price = hasLoanPrice(p) ? p.price_min : null
  const inst = price ? monthlyInstalment(price * loan.ltv / 100, loan.rate, loan.years) : null
  const entry = price ? entryCost({ price, down: price * (1 - loan.ltv / 100), size: null, firstHome }) : null
  const warn = watchOut(p, t)
  const near = resaleArea(p.area)
  const tenure = p.tenure === 'freehold' ? t('永久地契', 'Freehold') : p.tenure === 'leasehold' ? (p.lease_years ? t(`${p.lease_years} 年地契`, `${p.lease_years}-year lease`) : t('租赁地契', 'Leasehold')) : null
  const beds = p.beds_min == null ? null : p.beds_min === p.beds_max ? t(`${p.beds_min} 房`, `${p.beds_min} bed`) : t(`${p.beds_min}–${p.beds_max} 房`, `${p.beds_min}–${p.beds_max} beds`)
  const facts = [
    [t('交房', 'Handover'), p.ready_year ? t(`${p.ready_year} 年`, String(p.ready_year)) : t('未公布', 'Not published')],
    [t('地契', 'Tenure'), tenure || t('未公布', 'Not published')],
    beds && [t('房间', 'Bedrooms'), beds],
    p.stage !== 'upcoming' && p.units_total && p.units_left != null && [t('剩余单位', 'Units left'), t(`${p.units_left.toLocaleString()} / ${p.units_total.toLocaleString()}`, `${p.units_left.toLocaleString()} of ${p.units_total.toLocaleString()}`)],
  ].filter(Boolean)

  return (
    <div className="flex min-h-full flex-col bg-[#f6f7f8]" data-testid="launch-basic">
      <AppNav active="launches" end={<ShareButton title={p.name} kind="launch" id={p.slug} />} />
      <main className="mx-auto w-full max-w-2xl flex-1 space-y-3 px-3 py-3 sm:px-5 sm:py-5">
        <div className="flex flex-wrap items-center gap-x-4 text-[13px] font-medium text-slate-600">
          <a href="#/" onClick={backTo(HOME_HASH)} data-testid="back-list" className="-my-3 py-3 hover:text-slate-900">{t('← 全部新楼盘', '← All new launches')}</a>
          {hasLocation(p) && <a href={`#/map?launches=1&id=${p.slug}`} data-testid="basic-map" className="-my-3 py-3 hover:text-slate-900">{t('在地图上看', 'See on the map')}</a>}
        </div>

        <section className="rounded-2xl bg-white p-4 sm:p-5 ring-1 ring-slate-200/80">
          <h1 className="text-[24px] sm:text-[28px] font-semibold leading-tight tracking-tight text-slate-900">{p.name}</h1>
          <p className="mt-1 text-[13px] text-slate-600">{launchPlace(p, t)} · {t(typeZh(p.type), p.type)}</p>

          <p className="mt-4 text-[18px] font-semibold leading-snug text-slate-900" data-testid="basic-verdict">
            {price
              ? t(`最便宜的单位要先准备约 ${fmtRMk(entry.total)}，之后每月供 ${fmtRM(inst)}。`, `The cheapest unit needs about ${fmtRMk(entry.total)} in cash, then ${fmtRM(inst)} a month.`)
              : p.price_min == null ? t('还没有公布价格，现在算不出要准备多少钱。', 'No price is published yet, so we cannot say how much cash you need.')
                : t('记录里的价格低得不合理，我们没有拿来算。请向开发商确认。', 'The recorded price is too low to be right, so we do not calculate with it. Check with the developer.')}
          </p>
          {warn && <p className="mt-3 rounded-xl bg-amber-50 px-3.5 py-3 text-[14px] leading-snug text-amber-950 ring-1 ring-amber-200" data-testid="basic-watch"><b className="font-semibold">{t('先留意：', 'Check first: ')}</b>{warn}</p>}

          {price && (
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <div className="col-span-2 sm:col-span-1"><Big testId="basic-price" label={t('开发商起价', 'Developer price from')} value={fmtRM(price)} sub={p.price_max && p.price_max !== p.price_min ? t(`最高 ${fmtRM(p.price_max)}`, `up to ${fmtRM(p.price_max)}`) : null} /></div>
              <Big testId="basic-entry" label={<Term k="entry">{t('入场现金', 'Cash to enter')}</Term>} value={fmtRM(entry.total)} sub={t('没算装修：缺单位面积', 'Renovation not included: unit size unknown')} />
              <Big testId="basic-inst" label={<Term k="inst">{t('月供', 'Instalment')}</Term>} value={fmtRM(inst)} sub={t(`贷 ${loan.ltv}% · ${loan.rate}% · ${loan.years} 年`, `${loan.ltv}% loan · ${loan.rate}% · ${loan.years} yrs`)} />
            </div>
          )}

          <dl className="mt-4 grid grid-cols-2 gap-3" data-testid="basic-facts">
            {facts.map(([k, v]) => <div key={k}><dt className="text-[12px] text-slate-500">{k}</dt><dd className="mt-0.5 text-[15px] font-semibold tabular-nums text-slate-900">{v}</dd></div>)}
          </dl>
        </section>

        {inst != null && <SalaryBox inst={inst} salary={holder.salary} onSave={v => setBudget({ salary: v })} t={t} />}
        {inst != null && <LoanAssumptionsBar />}

        <NextSteps id={p.slug} name={p.name} loan={loanHref(p)}
          resale={near ? {
            href: `#/map?q=${encodeURIComponent(near.area)}`,
            zh: near.median ? `和同区二手比（${near.n} 个楼盘，中位价 ${fmtRMk(near.median)}）` : '看同区二手公寓',
            en: near.median ? `Compare with resale nearby (${near.n} projects, median ${fmtRMk(near.median)})` : 'See resale flats nearby',
          } : null} />

        <p className="px-1 text-[12px] leading-relaxed text-slate-500" data-testid="basic-note">
          {t(`这个楼盘我们只有基本资料，还没做详细分析。资料整理自公开信息，截至 ${DATA.as_of}，价格是开发商标价，不一定还有单位。月供和入场现金是估算，不是银行报价，也不构成投资建议。`,
            `We only have basic facts for this project, not a full analysis. Compiled from public information as of ${DATA.as_of}; prices are developer list prices and units may be gone. Instalment and cash figures are estimates, not a bank offer or investment advice.`)}
        </p>
      </main>
      <Footer />
    </div>
  )
}
