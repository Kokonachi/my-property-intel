import { useState } from 'react'
import { useLang } from '../lib/i18n.jsx'
import { useHolder } from '../lib/holderProfile.js'
import { track } from '../lib/analytics.js'

const WHATSAPP_URL = import.meta.env.VITE_WHATSAPP_URL

/** Retention entry: weekly area price & rent brief by email (optional WhatsApp channel link). */
export default function SubscribeBox({ source = 'home', className = '' }) {
  const { t, lang } = useLang()
  const { goal } = useHolder()
  const [email, setEmail] = useState('')
  const [hp, setHp] = useState('')
  const [state, setState] = useState('idle') // idle | sending | done | error | invalid

  async function submit(e) {
    e.preventDefault()
    const v = email.trim()
    if (!/^\S+@\S+\.\S+$/.test(v)) { setState('invalid'); return }
    setState('sending')
    try {
      const r = await fetch('/api/subscribe', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: v, lang, source, goal, website: hp }),
      })
      if (r.status === 400) { setState('invalid'); return }
      if (!r.ok) throw new Error(String(r.status))
      setState('done')
      track('subscribe', { source, goal: goal || 'none' })
    } catch { setState('error') }
  }

  return (
    <section className={`rounded-2xl bg-white p-4 ring-1 ring-slate-200/80 ${className}`} data-testid="subscribe-box">
      <h2 className="text-[16px] font-semibold text-slate-900">{t('订阅每周区域房价简报', 'Get the weekly area price brief')}</h2>
      <p className="mt-1 text-[13px] text-slate-600 leading-snug">
        {t('每周一封：新盘价格变动、各区租金回报变化，以及值得关注的楼盘。免费，随时退订。',
          'One email a week: new-launch price changes, rental-yield moves by area, and projects worth a look. Free, unsubscribe any time.')}
      </p>
      {state === 'done' ? (
        <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2.5 text-[14px] font-medium text-emerald-800" role="status" data-testid="subscribe-done">
          {t('订阅成功，下周一起收到第一封简报。', 'You are subscribed. The first brief arrives next Monday.')}
        </p>
      ) : (
        <form onSubmit={submit} className="mt-3 flex flex-col sm:flex-row gap-2" noValidate>
          <label className="sr-only" htmlFor={`sub-email-${source}`}>{t('电子邮箱', 'Email')}</label>
          <input id={`sub-email-${source}`} type="email" inputMode="email" autoComplete="email" required
            value={email} onChange={e => { setEmail(e.target.value); if (state !== 'sending') setState('idle') }}
            placeholder={t('你的邮箱', 'you@example.com')}
            className="h-11 w-full sm:flex-1 min-w-0 rounded-full border border-slate-300 bg-white px-4 text-[15px] outline-none focus:border-slate-900"
            data-testid="subscribe-email" />
          <input type="text" tabIndex={-1} autoComplete="off" value={hp} onChange={e => setHp(e.target.value)}
            className="hidden" aria-hidden="true" name="website" />
          <button type="submit" disabled={state === 'sending'}
            className="h-11 shrink-0 rounded-full bg-slate-900 px-5 text-[14px] font-medium text-white disabled:opacity-60" data-testid="subscribe-submit">
            {state === 'sending' ? t('提交中…', 'Sending…') : t('免费订阅', 'Subscribe free')}
          </button>
        </form>
      )}
      {state === 'invalid' && <p className="mt-2 text-[13px] text-rose-700" role="alert">{t('请填写有效的邮箱地址。', 'Please enter a valid email address.')}</p>}
      {state === 'error' && <p className="mt-2 text-[13px] text-rose-700" role="alert">{t('暂时没能提交，请稍后再试。', 'Could not subscribe right now. Please try again later.')}</p>}
      {WHATSAPP_URL ? (
        <a href={WHATSAPP_URL} target="_blank" rel="noopener" onClick={() => track('subscribe', { source, channel: 'whatsapp' })}
          className="mt-2 inline-block text-[13px] font-medium text-emerald-700 hover:underline">{t('或加入 WhatsApp 频道 →', 'Or join the WhatsApp channel →')}</a>
      ) : null}
      <p className="mt-2 text-[11px] text-slate-500 leading-snug">
        {t('我们只用你的邮箱发送这份简报，不会出售或分享给第三方（依据马来西亚 PDPA 2010）。',
          'We use your email only to send this brief and never sell or share it (Malaysia PDPA 2010).')}
      </p>
    </section>
  )
}
