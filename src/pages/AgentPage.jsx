import { useState } from 'react'
import { AppNav } from '../components/AppNav.jsx'
import { Footer } from '../components/ui.jsx'
import { useLang } from '../lib/i18n.jsx'
import { api, useAgent, setAgentToken, getAgentToken, shrinkImage, safeAgent } from '../lib/agentApi.js'
import { TIERS, POINTS, tierOf, nextTier } from '../lib/agentTiers.js'
import AgentRentals from '../components/AgentRentals.jsx'
import { TierBadge } from '../components/AgentReviews.jsx'

const input = 'h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-[15px] outline-none focus:border-slate-900'

function Field({ label, hint, error, children }) {
  return (
    <label className="block">
      <span className="text-[13px] font-medium text-slate-800">{label}</span>
      <div className="mt-1">{children}</div>
      {hint && !error ? <span className="mt-1 block text-[12px] text-slate-500">{hint}</span> : null}
      {error ? <span className="mt-1 block text-[12px] text-rose-700" role="alert">{error}</span> : null}
    </label>
  )
}

function PhotoPick({ label, hint, value, onChange, error, testid }) {
  const { t } = useLang()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function pick(e) {
    const f = e.target.files?.[0]
    if (!f) return
    setBusy(true); setErr('')
    try { onChange(await shrinkImage(f)) } catch { setErr(t('读取不了这张图片，请换一张 JPG 或 PNG。', 'Could not read that image. Try a JPG or PNG.')) }
    setBusy(false)
  }
  return (
    <div>
      <div className="text-[13px] font-medium text-slate-800">{label}</div>
      <label className={`mt-1 flex items-center gap-3 rounded-xl border-2 border-dashed p-3 cursor-pointer ${error && !value ? 'border-rose-400' : 'border-slate-300'} hover:border-slate-500`}>
        {value ? <img src={value} alt="" className="h-16 w-24 rounded-lg object-cover ring-1 ring-slate-200" /> : <div className="h-16 w-24 rounded-lg bg-slate-100 grid place-items-center text-2xl text-slate-400">+</div>}
        <span className="text-[13px] text-slate-700">{busy ? t('处理中…', 'Processing…') : value ? t('已上传，点击更换', 'Uploaded. Tap to change') : t('点击拍照或选择图片', 'Tap to take or choose a photo')}</span>
        <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={pick} data-testid={testid} />
      </label>
      <span className="mt-1 block text-[12px] text-slate-500">{hint}</span>
      {(err || (error && !value)) ? <span className="mt-1 block text-[12px] text-rose-700" role="alert">{err || error}</span> : null}
    </div>
  )
}

