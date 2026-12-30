import { useState } from 'react'
import { AppNav } from '../components/AppNav.jsx'
import { Footer } from '../components/ui.jsx'
import { TierBadge } from '../components/AgentReviews.jsx'
import { ROOM_LABEL, FURNISH_LABEL, rm, useUnitText } from '../components/UnitRentals.jsx'
import { useLang } from '../lib/i18n.jsx'
import { useOwnerKey, setOwnerKey, dismissIncoming, privateLink, post, useRentals, waLink } from '../lib/ownerApi.js'
import { projectByKey, searchProjects } from '../lib/rentalProjects.js'

const card = 'rounded-2xl bg-white p-4 sm:p-5 ring-1 ring-slate-200/80'
const input = 'h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-[16px] outline-none focus:border-slate-900'
const primary = 'h-12 rounded-full bg-slate-900 px-6 text-[15px] font-medium text-white disabled:opacity-60'
const quiet = 'h-10 rounded-full px-4 text-[13px] font-medium text-slate-800 ring-1 ring-slate-300 disabled:opacity-60'

function Chips({ label, options, value, onChange, error }) {
  const { L } = useLang()
  return (
    <fieldset>
      <legend className="text-[13px] font-medium text-slate-800">{label}</legend>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {options.map(([v, l]) => (
          <button type="button" key={v} aria-pressed={value === v} onClick={() => onChange(v)} data-testid={`chip-${v}`}
            className={`h-11 rounded-full px-4 text-[14px] font-medium ring-1 ${value === v ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-800 ring-slate-300'}`}>{L(l)}</button>
        ))}
      </div>
      {error && <p className="mt-1 text-[12px] text-rose-700" role="alert">{error}</p>}
    </fieldset>
  )
}

