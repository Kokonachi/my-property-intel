import { useState } from 'react'
import { useLang } from '../lib/i18n.jsx'
import { api, clearLegacyAgent, getAgentToken } from '../lib/agentApi.js'
import { clearOwnerKey, useOwnerKey } from '../lib/ownerApi.js'

export default function LegacyLink({ kind, onDone }) {
  const { t } = useLang()
  const isAgent = kind === 'agent'
  const owner = useOwnerKey()
  const [saved, setSaved] = useState(() => isAgent ? getAgentToken() : '')
  const existing = isAgent ? saved : (owner.incoming || owner.key)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function link(e) {
    e.preventDefault()
    let key = (existing || value).trim()
    if (!isAgent && key.includes('key=')) key = key.split('key=')[1].split('&')[0]
    if (!key) return
    setBusy(true); setErr('')
    const r = await api(isAgent ? '/api/agents' : '/api/rentals', { method: 'POST', body: { action: 'link', key } })
    setBusy(false)
    if (r.ok) {
      clear()
      setValue('')
      onDone()
    } else {
      setErr(r.error === 'already_linked' ? t('已关联其他账号', 'Linked to another account')
        : r.error === 'agent_exists' ? t('当前账号已有中介申请', 'This account already has an agent application')
        : t('关联失败，请检查密钥', 'Could not link. Check the key.'))
    }
  }
  function clear() {
    if (isAgent) { clearLegacyAgent(); setSaved('') }
    else clearOwnerKey()
  }
  const body = (
    <form onSubmit={link} className="mt-3 space-y-2">
      {!existing && <input value={value} onChange={e => setValue(e.target.value)} autoComplete="off"
        aria-label={t('旧密钥', 'Previous key')}
        placeholder={isAgent ? t('旧中介密钥', 'Previous agent key') : t('旧管理链接或密钥', 'Previous management link or key')}
        className="h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-[16px]" data-testid="legacy-key" />}
      <div className="flex gap-2">
        <button disabled={busy || !(existing || value.trim())} className="h-11 px-5 rounded-full bg-slate-900 text-white text-[14px] disabled:opacity-50" data-testid="legacy-link-submit">{t('关联到此账号', 'Link to this account')}</button>
        {existing && <button type="button" onClick={clear} className="h-11 px-4 rounded-full text-slate-600 text-[14px]">{t('忽略', 'Dismiss')}</button>}
      </div>
      {err && <p role="alert" className="text-[13px] text-rose-700">{err}</p>}
    </form>
  )
  return (
    <details key={existing || 'none'} open={existing ? true : undefined} className="rounded-2xl bg-white px-4 py-3 text-[14px] text-slate-700 ring-1 ring-slate-200" data-testid={'legacy-' + kind}>
      <summary className="cursor-pointer py-3 -my-2">{t('我以前登记过', 'I registered here before')}</summary>
      <p className="mt-1 text-[13px] leading-relaxed text-slate-600">{isAgent
        ? t('以前没用账号就申请过中介认证？贴上当时拿到的密钥，旧资料就会归到现在的账号。', 'Applied as an agent before accounts existed? Paste the key you were given and your old details move to this account.')
        : t('以前没用账号就登记过出租单位？贴上当时拿到的管理链接，旧单位就会归到现在的账号。', 'Listed a unit before accounts existed? Paste the management link you were given and the unit moves to this account.')}</p>
      {body}
    </details>
  )
}
