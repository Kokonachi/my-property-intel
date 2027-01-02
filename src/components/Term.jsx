import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLang } from '../lib/i18n.jsx'

// Plain-language meaning of every property term the site uses. One place, so the wording never differs between pages.
const TERMS = {
  psf: { zh: '房价除以室内面积。方便比较大小不同的单位。', en: 'Price divided by floor area (psf). It lets you compare units of different sizes.' },
  entry: { zh: '买下来要先准备的现金：首付、律师费和印花税（估算），有面积的单位还加上装修预留。', en: 'Cash you need up front: down payment, estimated legal fees and stamp duty, plus a renovation allowance when the unit size is known.' },
  inst: { zh: '每月还给银行的房贷，按你选的贷款成数、利率和年期估算。', en: 'What you repay the bank each month, estimated from your loan share, rate and tenure.' },
  own: { zh: '自己住每月要付的钱：月供，加上管理费、门牌税、地税和保险。', en: 'What living there costs each month: instalment plus maintenance, assessment, quit rent and insurance.' },
  gross: { zh: '一年租金除以房价，还没扣任何费用。', en: 'A year of rent divided by the price, before any costs.' },
  net: { zh: '一年租金先扣管理费、空置、门牌税等费用，再除以房价。', en: 'A year of rent after maintenance, vacancy, assessment and other costs, divided by the price.' },
  leverage: { zh: '租金扣掉费用后，赚的比贷款利息低。借得越多，每月要自己补的越多。', en: 'Rent after costs earns less than the loan rate, so the more you borrow, the more you top up each month.' },
  trust: { zh: '看我们手上有多少出租广告和成交。数据越少，数字越可能偏差。', en: 'How many rent ads and sales we have. With fewer, the numbers can be further off.' },
}

/** A word with a dotted underline; tap it for the meaning. */
export function Term({ k, children, className = '' }) {
  const { L } = useLang()
  const btn = useRef(null)
  const [at, setAt] = useState(null)
  useEffect(() => {
    if (!at) return
    const close = () => setAt(null)
    const esc = e => { if (e.key === 'Escape') close() }
    const away = e => { if (!btn.current?.contains(e.target)) close() }
    window.addEventListener('scroll', close, true)
    window.addEventListener('keydown', esc)
    document.addEventListener('pointerdown', away)
    return () => { window.removeEventListener('scroll', close, true); window.removeEventListener('keydown', esc); document.removeEventListener('pointerdown', away) }
  }, [at])
  const toggle = e => {
    e.preventDefault(); e.stopPropagation()
    if (at) { setAt(null); return }
    const r = btn.current.getBoundingClientRect()
    const w = Math.min(280, window.innerWidth - 24)
    const below = r.bottom + 130 < window.innerHeight
    setAt({ left: Math.min(Math.max(12, r.left), window.innerWidth - w - 12), width: w, ...(below ? { top: r.bottom + 6 } : { bottom: window.innerHeight - r.top + 6 }) })
  }
  return (
    <>
      <button ref={btn} type="button" onClick={toggle} aria-expanded={!!at} data-testid={`term-${k}`}
        className={`relative inline text-left underline decoration-dotted decoration-slate-400 underline-offset-[3px] after:absolute after:-inset-x-1 after:-inset-y-3 after:content-[''] ${className}`}>{children}</button>
      {at && createPortal(
        <span role="tooltip" className="fixed z-[2000] block rounded-xl bg-slate-900 px-3 py-2.5 text-[13px] leading-snug font-normal text-white shadow-lg" style={at}>{L(TERMS[k])}</span>, document.body)}
    </>
  )
}