function Register({ onDone }) {
  const { t } = useLang()
  const [f, setF] = useState({ name: '', ren: '', agency: '', agency_reg: '', phone: '', whatsapp: '', email: '', ren_card: '', business_card: '', consent: false, website: '' })
  const [bad, setBad] = useState([])
  const [state, setState] = useState('idle')
  const set = k => e => {
    setF(x => ({ ...x, [k]: e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e }))
    setBad(b => b.filter(x => x !== k))
  }
  const err = (k, msg) => (bad.includes(k) ? msg : '')

  async function submit(e) {
    e.preventDefault()
    const miss = []
    if (f.name.trim().length < 2) miss.push('name')
    if (!/^\s*REN\s*[-.:]?\s*\d{1,6}\s*$/i.test(f.ren)) miss.push('ren')
    if (f.agency.trim().length < 2) miss.push('agency')
    if (!/^\+?[0-9][0-9\s-]{7,16}$/.test(f.phone.trim())) miss.push('phone')
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) miss.push('email')
    if (!f.ren_card) miss.push('ren_card')
    if (!f.business_card) miss.push('business_card')
    if (!f.consent) miss.push('consent')
    setBad(miss)
    if (miss.length) { setState('invalid'); return }
    setState('sending')
    const r = await api('/api/agents', { method: 'POST', auth: false, body: f })
    if (r.ok && typeof r.token === 'string' && r.token) { setAgentToken(r.token); onDone(r.token); return }
    if (r.error === 'ren_registered') { setState('taken'); return }
    if (r.fields) { setBad(r.fields); setState('invalid'); return }
    if (r.error === 'storage_not_configured') { setState('unavailable'); return }
    setState('error')
  }

  return (
    <form onSubmit={submit} noValidate className="rounded-2xl bg-white p-4 sm:p-5 ring-1 ring-slate-200/80 space-y-3.5" data-testid="agent-register">
      <h2 className="text-[17px] font-semibold text-slate-900">{t('注册持牌中介', 'Register as a licensed agent')}</h2>
      <p className="text-[13px] text-slate-600 leading-snug">
        {t('需要上传 REN 卡和名片。我们会对照 BOVAEA（LPPEH）注册名单人工核实，通常 1 个工作日内完成。核实后才能发表评语。',
          'Upload your REN card and business card. We check them by hand against the BOVAEA (LPPEH) register, usually within one working day. You can comment once checked.')}
      </p>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label={t('姓名（与 REN 卡一致）', 'Full name (as on REN card)')} error={err('name', t('请填写姓名。', 'Please enter your name.'))}>
          <input className={input} value={f.name} onChange={set('name')} autoComplete="name" data-testid="f-name" />
        </Field>
        <Field label={t('REN 号码', 'REN number')} hint={t('例如 REN 12345', 'For example REN 12345')} error={err('ren', t('请填写有效的 REN 号码，例如 REN 12345。', 'Enter a valid REN number, for example REN 12345.'))}>
          <input className={input} value={f.ren} onChange={set('ren')} placeholder="REN 12345" data-testid="f-ren" />
        </Field>
        <Field label={t('所属中介公司', 'Agency')} error={err('agency', t('请填写公司名称。', 'Please enter your agency.'))}>
          <input className={input} value={f.agency} onChange={set('agency')} autoComplete="organization" data-testid="f-agency" />
        </Field>
        <Field label={t('公司注册号（选填）', 'Agency registration no. (optional)')} hint={t('例如 E (1) 1234', 'For example E (1) 1234')}>
          <input className={input} value={f.agency_reg} onChange={set('agency_reg')} data-testid="f-agency-reg" />
        </Field>
        <Field label={t('手机号码', 'Mobile number')} error={err('phone', t('请填写有效的手机号码。', 'Please enter a valid mobile number.'))}>
          <input className={input} value={f.phone} onChange={set('phone')} inputMode="tel" autoComplete="tel" placeholder="012-345 6789" data-testid="f-phone" />
        </Field>
        <Field label={t('WhatsApp（选填，默认用手机号）', 'WhatsApp (optional, uses mobile if empty)')} error={err('whatsapp', t('号码格式不对。', 'That number does not look right.'))}>
          <input className={input} value={f.whatsapp} onChange={set('whatsapp')} inputMode="tel" data-testid="f-whatsapp" />
        </Field>
        <Field label={t('电子邮箱', 'Email')} error={err('email', t('请填写有效的邮箱。', 'Please enter a valid email.'))}>
          <input className={input} type="email" value={f.email} onChange={set('email')} autoComplete="email" data-testid="f-email" />
        </Field>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <PhotoPick label={t('REN 卡照片', 'REN card photo')} hint={t('正面，看得清姓名、REN 号码和有效期。', 'Front side, with name, REN number and expiry readable.')}
          value={f.ren_card} onChange={set('ren_card')} error={bad.includes('ren_card') ? t('请上传 REN 卡。', 'Please upload your REN card.') : ''} testid="f-ren-card" />
        <PhotoPick label={t('名片照片', 'Business card photo')} hint={t('需显示公司名称。', 'Must show your agency name.')}
          value={f.business_card} onChange={set('business_card')} error={bad.includes('business_card') ? t('请上传名片。', 'Please upload your business card.') : ''} testid="f-business-card" />
      </div>
      <input type="text" tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} className="hidden" aria-hidden="true" name="website" />
      <label className="flex items-start gap-2 text-[13px] text-slate-700">
        <input type="checkbox" checked={f.consent} onChange={set('consent')} className="mt-0.5" data-testid="f-consent" />
        <span>{t('我确认资料属实。我同意平台保存 REN 卡和名片仅用于核实身份（依据 PDPA 2010），评语会公开显示我的姓名、REN 号码和公司，并会如实声明我代理的楼盘。',
          'I confirm these details are true. I agree that the site keeps my REN card and business card only to verify me (PDPA 2010), that my comments publicly show my name, REN number and agency, and that I will disclose projects I represent.')}</span>
      </label>
      {bad.includes('consent') && <p className="text-[12px] text-rose-700" role="alert">{t('请勾选确认。', 'Please tick to confirm.')}</p>}
      <button type="submit" disabled={state === 'sending'} className="h-11 w-full sm:w-auto rounded-full bg-slate-900 px-6 text-[15px] font-medium text-white disabled:opacity-60" data-testid="f-submit">
        {state === 'sending' ? t('提交中…', 'Submitting…') : t('提交审核', 'Submit for review')}
      </button>
      {state === 'taken' && <p className="text-[13px] text-rose-700" role="alert">{t('这个 REN 号码已经注册。如果是你本人，请用下方的中介密钥登录。', 'This REN number is already registered. If it is yours, sign in with your agent key below.')}</p>}
      {state === 'unavailable' && <p className="text-[13px] text-rose-700" role="alert">{t('中介注册即将开放，暂时不能提交。', 'Agent registration is coming soon. Submissions are not open yet.')}</p>}
      {state === 'error' && <p className="text-[13px] text-rose-700" role="alert">{t('暂时没能提交，请稍后再试。', 'Could not submit right now. Please try again later.')}</p>}
    </form>
  )
}