/** Verified agents who accept owners. onPick(null) means "not now". */
function AgentPicker({ project, value, onPick, noneLabel }) {
  const { t } = useLang()
  const [data] = useRentals(`view=agents&project=${encodeURIComponent(project)}`)
  const agents = data?.ok && Array.isArray(data.agents) ? data.agents : []
  const row = on => `flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left ring-1 ${on ? 'ring-2 ring-slate-900 bg-slate-50' : 'ring-slate-300'}`
  if (!data) return <p className="text-[13px] text-slate-600">{t('读取中…', 'Loading…')}</p>
  return (
    <div className="space-y-2">
      {agents.map(a => (
        <button type="button" key={a.id} aria-pressed={value === a.id} onClick={() => onPick(a.id)} className={row(value === a.id)} data-testid="pick-agent">
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-slate-900">{a.name} <TierBadge tier={a.tier} /></span>
            <span className="block text-[13px] text-slate-600">{a.ren} · {a.agency}</span>
            {a.knows && <span className="block text-[12px] font-medium text-emerald-800">{t('评论过这个楼盘', 'Has commented on this project')}</span>}
          </span>
        </button>
      ))}
      {agents.length ? (
        <button type="button" aria-pressed={value === null} onClick={() => onPick(null)} className={row(value === null)} data-testid="pick-none">
          <span className="text-[14px] font-medium text-slate-800">{noneLabel}</span>
        </button>
      ) : <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-[13px] text-slate-700" data-testid="no-agents">{t('目前还没有接受授权的中介。你可以先登记，之后再选。', 'No agent is accepting owners yet. You can list now and choose later.')}</p>}
    </div>
  )
}

function ProjectSearch() {
  const { t, L } = useLang()
  const [q, setQ] = useState('')
  const hits = searchProjects(q)
  return (
    <section className={card} data-testid="project-search">
      <label className="block">
        <span className="text-[16px] font-semibold text-slate-900">{t('你的单位在哪个楼盘？', 'Which project is your unit in?')}</span>
        <input className={`${input} mt-2`} value={q} onChange={e => setQ(e.target.value)} placeholder={t('输入楼盘名称', 'Type the project name')} autoComplete="off" data-testid="project-input" />
      </label>
      {hits.length ? (
        <ul className="mt-2 divide-y divide-slate-200">
          {hits.map(p => (
            <li key={p.key}><a href={`#/owner/${p.key}`} className="flex min-h-12 items-center justify-between gap-3 py-2 text-[15px] font-medium text-slate-900 hover:underline" data-testid="project-hit">
              <span>{p.name}</span><span className="shrink-0 text-[13px] font-normal text-slate-600">{L(p.area)}</span></a></li>
          ))}
        </ul>
      ) : q.trim() ? <p className="mt-2 text-[13px] text-slate-700">{t('找不到这个楼盘，试试英文名称或其中一个字。', 'No match. Try the English name or just one word of it.')}</p> : null}
    </section>
  )
}

function AddUnit({ project, onDone }) {
  const { t, L } = useLang()
  const [f, setF] = useState({ rooms: null, rent: '', size: '', furnish: null, agent_id: null })
  const [bad, setBad] = useState([])
  const [state, setState] = useState('idle')
  const set = (k, v) => { setF(x => ({ ...x, [k]: v })); setBad(b => b.filter(x => x !== k)) }
  async function submit(e) {
    e.preventDefault()
    const miss = []
    const rent = Number(f.rent), size = Number(f.size)
    if (f.rooms === null) miss.push('rooms')
    if (!(rent >= 200 && rent <= 200000)) miss.push('rent')
    if (f.size && !(size >= 100 && size <= 20000)) miss.push('size')
    if (!f.furnish) miss.push('furnish')
    setBad(miss)
    if (miss.length) return
    setState('sending')
    const r = await post({ action: 'create', project: project.key, ...f })
    if (r.ok) { if (r.key) setOwnerKey(r.key); onDone(); return }
    if (r.fields) setBad(r.fields)
    setState(r.error)
  }
  return (
    <form onSubmit={submit} noValidate className={`${card} space-y-5`} data-testid="owner-form">
      <div>
        <h2 className="text-[18px] font-semibold text-slate-900">{project.name}</h2>
        <p className="text-[13px] text-slate-600">{L(project.area)} · <a href="#/owner" className="font-medium text-blue-700 hover:underline">{t('换楼盘', 'Change')}</a></p>
      </div>
      <Chips label={t('房型', 'Bedrooms')} options={ROOM_LABEL.map((l, i) => [i, l])} value={f.rooms} onChange={v => set('rooms', v)} error={bad.includes('rooms') && t('请选房型。', 'Choose the bedrooms.')} />
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-[13px] font-medium text-slate-800">{t('月租（RM）', 'Monthly rent (RM)')}</span>
          <input className={`${input} mt-1.5`} inputMode="numeric" value={f.rent} onChange={e => set('rent', e.target.value.replace(/\D/g, '').slice(0, 6))} data-testid="o-rent" />
          {bad.includes('rent') ? <span className="mt-1 block text-[12px] text-rose-700" role="alert">{t('请填月租，最少 RM 200。', 'Enter the rent, at least RM 200.')}</span>
            : project.rent ? <span className="mt-1 block text-[12px] text-slate-600">{t(`同楼盘叫租中位 ${rm(project.rent)}`, `Median asking rent here: ${rm(project.rent)}`)}</span> : null}
        </label>
        <label className="block">
          <span className="text-[13px] font-medium text-slate-800">{t('面积 平方尺（可不填）', 'Size in sqft (optional)')}</span>
          <input className={`${input} mt-1.5`} inputMode="numeric" value={f.size} onChange={e => set('size', e.target.value.replace(/\D/g, '').slice(0, 5))} data-testid="o-size" />
          {bad.includes('size') && <span className="mt-1 block text-[12px] text-rose-700" role="alert">{t('面积要在 100 到 20,000 之间。', 'Size must be 100 to 20,000.')}</span>}
        </label>
      </div>
      <Chips label={t('家具', 'Furnishing')} options={['full', 'part', 'none'].map(k => [k, FURNISH_LABEL[k]])} value={f.furnish} onChange={v => set('furnish', v)} error={bad.includes('furnish') && t('请选家具情况。', 'Choose the furnishing.')} />
      <div>
        <div className="mb-1.5 text-[13px] font-medium text-slate-800">{t('授权哪位中介代你回复租客、带看房？', 'Which agent should answer tenants and do viewings for you?')}</div>
        <AgentPicker project={project.key} value={f.agent_id} onPick={v => set('agent_id', v)} noneLabel={t('暂时不授权，只登记', 'No agent for now, just list it')} />
      </div>
      <div>
        <button type="submit" disabled={state === 'sending'} className={`${primary} w-full`} data-testid="o-submit">
          {state === 'sending' ? t('提交中…', 'Submitting…') : f.agent_id ? t('我是业主，登记并授权', "I'm the owner. List and authorise") : t('我是业主，登记出租', "I'm the owner. List it")}
        </button>
        {!['idle', 'sending', 'invalid'].includes(state) && <p className="mt-2 text-[13px] text-rose-700" role="alert">{
          state === 'too_many' ? t('今天登记的单位太多了，请明天再试。', 'Too many units listed today. Please try again tomorrow.')
            : state === 'agent_unavailable' ? t('这位中介刚停止接受授权，请选另一位。', 'That agent has just stopped accepting owners. Please pick another.')
              : t('暂时没能登记，请稍后再试。', 'Could not list it right now. Please try again later.')}</p>}
      </div>
    </form>
  )
}

function MyUnit({ u, onChange }) {
  const { t } = useLang()
  const unitText = useUnitText()
  const [mode, setMode] = useState('')   // '' | 'agent' | 'remove'
  const [state, setState] = useState('idle')
  const p = projectByKey(u.project)
  const name = p?.name || u.project
  async function send(body) {
    setState('busy')
    const r = await post({ id: u.id, ...body })
    setState(r.ok ? 'idle' : 'error')
    if (r.ok) { setMode(''); onChange() }
  }
  const busy = state === 'busy'
  return (
    <li className="py-4" data-testid="my-unit">
      <div className="flex items-start justify-between gap-3">
        <div>
          <a href={p?.href || '#/map'} className="text-[16px] font-semibold text-slate-900 hover:underline">{name}</a>
          <div className="text-[14px] text-slate-700">{rm(u.rent)}{t('/月', '/month')} · {unitText(u)}</div>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold ${u.live ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'}`}>{u.live ? t('出租中', 'For rent') : t('已过期', 'Expired')}</span>
      </div>
      <p className="mt-1.5 text-[13px] text-slate-700" data-testid="my-unit-agent">{u.agent
        ? t(`已授权 ${u.agent.name}（${u.agent.ren}）代你回复租客和带看房。`, `${u.agent.name} (${u.agent.ren}) answers tenants and does viewings for you.`)
        : t('还没有授权中介，租客暂时联系不到这个单位。', 'No agent authorised, so tenants cannot ask about this unit yet.')}</p>
      {mode === 'agent' ? (
        <div className="mt-3">
          <AgentPicker project={u.project} value={u.agent?.id ?? null} onPick={id => !busy && send({ action: 'authorise', agent_id: id })} noneLabel={t('不授权任何中介', 'No agent')} />
          <button onClick={() => setMode('')} className="mt-2 h-10 px-2 text-[13px] font-medium text-slate-700">{t('取消', 'Cancel')}</button>
        </div>
      ) : mode === 'remove' ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button onClick={() => send({ action: 'remove' })} disabled={busy} className="h-10 rounded-full bg-slate-900 px-4 text-[13px] font-medium text-white disabled:opacity-60" data-testid="confirm-remove">{t('确定，删除这条登记', 'Yes, delete this listing')}</button>
          <button onClick={() => setMode('')} className="h-10 px-2 text-[13px] font-medium text-slate-700">{t('取消', 'Cancel')}</button>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {!u.live && <button onClick={() => send({ action: 'renew' })} disabled={busy} className={quiet} data-testid="renew">{t('还在出租，续 60 天', 'Still for rent, renew 60 days')}</button>}
          {u.agent && <a href={waLink(u.agent.whatsapp, t(`你好，我是 ${name} 的业主，刚在平台授权你出租我的单位：${unitText(u)}，${rm(u.rent)}/月。`, `Hi, I own a unit at ${name} and have just authorised you on the site to let it: ${unitText(u)}, ${rm(u.rent)}/month.`))}
            target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center rounded-full bg-emerald-700 px-4 text-[13px] font-medium text-white" data-testid="tell-agent">{t('WhatsApp 联系中介', 'WhatsApp the agent')}</a>}
          <button onClick={() => setMode('agent')} className={quiet} data-testid="change-agent">{u.agent ? t('更换或取消授权', 'Change or cancel') : t('授权中介', 'Authorise an agent')}</button>
          <button onClick={() => setMode('remove')} className={quiet} data-testid="remove">{t('已租出 / 下架', 'Rented / take down')}</button>
        </div>
      )}
      {u.agent && !mode && <p className="mt-2 text-[12px] text-slate-600">{t('只有你按 WhatsApp 联系，中介才会看到你的号码。', 'The agent sees your number only if you choose to WhatsApp them.')}</p>}
      {state === 'error' && <p className="mt-2 text-[13px] text-rose-700" role="alert">{t('没有成功，请再试一次。', 'That did not work. Please try again.')}</p>}
    </li>
  )
}

function SaveLink({ ownerKey }) {
  const { t } = useLang()
  const [copied, setCopied] = useState(false)
  const link = privateLink(ownerKey)
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true) } catch { window.getSelection()?.selectAllChildren(document.getElementById('owner-link')) }
  }
  return (
    <section className={card} data-testid="save-link">
      <h2 className="text-[16px] font-semibold text-slate-900">{t('保存你的管理链接', 'Save your private link')}</h2>
      <p className="mt-1 text-[13px] text-slate-700">{t('平台没有你的电话，换手机时只能靠这个链接管理单位。不要转发给别人，包括中介。', 'We do not have your phone number, so this link is the only way to manage your units on another phone. Do not share it with anyone, including agents.')}</p>
      <code id="owner-link" className="mt-2 block break-all rounded-lg bg-slate-100 p-2.5 text-[12px] text-slate-800">{link}</code>
      <button onClick={copy} className={`${quiet} mt-2`} data-testid="copy-link">{copied ? t('已复制', 'Copied') : t('复制链接', 'Copy link')}</button>
    </section>
  )
}

