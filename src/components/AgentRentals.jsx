import { useState } from 'react'
import { useLang } from '../lib/i18n.jsx'
import { api } from '../lib/agentApi.js'
import { useRentals } from '../lib/ownerApi.js'
import { projectByKey } from '../lib/rentalProjects.js'
import { rm, useUnitText } from './UnitRentals.jsx'

/** Agent dashboard: switch rentals on once, then see the units owners authorised. */
export default function AgentRentals() {
  const { t } = useLang()
  const unitText = useUnitText()
  const [data, reload] = useRentals('view=assigned', api)
  const [state, setState] = useState('idle')
  async function send(body) {
    setState('busy')
    const r = await api('/api/rentals', { method: 'POST', body })
    setState(r.ok ? 'idle' : 'error')
    if (r.ok) reload()
  }
  if (!data) return <div className="h-32 rounded-2xl bg-white ring-1 ring-slate-200 animate-pulse" />
  const units = Array.isArray(data.units) ? data.units : []
  return (
    <section className="rounded-2xl bg-white p-4 sm:p-5 ring-1 ring-slate-200/80" data-testid="agent-rentals">
      <h3 className="text-[16px] font-semibold text-slate-900">{t('业主授权给我的出租单位', 'Units owners authorised me for')}</h3>
      {!data.ok ? <p className="mt-2 text-[13px] text-slate-600">{t('暂时读取不到，请稍后再试。', 'Not available right now. Please try again later.')}</p>
        : !data.on ? (
          <>
            <p className="mt-1 text-[13px] text-slate-700">{t('开启后，业主可以选你代为回复租客和带看房。业主和租客会看到你的 WhatsApp。', 'Once on, owners can pick you to answer tenants and do viewings. Owners and tenants will see your WhatsApp.')}</p>
            <button onClick={() => send({ action: 'accepting', on: true })} disabled={state === 'busy'} data-testid="accept-on"
              className="mt-3 h-11 rounded-full bg-slate-900 px-6 text-[15px] font-medium text-white disabled:opacity-60">{t('开始接受业主授权', 'Start accepting owners')}</button>
          </>
        ) : (
          <>
            <p className="mt-1 text-[13px] text-slate-700">{units.length
              ? t('租客会直接 WhatsApp 你。平台没有业主的电话，业主会主动联系你安排钥匙和委托书。', "Tenants WhatsApp you directly. The site does not hold the owner's number; the owner contacts you about keys and the appointment letter.")
              : t('已开启。有业主选你时，单位会显示在这里。', 'You are on. Units appear here when an owner picks you.')}</p>
            {units.length ? (
              <ul className="mt-3 divide-y divide-slate-200 border-y border-slate-200">
                {units.map(u => {
                  const p = projectByKey(u.project)
                  return (
                    <li key={u.id} className="flex items-center gap-3 py-3" data-testid="assigned-unit">
                      <div className="min-w-0 flex-1">
                        <a href={p?.href || '#/map'} className="text-[15px] font-semibold text-slate-900 hover:underline">{p?.name || u.project}</a>
                        <div className="text-[13px] text-slate-700">{rm(u.rent)}{t('/月', '/month')} · {unitText(u)}</div>
                      </div>
                      <button onClick={() => send({ action: 'release', id: u.id })} disabled={state === 'busy'} data-testid="release"
                        className="h-10 shrink-0 rounded-full px-4 text-[13px] font-medium text-slate-700 ring-1 ring-slate-300">{t('不接这个', 'Decline')}</button>
                    </li>
                  )
                })}
              </ul>
            ) : null}
            <button onClick={() => send({ action: 'accepting', on: false })} disabled={state === 'busy'}
              className="mt-3 text-[13px] font-medium text-slate-600 underline">{t('暂停接受授权（所有单位会停止显示你）', 'Pause (you stop showing on all units)')}</button>
          </>
        )}
      {state === 'error' && <p className="mt-2 text-[13px] text-rose-700" role="alert">{t('没有成功，请再试一次。', 'That did not work. Please try again.')}</p>}
    </section>
  )
}
