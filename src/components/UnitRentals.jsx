import { useLang } from '../lib/i18n.jsx'
import { api } from '../lib/agentApi.js'
import { track } from '../lib/analytics.js'
import { useRentals, waLink, projectKey } from '../lib/ownerApi.js'

export const ROOM_LABEL = [
  { zh: 'Studio', en: 'Studio' }, { zh: '1 房', en: '1 bed' }, { zh: '2 房', en: '2 beds' }, { zh: '3 房', en: '3 beds' }, { zh: '4 房以上', en: '4+ beds' },
]
export const rm = v => `RM${Number(v).toLocaleString('en-MY')}`
const publicGet = path => api(path, { auth: false })

/** "2 房" */
export function useUnitText() {
  const { L } = useLang()
  return u => L(ROOM_LABEL[u.rooms])
}

/** "正在出租" on a project page: how many units owners have entered, and the agent each owner authorised. */
export default function UnitRentals({ kind, id, name, compact = false }) {
  const { t, L } = useLang()
  const unitText = useUnitText()
  const project = projectKey(kind, id)
  const [data] = useRentals(`project=${encodeURIComponent(project)}`, publicGet)
  const units = data?.ok && Array.isArray(data.units) ? data.units : []
  const byRoom = ROOM_LABEL.map((l, i) => [l, units.filter(u => u.rooms === i).length]).filter(([, n]) => n)
  const rents = units.map(u => u.rent)
  const lo = Math.min(...rents), hi = Math.max(...rents)
  // Nothing for rent yet: keep only the owner's way in.
  const readFailed = data && !data.ok
  if (!units.length && (compact || !readFailed)) return compact ? (
    <a href={`#/me/rentals/${project}`} data-testid="owner-cta" className="block px-1 py-3 text-[13px] font-medium text-slate-600 hover:text-slate-900">{t('我是业主，登记出租 →', "I'm an owner, list my unit →")}</a>
  ) : (
    <div className="px-1" data-testid="unit-rentals">
      <a href={`#/me/rentals/${project}`} data-testid="owner-cta" className="block pt-3 pb-1 text-[13px] font-medium text-slate-600 hover:text-slate-900">{t('我是业主，登记出租 →', "I'm an owner, list my unit →")}</a>
      <p className="pb-3 text-[12px] text-slate-600">{t('不需要姓名、电话或单位号码。', 'No name, phone or unit number needed.')}</p>
    </div>
  )
  return (
    <section className="rounded-2xl bg-white p-4 sm:p-5 ring-1 ring-slate-200/80" data-testid="unit-rentals">
      <h2 className="text-[17px] font-semibold text-slate-900">{t('业主直接登记的出租单位', 'Units for rent, entered by owners')}</h2>
      {readFailed ? (
        <p className="mt-2 text-[13px] text-slate-600">{t('暂时读取不到出租数量。', 'The rental count is not available right now.')}</p>
      ) : (
        <>
          <p className="mt-2 text-[15px] text-slate-700">
            <b className="text-[28px] font-semibold tabular-nums text-slate-900" data-testid="rental-count">{units.length}</b>{' '}
            {t('个单位正在出租', units.length === 1 ? 'unit for rent' : 'units for rent')}
            {' · '}<span className="tabular-nums">{lo === hi ? rm(lo) : `${rm(lo)} – ${hi.toLocaleString('en-MY')}`}</span>{t('/月', '/month')}
          </p>
          <p className="text-[13px] text-slate-600">{byRoom.map(([l, n]) => `${L(l)} × ${n}`).join(t('，', ', '))}</p>
          <ul className="mt-3 divide-y divide-slate-200 border-y border-slate-200">
            {units.slice(0, 20).map(u => (
              <li key={u.id} className="flex items-center gap-3 py-3" data-testid="rental-unit">
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-semibold tabular-nums text-slate-900">{rm(u.rent)}<span className="text-[13px] font-normal text-slate-600">{t('/月', '/month')}</span></div>
                  <div className="text-[13px] text-slate-700">{unitText(u)}</div>
                  <div className="text-[12px] text-slate-600">{u.agent
                    ? t(`业主授权：${u.agent.name} · ${u.agent.ren}`, `Authorised by owner: ${u.agent.name} · ${u.agent.ren}`)
                    : t('业主还没授权中介', 'No agent authorised yet')}</div>
                </div>
                {u.agent?.whatsapp ? (
                  <a href={waLink(u.agent.whatsapp, t(`你好，我想看 ${name} 的出租单位：${unitText(u)}，${rm(u.rent)}/月。`, `Hi, I'd like to view a unit for rent at ${name}: ${unitText(u)}, ${rm(u.rent)}/month.`))}
                    target="_blank" rel="noopener noreferrer" data-testid="rental-whatsapp" onClick={() => track('agent_contact', { from: 'rental' })}
                    className="shrink-0 inline-flex h-10 items-center rounded-full bg-emerald-700 px-4 text-[14px] font-medium text-white hover:bg-emerald-800">{t('约看房', 'Book viewing')}</a>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <a href={`#/me/rentals/${project}`} data-testid="owner-cta" className="inline-flex h-11 items-center rounded-full bg-slate-900 px-5 text-[14px] font-medium text-white">{t('我是业主，登记出租', "I'm an owner, list my unit")}</a>
        <span className="text-[12px] text-slate-600">{t('不需要姓名、电话或单位号码。数量由业主自行登记，未经核实。', 'No name, phone or unit number needed. Counts are entered by owners and not verified.')}</span>
      </div>
    </section>
  )
}