/** How many units are for rent in each project. */
function Counts() {
  const { t, L } = useLang()
  const [data] = useRentals('view=counts')
  const rows = Object.entries(data?.ok && data.counts || {}).map(([k, n]) => ({ p: projectByKey(k), n })).filter(r => r.p).sort((a, b) => b.n - a.n)
  if (!rows.length) return null
  const total = rows.reduce((s, r) => s + r.n, 0)
  return (
    <section className={card} data-testid="rental-counts">
      <h2 className="text-[16px] font-semibold text-slate-900">{t(`${rows.length} 个楼盘，共 ${total} 个单位正在出租`, `${total} for rent across ${rows.length} project${rows.length === 1 ? "" : "s"}`)}</h2>
      <ul className="mt-2 divide-y divide-slate-200">
        {rows.slice(0, 10).map(({ p, n }) => (
          <li key={p.key}><a href={p.href} className="flex min-h-11 items-center gap-3 py-2 text-[14px] text-slate-900 hover:underline">
            <span className="flex-1 font-medium">{p.name}</span><span className="text-[13px] text-slate-600">{L(p.area)}</span><b className="w-8 text-right tabular-nums">{n}</b></a></li>
        ))}
      </ul>
      <p className="mt-2 text-[12px] text-slate-600">{t('由业主自行登记，未经核实；60 天没有续期就不再计算。', 'Entered by owners and not verified. Units drop out after 60 days unless renewed.')}</p>
    </section>
  )
}