function SignIn() {
  const { t } = useLang()
  const [key, setKey] = useState('')
  const [err, setErr] = useState(false)
  async function go(e) {
    e.preventDefault()
    const k = key.trim()
    const d = await api('/api/agents', { auth: false, headers: { Authorization: `Bearer ${k}` } }).catch(() => null)
    if (d?.ok && d.signed_in !== false && safeAgent(d.agent)) { setAgentToken(k); setErr(false) } else setErr(true)
  }
  return (
    <form onSubmit={go} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200/80" data-testid="agent-signin">
      <div className="text-[14px] font-semibold text-slate-900">{t('已经注册？用中介密钥登录', 'Already registered? Sign in with your agent key')}</div>
      <div className="mt-2 flex gap-2">
        <input className={input} value={key} onChange={e => setKey(e.target.value)} placeholder={t('粘贴你的中介密钥', 'Paste your agent key')} data-testid="signin-key" />
        <button className="h-11 shrink-0 rounded-full bg-slate-900 px-5 text-[14px] font-medium text-white">{t('登录', 'Sign in')}</button>
      </div>
      {err && <p className="mt-2 text-[12px] text-rose-700" role="alert">{t('密钥不对。', 'That key is not right.')}</p>}
    </form>
  )
}

function Dashboard({ agent }) {
  const { t, L } = useLang()
  const [shown, setShown] = useState(false)
  const pts = agent.points || 0
  const cur = tierOf(pts), nxt = nextTier(pts)
  const pct = nxt ? Math.round(((pts - cur.min) / (nxt.min - cur.min)) * 100) : 100
  const status = {
    pending: { cls: 'bg-amber-50 text-amber-900 ring-amber-200', zh: '审核中：我们正在核对你的 REN 卡和名片，通过后就可以发表评语。', en: 'Under review: we are checking your REN card and business card. You can comment once approved.' },
    approved: { cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200', zh: `已验证。你现在可以在任何新楼盘或二手楼盘页面发表评语。`, en: 'Verified. You can now comment on any new launch or completed project page.' },
    rejected: { cls: 'bg-rose-50 text-rose-800 ring-rose-200', zh: '未通过审核。你可以修改资料后重新提交。', en: 'Not approved. You can fix the details and submit again.' },
    suspended: { cls: 'bg-rose-50 text-rose-800 ring-rose-200', zh: '账户已暂停。', en: 'Account suspended.' },
  }[agent.status] || {}
  return (
    <div className="space-y-3" data-testid="agent-dashboard">
      <section className="rounded-2xl bg-white p-4 sm:p-5 ring-1 ring-slate-200/80">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[18px] font-semibold text-slate-900">{agent.name}</h2>
          <TierBadge tier={agent.tier} />
        </div>
        <div className="text-[13px] text-slate-600">{agent.ren} · {agent.agency}</div>
        <p className={`mt-3 rounded-xl px-3 py-2.5 text-[13px] ring-1 ${status.cls}`} data-testid="agent-status">
          {L(status)}{agent.reject_reason ? ` ${t('原因：', 'Reason: ')}${agent.reject_reason}` : ''}
        </p>
        {agent.status === 'approved' && <a href="#/" className="mt-3 inline-block text-[14px] font-medium text-blue-700 hover:underline">{t('去挑一个楼盘写评语 →', 'Pick a project to comment on →')}</a>}
      </section>

      {agent.status === 'approved' && <AgentRentals />}

      <section className="rounded-2xl bg-white p-4 sm:p-5 ring-1 ring-slate-200/80" data-testid="agent-points">
        <div className="flex items-baseline justify-between">
          <h3 className="text-[16px] font-semibold text-slate-900">{t('我的积分', 'My points')}</h3>
          <div className="text-[28px] font-semibold tabular-nums text-slate-900" data-testid="points-total">{pts}</div>
        </div>
        <div className="mt-2 h-2 rounded-full bg-slate-100 overflow-hidden"><div className="h-full bg-slate-900" style={{ width: `${pct}%` }} /></div>
        <div className="mt-1 text-[12px] text-slate-600">
          {nxt ? t(`再赚 ${nxt.min - pts} 分升级到${nxt.zh}`, `${nxt.min - pts} more points to ${nxt.en}`) : t('你已经是最高等级。', 'You are at the top tier.')}
        </div>
        <div className="mt-3 text-[13px] text-slate-700">
          {t('怎么赚积分：', 'How to earn: ')}
          {t(`发表一条楼盘评语 +${POINTS.review}，每位买家点“有帮助” +${POINTS.helpful}，被选为编辑精选 +${POINTS.featured}。违规被隐藏 ${POINTS.hidden}，并扣回该评语所得积分。`,
            `post a comment on a project +${POINTS.review}, each buyer who marks it helpful +${POINTS.helpful}, picked as featured +${POINTS.featured}. A comment hidden for breaking the rules costs ${POINTS.hidden} and loses what it earned.`)}
        </div>
        <ul className="mt-3 grid sm:grid-cols-2 gap-2">
          {TIERS.map(x => (
            <li key={x.id} className={`rounded-xl p-3 ring-1 ${x.id === cur.id ? 'ring-slate-900 bg-slate-50' : 'ring-slate-200'} ${pts < x.min ? 'opacity-70' : ''}`}>
              <div className="flex items-center justify-between"><TierBadge tier={x.id} /><span className="text-[12px] text-slate-500">{x.min}+ {t('分', 'pts')}</span></div>
              <ul className="mt-1.5 space-y-0.5 text-[13px] text-slate-700">{x.perks.map((p, i) => <li key={i}>{L(p)}</li>)}</ul>
            </li>
          ))}
        </ul>
        {agent.points_log?.length ? (
          <details className="mt-3 text-[13px] text-slate-700">
            <summary className="cursor-pointer font-medium">{t('积分记录', 'Points history')}</summary>
            <ul className="mt-1.5 space-y-0.5">{agent.points_log.map((l, i) => (
              <li key={i} className="flex justify-between gap-2"><span className="truncate">{l.reason}</span><span className={`tabular-nums ${l.delta < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>{l.delta > 0 ? '+' : ''}{l.delta}</span></li>
            ))}</ul>
          </details>
        ) : null}
      </section>

      <section className="rounded-2xl bg-white p-4 ring-1 ring-slate-200/80 text-[13px] text-slate-700">
        <div className="font-semibold text-slate-900">{t('你的中介密钥', 'Your agent key')}</div>
        <p className="mt-1">{t('在其他手机或电脑上登录需要这个密钥，请保存好，不要给别人。', 'You need this key to sign in on another phone or computer. Keep it safe and do not share it.')}</p>
        {shown ? <code className="mt-2 block break-all rounded-lg bg-slate-100 p-2 text-[12px]" data-testid="agent-key">{getAgentToken()}</code>
          : <button onClick={() => setShown(true)} className="mt-2 h-9 rounded-full ring-1 ring-slate-300 px-4 font-medium">{t('显示密钥', 'Show key')}</button>}
        <button onClick={() => setAgentToken('')} className="mt-2 ml-2 h-9 rounded-full px-4 font-medium text-slate-600 hover:text-slate-900">{t('退出登录', 'Sign out')}</button>
      </section>
    </div>
  )
}

/** #/agent — registration with REN card + business card upload, then status, points and tier perks. */
export default function AgentPage() {
  const { t } = useLang()
  const { agent, loading, signedIn, reload } = useAgent()
  const [fresh, setFresh] = useState(false)
  return (
    <div className="min-h-full bg-[#f6f7f8] flex flex-col">
      <AppNav active="agent" />
      <main className="flex-1 max-w-2xl mx-auto w-full px-3 sm:px-5 py-3 sm:py-5 space-y-3">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900">{t('持牌中介专区', 'For licensed agents')}</h1>
          <p className="mt-1 text-[14px] text-slate-600">{t('分享你对新旧楼盘的专业看法，帮买家做决定；有价值的评语赚积分，解锁更多曝光。',
            'Share your professional view on new and completed projects to help buyers decide. Useful comments earn points that unlock more exposure.')}</p>
        </div>
        {fresh && agent && (
          <p className="rounded-xl bg-emerald-50 px-3 py-2.5 text-[13px] text-emerald-800 ring-1 ring-emerald-200" role="status" data-testid="register-done">
            {t('已提交！请在下方“显示密钥”并保存，换设备登录要用。', 'Submitted! Use "Show key" below and save it. You need it to sign in on another device.')}
          </p>
        )}
        {loading ? <div className="h-40 rounded-2xl bg-white ring-1 ring-slate-200 animate-pulse" />
          : agent && agent.status !== 'rejected' ? <Dashboard agent={agent} />
          : (<>
            {agent?.status === 'rejected' && <Dashboard agent={agent} />}
            <Register onDone={() => { setFresh(true); reload() }} />
            {!signedIn && <SignIn />}
          </>)}
      </main>
      <Footer />
    </div>
  )
}
