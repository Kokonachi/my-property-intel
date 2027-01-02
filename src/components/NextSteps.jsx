import { useLang } from '../lib/i18n.jsx'
import { shareProject } from './ShareButton.jsx'

/** The end of a launch page: what to do with what you just read. `resale` = { href, zh, en } or null. */
export function NextSteps({ id, name, loan, resale }) {
  const { t } = useLang()
  const row = 'flex min-h-12 w-full items-center justify-between gap-3 py-2.5 text-left text-[15px] font-semibold text-slate-900 hover:text-blue-700'
  const arrow = <span className="shrink-0 text-slate-500" aria-hidden="true">→</span>
  return (
    <section className="rounded-2xl bg-white p-4 sm:p-5 ring-1 ring-slate-200/80" data-testid="next-steps">
      <h2 className="text-[17px] font-semibold text-slate-900">{t('下一步', 'What to do next')}</h2>
      {loan && (
        <a href={loan} data-testid="next-afford" className="mt-3 flex h-12 w-full items-center justify-center rounded-full bg-blue-600 px-5 text-[15px] font-semibold text-white hover:bg-blue-700">
          {t('算我供不供得起', 'Check if I can afford it')}
        </a>
      )}
      <div className="mt-1 divide-y divide-slate-100">
        {resale && <a href={resale.href} data-testid="next-resale" className={row}>{t(resale.zh, resale.en)}{arrow}</a>}
        <button type="button" onClick={() => shareProject({ t, title: name, kind: 'launch', id })} data-testid="next-share" className={row}>{t('分享给家人', 'Share with family')}{arrow}</button>
      </div>
    </section>
  )
}
