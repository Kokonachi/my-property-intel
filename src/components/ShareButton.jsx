import { useLang } from '../lib/i18n.jsx'
import { track } from '../lib/analytics.js'

/** Opens the phone's share sheet, or WhatsApp where there is none. */
export async function shareProject({ t, title, kind = 'page', id = '' }) {
  const url = window.location.href
  const text = title ? `${title} · ${kind === 'launch' ? t('价格和月供', 'price & instalment') : t('租金回报和月供分析', 'yield & instalment check')}` : document.title
  if (navigator.share) {
    try { await navigator.share({ title: text, text, url }); track('share', { kind, id, channel: 'native' }) } catch { /* cancelled */ }
    return
  }
  track('share', { kind, id, channel: 'whatsapp' })
  window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`, '_blank', 'noopener')
}

/** Share this page: the phone's share sheet where there is one, otherwise WhatsApp (Malaysia's main channel). */
export default function ShareButton({ title, kind = 'page', id = '', className = '' }) {
  const { t } = useLang()
  return (
    <button type="button" onClick={() => shareProject({ t, title, kind, id })} data-testid="share-button"
      className={`h-11 sm:h-8 shrink-0 inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-3 text-[13px] font-medium text-slate-700 hover:bg-slate-50 ${className}`}>
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v14" strokeLinecap="round" strokeLinejoin="round" /></svg>
      {t('分享', 'Share')}
    </button>
  )
}