/** #/owner — pick a project, enter the unit, authorise an agent; then manage it. #/owner/<project> opens the form directly. */
export default function OwnerPage({ project: projectKey }) {
  const { t } = useLang()
  const { key, incoming } = useOwnerKey()
  const [mine, reload] = useRentals(key ? 'view=mine' : '', undefined, key)
  const project = projectByKey(projectKey)
  const units = mine?.ok && Array.isArray(mine.units) ? mine.units : []
  return (
    <div className="min-h-full bg-[#f6f7f8] flex flex-col">
      <AppNav active="owner" />
      <main className="flex-1 max-w-2xl mx-auto w-full px-3 sm:px-5 py-3 sm:py-5 space-y-3">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900">{t('出租你的单位，不用交出电话', 'Rent out your unit without giving your number')}</h1>
          <p className="mt-1 text-[14px] text-slate-700">{t('我们不收你的姓名、电话和单位号码，所以没有东西可以被转卖。租客只会联系你授权的持牌中介。',
            'We never ask for your name, phone or unit number, so there is nothing to resell. Tenants only reach the licensed agent you authorise.')}</p>
        </div>
        {incoming && (
          <section className="rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200" data-testid="switch-key">
            <p className="text-[14px] text-amber-950">{t('你打开了另一个管理链接。切换后，这台设备会改为管理那个链接的单位。请先确定已保存现在的链接。', 'You opened a different private link. If you switch, this device will manage the units on that link instead. Save your current link first.')}</p>
            <div className="mt-2 flex gap-2">
              <button onClick={() => setOwnerKey(incoming)} className="h-10 rounded-full bg-slate-900 px-4 text-[13px] font-medium text-white">{t('切换', 'Switch')}</button>
              <button onClick={dismissIncoming} className={quiet}>{t('不切换', 'Keep current')}</button>
            </div>
          </section>
        )}
        {project ? <AddUnit project={project} onDone={() => { window.location.hash = '#/owner' }} /> : (<>
          {key && mine && !mine.ok ? <p className={`${card} text-[14px] text-slate-700`} role="alert">{t('暂时读取不到你的单位，请稍后再试。', 'Your units are not available right now. Please try again later.')}</p> : null}
          {units.length ? (
            <section className={card} data-testid="my-units">
              <h2 className="text-[17px] font-semibold text-slate-900">{t('我的出租单位', 'My units')}</h2>
              <ul className="divide-y divide-slate-200">{units.map(u => <MyUnit key={u.id} u={u} onChange={reload} />)}</ul>
            </section>
          ) : null}
          {units.length ? <SaveLink ownerKey={key} /> : null}
          <ProjectSearch />
          <Counts />
        </>)}
      </main>
      <Footer />
    </div>
  )
}
